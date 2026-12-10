using System;
using System.Collections;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.SceneManagement;
using UnityEngine.UI;

namespace TerminalOK.Examples
{
    // The desktop: module icons, draggable windows, full-screen black Terminal overlay,
    // Okb's face watching your pointer, desktop themes, and toast notifications.
    public sealed class DesktopShell : MonoBehaviour, IPointerDownHandler
    {
        public static DesktopShell Instance { get; private set; }
        public Camera view;
        public CanvasGroup desk;
        public CanvasGroup terminalScreen;
        public Image wallpaper;
        public string[] apps = { "terminal", "internet", "seeing", "harness", "wishes", "drawer" };
        public RectTransform[] icons = new RectTransform[6];
        public Image[] badges = new Image[6];
        public DesktopWindow[] windows = new DesktopWindow[6];
        public DesktopWindow previewWindow;
        public Image previewArt;
        public RectTransform[] clouds = new RectTransform[0];
        public RectTransform okb;
        public Image okbFace, eyeLeft, eyeRight, mouth, flower;
        public Sprite mouthIdle, mouthHappy, mouthOpen, okbToastFace;
        public Image cursorBlock;
        public RectTransform toast;
        public Image toastFace;
        public Text toastText;
        public GlyphSet glyphs;
        public GameObject[] cards = new GameObject[5];
        public Image[] cardGlyphs = new Image[15];
        public Image[] cardStamps = new Image[5];
        public Sprite stampCheck, stampHeart;
        public AudioSource sound;

        public string Focused { get; private set; } = "";
        public bool TerminalOpen => terminalTarget > .5f;
        public bool NeedTerminal { get; set; }

        static readonly string[][] CardText = {
            new[] { "elder", "flower", "question" }, new[] { "child", "arrows", "island" }, new[] { "bell", "arrow", "hospital" },
            new[] { "rings", "rings", "rings" }, new[] { "pot", "cross", "tear" } };
        static readonly string[] PokeLines = { "痒！", "干嘛戳我呀。", "我在看着呢。", "桌面好安静。", "嘿嘿。" };
        static readonly Color[] WallTints = { Color.white, new Color(1f, .86f, .73f, 1f), new Color(.56f, .66f, .78f, 1f) };
        static readonly Color[] CamBgs = { new Color(.37f, .50f, .45f), new Color(.54f, .44f, .39f), new Color(.20f, .27f, .33f) };

        bool[] shown;
        float terminalTarget, toastUntil, blinkAt, blinkUntil, happyUntil;
        int pokeIndex;
        Vector2 eyeL, eyeR, toastHome;
        AudioClip pop, ding, chime;
        bool leaving;
        string toastContact = "okb";

        void Awake() { Instance = this; }
        void OnDestroy() { if (Instance == this) Instance = null; WorldInput.Active = true; }

        void Start()
        {
            view.cullingMask &= ~(1 << WorldHost.Layer);
            shown = new bool[apps.Length];
            for (int i = 0; i < apps.Length; i++) { shown[i] = Available(apps[i]); icons[i].gameObject.SetActive(shown[i]); }
            eyeL = eyeLeft.rectTransform.anchoredPosition; eyeR = eyeRight.rectTransform.anchoredPosition;
            toastHome = toast.anchoredPosition;
            toast.gameObject.SetActive(false);
            toastText.font = IslandSession.DialogueFont();
            pop = Tone(660, 990, .18f); ding = Tone(1046, 1318, .3f); chime = Tone(587, 880, .22f);
            blinkAt = Time.time + 2;
            for (int i = 0; i < 5; i++) for (int k = 0; k < 3; k++) cardGlyphs[i * 3 + k].sprite = glyphs.Get(CardText[i][k]);
            ApplyTheme(false);
            if (!IslandSession.Has("desk.intro")) {
                IslandSession.Mark("desk.intro");
                SnapTerminal(true);
                StartCoroutine(Intro());
            } else {
                SnapTerminal(false);
                Focus("");
            }
        }
        static AudioClip Tone(float a, float b, float seconds)
        {
            int n = (int)(24000 * seconds);
            var d = new float[n];
            for (int i = 0; i < n; i++) { float t = i / 24000f; d[i] = .14f * Mathf.Sin(2 * Mathf.PI * (t < seconds * .4f ? a : b) * t) * Mathf.Exp(-t * 9); }
            var c = AudioClip.Create("desk", n, 1, 24000, false); c.SetData(d, 0); return c;
        }

