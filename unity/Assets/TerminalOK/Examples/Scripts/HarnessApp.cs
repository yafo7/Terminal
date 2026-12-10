using UnityEngine;
using UnityEngine.UI;

namespace TerminalOK.Examples
{
    // Harness: the world's rules, one lane each. Click a module to switch it on; click again to switch it off.
    // Every change reaches the world at once.
    public sealed class HarnessApp : MonoBehaviour
    {
        [System.Serializable]
        public sealed class Chip
        {
            public Cartridge kind;
            public RectTransform root;
            public Image art, lamp, shade;
        }
        public Chip[] chips = new Chip[0];
        public Image[] laneLights = new Image[4];
        public RectTransform timeTrack, needle;
        public Button earlier, later;
        public AudioSource sound;
        float[] sweep = new float[4];
        float[] shake;
        Vector2[] homes;
        AudioClip click, deny;

        void Start()
        {
            shake = new float[chips.Length];
            homes = new Vector2[chips.Length];
            for (int i = 0; i < chips.Length; i++) {
                homes[i] = chips[i].root.anchoredPosition;
                int k = i;
                chips[i].root.GetComponent<Button>().onClick.AddListener(() => Toggle(chips[k].kind));
            }
            earlier.onClick.AddListener(Earlier);
            later.onClick.AddListener(Later);
            click = Tone(880, .06f, .18f); deny = Tone(180, .12f, .15f);
        }
        static AudioClip Tone(float f, float seconds, float gain)
        {
            int n = (int)(24000 * seconds);
            var d = new float[n];
            for (int i = 0; i < n; i++) { float t = i / 24000f; d[i] = gain * Mathf.Sin(2 * Mathf.PI * f * t) * Mathf.Exp(-t * 30); }
            var c = AudioClip.Create("harness", n, 1, 24000, false); c.SetData(d, 0); return c;
        }

        public void Toggle(Cartridge kind)
        {
            int i = System.Array.FindIndex(chips, c => c.kind == kind);
            if (!IslandSession.Owns(kind) || !IslandSession.Has("harness")) {
                if (i >= 0) shake[i] = 1;
                if (sound) sound.PlayOneShot(deny);
                return;
            }
            WorkbenchSession.Set(kind, !WorkbenchSession.Has(kind));
            int lane = WorkbenchSession.Bay(kind);
            sweep[lane] = 1;
            if (i >= 0) chips[i].root.GetComponent<UIPop>()?.Play();
            if (sound) sound.PlayOneShot(click);
            WorldHost.Instance?.Pulse();
            IslandSession.Save();
        }

        public void Earlier()
        {
            if (!WorkbenchSession.Clock) return;
            if (IslandSession.Body == "cat") WorkbenchSession.SetHour(9); else WorkbenchSession.SetHour(WorkbenchSession.Hour - 6);
            WorldHost.Instance?.Pulse();
        }
        public void Later()
        {
            if (!WorkbenchSession.Clock) return;
            if (IslandSession.Body == "cat") WorkbenchSession.SetHour(21); else WorkbenchSession.SetHour(WorkbenchSession.Hour + 6);
            WorldHost.Instance?.Pulse();
        }

        void Update()
        {
            float dt = Time.unscaledDeltaTime;
            for (int i = 0; i < chips.Length; i++) {
                var c = chips[i];
                bool owned = IslandSession.Owns(c.kind), on = WorkbenchSession.Has(c.kind);
                c.art.color = owned ? Color.white : new Color(.18f, .26f, .24f, .55f);
                c.shade.enabled = !owned;
                c.lamp.color = on ? new Color32(255, 223, 153, 255) : new Color32(103, 126, 116, 255);
                shake[i] = Mathf.MoveTowards(shake[i], 0, dt * 3);
                var p = homes[i] + new Vector2(Mathf.Sin(shake[i] * 40) * 6 * shake[i], on ? 8 : 0);
                c.root.anchoredPosition = Vector2.Lerp(c.root.anchoredPosition, p, 1 - Mathf.Exp(-18 * dt));
            }
            for (int l = 0; l < laneLights.Length; l++) {
                sweep[l] = Mathf.MoveTowards(sweep[l], 0, dt * 1.8f);
                var col = laneLights[l].color; col.a = .15f + .7f * sweep[l]; laneLights[l].color = col;
                laneLights[l].rectTransform.localScale = new Vector3(Mathf.Lerp(1, .2f, sweep[l]) * (sweep[l] > 0 ? 1 : 1), 1, 1);
            }
            bool clock = WorkbenchSession.Clock;
            earlier.gameObject.SetActive(clock); later.gameObject.SetActive(clock); needle.gameObject.SetActive(clock);
            if (clock) needle.anchoredPosition = new Vector2(timeTrack.anchoredPosition.x + timeTrack.rect.width * (WorkbenchSession.Hour / 24f), needle.anchoredPosition.y);
        }
    }
}
