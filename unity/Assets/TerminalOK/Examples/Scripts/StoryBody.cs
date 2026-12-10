using System.Collections;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace TerminalOK.Examples
{
    // Shared behaviour of every borrowed body in Wish_Body: consent, Esc to the desktop, finishing a wish.
    public abstract class StoryBody : MonoBehaviour
    {
        public string id;
        public int wish;
        public Camera view;
        public GlyphBubble bubble;
        public Transform subject;
        public SpriteRenderer hintFace;
        public AudioSource sound;
        public float cameraSize = 3.4f;
        public Vector2 cameraAt;
        protected bool frozen, finished;
        bool asking;
        float since;

        protected virtual void OnEnable() { since = Time.time; }
        void Start()
        {
            if (hintFace) hintFace.enabled = false;
            if (view && cameraSize > 0) { view.orthographicSize = cameraSize; view.transform.position = new Vector3(cameraAt.x, cameraAt.y, -10); }
            if (!IslandSession.Has("consent." + id) && subject) {
                frozen = asking = true;
                bubble.Show(subject, 0, "cursor", "arrow", "question");
            } else { Started = true; Begin(); }
        }
        protected abstract void Begin();
        protected bool Started { get; private set; }
        protected abstract void Tick();
        public abstract void Test(string action);

        void Update()
        {
            if (!WorldInput.Active) return;
            if (Input.GetKeyDown(KeyCode.Escape) && !finished && WorldHost.Instance == null) { ToDesktop(); return; }
            if (asking) { if (Input.GetKeyDown(KeyCode.E)) Agree(); return; }
            if (!frozen && !finished) Tick();
        }
        public void Agree()
        {
            if (!asking) return;
            asking = frozen = false;
            IslandSession.Mark("consent." + id);
            bubble.Show(subject, 1.2f, "check");
            Started = true;
            Begin();
        }
        protected float Idle => Time.time - since;
        protected void Poke() { since = Time.time; if (hintFace) hintFace.enabled = false; }
        protected void HintAfter(float seconds) { if (hintFace) hintFace.enabled = Idle > seconds; }

        public void ToDesktop()
        {
            IslandSession.Save();
            if (WorldHost.Instance != null) { DesktopShell.Instance?.Focus(""); return; }
            SceneManager.LoadScene(IslandSession.Desktop ? "Wish_Desktop" : "Wish_Terminal");
        }
        protected void Finish(float delay)
        {
            if (finished) return;
            finished = true;
            IslandSession.Mark("wish" + wish + ".done");
            IslandSession.Save();
            StartCoroutine(Return(delay));
        }
        protected void BackToTerminal(float delay) { finished = true; IslandSession.Save(); StartCoroutine(Return(delay)); }
        IEnumerator Return(float delay)
        {
            yield return new WaitForSeconds(delay);
            if (WorldHost.Instance != null) yield break;
            SceneManager.LoadScene("Wish_Terminal");
        }
        protected void Play(AudioClip clip, float volume = 1) { if (sound && clip) sound.PlayOneShot(clip, volume); }

        protected static IEnumerator Walk(Transform who, float x, float speed = 1.6f)
        {
            var r = who.GetComponentInChildren<SpriteRenderer>();
            while (Mathf.Abs(who.position.x - x) > .02f) {
                float step = Mathf.MoveTowards(who.position.x, x, speed * Time.deltaTime);
                if (r) r.flipX = x < who.position.x;
                who.position = new Vector3(step, who.position.y, who.position.z);
                yield return null;
            }
        }
        protected static IEnumerator Hop(Transform who, int times = 2)
        {
            Vector3 home = who.position;
            for (int i = 0; i < times; i++) {
                for (float t = 0; t < 1; t += Time.deltaTime * 4) { who.position = home + Vector3.up * Mathf.Sin(t * Mathf.PI) * .12f; yield return null; }
            }
            who.position = home;
        }
    }

    // Procedural sounds for the coast. No audio files needed.
    public static class Sfx
    {
        static AudioClip bellShort, bellLong, ring, chime, snip;
        static AudioClip Make(string name, float seconds, System.Func<float, float> wave)
        {
            int n = (int)(24000 * seconds);
            var data = new float[n];
            for (int i = 0; i < n; i++) data[i] = wave(i / 24000f);
            var clip = AudioClip.Create(name, n, 1, 24000, false);
            clip.SetData(data, 0);
            return clip;
        }
        static float Bell(float t, float decay) => (.5f * Mathf.Sin(2 * Mathf.PI * 523 * t) + .3f * Mathf.Sin(2 * Mathf.PI * 1310 * t) + .2f * Mathf.Sin(2 * Mathf.PI * 2093 * t)) * Mathf.Exp(-t * decay) * .4f;
        public static AudioClip BellShort => bellShort ? bellShort : bellShort = Make("bell short", .5f, t => Bell(t, 9));
        public static AudioClip BellLong => bellLong ? bellLong : bellLong = Make("bell long", 1.6f, t => Bell(t, 2.2f));
        public static AudioClip Ring => ring ? ring : ring = Make("ring", 1.2f, t => (t % .4f < .25f ? .18f * Mathf.Sign(Mathf.Sin(2 * Mathf.PI * 880 * t)) : 0) * Mathf.Min(1, t * 40));
        public static AudioClip Chime => chime ? chime : chime = Make("chime", .9f, t => .25f * (Mathf.Sin(2 * Mathf.PI * 784 * t) + Mathf.Sin(2 * Mathf.PI * (t < .2f ? 988 : 1175) * t)) * Mathf.Exp(-t * 4));
        public static AudioClip Snip => snip ? snip : snip = Make("snip", .12f, t => .3f * (Random.value * 2 - 1) * Mathf.Exp(-t * 40));
    }
}