        public static bool Available(string app)
        {
            switch (app) {
                case "terminal": return true;
                case "internet": return IslandSession.Internet;
                case "seeing": return IslandSession.Seeing;
                case "harness": return IslandSession.Has("harness");
                case "wishes": return IslandSession.Has("board");
                case "drawer": return true;
            }
            return false;
        }
        int Index(string app) => Array.IndexOf(apps, app);
        public DesktopWindow Window(string app)
        {
            if (app == "preview") return previewWindow;
            int i = Index(app);
            return i >= 0 && i < windows.Length ? windows[i] : null;
        }
        Vector2 IconPoint(string app)
        {
            int i = Index(app);
            if (i < 0 || i >= icons.Length || !icons[i]) return Vector2.zero;
            var w = Window(app);
            if (!w) return Vector2.zero;
            var parent = (RectTransform)w.transform.parent;
            return parent.InverseTransformPoint(icons[i].position);
        }

        void SnapTerminal(bool open)
        {
            terminalTarget = open ? 1 : 0;
            if (!terminalScreen) return;
            terminalScreen.alpha = terminalTarget;
            terminalScreen.blocksRaycasts = terminalScreen.interactable = open;
            if (open) { Focused = "terminal"; WorldInput.Active = false; }
        }

        // ---------- Windows and focus ----------
        public void Open(string app)
        {
            if (app == "terminal") {
                terminalTarget = 1;
                if (terminalScreen) { terminalScreen.blocksRaycasts = terminalScreen.interactable = true; }
                Focused = "terminal";
                WorldInput.Active = false;
                IslandTerminal.Instance?.RefreshLayout();
                if (sound) sound.PlayOneShot(pop, .65f);
                return;
            }
            if (TerminalOpen) Close("terminal");
            var w = Window(app);
            if (!w || (app != "preview" && !Available(app))) return;
            if (!w.IsOpen) { w.Open(IconPoint(app)); if (sound) sound.PlayOneShot(pop); }
            Focus(app);
        }
        public void Close(string app)
        {
            if (app == "terminal") {
                terminalTarget = 0;
                if (terminalScreen) { terminalScreen.blocksRaycasts = terminalScreen.interactable = false; }
                if (Focused == "terminal") Focus("");
                return;
            }
            var w = Window(app);
            if (w && w.IsOpen) w.Close(IconPoint(app));
            if (Focused == app) Focus("");
        }
        public void Toggle(string app) { if (IsOpen(app) && Focused == app) Close(app); else Open(app); }
        public bool IsOpen(string app)
        {
            if (app == "terminal") return TerminalOpen;
            var w = Window(app);
            return w && w.IsOpen;
        }
        public bool IsFocused(string app) => Focused == app && IsOpen(app);
        public void Focus(string app)
        {
            Focused = app;
            if (app == "terminal") {
                if (!TerminalOpen) Open("terminal");
                WorldInput.Active = false;
                return;
            }
            var w = Window(app);
            if (w) w.transform.SetAsLastSibling();
            WorldInput.Active = app == "seeing" && !TerminalOpen;
            if (EventSystem.current && EventSystem.current.currentSelectedGameObject && EventSystem.current.currentSelectedGameObject.GetComponent<InputField>())
                EventSystem.current.SetSelectedGameObject(null);
        }
        // Bring a window forward without taking the keyboard away. Never forces fullscreen Terminal over Desktop.
        public void Peek(string app)
        {
            if (app == "terminal") return;
            var w = Window(app);
            if (!w) return;
            if (!w.IsOpen) w.Open(IconPoint(app));
            w.transform.SetAsLastSibling();
        }
        public void Nudge(string app)
        {
            if (app == "terminal") { NeedTerminal = true; return; }
            Peek(app);
            StartCoroutine(Shake(Window(app).transform));
        }
        IEnumerator Shake(Transform t)
        {
            var home = t.localPosition;
            for (float k = 0; k < .35f; k += Time.unscaledDeltaTime) { t.localPosition = home + Vector3.right * Mathf.Sin(k * 70) * 8 * (1 - k / .35f); yield return null; }
            t.localPosition = home;
        }
        public void OnPointerDown(PointerEventData e) => Focus("");

        public void ShowPreview(Sprite art)
        {
            if (!previewWindow || !previewArt) return;
            previewArt.sprite = art;
            previewArt.preserveAspect = true;
            Open("preview");
        }

        public void CycleTheme()
        {
            int next = (IslandSession.Count("desk.theme") + 1) % WallTints.Length;
            IslandSession.SetCount("desk.theme", next);
            ApplyTheme(true);
            IslandSession.Save();
            if (!IslandSession.Has("desk.theme.noted")) {
                IslandSession.Mark("desk.theme.noted");
                ToastOkb("换了桌面的颜色，好看。");
            }
        }
        void ApplyTheme(bool playSound)
        {
            int idx = Mathf.Clamp(IslandSession.Count("desk.theme"), 0, WallTints.Length - 1);
            if (wallpaper) wallpaper.color = WallTints[idx];
            if (view) view.backgroundColor = CamBgs[idx];
            if (playSound && sound && chime) sound.PlayOneShot(chime, .7f);
        }

