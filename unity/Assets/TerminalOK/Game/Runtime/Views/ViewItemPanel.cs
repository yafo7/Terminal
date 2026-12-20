using TerminalOK.Game.Core;
using UnityEngine;
using UnityEngine.UI;

namespace TerminalOK.Game.Runtime
{
    // Narrow cream paper card sliding in from the right side of CallWindow to inspect an item/object.
    public sealed class ViewItemPanel : MonoBehaviour
    {
        public GameObject rootObject;
        public RectTransform cardRect;
        public Image itemIcon;
        public Text itemTitleText;
        public Text itemDescText;
        public Button dismissBackdrop;

        float slide;
        float targetSlide;
        Vector2 shownPos = new Vector2(-18f, 0f);
        Vector2 hiddenPos = new Vector2(260f, 0f);

        public bool IsShowing => targetSlide > 0.5f;

        void Awake()
        {
            if (itemTitleText != null) itemTitleText.font = GameFonts.UI;
            if (itemDescText != null) itemDescText.font = GameFonts.UI;
            if (dismissBackdrop != null) dismissBackdrop.onClick.AddListener(Hide);
            HideImmediate();
        }

        public void Show(ItemDef item, string textOverride)
        {
            if (rootObject != null) rootObject.SetActive(true);
            else gameObject.SetActive(true);

            if (itemIcon != null)
            {
                itemIcon.sprite = item != null ? item.icon : null;
                itemIcon.enabled = item != null && item.icon != null;
            }
            if (itemTitleText != null)
                itemTitleText.text = item != null ? item.displayName : "";
            if (itemDescText != null)
                itemDescText.text = !string.IsNullOrEmpty(textOverride)
                    ? textOverride
                    : (item != null ? item.inspectText : "");

            targetSlide = 1f;
        }

        public void Hide()
        {
            targetSlide = 0f;
        }

        public void HideImmediate()
        {
            slide = targetSlide = 0f;
            if (cardRect != null) cardRect.anchoredPosition = hiddenPos;
            if (rootObject != null) rootObject.SetActive(false);
            else gameObject.SetActive(false);
        }

        void Update()
        {
            if (Mathf.Approximately(slide, targetSlide))
            {
                if (targetSlide < 0.1f && (rootObject != null ? rootObject.activeSelf : gameObject.activeSelf))
                {
                    if (rootObject != null) rootObject.SetActive(false);
                    else gameObject.SetActive(false);
                }
                return;
            }
            slide = Mathf.MoveTowards(slide, targetSlide, Time.unscaledDeltaTime / 0.2f);
            if (cardRect != null)
                cardRect.anchoredPosition = Vector2.Lerp(hiddenPos, shownPos, slide * slide * (3f - 2f * slide));
        }
    }
}
