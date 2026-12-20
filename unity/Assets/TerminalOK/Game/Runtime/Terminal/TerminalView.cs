using System;
using System.Collections;
using System.Collections.Generic;
using System.Text;
using TerminalOK.Game.Core;
using UnityEngine;
using UnityEngine.UI;

namespace TerminalOK.Game.Runtime
{
    // Full-screen Linux-style Terminal: pure black #000000, bright green #00FF00 prompt & block cursor,
    // 3-Enter silent opening -> fyy block-art face once -> full equivalent CommandBus shell + inline edit mode.
    public sealed class TerminalView : MonoBehaviour
    {
        public GameObject rootObject;
        public Text outputText;
        public Text promptText;
        public InputField commandInput;
        public Image blockCursor;
        public RectTransform inputRow;
        public ScrollRect scrollRect;
        public AudioSource audioSource;
        public float letterDelay = 0.022f;

        enum Mode { Opening, Printing, Shell, ConfirmWrite, InlineEdit, Ending }

        Mode mode = Mode.Opening;
        GameContext ctx;
        LoopManager loopManager;
        MetaBridge metaBridge;
        readonly TerminalParser parser = new TerminalParser();

        readonly List<string> logLines = new List<string>();
        readonly List<string> commandHistory = new List<string>();
        readonly Queue<(string text, bool showFace)> fyyQueue = new Queue<(string, bool)>();

        int openingEnters;
        int historyCursor = -1;
        bool hurryPrint;
        bool fyyFaceShownInTurn;
        float cursorTimer;
        float idleTimer;
        float glitchTimer;

        string editingPath;
        readonly List<string> editingLines = new List<string>();
        AudioClip keyClip, fyyClip;

        public bool IsVisible => rootObject != null ? rootObject.activeSelf : gameObject.activeSelf;
        public bool IsOpening => mode == Mode.Opening;
        public bool IsPrinting => mode == Mode.Printing;
        public bool IsInShell => mode == Mode.Shell;
        public bool IsConfirmingWrite => mode == Mode.ConfirmWrite;
        public string OutputSnapshot => outputText != null ? outputText.text : "";

        void Awake()
        {
            keyClip = GameFonts.MakeTone("KeyTick", 920f, 780f, 0.025f, 0.03f);
            fyyClip = GameFonts.MakeTone("FyyBlip", 660f, 720f, 0.055f, 0.06f);
        }

        public void Initialize(GameContext context, LoopManager loop, MetaBridge meta)
        {
            ctx = context;
            loopManager = loop;
            metaBridge = meta;

            var mono = GameFonts.Mono;
            if (outputText != null) { outputText.font = mono; outputText.supportRichText = true; }
            if (promptText != null) { promptText.font = mono; promptText.supportRichText = true; }
            if (commandInput != null)
            {
                if (commandInput.textComponent != null)
                {
                    commandInput.textComponent.font = mono;
                    commandInput.textComponent.supportRichText = false;
                }
                commandInput.onEndEdit.RemoveAllListeners();
                commandInput.onEndEdit.AddListener(OnInputEndEdit);
            }
        }

        public void SetVisible(bool visible)
        {
            if (rootObject != null) rootObject.SetActive(visible);
            else gameObject.SetActive(visible);
            if (visible && (mode == Mode.Shell || mode == Mode.ConfirmWrite || mode == Mode.InlineEdit))
                FocusInput();
        }

        public void BeginOpening()
        {
            StopAllCoroutines();
            logLines.Clear();
            fyyQueue.Clear();
            openingEnters = 0;
            fyyFaceShownInTurn = false;
            mode = Mode.Opening;
            if (inputRow != null) inputRow.gameObject.SetActive(false);
            if (blockCursor != null) blockCursor.gameObject.SetActive(true);
            RenderLog();
        }

        public void PressOpeningEnter()
        {
            if (mode != Mode.Opening) return;
            openingEnters++;
            idleTimer = 0f;
            if (audioSource != null && keyClip != null) audioSource.PlayOneShot(keyClip);
            logLines.Add("");
            RenderLog();
            if (openingEnters >= 3)
            {
                StartCoroutine(RunOpeningSequence());
            }
        }

