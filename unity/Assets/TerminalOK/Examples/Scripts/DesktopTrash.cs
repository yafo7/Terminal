using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace TerminalOK.Examples
{
    // Trash Bin on the desktop: swallow disposable junk files, bounce precious files back with Okb's reactions,
    // support dragging Seeing/Harness here to uninstall in Chapter 5, and click to empty when full.
    public sealed class DesktopTrash : MonoBehaviour, IPointerClickHandler
    {
        public static DesktopTrash Instance { get; private set; }
        public DesktopShell shell;
        public Image binArt, rim;
        public Sprite emptySprite, fullSprite;
        public AudioSource sound;

        public RectTransform Area => (RectTransform)transform;
        bool hover;
        float shake;
        Vector2 home;
        Color rimNormal;
        AudioClip crumple, deny, whoosh;
        static readonly string[] CleanLines = { "哗啦一下丢进去了，好解压。", "桌面上干净多了！", "全收干净啦，看着真舒服。" };

        void Awake() { Instance = this; }
        void OnDestroy() { if (Instance == this) Instance = null; }
        void Start()
        {
            home = Area.anchoredPosition;
            if (rim) rimNormal = rim.color;
            crumple = NoiseClip("crumple", .16f, 22, .16f);
            whoosh = NoiseClip("whoosh", .28f, 9, .14f);
            deny = SineClip("deny", 240, 180, .14f, .14f);
            Refresh();
        }
        static AudioClip NoiseClip(string name, float seconds, float decay, float gain)
        {
            int n = (int)(24000 * seconds);
            var d = new float[n];
            var rng = new System.Random(name.GetHashCode());
            float lp = 0;
            for (int i = 0; i < n; i++) {
                float t = i / 24000f;
                float raw = (float)(rng.NextDouble() * 2 - 1);
                lp = lp * .65f + raw * .35f;
                d[i] = lp * gain * Mathf.Exp(-t * decay);
            }
            var c = AudioClip.Create(name, n, 1, 24000, false); c.SetData(d, 0); return c;
        }
        static AudioClip SineClip(string name, float a, float b, float seconds, float gain)
        {
            int n = (int)(24000 * seconds);
            var d = new float[n];
            for (int i = 0; i < n; i++) {
                float t = i / 24000f;
                d[i] = gain * Mathf.Sin(2 * Mathf.PI * Mathf.Lerp(a, b, t / seconds) * t) * Mathf.Exp(-t * 12);
            }
            var c = AudioClip.Create(name, n, 1, 24000, false); c.SetData(d, 0); return c;
        }

        public void SetHover(bool on) { hover = on; }
        public bool Contains(Vector2 screenPos, Camera cam) => RectTransformUtility.RectangleContainsScreenPoint(Area, screenPos, cam);
        public void Refresh()
        {
            bool full = IslandSession.Count("trash.bin") > 0;
            if (binArt) binArt.sprite = full ? fullSprite : emptySprite;
        }

        public bool AcceptFile(DesktopFile file)
        {
            hover = false;
            if (file.kind == "junk") {
                IslandSession.Mark("trash." + file.id);
                IslandSession.SetCount("trash.bin", IslandSession.Count("trash.bin") + 1);
                int cleaned = IslandSession.Count("trash.cleaned") + 1;
                IslandSession.SetCount("trash.cleaned", cleaned);
                IslandSession.Save();
                if (sound && crumple) sound.PlayOneShot(crumple);
                shake = 1;
                Refresh();
                shell.ToastOkb(CleanLines[Mathf.Min(cleaned - 1, CleanLines.Length - 1)]);
                return true;
            }
            if (sound && deny) sound.PlayOneShot(deny);
            shake = .55f;
            if (file.kind == "parcel") shell.ToastOkb("那个不能扔……那是大家以前许过的愿望。");
            else if (file.kind == "note") shell.ToastOkb("这张纸条我舍不得扔，留着吧。");
            else if (file.kind == "theme") shell.ToastOkb("这个是换桌面颜色的，别扔呀。");
            else shell.ToastOkb("这是大家送给我们的，留着吧。");
            return false;
        }

        public bool AcceptApp(string app)
        {
            hover = false;
            if (IslandTerminal.Instance != null && IslandTerminal.Instance.DragUninstall(app)) {
                IslandSession.SetCount("trash.bin", IslandSession.Count("trash.bin") + 1);
                IslandSession.Save();
                if (sound && crumple) sound.PlayOneShot(crumple);
                shake = 1;
                Refresh();
                return true;
            }
            if (sound && deny) sound.PlayOneShot(deny);
            shake = .55f;
            if (app == "terminal") shell.ToastOkb("把终端扔了，我们就说不上话啦。");
            else if (app == "drawer") shell.ToastOkb("那是我的小抽屉，不能扔呀。");
            else if (!(app == "harness" && WorkbenchSession.AnyInserted && IslandSession.Has("lastwalk.done")))
                shell.ToastOkb("现在还要用呢，不能丢进垃圾桶。");
            return false;
        }

        public void OnPointerClick(PointerEventData e) => Empty();
        public void Empty()
        {
            if (IslandSession.Count("trash.bin") <= 0) { shake = .4f; return; }
            IslandSession.SetCount("trash.bin", 0);
            IslandSession.Save();
            if (sound && whoosh) sound.PlayOneShot(whoosh);
            shake = 1;
            Refresh();
            shell.ToastOkb("垃圾桶清空啦！");
        }

        void Update()
        {
            float dt = Time.unscaledDeltaTime;
            shake = Mathf.MoveTowards(shake, 0, dt * 3.2f);
            Area.anchoredPosition = home + new Vector2(Mathf.Sin(shake * 42) * 7 * shake, 0);
            Area.localScale = Vector3.Lerp(Area.localScale, Vector3.one * (hover ? 1.16f : 1f), 1 - Mathf.Exp(-14 * dt));
            if (rim) rim.color = Color.Lerp(rim.color, hover ? new Color(.95f, .79f, .56f, 1) : rimNormal, 1 - Mathf.Exp(-14 * dt));
        }
    }
}