        public void PokeOkb()
        {
            if (IslandSession.OkbPlace != 0) return;
            Happy();
            okb.GetComponent<UIPop>()?.Play();
            if (sound && chime) sound.PlayOneShot(chime, .65f);
            ToastOkb(PokeLines[pokeIndex++ % PokeLines.Length]);
        }

        public void ToastOkb(string text)
        {
            if (IslandSession.OkbPlace != 0) return;
            Happy();
            Toast("okb", text, okbToastFace);
        }
        public void Toast(string contact, string text, Sprite face)
        {
            if (TerminalOpen) return;
            toastContact = string.IsNullOrEmpty(contact) ? "okb" : contact;
            toast.gameObject.SetActive(true);
            toastFace.sprite = face ? face : okbToastFace;
            toastText.text = text.Length > 24 ? text.Substring(0, 24) + "…" : text;
            toastUntil = Time.unscaledTime + 3.4f;
            toast.anchoredPosition = toastHome + Vector2.right * 540;
            if (sound) sound.PlayOneShot(ding, .65f);
        }
        public void OpenChat()
        {
            if (Messenger.Instance) Messenger.Instance.Select(string.IsNullOrEmpty(toastContact) ? "okb" : toastContact);
            Open("internet");
        }
        public void Happy() { happyUntil = Time.time + 2.5f; }

        // ---------- Arrival and departure ----------
        IEnumerator Intro()
        {
            // Arriving from Wish_Terminal: pure black terminal fades away cleanly to reveal the desktop.
            desk.alpha = 0;
            okb.localScale = Vector3.zero;
            foreach (var icon in icons) icon.localScale = Vector3.zero;
            yield return new WaitForSecondsRealtime(.15f);
            terminalTarget = 0;
            if (terminalScreen) terminalScreen.blocksRaycasts = terminalScreen.interactable = false;
            for (float t = 0; t < 1; t += Time.unscaledDeltaTime / .95f) {
                float e = 1 - Mathf.Pow(1 - t, 3);
                if (terminalScreen) terminalScreen.alpha = 1 - e;
                desk.alpha = Mathf.Clamp01(e * 1.15f);
                yield return null;
            }
            if (terminalScreen) terminalScreen.alpha = 0;
            desk.alpha = 1;
            for (int i = 0; i < icons.Length; i++) {
                if (!shown[i]) continue;
                yield return Grow(icons[i], .22f);
            }
            if (IslandSession.OkbPlace == 0) yield return Grow(okb, .32f);
        }
        static IEnumerator Grow(Transform t, float seconds)
        {
            for (float k = 0; k < 1; k += Time.unscaledDeltaTime / seconds) {
                float s = 1 + 2.4f * Mathf.Pow(k - 1, 3) + 1.4f * Mathf.Pow(k - 1, 2);
                t.localScale = Vector3.one * s; yield return null;
            }
            t.localScale = Vector3.one;
        }
        public void Leave(string scene) { if (!leaving) StartCoroutine(Outro(scene)); }
        IEnumerator Outro(string scene)
        {
            leaving = true;
            WorldHost.Instance?.Close();
            foreach (var w in windows) if (w) w.Close(Vector2.zero);
            if (previewWindow) previewWindow.Close(Vector2.zero);
            terminalTarget = 1;
            for (float t = 0; t < 1; t += Time.unscaledDeltaTime / .85f) {
                float e = t * t;
                if (terminalScreen) terminalScreen.alpha = Mathf.Max(terminalScreen.alpha, e);
                desk.alpha = 1 - e;
                yield return null;
            }
            IslandSession.Save();
            SceneManager.LoadScene(scene);
        }

