using System;
using TerminalOK.Game.Core;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace TerminalOK.Game.Runtime
{
    // A single sticky note on NotE: handwritten font, slight tilt, slap-in pop, draggable, linkable.
    public sealed class NoteStickyItem : MonoBehaviour, IBeginDragHandler, IDragHandler, IEndDragHandler, IPointerClickHandler
    {
        public string TagId { get; private set; }
        public Image background;
        public Text titleText;
        public Text bodyText;
        public GameObject contactPhoneBadge;

        float slapTimer = -1f;
        float restTilt;
        Action<NoteStickyItem, Vector2> onMoved;
        Action<NoteStickyItem> onClicked;

        public RectTransform Rect => (RectTransform)transform;

        public void Bind(TagDef tag, Color bgColor, Vector2 pos, bool playSlap,
            Action<NoteStickyItem, Vector2> moveCallback, Action<NoteStickyItem> clickCallback)
        {
            TagId = tag.id;
            onMoved = moveCallback;
            onClicked = clickCallback;

            if (background != null) background.color = bgColor;
            if (titleText != null)
            {
                titleText.font = GameFonts.Hand;
                titleText.text = (tag.isContact ? "☎ " : "") + tag.title;
            }
            if (bodyText != null)
            {
                bodyText.font = GameFonts.Hand;
                bodyText.text = tag.text;
            }
            if (contactPhoneBadge != null) contactPhoneBadge.SetActive(tag.isContact);

            Rect.anchoredPosition = pos;
            restTilt = ((Mathf.Abs(tag.id.GetHashCode()) % 7) - 3) * 0.9f;
            Rect.localRotation = Quaternion.Euler(0f, 0f, restTilt);
            if (playSlap) slapTimer = 0f;
            else Rect.localScale = Vector3.one;
        }

        public void SetSelectedHighlight(bool selected)
        {
            if (background == null) return;
            var outline = GetComponent<Outline>();
            if (outline == null) outline = gameObject.AddComponent<Outline>();
            outline.effectColor = new Color(0.08f, 0.75f, 0.25f, 0.9f);
            outline.effectDistance = new Vector2(2f, -2f);
            outline.enabled = selected;
        }

        public void OnPointerClick(PointerEventData eventData)
        {
            onClicked?.Invoke(this);
        }

        public void OnBeginDrag(PointerEventData eventData)
        {
            transform.SetAsLastSibling();
        }

        public void OnDrag(PointerEventData eventData)
        {
            var canvas = GetComponentInParent<Canvas>();
            float scale = canvas != null && canvas.scaleFactor > 0.001f ? canvas.scaleFactor : 1f;
            Rect.anchoredPosition += eventData.delta / scale;
            onMoved?.Invoke(this, Rect.anchoredPosition);
        }

        public void OnEndDrag(PointerEventData eventData)
        {
            onMoved?.Invoke(this, Rect.anchoredPosition);
        }

        void Update()
        {
            if (slapTimer < 0f) return;
            slapTimer += Time.unscaledDeltaTime;
            float t = Mathf.Clamp01(slapTimer / 0.22f);
            float s = Mathf.Lerp(1.28f, 1f, t * t);
            Rect.localScale = Vector3.one * s;
            if (t >= 1f) slapTimer = -1f;
        }
    }
}
