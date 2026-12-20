using UnityEngine;
using UnityEngine.EventSystems;

namespace TerminalOK.Game.Runtime
{
    public sealed class WindowDragBar : MonoBehaviour, IBeginDragHandler, IDragHandler
    {
        public GameWindow targetWindow;

        public void OnBeginDrag(PointerEventData eventData)
        {
            targetWindow?.Focus();
        }

        public void OnDrag(PointerEventData eventData)
        {
            if (targetWindow == null) return;
            var canvas = GetComponentInParent<Canvas>();
            float scale = canvas != null && canvas.scaleFactor > 0.001f ? canvas.scaleFactor : 1f;
            targetWindow.Move(eventData.delta / scale);
        }
    }
}
