using UnityEngine;
using UnityEngine.EventSystems;

namespace TerminalOK.Examples
{
    // A small pop-in for anything that appears on the desktop: messages, icons, chips.
    public sealed class UIPop : MonoBehaviour
    {
        public float duration = .26f, from = .82f;
        public bool fade = true;
        float t;
        CanvasGroup group;
        Vector3 baseScale;
        void Awake() { baseScale = transform.localScale == Vector3.zero ? Vector3.one : transform.localScale; }
        void OnEnable() { Play(); }
        public void Play()
        {
            t = 0;
            if (fade) { group = GetComponent<CanvasGroup>(); if (!group) group = gameObject.AddComponent<CanvasGroup>(); group.alpha = 0; }
            transform.localScale = baseScale * from;
        }
        void Update()
        {
            if (t >= 1) return;
            t = Mathf.Min(1, t + Time.unscaledDeltaTime / duration);
            float s = 1 + 2.4f * Mathf.Pow(t - 1, 3) + 1.4f * Mathf.Pow(t - 1, 2);   // ease-out-back
            transform.localScale = baseScale * Mathf.LerpUnclamped(from, 1, s);
            if (group) group.alpha = Mathf.Clamp01(t * 2.2f);
        }
    }
}
