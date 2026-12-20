using TerminalOK.Game.Core;
using UnityEngine;
using UnityEngine.UI;

namespace TerminalOK.Game.Runtime
{
    // Desktop text editor for viewing and modifying WorldFiles via WriteFileCommand (100% equivalent to Terminal).
    public sealed class TextEditorApp : MonoBehaviour
    {
        public Text filePathText;
        public InputField contentField;
        public Button saveButton;
        public Text statusText;

        GameContext ctx;
        string currentPath;
        FileKind currentKind;

        public string CurrentPath => currentPath;

        public void Initialize(GameContext context)
        {
            ctx = context;
            var mono = GameFonts.Mono;
            if (filePathText != null) filePathText.font = mono;
            if (statusText != null) statusText.font = mono;
            if (contentField != null && contentField.textComponent != null)
            {
                contentField.textComponent.font = mono;
                contentField.textComponent.supportRichText = false;
            }
            if (saveButton != null)
            {
                saveButton.onClick.RemoveAllListeners();
                saveButton.onClick.AddListener(() => SaveCurrent());
            }
        }

        public void LoadFile(string path)
        {
            if (ctx == null || string.IsNullOrEmpty(path)) return;
            var res = ctx.Vfs.ReadFile(path, ctx, out var content, out var kind);
            if (!res.Success)
            {
                if (statusText != null) statusText.text = res.Output;
                return;
            }
            currentPath = ctx.Vfs.ResolvePath(path);
            currentKind = kind;
            if (filePathText != null) filePathText.text = currentPath;
            if (contentField != null)
            {
                contentField.text = content ?? "";
                contentField.interactable = kind != FileKind.ReadOnly;
            }
            if (saveButton != null) saveButton.interactable = kind != FileKind.ReadOnly;
            if (statusText != null) statusText.text = kind == FileKind.ReadOnly ? "read-only" : "";
        }

        public CommandResult SaveCurrent()
        {
            if (ctx == null || string.IsNullOrEmpty(currentPath)) return CommandResult.Fail("no file");
            string text = contentField != null ? contentField.text : "";
            return SaveContent(text);
        }

        public CommandResult SaveContent(string text)
        {
            if (ctx == null || string.IsNullOrEmpty(currentPath)) return CommandResult.Fail("no file");
            if (contentField != null) contentField.text = text;
            var res = ctx.Bus.Run(new WriteFileCommand(currentPath, text));
            if (statusText != null) statusText.text = res.Output;
            return res;
        }
    }
}