        void Update()
        {
            float dt = Time.unscaledDeltaTime;
            // Full-screen black Terminal overlay fade.
            if (terminalScreen && !leaving && !Mathf.Approximately(terminalScreen.alpha, terminalTarget))
                terminalScreen.alpha = Mathf.MoveTowards(terminalScreen.alpha, terminalTarget, dt / .18f);

            // Esc inside full-screen Terminal returns to the desktop; Esc in Seeing releases world focus.
            if (Input.GetKeyDown(KeyCode.Escape)) {
                if (TerminalOpen && IslandTerminal.Instance && IslandTerminal.Instance.CanLeaveFullscreen) Close("terminal");
                else if (Focused == "seeing") Focus("");
            }

            // Icons appear when a module is installed and fold away when it is removed.
            for (int i = 0; i < apps.Length; i++) {
                bool now = Available(apps[i]);
                if (now == shown[i]) continue;
                shown[i] = now;
                if (now) { icons[i].gameObject.SetActive(true); StartCoroutine(Grow(icons[i], .45f)); Happy(); if (sound) sound.PlayOneShot(pop); }
                else { Close(apps[i]); StartCoroutine(Fold(icons[i])); }
            }

            int net = Index("internet");
            bool unread = false;
            foreach (var id in IslandSession.Contacts) if (ChatLog.Unread(id) > 0) unread = true;
            if (ChatLog.Unread("okb") > 0) unread = true;
            if (Messenger.Instance && IsOpen("internet") && !TerminalOpen) unread = false;
            badges[net].enabled = unread;
            if (unread) badges[net].rectTransform.localScale = Vector3.one * (1 + .15f * Mathf.Sin(Time.unscaledTime * 6));

            int termIdx = Index("terminal");
            bool pulseTerm = NeedTerminal && !TerminalOpen;
            badges[termIdx].enabled = pulseTerm;
            if (pulseTerm) badges[termIdx].rectTransform.localScale = Vector3.one * (1 + .15f * Mathf.Sin(Time.unscaledTime * 5));

            for (int i = 0; i < icons.Length; i++)
                if (icons[i].gameObject.activeSelf && icons[i].localScale.x > .99f && i != net && i != termIdx) badges[i].enabled = false;

            // Toast slides in, waits, slides out.
            if (toast.gameObject.activeSelf) {
                bool show = !TerminalOpen && Time.unscaledTime < toastUntil;
                toast.anchoredPosition = Vector2.Lerp(toast.anchoredPosition, toastHome + (show ? Vector2.zero : Vector2.right * 560), 1 - Mathf.Exp(-9 * dt));
                if (!show && toast.anchoredPosition.x > toastHome.x + 530) toast.gameObject.SetActive(false);
            }

            // Clouds drift over the wallpaper.
            for (int i = 0; i < clouds.Length; i++) {
                var p = clouds[i].anchoredPosition; p.x += dt * (8 + i * 5);
                if (p.x > 900) p.x = -900; clouds[i].anchoredPosition = p;
            }

            // Okb looks for you, blinks, talks when she talks.
            okb.gameObject.SetActive(IslandSession.OkbPlace == 0);
            flower.enabled = IslandSession.Has("wish1.done");
            Vector2 mouse = Input.mousePosition;
            bool inside = mouse.x >= 0 && mouse.y >= 0 && mouse.x <= Screen.width && mouse.y <= Screen.height;
            Vector2 center = RectTransformUtility.WorldToScreenPoint(view, okbFace.rectTransform.position);
            Vector2 aim = new Vector2(Mathf.Clamp(mouse.x, 0, Screen.width), Mathf.Clamp(mouse.y, 0, Screen.height)) - center;
            Vector2 offset = aim.sqrMagnitude > 1 ? aim.normalized * Mathf.Min(4, aim.magnitude * .02f) : Vector2.zero;
            eyeLeft.rectTransform.anchoredPosition = eyeL + offset;
            eyeRight.rectTransform.anchoredPosition = eyeR + offset;
            if (Time.time > blinkAt) { blinkUntil = Time.time + .12f; blinkAt = Time.time + UnityEngine.Random.Range(2.5f, 5f); }
            bool petted = inside && aim.magnitude < okbFace.rectTransform.rect.width * .5f;
            float lid = Time.time < blinkUntil ? .2f : petted ? .35f : 1;
            eyeLeft.rectTransform.localScale = eyeRight.rectTransform.localScale = new Vector3(1, lid, 1);
            mouth.sprite = IslandTerminal.Talking ? ((int)(Time.time * 9) % 2 == 0 ? mouthOpen : mouthIdle) : Time.time < happyUntil || petted ? mouthHappy : mouthIdle;
            cursorBlock.enabled = (Time.unscaledTime % 1.2f) < .6f;

            // Wish board.
            for (int n = 0; n < 5; n++) {
                cards[n].SetActive(IslandSession.Has("wish" + (n + 1) + ".open"));
                cardStamps[n].enabled = IslandSession.Has("wish" + (n + 1) + ".done");
                cardStamps[n].sprite = n == 4 ? stampHeart : stampCheck;
            }
        }
        static IEnumerator Fold(RectTransform t)
        {
            for (float k = 1; k > 0; k -= Time.unscaledDeltaTime / .3f) { t.localScale = Vector3.one * k; yield return null; }
            t.gameObject.SetActive(false); t.localScale = Vector3.one;
        }
    }
}