        IEnumerator RunOpeningSequence()
        {
            mode = Mode.Printing;
            if (blockCursor != null) blockCursor.gameObject.SetActive(false);

            bool fast = !string.IsNullOrEmpty(Environment.GetEnvironmentVariable("TERMINALOK_TEST"));
            float delay = fast ? 0.001f : letterDelay;

            string face = ctx?.Database?.fyyCharacter != null ? ctx.Database.fyyCharacter.textArtFace : "  ▄▀▀▄  \n █▪  ▪█ \n  ▀▄▄▀  ";
            var openingLines = ctx?.Database?.fyyOpeningLines;
            if (openingLines == null || openingLines.Count == 0)
            {
                openingLines = new List<string>
                {
                    "(#`O′)喂，有人在吗？",
                    "……能听见吗？"
                };
            }

            // Show block-art face alongside first line (shown only once per speaking block)
            var faceRows = (face ?? "").Replace("\r", "").Split('\n');
            for (int i = 0; i < faceRows.Length; i++)
            {
                string rowText = $"<color=#9EDCCB>{EscapeRich(faceRows[i])}</color>";
                if (i == Mathf.Min(1, faceRows.Length - 1))
                {
                    string firstLine = FormatLine(openingLines[0]);
                    yield return TypeLineRoutine(rowText + "  " + $"<color=#E8E5D9>{EscapeRich(firstLine)}</color>", delay);
                }
                else
                {
                    logLines.Add(rowText);
                    RenderLog();
                }
            }

            for (int i = 1; i < openingLines.Count; i++)
            {
                string formatted = FormatLine(openingLines[i]);
                yield return TypeLineRoutine("  " + $"<color=#E8E5D9>{EscapeRich(formatted)}</color>", delay);
            }

            fyyFaceShownInTurn = true;
            loopManager?.CompleteOpening();
            EnterShellMode(false);
        }

        public void EnterShellMode(bool showFastBoot)
        {
            if (mode == Mode.Ending) return;
            if (showFastBoot)
            {
                logLines.Clear();
                var boot = ctx?.Database?.fyyResetBootLines;
                if (boot != null && boot.Count > 0)
                {
                    for (int i = 0; i < boot.Count; i++)
                        logLines.Add($"<color=#899792>{EscapeRich(FormatLine(boot[i]))}</color>");
                }
                else
                {
                    logLines.Add($"<color=#899792>workspace flush complete · cycle {ctx?.Loop.LoopIndex ?? 1} · Day 1 08:00</color>");
                }
            }
            mode = Mode.Shell;
            if (blockCursor != null) blockCursor.gameObject.SetActive(false);
            if (inputRow != null) inputRow.gameObject.SetActive(true);
            RefreshPrompt();
            RenderLog();
            FocusInput();
            DrainFyyQueue();
        }

        public void EnqueueFyyLine(string text, bool showFace)
        {
            if (string.IsNullOrEmpty(text)) return;
            fyyQueue.Enqueue((text, showFace));
            if (IsVisible && mode == Mode.Shell) DrainFyyQueue();
            else
            {
                // Keep log synchronized even when currently on Desktop
                FlushQueuedLinesInstant();
            }
        }

        void FlushQueuedLinesInstant()
        {
            while (fyyQueue.Count > 0)
            {
                var item = fyyQueue.Dequeue();
                if (item.showFace && ctx?.Database?.fyyCharacter != null)
                {
                    foreach (var r in (ctx.Database.fyyCharacter.textArtFace ?? "").Replace("\r", "").Split('\n'))
                        logLines.Add($"<color=#9EDCCB>{EscapeRich(r)}</color>");
                }
                logLines.Add("  " + $"<color=#E8E5D9>{EscapeRich(FormatLine(item.text))}</color>");
            }
            RenderLog();
        }

        void DrainFyyQueue()
        {
            if (fyyQueue.Count == 0 || mode != Mode.Shell) return;
            StartCoroutine(DrainFyyRoutine());
        }

        IEnumerator DrainFyyRoutine()
        {
            mode = Mode.Printing;
            if (inputRow != null) inputRow.gameObject.SetActive(false);
            bool fast = !string.IsNullOrEmpty(Environment.GetEnvironmentVariable("TERMINALOK_TEST"));
            float delay = fast ? 0.001f : letterDelay;

            while (fyyQueue.Count > 0)
            {
                var item = fyyQueue.Dequeue();
                if (item.showFace && !fyyFaceShownInTurn && ctx?.Database?.fyyCharacter != null)
                {
                    foreach (var r in (ctx.Database.fyyCharacter.textArtFace ?? "").Replace("\r", "").Split('\n'))
                        logLines.Add($"<color=#9EDCCB>{EscapeRich(r)}</color>");
                    RenderLog();
                    fyyFaceShownInTurn = true;
                }
                yield return TypeLineRoutine("  " + $"<color=#E8E5D9>{EscapeRich(FormatLine(item.text))}</color>", delay);
            }

            mode = Mode.Shell;
            if (inputRow != null) inputRow.gameObject.SetActive(true);
            RefreshPrompt();
            FocusInput();
        }

