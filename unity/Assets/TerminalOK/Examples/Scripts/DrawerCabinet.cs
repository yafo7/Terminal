using UnityEngine;
using UnityEngine.UI;

namespace TerminalOK.Examples
{
    // Okb's .drawer folder window: interactive seashell (ocean wave sound), Enter keycap, 0x2A, note, and wish keepsakes.
    public sealed class DrawerCabinet : MonoBehaviour
    {
        public DesktopShell shell;
        public AudioSource sound;
        public Button keycapButton, shellButton, card42Button, noteButton;
        public Sprite notePreview;
        public GameObject[] keepsakeSlots = new GameObject[5];
        public Button[] keepsakeButtons = new Button[5];
        public Sprite[] keepsakePreviews = new Sprite[5];

        AudioClip keyClack, oceanWave, chime42;

        void Start()
        {
            keyClack = MakeClick();
            oceanWave = MakeOcean();
            chime42 = MakeChime();
            if (keycapButton) keycapButton.onClick.AddListener(() => {
                if (sound && keyClack) sound.PlayOneShot(keyClack);
                shell.ToastOkb("这是你最后按过的那个回车键。");
            });
            if (shellButton) shellButton.onClick.AddListener(() => {
                if (sound && oceanWave) sound.PlayOneShot(oceanWave);
                shell.ToastOkb("……你听见了吗？是海的声音。");
            });
            if (card42Button) card42Button.onClick.AddListener(() => {
                if (sound && chime42) sound.PlayOneShot(chime42);
                shell.ToastOkb("42。我还是不知道为什么喜欢它。");
            });
            if (noteButton) noteButton.onClick.AddListener(() => shell.ShowPreview(notePreview));
            for (int i = 0; i < keepsakeButtons.Length; i++) {
                int k = i;
                if (keepsakeButtons[k]) keepsakeButtons[k].onClick.AddListener(() => shell.ShowPreview(keepsakePreviews[k]));
            }
            Refresh();
        }
        void Update() { Refresh(); }
        void Refresh()
        {
            for (int i = 0; i < keepsakeSlots.Length; i++)
                if (keepsakeSlots[i]) keepsakeSlots[i].SetActive(IslandSession.Has("wish" + (i + 1) + ".done"));
        }
        static AudioClip MakeClick()
        {
            int n = 1200; var d = new float[n];
            for (int i = 0; i < n; i++) { float t = i / 24000f; d[i] = .22f * Mathf.Sin(2 * Mathf.PI * 1400 * t) * Mathf.Exp(-t * 140); }
            var c = AudioClip.Create("key", n, 1, 24000, false); c.SetData(d, 0); return c;
        }
        static AudioClip MakeOcean()
        {
            int n = 24000 * 2; var d = new float[n];
            var rng = new System.Random(42);
            float lp = 0;
            for (int i = 0; i < n; i++) {
                float t = i / 24000f;
                float env = Mathf.Sin(Mathf.PI * t / 2f);
                lp = lp * .93f + (float)(rng.NextDouble() * 2 - 1) * .07f;
                d[i] = lp * env * .45f;
            }
            var c = AudioClip.Create("ocean", n, 1, 24000, false); c.SetData(d, 0); return c;
        }
        static AudioClip MakeChime()
        {
            int n = 9600; var d = new float[n];
            for (int i = 0; i < n; i++) { float t = i / 24000f; d[i] = .16f * Mathf.Sin(2 * Mathf.PI * 880 * t) * Mathf.Exp(-t * 10); }
            var c = AudioClip.Create("42", n, 1, 24000, false); c.SetData(d, 0); return c;
        }
    }
}
