using System.Collections.Generic;
using TerminalOK.Game.Core;
using UnityEngine;
using UnityEngine.UI;

namespace TerminalOK.Game.Runtime
{
    // Warm paper/corkboard NotE window: immune to Day 7 collapse!
    // Displays sticky notes (era-colored), dashed auto-links + solid player links, Carry pocket, Rescue border glow.
    public sealed class NotEApp : MonoBehaviour
    {
        public RectTransform boardRoot;
        public NoteLinkCanvas linkCanvas;
        public NoteCarrySlot carrySlot;
        public Image rescueBorderGlow;
        public GameObject carryPickerPanel;
        public RectTransform carryPickerRoot;
        public AudioSource sfx;

        GameContext ctx;
        NoteService noteService;

        readonly Dictionary<string, NoteStickyItem> spawnedNotes = new Dictionary<string, NoteStickyItem>();
        readonly List<GameObject> spawnedCarryOptions = new List<GameObject>();
        string linkSourceTagId;
        AudioClip paperSlap;

        void Awake()
        {
            paperSlap = GameFonts.MakePaperSlap();
        }

        public void Initialize(GameContext context, NoteService service)
        {
            ctx = context;
            noteService = service;

            if (carrySlot != null) carrySlot.Clicked += ToggleCarryPicker;
            if (carryPickerPanel != null) carryPickerPanel.SetActive(false);

            if (noteService != null)
            {
                noteService.BoardChanged += RefreshBoard;
                noteService.TagPinned += HandleTagPinned;
                noteService.CapabilityUnlocked += HandleCapUnlocked;
            }
            RefreshBoard();
        }

        void HandleTagPinned(TagDef tag)
        {
            if (sfx != null && paperSlap != null) sfx.PlayOneShot(paperSlap);
            RefreshBoard(tag != null ? tag.id : null);
        }

        void HandleCapUnlocked(NoteCap cap)
        {
            if (cap == NoteCap.Carry && carrySlot != null)
                carrySlot.SetUnlocked(true, animate: true);
            RefreshBoard();
        }

        public void RefreshBoard() => RefreshBoard(null);

        public void RefreshBoard(string newlyPinnedTagId)
        {
            if (ctx == null || boardRoot == null || noteService == null) return;

            bool hasCarry = ctx.Persistent.Note.HasCap(NoteCap.Carry);
            if (carrySlot != null)
            {
                carrySlot.SetUnlocked(hasCarry, animate: false);
                ItemDef carried = ctx.Persistent.Note.CarriedItems.Count > 0
                    ? ctx.Database.FindItem(ctx.Persistent.Note.CarriedItems[0])
                    : null;
                carrySlot.SetItem(carried);
            }

            if (rescueBorderGlow != null)
                rescueBorderGlow.enabled = ctx.Persistent.Note.HasCap(NoteCap.Rescue);

            // Sync sticky notes
            var activeIds = new HashSet<string>(ctx.Persistent.Note.Tags);
            var toRemove = new List<string>();
            foreach (var kv in spawnedNotes)
                if (!activeIds.Contains(kv.Key)) toRemove.Add(kv.Key);
            foreach (var id in toRemove)
            {
                if (spawnedNotes[id] != null) Destroy(spawnedNotes[id].gameObject);
                spawnedNotes.Remove(id);
            }

            foreach (var tagId in ctx.Persistent.Note.Tags)
            {
                var tag = ctx.Database != null ? ctx.Database.FindTag(tagId) : null;
                if (tag == null) continue;
                var pos = noteService.EnsureLayoutPosition(tag.id);
                var col = noteService.GetColorForTag(tag);

                if (!spawnedNotes.TryGetValue(tag.id, out var sticky) || sticky == null)
                {
                    sticky = CreateStickyVisual(tag.id);
                    spawnedNotes[tag.id] = sticky;
                }
                sticky.Bind(tag, col, pos, tag.id == newlyPinnedTagId, HandleStickyMoved, HandleStickyClicked);
                sticky.SetSelectedHighlight(tag.id == linkSourceTagId);
            }

            RedrawLinks();
        }

        NoteStickyItem CreateStickyVisual(string tagId)
        {
            var go = new GameObject("Sticky_" + tagId, typeof(RectTransform), typeof(Image), typeof(NoteStickyItem));
            go.transform.SetParent(boardRoot, false);
            var rect = (RectTransform)go.transform;
            rect.sizeDelta = new Vector2(178f, 96f);

            var sticky = go.GetComponent<NoteStickyItem>();
            sticky.background = go.GetComponent<Image>();

            var titleGo = new GameObject("Title", typeof(RectTransform), typeof(Text));
            titleGo.transform.SetParent(go.transform, false);
            var tr = (RectTransform)titleGo.transform;
            tr.anchorMin = new Vector2(0f, 0.66f); tr.anchorMax = Vector2.one;
            tr.offsetMin = new Vector2(8f, 0f); tr.offsetMax = new Vector2(-8f, -4f);
            sticky.titleText = titleGo.GetComponent<Text>();
            sticky.titleText.fontSize = 15;
            sticky.titleText.fontStyle = FontStyle.Bold;
            sticky.titleText.color = new Color(0.18f, 0.16f, 0.13f, 1f);

            var bodyGo = new GameObject("Body", typeof(RectTransform), typeof(Text));
            bodyGo.transform.SetParent(go.transform, false);
            var br = (RectTransform)bodyGo.transform;
            br.anchorMin = Vector2.zero; br.anchorMax = new Vector2(1f, 0.66f);
            br.offsetMin = new Vector2(8f, 6f); br.offsetMax = new Vector2(-8f, 0f);
            sticky.bodyText = bodyGo.GetComponent<Text>();
            sticky.bodyText.fontSize = 13;
            sticky.bodyText.color = new Color(0.26f, 0.23f, 0.19f, 1f);

            return sticky;
        }

