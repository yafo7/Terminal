using System.Collections.Generic;
using TerminalOK.Game.Core;
using UnityEngine;
using UnityEngine.UI;

namespace TerminalOK.Game.Runtime
{
    // Desktop file browser executing the exact same ChangeDir/ReadFile/Install commands through CommandBus.
    public sealed class FilesApp : MonoBehaviour
    {
        public Text pathText;
        public Button upButton;
        public Button refreshButton;
        public RectTransform listContainer;
        public Text diskStatusText;

        GameContext ctx;
        string currentPath = "/";
        readonly List<GameObject> rows = new List<GameObject>();

        public void Initialize(GameContext context)
        {
            ctx = context;
            if (pathText != null) pathText.font = GameFonts.Mono;
            if (diskStatusText != null) diskStatusText.font = GameFonts.Mono;
            if (upButton != null)
            {
                upButton.onClick.RemoveAllListeners();
                upButton.onClick.AddListener(NavigateUp);
            }
            if (refreshButton != null)
            {
                refreshButton.onClick.RemoveAllListeners();
                refreshButton.onClick.AddListener(Refresh);
            }
            ctx.Bus.Executed += (_, __) => Refresh();
            ctx.LoopReset += () => { currentPath = "/"; Refresh(); };
            Refresh();
        }

        public void NavigateTo(string path)
        {
            var res = ctx.Bus.Run(new ChangeDirCommand(path));
            if (res.Success)
            {
                currentPath = ctx.Loop.CurrentDir;
                Refresh();
            }
        }

        public void NavigateUp()
        {
            if (currentPath == "/") return;
            int idx = currentPath.LastIndexOf('/');
            string parent = idx <= 0 ? "/" : currentPath.Substring(0, idx);
            NavigateTo(parent);
        }

        public void OpenEntry(VfsEntry entry)
        {
            if (entry.IsDir)
            {
                NavigateTo(entry.FullPath);
                return;
            }
            ctx.Bus.Run(new ReadFileCommand(entry.FullPath, openEditorOnDesktop: true));
        }

        public void Refresh()
        {
            if (ctx == null || listContainer == null) return;
            if (string.IsNullOrEmpty(currentPath)) currentPath = "/";
            if (pathText != null) pathText.text = currentPath;
            if (diskStatusText != null)
                diskStatusText.text = $"{ctx.DiskUsedKB / 1024f:0.#}M / {ctx.DiskCapacityKB / 1024f:0.#}M";

            for (int i = 0; i < rows.Count; i++)
                if (rows[i] != null) Destroy(rows[i]);
            rows.Clear();

            var entries = ctx.Vfs.ListDir(currentPath, out _);
            if (entries == null) return;

            for (int i = 0; i < entries.Count; i++)
            {
                var entry = entries[i];
                var rowGo = new GameObject("Row_" + entry.Name, typeof(RectTransform), typeof(Image), typeof(Button), typeof(LayoutElement));
                rowGo.transform.SetParent(listContainer, false);
                var le = rowGo.GetComponent<LayoutElement>();
                le.preferredHeight = 32f;
                var img = rowGo.GetComponent<Image>();
                img.color = i % 2 == 0 ? new Color(0.96f, 0.95f, 0.91f, 1f) : new Color(0.91f, 0.90f, 0.85f, 1f);

                var labelGo = new GameObject("Label", typeof(RectTransform), typeof(Text));
                labelGo.transform.SetParent(rowGo.transform, false);
                var lr = (RectTransform)labelGo.transform;
                lr.anchorMin = Vector2.zero; lr.anchorMax = Vector2.one;
                lr.offsetMin = new Vector2(12f, 2f); lr.offsetMax = new Vector2(-12f, -2f);
                var txt = labelGo.GetComponent<Text>();
                txt.font = GameFonts.Mono;
                txt.fontSize = 15;
                txt.alignment = TextAnchor.MiddleLeft;
                txt.color = entry.IsDir ? new Color(0.16f, 0.42f, 0.72f, 1f) : new Color(0.16f, 0.18f, 0.17f, 1f);
                string tag = entry.IsDir ? "[DIR] " : (entry.Kind == FileKind.ReadOnly ? "[RO]  " : "[RW]  ");
                txt.text = tag + entry.Name;

                var captured = entry;
                rowGo.GetComponent<Button>().onClick.AddListener(() => OpenEntry(captured));
                rows.Add(rowGo);
            }
        }
    }
}
