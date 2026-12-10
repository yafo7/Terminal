using System.Collections;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UI;

namespace TerminalOK.Examples
{
    // InterNet: Telegram-like messenger. Friends (plus Okb on desktop) on the left, chat + video call on the right.
    // Lives on the desktop root so it keeps receiving messages while its window is closed.
    public sealed class Messenger : MonoBehaviour
    {
        public static Messenger Instance { get; private set; }
        public DesktopShell shell;
        public RectTransform contactList, contactTemplate;
        public RectTransform viewport, content;
        public RectTransform theirsTemplate, mineTemplate, photoTemplate, systemTemplate, typing;
        public Image headerFace;
        public Text headerName;
        public Button callButton;
        public GameObject stickerBar, choiceBar;
        public Button[] stickers = new Button[3];
        public Button[] choiceButtons = new Button[3];
        public Text[] choiceLabels = new Text[3];
        public string[] stickerGlyphs = { "heart", "check", "question" };
        public GlyphSet glyphs;
        public string[] faceIds = new string[0];
        public Sprite[] faceSprites = new Sprite[0];
        public string[] photoIds = new string[0];
        public Sprite[] photoSprites = new Sprite[0];
        public string Current { get; private set; } = "";
        public bool IsOpen => shell && shell.IsOpen("internet") && !shell.TerminalOpen;

        static readonly Dictionary<string, string> Names = new Dictionary<string, string> {
            { "okb", "Okb" }, { "cat", "cat" }, { "grandma", "岑奶奶" }, { "xiaoman", "小满" },
            { "zhou", "老周" }, { "tree", "老树" }, { "aiyan", "阿岩" }, { "dot", "·" } };
        static readonly Dictionary<string, string> Bodies = new Dictionary<string, string> {
            { "cat", "cat" }, { "grandma", "tv" }, { "xiaoman", "gull" }, { "zhou", "bell" }, { "tree", "tree" }, { "aiyan", "aiyan" } };
        static readonly Dictionary<string, string[]> Replies = new Dictionary<string, string[]> {
            { "okb", new[] { "嗯！", "我在呢。", "嘿嘿。", "有什么事叫我呀。" } },
            { "cat", new[] { "嗯", "知道了", "……", "别肉麻" } }, { "grandma", new[] { "好孩子", "花又长高了" } },
            { "xiaoman", new[] { "嘿嘿", "阿青也说你好" } }, { "zhou", new[] { "好", "收到" } }, { "tree", new[] { "……" } },
            { "aiyan", new[] { "嗯嗯", "谢谢" } }, { "dot", new[] { "." } } };
        public static string NameOf(string id) => Names.TryGetValue(id, out var n) ? n : id;
        public static string ContactOfBody(string body)
        {
            foreach (var pair in Bodies) if (pair.Value == body) return pair.Key;
            return "cat";
        }

        readonly Dictionary<string, RectTransform> rows = new Dictionary<string, RectTransform>();
        readonly List<RectTransform> bubbles = new List<RectTransform>();
        float cursorY, lastPpu, target;
        Font font;
        bool choicesVisible;

        void OnEnable() { Instance = this; ChatLog.Arrived += OnArrived; }
        void OnDisable() { if (Instance == this) Instance = null; ChatLog.Arrived -= OnArrived; }
        void Start()
        {
            font = IslandSession.DialogueFont();
            foreach (var t in GetComponentsInChildren<Text>(true)) t.font = font;
            foreach (var t in new[] { theirsTemplate, mineTemplate, photoTemplate, systemTemplate, contactTemplate }) t.gameObject.SetActive(false);
            for (int i = 0; i < stickers.Length; i++) {
                int k = i;
                stickers[i].onClick.AddListener(() => Sticker(stickerGlyphs[k]));
            }
            for (int i = 0; i < choiceButtons.Length; i++) {
                int k = i;
                choiceButtons[i].onClick.AddListener(() => PickChoice(k));
            }
            if (choiceBar) choiceBar.SetActive(false);
            callButton.onClick.AddListener(Call);
            RefreshContacts();
            Select(IslandSession.OkbPlace == 0 ? "okb" : (IslandSession.Contacts.Count > 0 ? IslandSession.Contacts[0] : "cat"));
        }

        public Sprite Face(string id)
        {
            if (id == "okb" && IslandSession.Has("wish1.done") && glyphs) {
                var f = glyphs.Get("okbflower");
                if (f) return f;
            }
            for (int i = 0; i < faceIds.Length; i++) if (faceIds[i] == id) return faceSprites[i];
            return null;
        }
        Sprite PhotoSprite(string id)
        {
            for (int i = 0; i < photoIds.Length; i++) if (photoIds[i] == id) return photoSprites[i];
            return glyphs ? glyphs.Get(id) : null;
        }

