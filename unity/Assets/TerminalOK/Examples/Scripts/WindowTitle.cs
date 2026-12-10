using UnityEngine;
using UnityEngine.EventSystems;

namespace TerminalOK.Examples
{
    // Title bar: drag the window, and focus it when pressed.
    public sealed class WindowTitle : MonoBehaviour, IPointerDownHandler, IDragHandler
    {
        public DesktopWindow window;
        public void OnPointerDown(PointerEventData e) { window.Focus(); }
        public void OnDrag(PointerEventData e)
        {
            var parent = (RectTransform)window.transform.parent;
            var cam = e.pressEventCamera;
            RectTransformUtility.ScreenPointToLocalPointInRectangle(parent, e.position, cam, out var now);
            RectTransformUtility.ScreenPointToLocalPointInRectangle(parent, e.position - e.delta, cam, out var before);
            window.Move(now - before);
        }
    }
}
