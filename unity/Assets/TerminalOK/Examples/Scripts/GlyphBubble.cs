using System.Collections;
using UnityEngine;

namespace TerminalOK.Examples
{
    public sealed class GlyphBubble : MonoBehaviour
    {
        public GlyphSet glyphs;
        public SpriteRenderer back;
        public SpriteRenderer[] slots = new SpriteRenderer[3];
        public Transform target;
        public float height = 1.6f;
        float until, pop;

        void Awake() { Hide(); }
        public void Show(Transform over, float seconds, params string[] ids)
        {
            target = over;
            for (int i = 0; i < slots.Length; i++) {
                slots[i].sprite = i < ids.Length ? glyphs.Get(ids[i]) : null;
                slots[i].enabled = i < ids.Length;
            }
            int n = Mathf.Clamp(ids.Length, 1, 3);
            for (int i = 0; i < n; i++) slots[i].transform.localPosition = new Vector3((i - (n - 1) * .5f) * .36f, .07f, -.01f);
            var size = back.sprite ? back.sprite.bounds.size : Vector3.one;
            back.transform.localScale = new Vector3((.3f + .38f * n) / size.x, .66f / size.y, 1);
            back.enabled = true;
            until = seconds > 0 ? Time.time + seconds : float.MaxValue;
            pop = 0;
            gameObject.SetActive(true);
        }
        public void Hide()
        {
            if (back) back.enabled = false;
            foreach (var s in slots) if (s) s.enabled = false;
            until = 0;
        }
        public bool Visible => back && back.enabled;
        void LateUpdate()
        {
            if (!Visible) return;
            if (Time.time > until) { Hide(); return; }
            if (target) transform.position = target.position + Vector3.up * height;
            pop = Mathf.MoveTowards(pop, 1, Time.deltaTime * 6);
            float s = pop < .7f ? Mathf.Lerp(0, 1.1f, pop / .7f) : Mathf.Lerp(1.1f, 1, (pop - .7f) / .3f);
            transform.localScale = Vector3.one * s;
        }
    }
}