        public void AppendSystemLine(string line)
        {
            if (line == null) return;
            logLines.Add($"<color=#F1F1F1>{line}</color>");
            RenderLog();
        }

        public void ClearHistory()
        {
            logLines.Clear();
            RenderLog();
        }

        public void PromptMetaWriteConfirm(string fullPath, string reason)
        {
            mode = Mode.ConfirmWrite;
            if (!string.IsNullOrEmpty(reason))
                logLines.Add($"  <color=#E8E5D9>{EscapeRich(reason)}</color>");
            logLines.Add($"<color=#EBCB80>write file to: {EscapeRich(fullPath)}</color>");
            if (inputRow != null) inputRow.gameObject.SetActive(true);
            if (promptText != null) promptText.text = "<color=#00FF00>[y/n] </color>";
            RenderLog();
            FocusInput();
        }

        public void PlayEnding()
        {
            StopAllCoroutines();
            mode = Mode.Ending;
            if (inputRow != null) inputRow.gameObject.SetActive(false);
            if (blockCursor != null) blockCursor.gameObject.SetActive(true);
            logLines.Clear();
            if (ctx?.Database?.loopConfig != null)
            {
                logLines.Add($"<color=#00FF00>=== {EscapeRich(ctx.Database.loopConfig.endingTitle)} ===</color>");
                logLines.Add("");
                foreach (var line in ctx.Database.loopConfig.endingLines)
                    logLines.Add("  " + $"<color=#E8E5D9>{EscapeRich(FormatLine(line))}</color>");
            }
            RenderLog();
        }

        public CommandResult SubmitCommand(string raw)
        {
            string line = raw ?? "";
            idleTimer = 0f;
            fyyFaceShownInTurn = false;

            if (mode == Mode.ConfirmWrite)
            {
                logLines.Add($"<color=#00FF00>[y/n]</color> {EscapeRich(line)}");
                string ans = line.Trim().ToLowerInvariant();
                if (ans == "y" || ans == "yes")
                {
                    if (metaBridge != null && metaBridge.ConfirmPendingWrite(true, out var written))
                        logLines.Add($"<color=#33D17A>written: {EscapeRich(written)}</color>");
                    else
                        logLines.Add("<color=#F66151>write failed</color>");
                    EnterShellMode(false);
                    return CommandResult.Ok();
                }
                if (ans == "n" || ans == "no")
                {
                    metaBridge?.ConfirmPendingWrite(false, out _);
                    logLines.Add("<color=#899792>cancelled</color>");
                    EnterShellMode(false);
                    return CommandResult.Ok();
                }
                logLines.Add("<color=#899792>y / n</color>");
                RenderLog();
                return CommandResult.Fail("y / n");
            }

            if (mode == Mode.InlineEdit)
            {
                if (line.Trim() == ".save")
                {
                    string body = string.Join("\n", editingLines);
                    var wr = ctx.Bus.Run(new WriteFileCommand(editingPath, body));
                    logLines.Add(wr.Success ? $"<color=#33D17A>{EscapeRich(wr.Output)}</color>" : $"<color=#F66151>{EscapeRich(wr.Output)}</color>");
                    editingPath = null;
                    editingLines.Clear();
                    EnterShellMode(false);
                    return wr;
                }
                if (line.Trim() == ".abort")
                {
                    logLines.Add("<color=#899792>aborted</color>");
                    editingPath = null;
                    editingLines.Clear();
                    EnterShellMode(false);
                    return CommandResult.Ok();
                }
                editingLines.Add(line);
                logLines.Add($"<color=#899792>{editingLines.Count,2}|</color> {EscapeRich(line)}");
                RenderLog();
                FocusInput();
                return CommandResult.Ok();
            }

            string promptPlain = BuildPlainPrompt();
            logLines.Add($"<color=#00FF00>{EscapeRich(promptPlain)}</color>{EscapeRich(line)}");

            if (string.IsNullOrWhiteSpace(line))
            {
                RefreshPrompt();
                RenderLog();
                FocusInput();
                return CommandResult.Ok();
            }

            commandHistory.Add(line);
            historyCursor = commandHistory.Count;

            // Special handling for interactive `edit <file>`
            var tokens = TerminalParser.Tokenize(line);
            if (tokens.Count >= 2 && string.Equals(tokens[0], "edit", StringComparison.OrdinalIgnoreCase))
            {
                string target = ctx.Vfs.ResolvePath(tokens[1]);
                var readRes = ctx.Vfs.ReadFile(target, ctx, out var existing, out var kind);
                if (readRes.Success && kind == FileKind.ReadOnly)
                {
                    logLines.Add($"<color=#F66151>{EscapeRich(target)}: Permission denied</color>");
                    RenderLog();
                    FocusInput();
                    return CommandResult.Fail("Permission denied");
                }
                editingPath = target;
                editingLines.Clear();
                mode = Mode.InlineEdit;
                logLines.Add($"<color=#899792>-- editing {EscapeRich(target)} (.save / .abort) --</color>");
                if (readRes.Success && !string.IsNullOrEmpty(existing))
                    logLines.Add($"<color=#899792>{EscapeRich(existing)}</color>");
                if (promptText != null) promptText.text = "<color=#00FF00>> </color>";
                RenderLog();
                FocusInput();
                return CommandResult.Ok();
            }

            if (!parser.TryParse(line, out var cmd, out var parseError))
            {
                if (!string.IsNullOrEmpty(parseError))
                    logLines.Add($"<color=#F66151>{EscapeRich(parseError)}</color>");
                RefreshPrompt();
                RenderLog();
                FocusInput();
                return CommandResult.Fail(parseError ?? "");
            }

            var result = ctx.Bus.Run(cmd);
            if (!string.IsNullOrEmpty(result.Output))
            {
                if (result.Success) logLines.Add(result.Output);
                else logLines.Add($"<color=#F66151>{EscapeRich(result.Output)}</color>");
            }

            if (mode == Mode.Shell)
            {
                RefreshPrompt();
                RenderLog();
                if (IsVisible) FocusInput();
            }
            return result;
        }

