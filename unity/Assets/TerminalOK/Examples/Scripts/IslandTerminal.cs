using System;
using System.Collections;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using UnityEngine.UI;
#if UNITY_STANDALONE_WIN || UNITY_EDITOR_WIN
using System.Runtime.InteropServices;
using System.Text;
#endif

namespace TerminalOK.Examples
{
    // Terminal presentation: typing, text-art faces, choices, input and rendering.
    // The story lives in IslandStory*.cs. The same component runs full screen (Wish_Terminal)
    // and inside the desktop's terminal window (Story_Desktop).
    public sealed partial class IslandTerminal : MonoBehaviour
    {
        public Text output, prompt;
        public InputField input;
        public RectTransform row, area;
        public AudioSource voice;
        [TextArea] public string face = "";
        public float letterDelay = .033f;

        enum Mode { Wake, Busy, Choice, Shell, YesNo, Password }
        Mode mode;
        readonly IslandShell shell = new IslandShell();
        List<string> history => IslandSession.Log;
        readonly List<string> typed = new List<string>();
        string live = "", options = "";
        string[] choices = new string[0];
        int wakes, answer, chosen, recall, inputFrame;
        bool hurry, yes;
        string secret = "", passwordPrompt = "";
        Vector2 lastAreaSize;
        float lastPpu;
        AudioClip okTone, catTone;
        static string lastSpeaker = "";
        static int sinceAvatar = 99;
        public static bool Talking { get; private set; }
        public static IslandTerminal Instance { get; private set; }

        const string Ok = "#9EDCCB", CatColor = "#E7B99A", Player = "#9BDD81", PromptColor = "#00FF00",
            Dim = "#899792", White = "#E8E5D9", Gold = "#EBCB80";

        public bool AwaitingChoice => mode == Mode.Choice;
        public bool AwaitingInput => mode == Mode.Shell || mode == Mode.YesNo || mode == Mode.Password;
        public bool Working => mode == Mode.Busy;
        public bool CanLeaveFullscreen => mode == Mode.Shell && !flooding;
        bool Focused => DesktopShell.Instance == null || DesktopShell.Instance.IsFocused("terminal");
        bool DesktopMode => DesktopShell.Instance != null && !DesktopShell.Instance.TerminalOpen && Messenger.Instance != null;

        static string Tint(string color, string value) => "<color=" + color + ">" + value + "</color>";
        static string Safe(string value) => IslandShell.Esc(value);

        // Faces made of text, shown once when someone starts talking.
        static readonly Dictionary<string, string[]> Faces = new Dictionary<string, string[]> {
            { "okb", new[] { "  ▄▀▀▀▀▀▀▄  ", " █  ▀  ▀  █ ", " █   ▀▀   █ ", "  ▀▄▄▄▄▄▄▀  " } },
            { "okb.star", new[] { "  ▄▀▀▀▀▀▀▄ *", " █  ▀  ▀  █ ", " █   ▀▀   █ ", "  ▀▄▄▄▄▄▄▀  " } },
            { "okb.happy", new[] { "  ▄▀▀▀▀▀▀▄  ", " █  ▀  ▀  █ ", " █  ▀▄▄▀  █ ", "  ▀▄▄▄▄▄▄▀  " } },
            { "okb.sad", new[] { "  ▄▀▀▀▀▀▀▄  ", " █  ▄  ▄  █ ", " █   ▄▄   █ ", "  ▀▄▄▄▄▄▄▀  " } },
            { "cat", new[] { " ▄▀▄    ▄▀▄ ", " █  ▀▀▀▀  █ ", " █  ▀  ▀  █ ", "  ▀▄▄▄▄▄▄▀  " } },
            { "grandma", new[] { "    ▄▄▄▄    ", "  ▄▀▀▀▀▀▀▄  ", " █  ▀  ▀  █ ", "  ▀▄ ▀▀ ▄▀  " } },
            { "xiaoman", new[] { " ▄ ▄▀▀▀▀▄ ▄ ", " ▀█ ▀  ▀ █▀ ", "   █ ▀▀ █   ", "    ▀▄▄▀    " } },
            { "zhou", new[] { "  ▄▄▄▄▄▄▄   ", " ▀▀█▀▀▀▀▀█  ", "   █ ▀  ▀█  ", "    ▀▄▄▄▀   " } },
            { "tree", new[] { "   ▄████▄   ", "  ████████  ", "   ▀████▀   ", "     ██     " } },
            { "aiyan", new[] { "  ▄▀▄▀▄▀▄   ", "  █ ▀  ▀ █  ", "  █  ▀▀  █  ", "   ▀▄▄▄▄▀   " } },
            { "dot", new[] { "      ·     " } },
        };
        static readonly Dictionary<string, string> SpeakerKeys = new Dictionary<string, string> {
            { "Okb", "okb" }, { "Okb*", "okb.star" }, { "cat", "cat" }, { "岑奶奶", "grandma" }, { "小满", "xiaoman" },
            { "老周", "zhou" }, { "老树", "tree" }, { "阿岩", "aiyan" }, { "·", "dot" },
        };
        void ShowFace(string speaker, string key, string color)
        {
            if (!Faces.TryGetValue(key, out var art)) return;
            for (int i = 0; i < art.Length; i++)
                history.Add(Tint(color, Safe(art[i]) + (i == Mathf.Min(1, art.Length - 1) ? "   " + Safe(speaker) : "")));
            sinceAvatar = 0;
            Render();
        }
        IEnumerator Mood(string mood)
        {
            ShowFace(IslandSession.Has("star") ? "Okb*" : "Okb", mood == "star" ? "okb.star" : "okb." + mood, Ok);
            lastSpeaker = IslandSession.Has("star") ? "Okb*" : "Okb";
            yield return Pause(.3f);
        }

