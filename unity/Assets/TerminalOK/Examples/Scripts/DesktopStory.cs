using UnityEngine;
using UnityEngine.UI;

namespace TerminalOK.Examples
{
    // The wordless desktop around the workbench: Okb's face, your cursor face, friends, the wish board, keepsakes.
    public sealed class DesktopStory : MonoBehaviour
    {
        public WorkbenchDesktop board;
        public Material tone;
        public RectTransform okb;
        public Image okbFace, eyeLeft, eyeRight, mouth, flower;
        public Sprite mouthIdle, mouthHappy, mouthOpen;
        public Image cursorBlock;
        public Image[] contactSlots = new Image[7];
        public Sprite[] contactFaces = new Sprite[7];          // cat, grandma, xiaoman, zhou, tree, aiyan, dot
        public GameObject boardButton;
        public RectTransform boardPanel;
        public Image[] cardGlyphs = new Image[15];
        public Image[] cardStamps = new Image[5];
        public GameObject[] cards = new GameObject[5];
        public Sprite stampCheck, stampHeart;
        public GlyphSet glyphs;
        public Image[] keepsakes = new Image[6];
        public Image[] bayCovers = new Image[4];
        public Button worldButton;
        public ExampleSceneLink worldLink;

        static readonly string[] ContactIds = { "cat", "grandma", "xiaoman", "zhou", "tree", "aiyan", "dot" };
        static readonly string[][] CardText = {
            new[] { "elder", "flower", "question" }, new[] { "child", "arrows", "island" }, new[] { "bell", "arrow", "hospital" },
            new[] { "rings", "rings", "rings" }, new[] { "pot", "cross", "tear" } };
        float gray, appear, happyUntil, blinkAt, blinkUntil;
        bool wasColor;
        Vector2 eyeL, eyeR;

        void Start()
        {
            gray = WorkbenchSession.ColorOn ? 0 : 1;
            wasColor = WorkbenchSession.ColorOn;
            foreach (var g in GetComponentsInChildren<Graphic>(true)) if (g.material == g.defaultMaterial) g.material = tone;
            eyeL = eyeLeft.rectTransform.anchoredPosition; eyeR = eyeRight.rectTransform.anchoredPosition;
            appear = IslandSession.Has("desk.seen") ? 1 : 0;
            IslandSession.Mark("desk.seen");
            foreach (var part in board.parts) if (part) part.gameObject.SetActive(IslandSession.Owns(part.kind));
            for (int i = 0; i < bayCovers.Length; i++) {
                bool open = false;
                foreach (var part in board.parts) if (part && IslandSession.Owns(part.kind) && WorkbenchSession.Bay(part.kind) == i) open = true;
                if (bayCovers[i]) bayCovers[i].enabled = !open;
            }
            for (int i = 0; i < contactSlots.Length; i++) {
                bool show = i == 0 ? IslandSession.CatMet && IslandSession.Internet : IslandSession.Internet && IslandSession.Contacts.Contains(ContactIds[i]);
                contactSlots[i].transform.parent.gameObject.SetActive(show);
                contactSlots[i].sprite = contactFaces[i];
            }
            boardButton.SetActive(IslandSession.Has("board"));
            if (!boardButton.activeSelf) {
                // Before the board exists the dock keeps its original three applications.
                var dock = (RectTransform)boardButton.transform.parent;
                dock.sizeDelta = new Vector2(284, dock.sizeDelta.y); dock.anchoredPosition += Vector2.right * 45;
                foreach (RectTransform child in dock) if (child.name == "Enamel" || child.name == "Lip") child.sizeDelta = new Vector2(284, child.sizeDelta.y);
            }
            boardPanel.gameObject.SetActive(false);
            for (int n = 0; n < 5; n++) {
                bool open = IslandSession.Has("wish" + (n + 1) + ".open");
                cards[n].SetActive(open);
                for (int k = 0; k < 3; k++) cardGlyphs[n * 3 + k].sprite = glyphs.Get(CardText[n][k]);
                bool done = IslandSession.Has("wish" + (n + 1) + ".done");
                cardStamps[n].enabled = done;
                cardStamps[n].sprite = n == 4 ? stampHeart : stampCheck;
            }
            bool[] kept = { IslandSession.Thanked, Done(1), Done(2), Done(3), Done(4), Done(5) };
            for (int i = 0; i < keepsakes.Length; i++) keepsakes[i].enabled = kept[i];
            worldButton.interactable = IslandSession.Seeing;
            worldLink.sceneName = IslandSession.BodyScene;
            okb.gameObject.SetActive(IslandSession.OkbPlace == 0);
            flower.enabled = Done(1);
            blinkAt = Time.time + 2;
        }
        static bool Done(int n) => IslandSession.Has("wish" + n + ".done");

        public void ToggleBoard() { boardPanel.gameObject.SetActive(!boardPanel.gameObject.activeSelf); }

        void Update()
        {
            gray = Mathf.MoveTowards(gray, WorkbenchSession.ColorOn ? 0 : 1, Time.unscaledDeltaTime * 1.6f);
            tone.SetFloat("_Gray", gray);
            if (WorkbenchSession.ColorOn && !wasColor) {
                happyUntil = Time.time + 2.5f;
                if (!IslandSession.Has("desk.colored")) { IslandSession.Mark("desk.colored"); IslandSession.Save(); }
            }
            wasColor = WorkbenchSession.ColorOn;
            if (!WorkbenchSession.AnyInserted && IslandSession.Goal == "Cards") IslandSession.Save();

            appear = Mathf.MoveTowards(appear, 1, Time.unscaledDeltaTime * .7f);
            foreach (var g in new Graphic[] { okbFace, eyeLeft, eyeRight, mouth, flower }) { var c = g.color; c.a = appear; g.color = c; }

            // Okb looks for you: her eyes follow the pointer, and the window edge when it leaves.
            Vector2 mouse = Input.mousePosition;
            bool inside = mouse.x >= 0 && mouse.y >= 0 && mouse.x <= Screen.width && mouse.y <= Screen.height;
            var cam = GetComponentInParent<Canvas>().worldCamera;
            Vector2 center = RectTransformUtility.WorldToScreenPoint(cam, okbFace.rectTransform.position);
            Vector2 dir = ((inside ? mouse : new Vector2(Mathf.Clamp(mouse.x, 0, Screen.width), Mathf.Clamp(mouse.y, 0, Screen.height))) - center);
            Vector2 offset = dir.sqrMagnitude > 1 ? dir.normalized * Mathf.Min(3.5f, dir.magnitude * .02f) : Vector2.zero;
            eyeLeft.rectTransform.anchoredPosition = eyeL + offset;
            eyeRight.rectTransform.anchoredPosition = eyeR + offset;
            if (Time.time > blinkAt) { blinkUntil = Time.time + .12f; blinkAt = Time.time + Random.Range(2.5f, 5f); }
            float lid = Time.time < blinkUntil ? .2f : 1;
            eyeLeft.rectTransform.localScale = eyeRight.rectTransform.localScale = new Vector3(1, lid, 1);
            bool petted = inside && dir.magnitude < okbFace.rectTransform.rect.width * .5f;
            mouth.sprite = Time.time < happyUntil || petted ? mouthHappy : mouthIdle;
            if (petted) { eyeLeft.rectTransform.localScale = eyeRight.rectTransform.localScale = new Vector3(1, .35f, 1); }

            cursorBlock.enabled = (Time.unscaledTime % 1.2f) < .6f;
        }
    }
}
