using System;
using UnityEngine;
using UnityEngine.UI;

namespace TerminalOK.Game.Runtime
{
    public sealed class DesktopIcon : MonoBehaviour
    {
        public string moduleId;
        public string windowId;
        public bool alwaysVisible;
        public Button button;
        public Image iconImage;
        public Text labelText;
        public Image badgeDot;

        Vector2 restPos;
        bool hasRest;
        float bounceTimer = -1f;

        public event Action<DesktopIcon> Clicked;

        public Vector2 AnchoredPosition => ((RectTransform)transform).anchoredPosition;

        void Awake()
        {
            restPos = ((RectTransform)transform).anchoredPosition;
            hasRest = true;
            if (button != null) button.onClick.AddListener(() => Clicked?.Invoke(this));
            if (labelText != null) labelText.font = GameFonts.UI;
        }

        public void PlayDropIn()
        {
            if (!hasRest) { restPos = ((RectTransform)transform).anchoredPosition; hasRest = true; }
            gameObject.SetActive(true);
            bounceTimer = 0f;
            var ct = GetComponent<CollapseTarget>();
            if (ct != null) ct.ResetVisual();
        }

        public void PlayBadgePop()
        {
            if (badgeDot != null) badgeDot.gameObject.SetActive(true);
            bounceTimer = 0.16f;
        }

        public void SetBadge(bool active)
        {
            if (badgeDot != null) badgeDot.gameObject.SetActive(active);
        }

        void Update()
        {
            if (bounceTimer < 0f) return;
            bounceTimer += Time.unscaledDeltaTime;
            float t = Mathf.Clamp01(bounceTimer / 0.32f);
            float yOff = Mathf.Sin(t * Mathf.PI) * 18f * (1f - t);
            ((RectTransform)transform).anchoredPosition = restPos + new Vector2(0f, yOff);
            if (t >= 1f)
            {
                ((RectTransform)transform).anchoredPosition = restPos;
                bounceTimer = -1f;
            }
        }
    }
}