        void OnInputEndEdit(string text)
        {
            if (!IsVisible) return;
            if (Input.GetKeyDown(KeyCode.Return) || Input.GetKeyDown(KeyCode.KeypadEnter))
            {
                if (commandInput != null) commandInput.text = "";
                SubmitCommand(text);
            }
        }

        void Update()
        {
            if (!IsVisible) return;

            bool enter = Input.GetKeyDown(KeyCode.Return) || Input.GetKeyDown(KeyCode.KeypadEnter);

            if (mode == Mode.Opening || mode == Mode.Ending)
            {
                idleTimer += Time.unscaledDeltaTime;
                cursorTimer += Time.unscaledDeltaTime;
                if (blockCursor != null)
                {
                    bool solid = idleTimer >= 10f;
                    blockCursor.enabled = solid || ((int)(cursorTimer / 0.6f) % 2 == 0);
                }
                if (mode == Mode.Opening && enter) PressOpeningEnter();
                return;
            }

            if (mode == Mode.Printing)
            {
                if (enter) hurryPrint = true;
                return;
            }

            // Ctrl+C interrupt
            if ((Input.GetKey(KeyCode.LeftControl) || Input.GetKey(KeyCode.RightControl)) && Input.GetKeyDown(KeyCode.C))
            {
                if (mode == Mode.InlineEdit || mode == Mode.ConfirmWrite)
                {
                    if (mode == Mode.ConfirmWrite) metaBridge?.ConfirmPendingWrite(false, out _);
                    editingPath = null;
                    editingLines.Clear();
                    logLines.Add("^C");
                    EnterShellMode(false);
                }
                else if (commandInput != null)
                {
                    logLines.Add($"<color=#00FF00>{EscapeRich(BuildPlainPrompt())}</color>{EscapeRich(commandInput.text)}^C");
                    commandInput.text = "";
                    RenderLog();
                }
                return;
            }

            // Tab autocomplete
            if (mode == Mode.Shell && Input.GetKeyDown(KeyCode.Tab) && commandInput != null)
            {
                var matches = parser.Complete(commandInput.text, ctx);
                if (matches.Count == 1)
                {
                    commandInput.text = matches[0];
                    commandInput.caretPosition = commandInput.text.Length;
                }
                else if (matches.Count > 1)
                {
                    logLines.Add(string.Join("  ", matches));
                    RenderLog();
                }
            }

            // Up/Down command history
            if (mode == Mode.Shell && commandHistory.Count > 0 && commandInput != null)
            {
                if (Input.GetKeyDown(KeyCode.UpArrow))
                {
                    historyCursor = Mathf.Max(0, historyCursor - 1);
                    commandInput.text = commandHistory[historyCursor];
                    commandInput.caretPosition = commandInput.text.Length;
                }
                else if (Input.GetKeyDown(KeyCode.DownArrow))
                {
                    historyCursor = Mathf.Min(commandHistory.Count, historyCursor + 1);
                    commandInput.text = historyCursor < commandHistory.Count ? commandHistory[historyCursor] : "";
                    commandInput.caretPosition = commandInput.text.Length;
                }
            }

            // Day 6-7 subtle collapse omen glitch in terminal
            if (loopManager != null && loopManager.OmenIntensity > 0.05f && outputText != null)
            {
                glitchTimer += Time.unscaledDeltaTime;
                if (glitchTimer > Mathf.Lerp(1.6f, 0.25f, loopManager.OmenIntensity))
                {
                    glitchTimer = 0f;
                    outputText.rectTransform.anchoredPosition = new Vector2(
                        UnityEngine.Random.Range(-2f, 2f) * loopManager.OmenIntensity, 0f);
                }
            }
        }

