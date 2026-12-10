using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UI;

namespace TerminalOK.Examples
{
    [AddComponentMenu("Terminal OK/Examples/Terminal Preview")]
    public sealed class ExampleTerminal : MonoBehaviour
    {
        [Header("Editable scene references")]
        public Text output;
        public Text prompt;
        public InputField input;
        public RectTransform inputRow;
        public RectTransform textArea;
        public ExampleSceneLink desktop;
        [Tooltip("只在编辑状态显示的光标占位；Play 后交给 InputField 绘制。")]
        public GameObject editorCursor;
        [Tooltip("输入行与输出文字之间的距离（参考分辨率像素）。")]
        public float lineGap = 12;
        private readonly List<string> lines = new List<string>();
        public string question = "Open desktop?";
        public string accept = "Open desktop";
        public string cancel = "Stay in terminal";
        bool choosing;
        int answer, openedFrame;

        private void Start()
        {
            if (editorCursor != null) editorCursor.SetActive(false);
            lines.AddRange(output.text.Split('\n'));
            lines.Add("help   ask   startx");
            input.onEndEdit.AddListener(OnEndEdit);
            LayoutLines();
            input.ActivateInputField();
        }

        private void OnDestroy()
        {
            if (input != null) input.onEndEdit.RemoveListener(OnEndEdit);
        }

        private void OnEndEdit(string command)
        {
            if (Input.GetKeyDown(KeyCode.Return) || Input.GetKeyDown(KeyCode.KeypadEnter))
                Submit(command);
        }

        // This preview only dispatches known game commands; it never invokes a host shell.
        public void Submit(string command)
        {
            if (choosing) return;
            command = (command ?? "").Trim();
            lines.Add(prompt.text + " " + command);
            switch (command.ToLowerInvariant())
            {
                case "": break;
                case "helloworld": lines.Add("hello"); break;
                case "clear": lines.Clear(); break;
                case "help": lines.Add("helloworld  clear  ask  startx"); break;
                case "ask":
                    choosing = true; answer = 0; openedFrame = Time.frameCount;
                    lines.Add(question);
                    input.text = ""; inputRow.gameObject.SetActive(false);
                    ShowAnswers();
                    return;
                case "startx": desktop.Open(); return;
                default: lines.Add(command + ": command not found"); break;
            }
            input.text = "";
            LayoutLines();
            input.ActivateInputField();
        }

        private void LayoutLines()
        {
            float available = Mathf.Max(32, textArea.rect.height - inputRow.rect.height - lineGap);
            output.text = string.Join("\n", lines);
            while (lines.Count > (choosing ? 3 : 1) && output.preferredHeight > available)
            {
                lines.RemoveAt(0);
                output.text = string.Join("\n", lines);
            }
            float height = output.text.Length == 0 ? 0 : Mathf.Ceil(output.preferredHeight) + 4;
            output.rectTransform.SetSizeWithCurrentAnchors(RectTransform.Axis.Vertical, height);
            inputRow.anchoredPosition = new Vector2(0, -(height + (height > 0 ? lineGap : 0)));
        }

        private void Update()
        {
            if (choosing)
            {
                if (openedFrame == Time.frameCount) return;
                if (Input.GetKeyDown(KeyCode.UpArrow)) Choose(-1);
                if (Input.GetKeyDown(KeyCode.DownArrow)) Choose(1);
                if (Input.GetKeyDown(KeyCode.Return) || Input.GetKeyDown(KeyCode.KeypadEnter)) Confirm();
                return;
            }
            if (input.isFocused) LayoutLines();
        }

        void ShowAnswers()
        {
            lines.Add((answer == 0 ? "> " : "  ") + accept);
            lines.Add((answer == 1 ? "> " : "  ") + cancel);
            LayoutLines();
            lines.RemoveRange(lines.Count - 2, 2);
        }
        public void Choose(int direction)
        {
            if (!choosing) return;
            answer = Mathf.Clamp(answer + direction, 0, 1);
            ShowAnswers();
        }
        public void Confirm()
        {
            if (!choosing) return;
            choosing = false;
            if (answer == 0) { desktop.Open(); return; }
            lines.Add("> " + cancel);
            inputRow.gameObject.SetActive(true);
            LayoutLines(); input.ActivateInputField();
        }
    }
}