        void HandleStickyMoved(NoteStickyItem sticky, Vector2 pos)
        {
            ctx.Bus.Run(new MoveTagCommand(sticky.TagId, pos));
            RedrawLinks();
        }

        void HandleStickyClicked(NoteStickyItem sticky)
        {
            if (string.IsNullOrEmpty(linkSourceTagId))
            {
                linkSourceTagId = sticky.TagId;
                sticky.SetSelectedHighlight(true);
                return;
            }
            if (linkSourceTagId == sticky.TagId)
            {
                linkSourceTagId = null;
                sticky.SetSelectedHighlight(false);
                return;
            }
            string from = linkSourceTagId;
            linkSourceTagId = null;
            if (spawnedNotes.TryGetValue(from, out var prev) && prev != null)
                prev.SetSelectedHighlight(false);
            ctx.Bus.Run(new LinkTagsCommand(from, sticky.TagId));
            RedrawLinks();
        }

        void RedrawLinks()
        {
            if (linkCanvas == null || noteService == null) return;
            var specs = new List<NoteLinkCanvas.LineSpec>();

            var autoLinks = noteService.GetAutoLinks();
            for (int i = 0; i < autoLinks.Count; i++)
            {
                if (spawnedNotes.TryGetValue(autoLinks[i].a, out var a) && spawnedNotes.TryGetValue(autoLinks[i].b, out var b))
                {
                    specs.Add(new NoteLinkCanvas.LineSpec
                    {
                        A = a.Rect.anchoredPosition,
                        B = b.Rect.anchoredPosition,
                        Dashed = true,
                        Color = new Color(0.45f, 0.39f, 0.32f, 0.65f)
                    });
                }
            }

            var userLinks = noteService.GetUserLinks();
            for (int i = 0; i < userLinks.Count; i++)
            {
                if (spawnedNotes.TryGetValue(userLinks[i].a, out var a) && spawnedNotes.TryGetValue(userLinks[i].b, out var b))
                {
                    specs.Add(new NoteLinkCanvas.LineSpec
                    {
                        A = a.Rect.anchoredPosition,
                        B = b.Rect.anchoredPosition,
                        Dashed = false,
                        Color = new Color(0.18f, 0.50f, 0.28f, 0.9f)
                    });
                }
            }
            linkCanvas.SetLines(specs);
        }

        void ToggleCarryPicker()
        {
            if (carryPickerPanel == null || carryPickerRoot == null) return;
            bool next = !carryPickerPanel.activeSelf;
            carryPickerPanel.SetActive(next);
            if (!next) return;

            for (int i = 0; i < spawnedCarryOptions.Count; i++)
                if (spawnedCarryOptions[i] != null) Destroy(spawnedCarryOptions[i]);
            spawnedCarryOptions.Clear();

            var owned = ctx.GetAllOwnedItems();
            for (int i = 0; i < owned.Count; i++)
            {
                var item = owned[i];
                if (!item.carryable) continue;
                var go = new GameObject("Carry_" + item.id, typeof(RectTransform), typeof(Image), typeof(Button), typeof(LayoutElement));
                go.transform.SetParent(carryPickerRoot, false);
                go.GetComponent<LayoutElement>().preferredHeight = 28f;
                go.GetComponent<Image>().color = new Color(0.96f, 0.93f, 0.85f, 1f);

                var tGo = new GameObject("Text", typeof(RectTransform), typeof(Text));
                tGo.transform.SetParent(go.transform, false);
                var tr = (RectTransform)tGo.transform;
                tr.anchorMin = Vector2.zero; tr.anchorMax = Vector2.one;
                tr.offsetMin = new Vector2(8f, 2f); tr.offsetMax = new Vector2(-8f, -2f);
                var txt = tGo.GetComponent<Text>();
                txt.font = GameFonts.Hand;
                txt.fontSize = 14;
                txt.alignment = TextAnchor.MiddleLeft;
                txt.color = new Color(0.18f, 0.16f, 0.13f, 1f);
                txt.text = item.displayName;

                string id = item.id;
                go.GetComponent<Button>().onClick.AddListener(() =>
                {
                    ctx.Bus.Run(new CarryItemCommand(id));
                    carryPickerPanel.SetActive(false);
                });
                spawnedCarryOptions.Add(go);
            }
        }
    }
}
