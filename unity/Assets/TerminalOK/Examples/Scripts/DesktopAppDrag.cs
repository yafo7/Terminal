using UnityEngine;
using UnityEngine.EventSystems;

namespace TerminalOK.Examples
{
    // Click an app icon to open it, or drag it onto the Trash Bin (e.g. to uninstall Seeing/Harness in Ch.5).
    public sealed class DesktopAppDrag : MonoBehaviour, IPointerDownHandler, IBeginDragHandler, IDragHandler, IEndDragHandler, IPointerClickHandler
    {
        public DesktopShell shell;
        public string appId;

        RectTransform Rt => (RectTransform)transform;
        Vector2 home;
        bool hasHome, dragging, moved, returning;

        void EnsureHome() { if (!hasHome) { home = Rt.anchoredPosition; hasHome = true; } }
        public void OnPointerDown(PointerEventData e) { EnsureHome(); moved = false; }
        public void OnBeginDrag(PointerEventData e)
        {
            EnsureHome();
            dragging = true; returning = false;
            Rt.SetAsLastSibling();
            Rt.localScale = Vector3.one * 1.1f;
        }
        public void OnDrag(PointerEventData e)
        {
            if (!dragging) return;
            var parent = (RectTransform)Rt.parent;
            RectTransformUtility.ScreenPointToLocalPointInRectangle(parent, e.position, e.pressEventCamera, out var now);
            RectTransformUtility.ScreenPointToLocalPointInRectangle(parent, e.position - e.delta, e.pressEventCamera, out var prev);
            Rt.anchoredPosition += now - prev;
            if (Vector2.Distance(Rt.anchoredPosition, home) > 10) moved = true;
            DesktopTrash.Instance?.SetHover(DesktopTrash.Instance.Contains(e.position, e.pressEventCamera));
        }
        public void OnEndDrag(PointerEventData e)
        {
            if (!dragging) return;
            dragging = false;
            var trash = DesktopTrash.Instance;
            if (trash && trash.Contains(e.position, e.pressEventCamera)) trash.AcceptApp(appId);
            else trash?.SetHover(false);
            returning = true;
        }
        public void OnPointerClick(PointerEventData e)
        {
            if (moved) return;
            shell.Open(appId);
        }
        void Update()
        {
            if (!returning) return;
            Rt.anchoredPosition = Vector2.Lerp(Rt.anchoredPosition, home, 1 - Mathf.Exp(-14 * Time.unscaledDeltaTime));
            Rt.localScale = Vector3.Lerp(Rt.localScale, Vector3.one, 1 - Mathf.Exp(-14 * Time.unscaledDeltaTime));
            if (Vector2.Distance(Rt.anchoredPosition, home) < 1f) { Rt.anchoredPosition = home; Rt.localScale = Vector3.one; returning = false; }
        }
    }
}