        List<string> OrderedContacts()
        {
            var ids = new List<string>();
            if (IslandSession.OkbPlace == 0) ids.Add("okb");
            foreach (var id in IslandSession.Contacts) if (id != "okb" && !ids.Contains(id)) ids.Add(id);
            if (!ids.Contains("cat") && IslandSession.CatMet) ids.Insert(ids.Count > 0 && ids[0] == "okb" ? 1 : 0, "cat");
            return ids;
        }

        void RefreshContacts()
        {
            var ids = OrderedContacts();
            foreach (var pair in rows) pair.Value.gameObject.SetActive(ids.Contains(pair.Key));
            for (int i = 0; i < ids.Count; i++) {
                string id = ids[i];
                if (!rows.TryGetValue(id, out var row)) {
                    row = Instantiate(contactTemplate, contactList);
                    row.gameObject.SetActive(true);
                    row.name = "Contact " + id;
                    row.Find("Name").GetComponent<Text>().text = NameOf(id);
                    row.GetComponent<Button>().onClick.AddListener(() => Select(id));
                    rows[id] = row;
                    row.gameObject.AddComponent<UIPop>();
                }
                row.gameObject.SetActive(true);
                row.Find("Face").GetComponent<Image>().sprite = Face(id);
                row.anchoredPosition = new Vector2(0, -8 - i * 64);
                var last = ChatLog.Last(id);
                row.Find("Preview").GetComponent<Text>().text = last == null ? "" : last.image != null && last.text.Length == 0 ? "▣" : last.text;
                row.Find("Unread").gameObject.SetActive(ChatLog.Unread(id) > 0 && !(id == Current && IsOpen));
                row.GetComponent<Image>().color = id == Current ? new Color(.86f, .91f, .84f) : new Color(.95f, .93f, .86f);
            }
        }

        public void Select(string id)
        {
            Current = id;
            foreach (var b in bubbles) if (b) Destroy(b.gameObject);
            bubbles.Clear();
            cursorY = 12;
            headerFace.sprite = Face(id);
            headerName.text = NameOf(id);
            foreach (var m in ChatLog.Thread(id)) Append(m, false);
            if (IsOpen) ChatLog.Read(id);
            RefreshContacts();
            Scroll(true);
        }

        public void ShowChoices(string[] options)
        {
            if (!choiceBar) return;
            choicesVisible = true;
            if (stickerBar) stickerBar.SetActive(false);
            choiceBar.SetActive(true);
            for (int i = 0; i < choiceButtons.Length; i++) {
                bool on = options != null && i < options.Length;
                choiceButtons[i].gameObject.SetActive(on);
                if (on && choiceLabels[i]) choiceLabels[i].text = options[i];
            }
            if (IslandSession.OkbPlace == 0) Select("okb");
            shell.Open("internet");
        }
        public void HideChoices()
        {
            choicesVisible = false;
            if (choiceBar) choiceBar.SetActive(false);
            if (stickerBar) stickerBar.SetActive(true);
        }
        void PickChoice(int index)
        {
            HideChoices();
            IslandTerminal.Instance?.Pick(index);
        }

        void OnArrived(ChatLog.Message m)
        {
            if (string.IsNullOrEmpty(Current)) Current = m.contact;
            if (m.contact == Current) {
                Append(m, true);
                Scroll(false);
                if (IsOpen) ChatLog.Read(m.contact);
            }
            if (!m.mine && !(IsOpen && m.contact == Current)) shell.Toast(m.contact, m.image != null && m.text.Length == 0 ? "▣" : m.text, Face(m.contact));
            RefreshContacts();
        }

        void Append(ChatLog.Message m, bool animate)
        {
            float width = content.rect.width;
            RectTransform b;
            if (m.system) {
                b = Make(systemTemplate);
                var text = b.GetComponentInChildren<Text>(); text.text = m.text;
                b.sizeDelta = new Vector2(width - 40, 26);
                b.anchoredPosition = new Vector2(20, -cursorY);
                cursorY += 34;
            } else if (m.image != null) {
                b = Make(photoTemplate);
                var pic = b.Find("Picture").GetComponent<Image>();
                pic.sprite = PhotoSprite(m.image); pic.preserveAspect = true;
                b.anchoredPosition = new Vector2(m.mine ? width - b.sizeDelta.x - 14 : 14, -cursorY);
                cursorY += b.sizeDelta.y + 10;
                if (m.text.Length > 0) { bubbles.Add(b); if (animate) b.gameObject.AddComponent<UIPop>(); b = Bubble(m.mine, m.text, width); }
            } else b = Bubble(m.mine, m.text, width);
            bubbles.Add(b);
            if (animate) b.gameObject.AddComponent<UIPop>();
        }
        RectTransform Bubble(bool mine, string s, float width)
        {
            var b = Make(mine ? mineTemplate : theirsTemplate);
            var text = b.GetComponentInChildren<Text>();
            text.text = s;
            float max = Mathf.Min(360, width - 90);
            var line = text.GetGenerationSettings(new Vector2(max, 0));
            line.horizontalOverflow = HorizontalWrapMode.Overflow;
            float single = text.cachedTextGeneratorForLayout.GetPreferredWidth(s, line) / text.pixelsPerUnit;
            float w = Mathf.Min(max, single + 18);
            var settings = text.GetGenerationSettings(new Vector2(w, 0));
            settings.horizontalOverflow = HorizontalWrapMode.Wrap;
            float h = text.cachedTextGeneratorForLayout.GetPreferredHeight(s, settings) / text.pixelsPerUnit;
            b.sizeDelta = new Vector2(w + 28, Mathf.Max(38, h + 20));
            b.anchoredPosition = new Vector2(mine ? width - b.sizeDelta.x - 14 : 14, -cursorY);
            cursorY += b.sizeDelta.y + 8;
            return b;
        }
        RectTransform Make(RectTransform template)
        {
            var b = Instantiate(template, content);
            b.gameObject.SetActive(true);
            return b;
        }
        void Scroll(bool snap)
        {
            content.sizeDelta = new Vector2(content.sizeDelta.x, cursorY + 18);
            target = Mathf.Max(0, cursorY + 18 - viewport.rect.height);
            if (snap) content.anchoredPosition = new Vector2(0, target);
        }

