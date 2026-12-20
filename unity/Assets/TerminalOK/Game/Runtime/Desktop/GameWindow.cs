using System;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace TerminalOK.Game.Runtime
{
    // Draggable warm off-white desktop window opening out of its icon with scale animation.
    public sealed class GameWindow : MonoBehaviour, IPointerDownHandler
    {
        public string id;
        public CanvasGroup group;
        public Button closeButton;
        public Button maximizeButton;
        public Vector2 maximizedSize = new Vector2(1220f, 650f);

        Vector2 homePos;
        Vector2 normalSize;
        Vector2 originPos;
        float progress;
        float target;
        bool maximized;
        bool initialized;

        public bool IsOpen => target > 0.5f;
        public event Action<GameWindow> Focused;
        public event Action<GameWindow> Closed;

        RectTransform Rect => (RectTransform)transform;

        void Awake()
        {
            CacheRestLayout();
            if (closeButton != null) closeButton.onClick.AddListener(CloseToOrigin);
            if (maximizeButton != null) maximizeButton.onClick.AddListener(ToggleMaximize);
            Snap(false);
        }

        void CacheRestLayout()
        {
            if (initialized) return;
            initialized = true;
            homePos = Rect.anchoredPosition;
            normalSize = Rect.sizeDelta;
        }

        public void OnPointerDown(PointerEventData eventData) => Focus();

        public void Focus()
        {
            transform.SetAsLastSibling();
            Focused?.Invoke(this);
        }

        public void OpenFrom(Vector2 iconAnchoredPos)
        {
            CacheRestLayout();
            originPos = iconAnchoredPos;
            target = 1f;
            if (group != null) { group.blocksRaycasts = true; group.interactable = true; }
            Focus();
        }

        public void CloseToOrigin()
        {
            target = 0f;
            if (group != null) { group.blocksRaycasts = false; group.interactable = false; }
            Closed?.Invoke(this);
        }

        public void Snap(bool open)
        {
            CacheRestLayout();
            target = progress = open ? 1f : 0f;
            Apply();
            if (group != null) { group.blocksRaycasts = open; group.interactable = open; }
        }

        public void Move(Vector2 delta)
        {
            homePos += delta;
            if (!maximized) Rect.anchoredPosition = homePos;
        }

        public void ToggleMaximize()
        {
            CacheRestLayout();
            maximized = !maximized;
            Rect.sizeDelta = maximized ? maximizedSize : normalSize;
            Rect.anchoredPosition = maximized ? new Vector2(0f, 18f) : homePos;
        }

        void Update()
        {
            if (Mathf.Approximately(progress, target)) return;
            float dur = target > progress ? 0.24f : 0.16f;
            progress = Mathf.MoveTowards(progress, target, Time.unscaledDeltaTime / dur);
            Apply();
        }

        void Apply()
        {
            float e = target > 0.5f
                ? 1f + 2.0f * Mathf.Pow(progress - 1f, 3f) + 1.0f * Mathf.Pow(progress - 1f, 2f)
                : progress * progress;
            transform.localScale = Vector3.one * Mathf.LerpUnclamped(0.18f, 1f, e);
            Rect.anchoredPosition = Vector2.LerpUnclamped(originPos, maximized ? new Vector2(0f, 18f) : homePos, e);
            if (group != null) group.alpha = Mathf.Clamp01(progress * 1.6f);
        }
    }
}
