using UnityEngine;
using UnityEngine.EventSystems;

namespace TerminalOK.Game.Runtime
{
    // Forwards pointer hover and Rusty Lake clicks on CallWindow's RawImage into ViewHost's Additive ViewRoot.
    public sealed class ViewScreenInput : MonoBehaviour, IPointerMoveHandler, IPointerClickHandler, IPointerEnterHandler, IPointerExitHandler
    {
        public ViewHost viewHost;
        public CallWindow callWindow;
        public ViewCursorOverlay cursorOverlay;

        RectTransform Rect => (RectTransform)transform;

        public void OnPointerEnter(PointerEventData eventData)
        {
            if (cursorOverlay != null) cursorOverlay.SetVisible(true);
            callWindow?.SetHoveringScreen(true);
        }

        public void OnPointerExit(PointerEventData eventData)
        {
            if (cursorOverlay != null) cursorOverlay.SetVisible(false);
            callWindow?.SetHoveringScreen(false);
        }

        public void OnPointerMove(PointerEventData eventData)
        {
            if (!TryGetUv(eventData, out var uv, out var local)) return;
            if (viewHost == null || viewHost.ActiveViewRoot == null) return;
            viewHost.ActiveViewRoot.EvaluateHover(uv, out var nav, out var interact, out _);
            cursorOverlay?.UpdateCursor(local, nav, interact);
        }

        public void OnPointerClick(PointerEventData eventData)
        {
            if (eventData.button != PointerEventData.InputButton.Left) return;
            if (callWindow != null && callWindow.ConsumeBlockingOverlayClick()) return;
            if (!TryGetUv(eventData, out var uv, out _)) return;
            if (viewHost == null || viewHost.ActiveViewRoot == null) return;
            viewHost.ActiveViewRoot.HandleClick(uv);
        }

        bool TryGetUv(PointerEventData eventData, out Vector2 uv, out Vector2 local)
        {
            uv = Vector2.zero;
            if (!RectTransformUtility.ScreenPointToLocalPointInRectangle(Rect, eventData.position, eventData.pressEventCamera, out local))
                return false;
            var r = Rect.rect;
            if (r.width <= 0.001f || r.height <= 0.001f) return false;
            uv = new Vector2((local.x - r.xMin) / r.width, (local.y - r.yMin) / r.height);
            return uv.x >= 0f && uv.x <= 1f && uv.y >= 0f && uv.y <= 1f;
        }
    }
}
