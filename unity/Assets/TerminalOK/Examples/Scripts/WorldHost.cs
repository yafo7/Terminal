using System.Collections;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.SceneManagement;
using UnityEngine.UI;

namespace TerminalOK.Examples
{
    // Keys go to the world only while the Seeing window has focus.
    public static class WorldInput
    {
        public static bool Active = true;
        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)]
        static void Reset() { Active = true; }
    }

    // Seeing: video-call feed into a friend's perspective (Cat's eyes, grandma's TV, gull, bell, tree, Aiyan).
    // Loads the world scene additively on Layer 8 and renders live inside the Seeing window.
    public sealed class WorldHost : MonoBehaviour
    {
        public static WorldHost Instance { get; private set; }
        public const int Layer = 8;
        public RawImage screen;
        public Image pulse, noise;
        public GameObject callOverlay, liveHud;
        public Image callFace, callRingA, callRingB;
        public Image liveDot, liveFace;
        public Image[] signalBars = new Image[3];
        public Image catPovMask, povFrame;
        public RectTransform blinkTop, blinkBottom;
        public Button hangupButton;
        public AudioSource sound;
        public int width = 1280, height = 720;

        RenderTexture target;
        public string Loaded { get; private set; }
        public string Contact { get; private set; } = "";
        public bool Busy { get; private set; }
        float flash, blink;
        AudioClip ringTone, connectTone, hangupTone;

        void Awake()
        {
            Instance = this;
            target = new RenderTexture(width, height, 16) { filterMode = FilterMode.Bilinear, name = "Seeing" };
            screen.texture = target;
            screen.enabled = false;
            if (callOverlay) callOverlay.SetActive(false);
            if (liveHud) liveHud.SetActive(false);
            if (catPovMask) catPovMask.enabled = false;
            if (povFrame) povFrame.enabled = false;
            if (hangupButton) { hangupButton.gameObject.SetActive(false); hangupButton.onClick.AddListener(HangUp); }
            ringTone = MakeTone(440, 520, .38f, .10f);
            connectTone = MakeTone(523, 784, .22f, .14f);
            hangupTone = MakeTone(360, 220, .18f, .12f);
        }
        static AudioClip MakeTone(float a, float b, float seconds, float gain)
        {
            int n = (int)(24000 * seconds);
            var d = new float[n];
            for (int i = 0; i < n; i++) {
                float t = i / 24000f;
                float env = Mathf.Min(1, i / 120f) * Mathf.Exp(-t * 6);
                d[i] = gain * Mathf.Sin(2 * Mathf.PI * (t < seconds * .45f ? a : b) * t) * env;
            }
            var c = AudioClip.Create("call", n, 1, 24000, false); c.SetData(d, 0); return c;
        }
        void OnDestroy()
        {
            if (Instance == this) Instance = null;
            if (target) target.Release();
            WorldInput.Active = true;
        }

        public void Show(string scene) => ShowCall(Contact, scene, null, true);
        public void ShowCall(string contact, string scene, Sprite face, bool fast)
        {
            if (!Busy) StartCoroutine(DialAndLoad(contact, scene, face, fast));
        }
        public void Close() { if (!Busy && Loaded != null) StartCoroutine(Unload()); }
        public void HangUp()
        {
            if (Busy || Loaded == null) { DesktopShell.Instance?.Close("seeing"); return; }
            if (sound && hangupTone) sound.PlayOneShot(hangupTone);
            if (!string.IsNullOrEmpty(Contact) && IslandSession.Internet) ChatLog.Add(Contact, false, "视频通话已结束", null, true);
            StartCoroutine(HangUpRoutine());
        }
        IEnumerator HangUpRoutine()
        {
            yield return Unload();
            DesktopShell.Instance?.Close("seeing");
        }

        IEnumerator DialAndLoad(string contact, string scene, Sprite face, bool fast)
        {
            Busy = true;
            Contact = string.IsNullOrEmpty(contact) ? "cat" : contact;
            if (Loaded != null) yield return Unload(false);

            // Video call dialing animation + ringback sound.
            if (callOverlay) {
                callOverlay.SetActive(true);
                if (callFace) { callFace.sprite = face; callFace.enabled = face != null; }
            }
            if (!fast && sound && ringTone) sound.PlayOneShot(ringTone);
            float dialTime = fast ? .04f : .82f;
            float elapsed = 0;
            bool secondRing = false;

            var op = SceneManager.LoadSceneAsync(scene, LoadSceneMode.Additive);
            while (!op.isDone || elapsed < dialTime) {
                elapsed += Time.unscaledDeltaTime;
                if (!fast && !secondRing && elapsed > .44f) { secondRing = true; if (sound && ringTone) sound.PlayOneShot(ringTone); }
                AnimateRings(elapsed);
                yield return null;
            }

            var s = SceneManager.GetSceneByName(scene);
            foreach (var root in s.GetRootGameObjects()) {
                // The world lives on Layer 8 so only the Seeing camera draws it.
                foreach (var tr in root.GetComponentsInChildren<Transform>(true)) tr.gameObject.layer = Layer;
                foreach (var l in root.GetComponentsInChildren<AudioListener>(true)) l.enabled = false;
                foreach (var e in root.GetComponentsInChildren<EventSystem>(true)) e.gameObject.SetActive(false);
                foreach (var c in root.GetComponentsInChildren<Camera>(true)) { c.targetTexture = target; c.tag = "Untagged"; c.cullingMask = 1 << Layer; }
            }

            if (callOverlay) callOverlay.SetActive(false);
            Loaded = scene;
            screen.enabled = true;
            if (liveHud) liveHud.SetActive(true);
            if (liveFace) { liveFace.sprite = face; liveFace.enabled = face != null; }
            if (catPovMask) catPovMask.enabled = Contact == "cat";
            if (povFrame) povFrame.enabled = Contact != "cat";
            if (hangupButton) hangupButton.gameObject.SetActive(true);
            if (sound && connectTone) sound.PlayOneShot(connectTone);
            if (IslandSession.Internet) ChatLog.Add(Contact, false, Contact == "cat" ? "视频已接通 · 猫猫视角" : "视频通话已接通", null, true);

            // Opening eye-blink shutter reveals the friend's perspective.
            blink = fast ? 0 : 1;
            flash = 1;
            Busy = false;
        }
        void AnimateRings(float t)
        {
            void Wave(Image ring, float phase)
            {
                if (!ring) return;
                float k = (t * 1.4f + phase) % 1f;
                ring.rectTransform.localScale = Vector3.one * Mathf.Lerp(.75f, 2.2f, k);
                var c = ring.color; c.a = (1 - k) * .65f; ring.color = c;
            }
            Wave(callRingA, 0);
            Wave(callRingB, .5f);
        }

        IEnumerator Unload(bool clearBusy = true)
        {
            Busy = true;
            var s = SceneManager.GetSceneByName(Loaded);
            Loaded = null;
            screen.enabled = false;
            if (liveHud) liveHud.SetActive(false);
            if (catPovMask) catPovMask.enabled = false;
            if (povFrame) povFrame.enabled = false;
            if (hangupButton) hangupButton.gameObject.SetActive(false);
            if (s.isLoaded) { var op = SceneManager.UnloadSceneAsync(s); while (op != null && !op.isDone) yield return null; }
            if (clearBusy) Busy = false;
        }

        public void Pulse() { flash = 1; }
        void Update()
        {
            float dt = Time.unscaledDeltaTime;
            flash = Mathf.MoveTowards(flash, 0, dt * 1.6f);
            if (pulse) { var c = pulse.color; c.a = flash * .35f; pulse.color = c; pulse.rectTransform.localScale = Vector3.one * (1 + (1 - flash) * .04f); }
            if (noise) noise.enabled = Loaded == null && !(callOverlay && callOverlay.activeSelf);
            if (noise && noise.enabled) noise.rectTransform.anchoredPosition = new Vector2(Random.Range(-3, 3), Random.Range(-3, 3));

            // Blink eyelids smoothly open when entering a perspective.
            if (blinkTop && blinkBottom) {
                blink = Mathf.MoveTowards(blink, 0, dt / .32f);
                bool show = blink > .001f;
                blinkTop.gameObject.SetActive(show);
                blinkBottom.gameObject.SetActive(show);
                if (show) {
                    float h = blink * blink * .52f;
                    blinkTop.anchorMin = new Vector2(0, 1 - h); blinkTop.anchorMax = Vector2.one;
                    blinkBottom.anchorMin = Vector2.zero; blinkBottom.anchorMax = new Vector2(1, h);
                }
            }
            if (liveHud && liveHud.activeSelf) {
                if (liveDot) { var c = liveDot.color; c.a = .45f + .55f * Mathf.Abs(Mathf.Sin(Time.unscaledTime * 3.2f)); liveDot.color = c; }
                for (int i = 0; i < signalBars.Length; i++) {
                    if (!signalBars[i]) continue;
                    float a = .6f + .4f * Mathf.Sin(Time.unscaledTime * 4f - i * .8f);
                    var c = signalBars[i].color; c.a = a; signalBars[i].color = c;
                }
            }
        }
    }
}
