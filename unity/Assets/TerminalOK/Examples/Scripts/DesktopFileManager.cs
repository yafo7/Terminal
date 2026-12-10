using UnityEngine;

namespace TerminalOK.Examples
{
    // Keeps inactive desktop file icons updated when a wish finishes (so keepsake files pop onto the desktop!).
    public sealed class DesktopFileManager : MonoBehaviour
    {
        public DesktopFile[] files = new DesktopFile[0];
        void Start() { Refresh(); }
        void Update() { Refresh(); }
        void Refresh()
        {
            for (int i = 0; i < files.Length; i++) if (files[i]) files[i].RefreshVisibility();
        }
    }
}