        IEnumerator TypeLineRoutine(string fullLine, float delay)
        {
            hurryPrint = false;
            int lineIdx = logLines.Count;
            logLines.Add("");

            // Respect rich text tags while typing visible chars
            var visible = new StringBuilder();
            int i = 0;
            while (i < fullLine.Length)
            {
                if (fullLine[i] == '<')
                {
                    int close = fullLine.IndexOf('>', i);
                    if (close > i)
                    {
                        visible.Append(fullLine, i, close - i + 1);
                        i = close + 1;
                        continue;
                    }
                }
                visible.Append(fullLine[i]);
                i++;

                if (!hurryPrint)
                {
                    logLines[lineIdx] = visible.ToString();
                    RenderLog();
                    if (audioSource != null && fyyClip != null && i % 4 == 0)
                        audioSource.PlayOneShot(fyyClip, 0.35f);
                    float elapsed = 0f;
                    while (elapsed < delay && !hurryPrint)
                    {
                        elapsed += Time.unscaledDeltaTime;
                        yield return null;
                    }
                }
            }

            logLines[lineIdx] = fullLine;
            RenderLog();
        }

        string BuildPlainPrompt()
        {
            string user = ctx != null ? ctx.EffectiveUserName : "you";
            string cwd = ctx != null ? ctx.Loop.CurrentDir : "~";
            string home = ctx != null ? ctx.HomeDir : "/home/you";
            if (string.Equals(cwd, home, StringComparison.OrdinalIgnoreCase)) cwd = "~";
            else if (cwd.StartsWith(home + "/", StringComparison.OrdinalIgnoreCase)) cwd = "~" + cwd.Substring(home.Length);
            return $"[{user}@terminal-ok {cwd}]$ ";
        }

        void RefreshPrompt()
        {
            if (promptText != null)
                promptText.text = $"<color=#00FF00>{EscapeRich(BuildPlainPrompt())}</color>";
        }

        void RenderLog()
        {
            if (outputText == null) return;
            while (logLines.Count > 140) logLines.RemoveAt(0);
            outputText.text = string.Join("\n", logLines);
            if (scrollRect != null)
            {
                Canvas.ForceUpdateCanvases();
                scrollRect.verticalNormalizedPosition = 0f;
            }
        }

        void FocusInput()
        {
            if (commandInput == null || !IsVisible) return;
            commandInput.ActivateInputField();
            commandInput.Select();
        }

        string FormatLine(string raw)
        {
            if (string.IsNullOrEmpty(raw)) return "";
            return raw.Replace("{user}", ctx != null ? ctx.EffectiveUserName : "you");
        }

        static string EscapeRich(string s)
        {
            if (string.IsNullOrEmpty(s)) return "";
            return s.Replace("<", "\u2039").Replace(">", "\u203A");
        }
    }
}