        void Awake() { Instance = this; }
        void Start()
        {
            output.font = IslandSession.DialogueFont();
            output.supportRichText = true;
            prompt.font = output.font;
            input.textComponent.font = output.font;
            input.textComponent.supportRichText = false;
            voice.playOnAwake = false;
            okTone = Pulse("Okb pulse", 670, .075f);
            catTone = Pulse("Cat pulse", 410, .06f);
            input.onEndEdit.AddListener(OnSubmit);
            row.gameObject.SetActive(false);
            lastSpeaker = ""; sinceAvatar = 99;
            BeginStory();
        }
        static AudioClip Pulse(string name, float pitch, float gain)
        {
            var clip = AudioClip.Create(name, 1320, 1, 24000, false);
            var wave = new float[1320];
            for (int i = 0; i < wave.Length; i++) {
                float t = i / 24000f;
                wave[i] = gain * Mathf.Sin(2 * Mathf.PI * pitch * t) * Mathf.Min(1, i / 75f) * Mathf.Exp(-t * 66);
            }
            clip.SetData(wave, 0);
            return clip;
        }
        void OnDestroy()
        {
            if (Instance == this) Instance = null;
            Talking = false;
            if (okTone) Destroy(okTone);
            if (catTone) Destroy(catTone);
            if (input) input.onEndEdit.RemoveListener(OnSubmit);
        }
        void OnSubmit(string value)
        {
            if (Focused && (Input.GetKeyDown(KeyCode.Return) || Input.GetKeyDown(KeyCode.KeypadEnter))) Submit(value);
        }

        void Update()
        {
            if ((area.rect.size - lastAreaSize).sqrMagnitude > 1f || !Mathf.Approximately(output.pixelsPerUnit, lastPpu)) RefreshLayout();
            if (mode == Mode.Shell) StoryTick();
            if (!Focused) { if (input.isFocused) input.DeactivateInputField(); return; }
            bool enter = Input.GetKeyDown(KeyCode.Return) || Input.GetKeyDown(KeyCode.KeypadEnter);
            if ((Input.GetKey(KeyCode.LeftControl) || Input.GetKey(KeyCode.RightControl)) && Input.GetKeyDown(KeyCode.C)) Interrupt();
            if (inputFrame == Time.frameCount) return;
            switch (mode) {
                case Mode.Busy:
                    if (enter) hurry = true;
                    break;
                case Mode.Wake:
                    if (enter) Wake();
                    break;
                case Mode.Choice:
                    if (Input.GetKeyDown(KeyCode.UpArrow)) { answer = (answer + choices.Length - 1) % choices.Length; Choices(); }
                    if (Input.GetKeyDown(KeyCode.DownArrow)) { answer = (answer + 1) % choices.Length; Choices(); }
                    if (enter) Confirm();
                    break;
                default:
                    if (!input.isFocused) input.ActivateInputField();
                    if (mode == Mode.Shell && typed.Count > 0) {
                        if (Input.GetKeyDown(KeyCode.UpArrow)) Recall(-1);
                        else if (Input.GetKeyDown(KeyCode.DownArrow)) Recall(1);
                    }
                    break;
            }
        }
        void Recall(int step)
        {
            recall = Mathf.Clamp(recall + step, 0, typed.Count);
            input.text = recall == typed.Count ? "" : typed[recall];
            input.MoveTextEnd(false);
        }