        public void RefreshLayout()
        {
            if (headerName) lastPpu = headerName.pixelsPerUnit;
            if (!string.IsNullOrEmpty(Current)) Select(Current);
        }

        bool InviteCall(string id)
        {
            if (!IslandSession.Seeing || !Bodies.ContainsKey(id)) return false;
            if (id == "cat") return !IslandSession.Thanked || IslandSession.Has("lastwalk");
            string[] order = { "", "grandma", "xiaoman", "zhou", "tree", "aiyan" };
            int n = System.Array.IndexOf(order, id);
            return n >= 1 && IslandSession.Has("wish" + n + ".read") && !IslandSession.Has("wish" + n + ".done");
        }

        void Update()
        {
            if (headerName && !Mathf.Approximately(headerName.pixelsPerUnit, lastPpu)) RefreshLayout();
            if (IsOpen && shell.IsFocused("internet") && Mathf.Abs(Input.mouseScrollDelta.y) > .01f) {
                float maxScroll = Mathf.Max(0, cursorY + 18 - viewport.rect.height);
                target = Mathf.Clamp(target - Input.mouseScrollDelta.y * 42f, 0, maxScroll);
            }
            content.anchoredPosition = Vector2.Lerp(content.anchoredPosition, new Vector2(0, target), 1 - Mathf.Exp(-10 * Time.unscaledDeltaTime));
            bool typingNow = ChatLog.IsTyping(Current);
            typing.gameObject.SetActive(typingNow);
            if (typingNow) {
                typing.anchoredPosition = new Vector2(14, -cursorY);
                for (int i = 0; i < typing.childCount; i++)
                    typing.GetChild(i).localPosition = new Vector3(typing.GetChild(i).localPosition.x, 4 * Mathf.Max(0, Mathf.Sin(Time.unscaledTime * 8 - i * .8f)), 0);
                target = Mathf.Max(target, cursorY + 52 - viewport.rect.height);
            }
            var ordered = OrderedContacts();
            if (rows.Count != ordered.Count) RefreshContacts();
            if (IsOpen && ChatLog.Unread(Current) > 0) { ChatLog.Read(Current); RefreshContacts(); }
            bool canCall = IslandSession.Seeing && Bodies.ContainsKey(Current);
            callButton.gameObject.SetActive(canCall);
            if (canCall) {
                bool invite = InviteCall(Current);
                callButton.transform.localScale = Vector3.one * (invite ? 1 + .07f * Mathf.Sin(Time.unscaledTime * 5) : 1);
            }
            if (choicesVisible && IslandTerminal.Instance && !IslandTerminal.Instance.AwaitingChoice) HideChoices();
        }

        public void Sticker(string glyph)
        {
            if (string.IsNullOrEmpty(Current)) return;
            ChatLog.Add(Current, true, "", glyph);
            StartCoroutine(Reply(Current));
        }
        IEnumerator Reply(string id)
        {
            if (id == ChatLog.TypingContact) yield break;
            yield return new WaitForSecondsRealtime(.6f);
            ChatLog.Typing(id, 1.2f);
            yield return new WaitForSecondsRealtime(1.1f);
            var list = Replies.TryGetValue(id, out var r) ? r : new[] { "……" };
            ChatLog.Add(id, false, list[Random.Range(0, list.Length)]);
            ChatLog.Typing(id, 0);
        }
        public void Call()
        {
            if (!Bodies.TryGetValue(Current, out var body) || IslandTerminal.Instance == null) return;
            if (!IslandTerminal.Instance.VideoCall(body)) shell.Nudge("internet");
        }
    }
}
