using System;
using TerminalOK.Game.Core;
using UnityEngine;
using UnityEngine.UI;

namespace TerminalOK.Game.Runtime
{
    // Stitched paper pocket on NotE allowing items to survive loop resets once NoteCap.Carry is unlocked.
    public sealed class NoteCarrySlot : MonoBehaviour
    {
        public GameObject rootObject;
        public Button slotButton;
        public Image itemIcon;
        public Text itemLabel;

        float revealTimer = -1f;
        public event Action Clicked;

        void Awake()
        {
            if (slotButton != null) slotButton.onClick.AddListener(() => Clicked?.Invoke());
            if (itemLabel != null) itemLabel.font = GameFonts.Hand;
        }

        public void SetUnlocked(bool unlocked, bool animate)
        {
            if (rootObject != null) rootObject.SetActive(unlocked);
            else gameObject.SetActive(unlocked);
            if (unlocked && animate) revealTimer = 0f;
            else transform.localScale = Vector3.one;
        }

        public void SetItem(ItemDef item)
        {
            if (itemIcon != null)
            {
                itemIcon.sprite = item != null ? item.icon : null;
                itemIcon.enabled = item != null && item.icon != null;
            }
            if (itemLabel != null)
                itemLabel.text = item != null ? item.displayName : "◇";
        }

        void Update()
        {
            if (revealTimer < 0f) return;
            revealTimer += Time.unscaledDeltaTime;
            float t = Mathf.Clamp01(revealTimer / 0.35f);
            transform.localScale = new Vector3(1f, Mathf.SmoothStep(0.1f, 1f, t), 1f);
            if (t >= 1f) revealTimer = -1f;
        }
    }
}
