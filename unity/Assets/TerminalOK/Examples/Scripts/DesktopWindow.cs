using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace TerminalOK.Examples
{
    // A desktop window: opens out of its icon, closes back into it, can be focused and dragged.
    // Windows stay active while closed so the apps inside keep listening.
    public sealed class DesktopWindow : MonoBehaviour, IPointerDownHandler
    {
        public string id;
        public CanvasGroup group;
        public RectTransform body;
        public Vector2 bigSize;
        Vector2 home, normalSize, from;
        float t, target;
        bool maximized;
        public bool IsOpen => target > .5f;
        RectTransform Rect => (RectTransform)transform;

        void Awake()
        {
            home = Rect.anchoredPosition; normalSize = Rect.sizeDelta;
            group.alpha = 0; group.blocksRaycasts = false; group.interactable = false;
            transform.localScale = Vector3.one * .2f;
        }
        public void OnPointerDown(PointerEventData e) => Focus();
        public void Focus() => DesktopShell.Instance.Focus(id);

        public void Open(Vector2 icon) { from = icon; target = 1; group.blocksRaycasts = group.interactable = true; transform.SetAsLastSibling(); }
        public void Close(Vector2 icon) { from = icon; target = 0; group.blocksRaycasts = group.interactable = false; }
        public void Snap(bool open) { target = t = open ? 1 : 0; Apply(); group.blocksRaycasts = group.interactable = open; }
        public void Move(Vector2 delta) { home += delta; if (!maximized) Rect.anchoredPosition = home; }
        public void ToggleMaximize()
        {
            maximized = !maximized;
            Rect.sizeDelta = maximized ? bigSize : normalSize;
            Rect.anchoredPosition = maximized ? Vector2.zero : home;
        }

        void Update()
        {
            if (Mathf.Approximately(t, target)) return;
            t = Mathf.MoveTowards(t, target, Time.unscaledDeltaTime / (target > t ? .28f : .2f));
            Apply();
        }
        void Apply()
        {
            float e = target > .5f ? 1 + 2.2f * Mathf.Pow(t - 1, 3) + 1.2f * Mathf.Pow(t - 1, 2) : t * t;
            transform.localScale = Vector3.one * Mathf.LerpUnclamped(.15f, 1, e);
            Rect.anchoredPosition = Vector2.LerpUnclamped(from, maximized ? Vector2.zero : home, e);
            group.alpha = Mathf.Clamp01(t * 1.6f);
        }
    }
}