        public void Wake()
        {
            if (mode != Mode.Wake) return;
            Add(Dim, "...");
            if (goal == Goal.Lost) { if (++lostWakes == 3) StartCoroutine(Run(LostBeat())); return; }
            if (++wakes == 3) StartCoroutine(Prologue());
        }

        // A video call started from InterNet's call button (never forces the full-screen terminal open).
        public bool VideoCall(string body)
        {
            if (mode != Mode.Shell) return false;
            StartCoroutine(Run(See(new[] { "see", body })));
            return true;
        }
        // Dropping Seeing or Harness onto the Trash Bin on the desktop.
        public bool DragUninstall(string module)
        {
            if (mode != Mode.Shell) return false;
            string id = module.ToLowerInvariant();
            if (id == "seeing" && goal == Goal.UninstallSeeing) {
                StartCoroutine(Run(UninstallModule(new[] { "uninstall", "Seeing" })));
                return true;
            }
            if (id == "harness" && (goal == Goal.UninstallHarness || goal == Goal.Cards)) {
                if (WorkbenchSession.AnyInserted) { DesktopShell.Instance?.ToastOkb("Harness 里还有规律开着呢。"); return false; }
                StartCoroutine(Run(UninstallModule(new[] { "uninstall", "Harness" })));
                return true;
            }
            return false;
        }

        IEnumerator Choose(params string[] values)
        {
            choices = values; answer = 0; mode = Mode.Choice; inputFrame = Time.frameCount;
            if (DesktopMode) {
                Messenger.Instance.ShowChoices(values);
            } else {
                DesktopShell.Instance?.Focus("terminal");
                Choices();
            }
            while (mode == Mode.Choice) yield return null;
        }
        void Choices()
        {
            var lines = new List<string>();
            for (int i = 0; i < choices.Length; i++)
                lines.Add(Tint(i == answer ? Gold : Dim, (i == answer ? "  ▸ " : "    ") + Safe(choices[i])));
            options = string.Join("\n", lines); Render();
        }
        public void Pick(int index)
        {
            if (mode != Mode.Choice) return;
            answer = Mathf.Clamp(index, 0, choices.Length - 1);
            Confirm();
        }
        public void Confirm()
        {
            if (mode != Mode.Choice) return;
            options = ""; chosen = answer;
            Messenger.Instance?.HideChoices();
            if (DesktopMode && IslandSession.OkbPlace == 0) ChatLog.Add("okb", true, choices[answer]);
            Add(Player, "  › " + choices[answer]);
            SetBusy(); inputFrame = Time.frameCount;
        }

        IEnumerator AskPassword(string label)
        {
            DesktopShell.Instance?.Open("terminal");
            passwordPrompt = label;
            Read(Mode.Password);
            while (mode == Mode.Password) yield return null;
        }
        IEnumerator AskYesNo(string question)
        {
            DesktopShell.Instance?.Open("terminal");
            Add(Gold, question);
            Read(Mode.YesNo);
            while (mode == Mode.YesNo) yield return null;
        }

        void SetBusy() { mode = Mode.Busy; hurry = false; row.gameObject.SetActive(false); }
        public void RefreshLayout()
        {
            lastAreaSize = area.rect.size;
            lastPpu = output.pixelsPerUnit;
            float width = prompt.preferredWidth + 16;
            prompt.rectTransform.SetSizeWithCurrentAnchors(RectTransform.Axis.Horizontal, width);
            var rt = (RectTransform)input.transform;
            rt.offsetMin = new Vector2(width, rt.offsetMin.y);
            Render();
        }
        void Read(Mode next)
        {
            mode = next; inputFrame = Time.frameCount;
            prompt.text = next == Mode.YesNo ? "[y/n]" : next == Mode.Password ? passwordPrompt : shell.Prompt;
            input.contentType = next == Mode.Password ? InputField.ContentType.Password : InputField.ContentType.Standard;
            input.asteriskChar = ' ';
            input.SetTextWithoutNotify(""); row.gameObject.SetActive(true); RefreshLayout();
            if (Focused) input.ActivateInputField();
        }

