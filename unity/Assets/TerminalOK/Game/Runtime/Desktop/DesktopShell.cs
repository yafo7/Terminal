using System.Collections.Generic;
using TerminalOK.Game.Core;
using UnityEngine;
using UnityEngine.UI;

namespace TerminalOK.Game.Runtime
{
    // Sage-green OS Desktop shell: dynamic module icons, draggable windows, taskbar with Day/Hour clock.
    public sealed class DesktopShell : MonoBehaviour
    {
        public GameObject rootObject;
        public RectTransform taskbarRoot;
        public Text taskbarClockText;
        public Button taskbarClockButton;
        public Text inventoryStripText;
        public List<DesktopIcon> icons = new List<DesktopIcon>();
        public List<GameWindow> windows = new List<GameWindow>();

        GameContext ctx;
        ModuleManager moduleManager;
        LoopManager loopManager;
        GameWindow focusedWindow;

        public IReadOnlyList<DesktopIcon> Icons => icons;
        public IReadOnlyList<GameWindow> Windows => windows;
        public bool IsVisible => rootObject != null ? rootObject.activeSelf : gameObject.activeSelf;
        public bool HasAnyOpenWindow => windows.Exists(w => w != null && w.IsOpen);

        public void Initialize(GameContext context, ModuleManager modules, LoopManager loop)
        {
            ctx = context;
            moduleManager = modules;
            loopManager = loop;

            if (taskbarClockText != null) taskbarClockText.font = GameFonts.Mono;
            if (inventoryStripText != null) inventoryStripText.font = GameFonts.UI;
            if (taskbarClockButton != null)
            {
                taskbarClockButton.onClick.RemoveAllListeners();
                taskbarClockButton.onClick.AddListener(() => ctx.Bus.Run(new ShowTimeCommand(true)));
            }

            foreach (var icon in icons)
            {
                if (icon == null) continue;
                icon.Clicked += HandleIconClicked;
            }
            foreach (var win in windows)
            {
                if (win == null) continue;
                win.Focused += w => focusedWindow = w;
            }

            if (moduleManager != null) moduleManager.ModuleStateChanged += HandleModuleChanged;
            ctx.TimeChanged += (_, __) => RefreshClock();
            ctx.TagAdded += _ => BounceNoteIcon();
            ctx.ItemAdded += _ => RefreshInventoryStrip();
            ctx.CarryChanged += _ => RefreshInventoryStrip();
            ctx.LoopReset += RefreshAll;

            SetVisible(false);
            RefreshAll();
        }

        public void SetVisible(bool visible)
        {
            if (rootObject != null) rootObject.SetActive(visible);
            else gameObject.SetActive(visible);
            if (visible) RefreshAll();
        }

        public void RefreshAll()
        {
            if (ctx == null) return;
            foreach (var icon in icons)
            {
                if (icon == null) continue;
                bool show = icon.alwaysVisible || string.IsNullOrEmpty(icon.moduleId) || ctx.Loop.Modules.IsInstalled(icon.moduleId);
                icon.gameObject.SetActive(show);
            }
            foreach (var win in windows)
            {
                if (win == null) continue;
                if (win.id == "internet" && !ctx.Loop.Modules.IsInstalled("internet")) win.Snap(false);
                if (win.id == "note" && !ctx.Loop.Modules.IsInstalled("note")) win.Snap(false);
            }
            RefreshClock();
            RefreshInventoryStrip();
        }

        public void RefreshClock()
        {
            if (taskbarClockText == null || ctx == null) return;
            taskbarClockText.text = $"D{ctx.Loop.Day}  {ctx.Loop.Hour:00}:00";
        }

        public void RefreshInventoryStrip()
        {
            if (inventoryStripText == null || ctx == null) return;
            var owned = ctx.GetAllOwnedItems();
            if (owned.Count == 0)
            {
                inventoryStripText.text = "";
                return;
            }
            var parts = new List<string>();
            for (int i = 0; i < owned.Count; i++)
            {
                string mark = ctx.Persistent.Note.IsCarried(owned[i].id) ? "★" : "◇";
                parts.Add($"{mark} {owned[i].displayName}");
            }
            inventoryStripText.text = string.Join("   ", parts);
        }

        void HandleModuleChanged(ModuleDef mod, bool installed)
        {
            if (mod == null) return;
            var icon = icons.Find(i => i != null && string.Equals(i.moduleId, mod.id, System.StringComparison.OrdinalIgnoreCase));
            if (icon == null) return;
            if (installed)
            {
                icon.PlayDropIn();
            }
            else
            {
                var win = FindWindow(icon.windowId);
                if (win != null && win.IsOpen) win.CloseToOrigin();
                var ct = icon.GetComponent<CollapseTarget>();
                if (ct != null && IsVisible) ct.PlayCollapse(0.45f);
                else icon.gameObject.SetActive(false);
            }
        }

        void HandleIconClicked(DesktopIcon icon)
        {
            if (icon == null) return;
            icon.SetBadge(false);
            if (icon.windowId == "terminal")
            {
                ctx.Bus.Run(new SwitchShellCommand(false));
                return;
            }
            OpenWindow(icon.windowId);
        }

        void BounceNoteIcon()
        {
            var icon = icons.Find(i => i != null && i.windowId == "note");
            if (icon != null && icon.gameObject.activeSelf) icon.PlayBadgePop();
        }

        public GameWindow FindWindow(string windowId) =>
            windows.Find(w => w != null && string.Equals(w.id, windowId, System.StringComparison.OrdinalIgnoreCase));

        public void OpenWindow(string windowId)
        {
            var win = FindWindow(windowId);
            if (win == null) return;
            var icon = icons.Find(i => i != null && string.Equals(i.windowId, windowId, System.StringComparison.OrdinalIgnoreCase));
            win.OpenFrom(icon != null ? icon.AnchoredPosition : new Vector2(-420f, 220f));
        }

        public void CloseWindow(string windowId)
        {
            var win = FindWindow(windowId);
            if (win != null && win.IsOpen) win.CloseToOrigin();
        }

        public void CloseFocusedWindow()
        {
            if (focusedWindow != null && focusedWindow.IsOpen)
            {
                focusedWindow.CloseToOrigin();
                return;
            }
            for (int i = windows.Count - 1; i >= 0; i--)
            {
                if (windows[i] != null && windows[i].IsOpen)
                {
                    windows[i].CloseToOrigin();
                    return;
                }
            }
        }
    }
}