        public void Submit(string value)
        {
            if (mode != Mode.Shell && mode != Mode.YesNo && mode != Mode.Password) return;
            inputFrame = Time.frameCount; value = (value ?? "").Trim();
            if (mode == Mode.Password) { Add(PromptColor, passwordPrompt); secret = value; SetBusy(); return; }
            if (mode == Mode.YesNo) {
                Add(PromptColor, "[y/n] " + value);
                bool y = string.Equals(value, "y", StringComparison.OrdinalIgnoreCase);
                if (!y && !string.Equals(value, "n", StringComparison.OrdinalIgnoreCase)) { Add(Dim, "y / n"); Read(Mode.YesNo); return; }
                yes = y; SetBusy(); return;
            }
            history.Add(Tint(PromptColor, Safe(shell.Prompt)) + " " + Tint(White, Safe(value)));
            sinceAvatar++;
            if (value.Length > 0 && (typed.Count == 0 || typed[typed.Count - 1] != value)) typed.Add(value);
            recall = typed.Count;
            shell.Record(value);
            Command(value);
        }

        IEnumerator Install(string name, string driver, string link)
        {
            Add(Dim, ":: resolving dependencies for " + name);
            yield return new WaitForSecondsRealtime(.2f);
            string[] packages = { driver, link, name };
            for (int i = 0; i < packages.Length; i++) {
                for (int n = 0; n <= 16; n++) {
                    live = Tint(White, "  (" + (i + 1) + "/3) fetching " + packages[i].PadRight(16)) +
                        Tint(Player, "[" + new string('=', n) + new string(' ', 16 - n) + "] " + (n * 100 / 16).ToString().PadLeft(3) + "%");
                    Render();
                    yield return new WaitForSecondsRealtime(hurry ? .010f : .043f);
                }
                history.Add(live); live = "";
            }
            foreach (string package in packages) {
                Add(Dim, "  unpacking " + package + " ... done");
                yield return new WaitForSecondsRealtime(hurry ? .025f : .14f);
            }
            Add(Dim, ":: configuring " + name);
        }
        IEnumerator Progress(string label)
        {
            for (int n = 0; n <= 16; n++) {
                live = Tint(White, "  " + label.PadRight(28)) + Tint(Player, "[" + new string('=', n) + new string(' ', 16 - n) + "] " + (n * 100 / 16).ToString().PadLeft(3) + "%");
                Render();
                yield return new WaitForSecondsRealtime(hurry ? .010f : .05f);
            }
            history.Add(live); live = "";
        }

        IEnumerator Speak(string speaker, string words, string color, AudioClip tone)
        {
            hurry = false;
            if (speaker != lastSpeaker || sinceAvatar > 24) {
                ShowFace(speaker, SpeakerKeys.TryGetValue(speaker, out var key) ? key : "", color);
                lastSpeaker = speaker;
            }
            Talking = speaker.StartsWith("Okb");
            for (int i = 1; i <= words.Length; i++) {
                live = Tint(color, "  " + Safe(words.Substring(0, i)).Replace("\n", "\n  ")); Render();
                if (i % 3 == 1 && !hurry && tone) voice.PlayOneShot(tone);
                if (!hurry) yield return new WaitForSecondsRealtime(letterDelay);
            }
            history.Add(live); live = ""; sinceAvatar++; Render();
            Talking = false;
            yield return new WaitForSecondsRealtime(hurry ? .02f : Mathf.Min(.28f, letterDelay * 9));
        }
        IEnumerator Say(params string[] lines)
        {
            string speaker = IslandSession.Has("star") ? "Okb*" : "Okb";
            if (DesktopMode && IslandSession.OkbPlace == 0) {
                float scale = Mathf.Clamp01(letterDelay / .033f);
                if (speaker != lastSpeaker || sinceAvatar > 24) {
                    ShowFace(speaker, SpeakerKeys.TryGetValue(speaker, out var key) ? key : "", Ok);
                    lastSpeaker = speaker;
                }
                Talking = true;
                foreach (var line in lines) {
                    history.Add(Tint(Ok, "  " + Safe(line).Replace("\n", "\n  ")));
                    sinceAvatar++;
                    ChatLog.Typing("okb", 4);
                    yield return new WaitForSecondsRealtime((.28f + line.Length * .032f) * scale);
                    ChatLog.Add("okb", false, line);
                    if (voice && okTone) voice.PlayOneShot(okTone, .55f);
                }
                ChatLog.Typing("okb", 0);
                Render();
                Talking = false;
                yield return new WaitForSecondsRealtime(.2f * scale);
                yield break;
            }
            foreach (var line in lines) yield return Speak(speaker, line, Ok, okTone);
        }
        IEnumerator Pause(float seconds) { if (!hurry) yield return new WaitForSecondsRealtime(seconds * Mathf.Clamp01(letterDelay / .033f)); }

        // Friends talk in the terminal before the desktop exists, and in InterNet once it does.
        static readonly Dictionary<string, string> ContactBySpeaker = new Dictionary<string, string> {
            { "cat", "cat" }, { "岑奶奶", "grandma" }, { "小满", "xiaoman" }, { "老周", "zhou" }, { "老树", "tree" }, { "阿岩", "aiyan" }, { "·", "dot" },
        };
        static bool ChatLive => Messenger.Instance != null && IslandSession.Internet && IslandSession.Desktop;
        IEnumerator From(string who, string color, params string[] lines)
        {
            if (ChatLive && ContactBySpeaker.TryGetValue(who, out var id)) { yield return ChatSay(id, lines); yield break; }
            foreach (var line in lines) yield return Speak(who, line, color, catTone);
        }
        IEnumerator CatSay(params string[] lines) => From("cat", CatColor, lines);
        IEnumerator ChatSay(string contact, params string[] lines)
        {
            float scale = Mathf.Clamp01(letterDelay / .033f);
            NoteMessage(contact);
            foreach (var line in lines) {
                ChatLog.Typing(contact, 9);
                yield return new WaitForSecondsRealtime((.45f + line.Length * .045f) * scale);
                ChatLog.Add(contact, false, line);
                if (voice && catTone) voice.PlayOneShot(catTone, .6f);
            }
            ChatLog.Typing(contact, 0);
            yield return new WaitForSecondsRealtime(.3f * scale);
        }
        // A photo from a friend: an image in InterNet, or two dim lines in the bare terminal.
        IEnumerator Photo(string contact, string image, string caption)
        {
            if (ChatLive) {
                NoteMessage(contact);
                ChatLog.Typing(contact, 9);
                yield return new WaitForSecondsRealtime(.6f * Mathf.Clamp01(letterDelay / .033f));
                ChatLog.Add(contact, false, caption, image);
                ChatLog.Typing(contact, 0);
                yield break;
            }
            Add(Dim, "[link] " + contact + " sent: " + image + ".png");
            Add(Dim, "  " + caption);
        }
        string noted1 = "";
        void NoteMessage(string contact)
        {
            if (noted1 == contact) return;
            noted1 = contact;
            Add(Dim, "[link] " + contact + " ▸ InterNet");
        }

        void Add(string color, string words) { history.Add(Tint(color, Safe(words))); sinceAvatar++; Render(); }
        void AddRich(string color, string escaped) { history.Add(Tint(color, escaped)); sinceAvatar++; Render(); }
        void Render()
        {
            while (history.Count > 300) history.RemoveAt(0);
            var visible = new List<string>(history.Skip(Math.Max(0, history.Count - 80)));
            if (live.Length > 0) visible.Add(live);
            if (options.Length > 0) visible.Add(options);
            float max = Mathf.Max(60, area.rect.height - row.rect.height - 16);
            do { output.text = string.Join("\n", visible); if (output.preferredHeight <= max || visible.Count <= 1) break; visible.RemoveAt(0); } while (true);
            float h = Mathf.Ceil(output.preferredHeight) + 6;
            output.rectTransform.SetSizeWithCurrentAnchors(RectTransform.Axis.Vertical, h);
            row.anchoredPosition = new Vector2(0, -h - 8);
        }

#if UNITY_STANDALONE_WIN || UNITY_EDITOR_WIN
        [DllImport("advapi32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
        static extern int RegGetValueW(IntPtr key, string subkey, string value, uint flags,
            IntPtr type, StringBuilder data, ref uint size);
#endif
        public static string UserNameForTests => LocalName();
        static string LocalName()
        {
            string name = Environment.UserName;
#if UNITY_STANDALONE_WIN || UNITY_EDITOR_WIN
            var buffer = new StringBuilder(256);
            uint bytes = (uint)buffer.Capacity * 2;
            var currentUser = new IntPtr(unchecked((int)0x80000001));
            if (RegGetValueW(currentUser, "Volatile Environment", "USERNAME", 2, IntPtr.Zero, buffer, ref bytes) == 0 && buffer.Length > 0)
                name = buffer.ToString();
#endif
            name = string.IsNullOrWhiteSpace(name) ? "你" : name.Replace("\n", " ").Replace("\r", " ").Trim();
            return name.Length > 24 ? name.Substring(0, 24) : name;
        }
    }
}
