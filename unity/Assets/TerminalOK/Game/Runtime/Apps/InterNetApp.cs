using System.Collections.Generic;
using TerminalOK.Game.Core;
using UnityEngine;
using UnityEngine.UI;

namespace TerminalOK.Game.Runtime
{
    // Telegram-style cross-era messenger. Never reveals era/timestamp in chat.
    // Top-right call controls: [Phone Button] + [Diamond Item Slot] with visual rejection animations.
    public sealed class InterNetApp : MonoBehaviour
    {
        public RectTransform contactListRoot;
        public Text activeNameText;
        public Image activeAvatarImage;
        public RectTransform messageListRoot;
        public ScrollRect messageScroll;
        public RectTransform replyBarRoot;
        public Button callButton;
        public Image callButtonImage;
        public Button itemSlotButton;
        public Image itemSlotBg;
        public Image itemSlotIcon;
        public Text itemSlotLabel;
        public GameObject itemPickerPanel;
        public RectTransform itemPickerRoot;
        public AudioSource sfx;

        GameContext ctx;
        InterNetService interNet;
        CallService callService;

        CharacterDef selectedContact;
        ItemDef slottedItem;

        float shakeTimer;
        float flashSlotTimer;
        Vector2 callBtnRestPos;
        bool hasCallRestPos;
        AudioClip rejectClip, disconnectClip;

        readonly List<GameObject> spawnedContacts = new List<GameObject>();
        readonly List<GameObject> spawnedMessages = new List<GameObject>();
        readonly List<GameObject> spawnedReplies = new List<GameObject>();
        readonly List<GameObject> spawnedPicker = new List<GameObject>();

        public CharacterDef SelectedContact => selectedContact;
        public ItemDef SlottedItem => slottedItem;

        void Awake()
        {
            rejectClip = GameFonts.MakeTone("RejectCall", 240f, 180f, 0.14f, 0.08f);
            disconnectClip = GameFonts.MakeTone("NotPresentTone", 440f, 220f, 0.32f, 0.10f);
            if (callButton != null)
            {
                callBtnRestPos = ((RectTransform)callButton.transform).anchoredPosition;
                hasCallRestPos = true;
            }
        }

        public void Initialize(GameContext context, InterNetService netService, CallService calls)
        {
            ctx = context;
            interNet = netService;
            callService = calls;

            if (activeNameText != null) activeNameText.font = GameFonts.UI;
            if (itemSlotLabel != null) itemSlotLabel.font = GameFonts.UI;

            if (callButton != null)
            {
                callButton.onClick.RemoveAllListeners();
                callButton.onClick.AddListener(() => TryStartCallFromUI());
            }
            if (itemSlotButton != null)
            {
                itemSlotButton.onClick.RemoveAllListeners();
                itemSlotButton.onClick.AddListener(ToggleItemPicker);
            }
            if (itemPickerPanel != null) itemPickerPanel.SetActive(false);

            if (interNet != null)
            {
                interNet.ContactsRefreshed += RefreshContacts;
                interNet.ThreadUpdated += HandleThreadUpdated;
            }
            if (callService != null) callService.CallRejected += HandleCallRejected;
            ctx.ItemAdded += _ => RefreshCallHeader();
            ctx.CarryChanged += _ => RefreshCallHeader();
            ctx.LoopReset += HandleLoopReset;

            RefreshContacts();
        }

        void HandleLoopReset()
        {
            if (slottedItem != null && !ctx.OwnsItem(slottedItem.id))
                slottedItem = null;
            RefreshContacts();
            RefreshMessages();
            RefreshCallHeader();
        }

        void HandleThreadUpdated(CharacterDef who)
        {
            RefreshContacts();
            if (selectedContact == who) RefreshMessages();
        }

        public void SelectContact(CharacterDef who)
        {
            selectedContact = who;
            if (who != null) ctx.Loop.Chats.MarkRead(who.id);
            RefreshContacts();
            RefreshMessages();
            RefreshCallHeader();
        }

        public void SetSlottedItem(ItemDef item)
        {
            slottedItem = item;
            if (itemPickerPanel != null) itemPickerPanel.SetActive(false);
            RefreshCallHeader();
        }

        public CommandResult TryStartCallFromUI()
        {
            string whoId = selectedContact != null ? selectedContact.id : "";
            string itemId = slottedItem != null ? slottedItem.id : "";
            return ctx.Bus.Run(new StartCallCommand(whoId, itemId));
        }

        void HandleCallRejected(CharacterDef who, ItemDef item, CallBlock reason)
        {
            switch (reason)
            {
                case CallBlock.NoContact:
                    shakeTimer = 0.35f;
                    if (sfx != null && rejectClip != null) sfx.PlayOneShot(rejectClip);
                    break;
                case CallBlock.NoItem:
                    flashSlotTimer = 0.45f;
                    if (sfx != null && rejectClip != null) sfx.PlayOneShot(rejectClip);
                    break;
                case CallBlock.NotPresent:
                    shakeTimer = 0.45f;
                    if (sfx != null && disconnectClip != null) sfx.PlayOneShot(disconnectClip);
                    break;
            }
        }

        void ToggleItemPicker()
        {
            if (itemPickerPanel == null || itemPickerRoot == null) return;
            bool next = !itemPickerPanel.activeSelf;
            itemPickerPanel.SetActive(next);
            if (!next) return;

            for (int i = 0; i < spawnedPicker.Count; i++)
                if (spawnedPicker[i] != null) Destroy(spawnedPicker[i]);
            spawnedPicker.Clear();

            var owned = ctx.GetAllOwnedItems();
            if (owned.Count == 0)
            {
                CreatePickerRow("(empty)", null);
                return;
            }
            for (int i = 0; i < owned.Count; i++)
            {
                var it = owned[i];
                string prefix = ctx.Persistent.Note.IsCarried(it.id) ? "★ " : "◇ ";
                CreatePickerRow(prefix + it.displayName, it);
            }
        }

        void CreatePickerRow(string label, ItemDef item)
        {
            var go = new GameObject("Pick_" + label, typeof(RectTransform), typeof(Image), typeof(Button), typeof(LayoutElement));
            go.transform.SetParent(itemPickerRoot, false);
            go.GetComponent<LayoutElement>().preferredHeight = 30f;
            go.GetComponent<Image>().color = new Color(0.95f, 0.94f, 0.89f, 1f);

            var tGo = new GameObject("Text", typeof(RectTransform), typeof(Text));
            tGo.transform.SetParent(go.transform, false);
            var tr = (RectTransform)tGo.transform;
            tr.anchorMin = Vector2.zero; tr.anchorMax = Vector2.one;
            tr.offsetMin = new Vector2(8f, 2f); tr.offsetMax = new Vector2(-8f, -2f);
            var txt = tGo.GetComponent<Text>();
            txt.font = GameFonts.UI;
            txt.fontSize = 14;
            txt.alignment = TextAnchor.MiddleLeft;
            txt.color = new Color(0.16f, 0.18f, 0.17f, 1f);
            txt.text = label;

            var captured = item;
            go.GetComponent<Button>().onClick.AddListener(() => SetSlottedItem(captured));
            spawnedPicker.Add(go);
        }

        public void RefreshContacts()
        {
            if (ctx == null || contactListRoot == null || interNet == null) return;
            for (int i = 0; i < spawnedContacts.Count; i++)
                if (spawnedContacts[i] != null) Destroy(spawnedContacts[i]);
            spawnedContacts.Clear();

            var contacts = interNet.GetKnownContacts();
            if (selectedContact == null && contacts.Count > 0)
                selectedContact = contacts[0];

            for (int i = 0; i < contacts.Count; i++)
            {
                var ch = contacts[i];
                bool isSelected = ch == selectedContact;
                bool unread = ctx.Loop.Chats.UnreadContacts.Contains(ch.id);

                var row = new GameObject("Contact_" + ch.id, typeof(RectTransform), typeof(Image), typeof(Button), typeof(LayoutElement));
                row.transform.SetParent(contactListRoot, false);
                row.GetComponent<LayoutElement>().preferredHeight = 46f;
                row.GetComponent<Image>().color = isSelected
                    ? new Color(0.80f, 0.88f, 0.82f, 1f)
                    : new Color(0.94f, 0.93f, 0.88f, 1f);

                if (ch.portrait != null)
                {
                    var avGo = new GameObject("Avatar", typeof(RectTransform), typeof(Image));
                    avGo.transform.SetParent(row.transform, false);
                    var ar = (RectTransform)avGo.transform;
                    ar.anchorMin = new Vector2(0f, 0.5f); ar.anchorMax = new Vector2(0f, 0.5f);
                    ar.sizeDelta = new Vector2(32f, 32f);
                    ar.anchoredPosition = new Vector2(24f, 0f);
                    avGo.GetComponent<Image>().sprite = ch.portrait;
                }

                var labelGo = new GameObject("Name", typeof(RectTransform), typeof(Text));
                labelGo.transform.SetParent(row.transform, false);
                var lr = (RectTransform)labelGo.transform;
                lr.anchorMin = Vector2.zero; lr.anchorMax = Vector2.one;
                lr.offsetMin = new Vector2(48f, 4f); lr.offsetMax = new Vector2(-10f, -4f);
                var txt = labelGo.GetComponent<Text>();
                txt.font = GameFonts.UI;
                txt.fontSize = 15;
                txt.alignment = TextAnchor.MiddleLeft;
                txt.color = new Color(0.14f, 0.16f, 0.15f, 1f);
                txt.text = (unread ? "● " : "") + ch.displayName;

                var captured = ch;
                row.GetComponent<Button>().onClick.AddListener(() => SelectContact(captured));
                spawnedContacts.Add(row);
            }

            RefreshMessages();
            RefreshCallHeader();
        }

        void RefreshMessages()
        {
            if (ctx == null || messageListRoot == null) return;
            for (int i = 0; i < spawnedMessages.Count; i++)
                if (spawnedMessages[i] != null) Destroy(spawnedMessages[i]);
            spawnedMessages.Clear();

            for (int i = 0; i < spawnedReplies.Count; i++)
                if (spawnedReplies[i] != null) Destroy(spawnedReplies[i]);
            spawnedReplies.Clear();

            if (selectedContact == null) return;
            var records = ctx.Loop.Chats.GetThread(selectedContact.id);
            for (int i = 0; i < records.Count; i++)
            {
                var r = records[i];
                var bubble = new GameObject("Msg_" + i, typeof(RectTransform), typeof(Image), typeof(LayoutElement));
                bubble.transform.SetParent(messageListRoot, false);
                bubble.GetComponent<Image>().color = r.FromPlayer
                    ? new Color(0.82f, 0.94f, 0.84f, 1f)
                    : new Color(0.98f, 0.97f, 0.93f, 1f);

                var tGo = new GameObject("Text", typeof(RectTransform), typeof(Text));
                tGo.transform.SetParent(bubble.transform, false);
                var tr = (RectTransform)tGo.transform;
                tr.anchorMin = Vector2.zero; tr.anchorMax = Vector2.one;
                tr.offsetMin = new Vector2(12f, 8f); tr.offsetMax = new Vector2(-12f, -8f);
                var txt = tGo.GetComponent<Text>();
                txt.font = GameFonts.UI;
                txt.fontSize = 15;
                txt.color = new Color(0.14f, 0.16f, 0.15f, 1f);
                txt.alignment = r.FromPlayer ? TextAnchor.MiddleRight : TextAnchor.MiddleLeft;
                txt.text = r.Text;

                int lines = Mathf.Max(1, Mathf.CeilToInt((r.Text ?? "").Length / 24f));
                bubble.GetComponent<LayoutElement>().preferredHeight = 20f + lines * 22f;
                spawnedMessages.Add(bubble);
            }

            // Quick reply buttons if thread defines replies
            var threadDef = selectedContact.chatThread != null
                ? selectedContact.chatThread
                : ctx.Database.FindChatThread(selectedContact.id);
            if (threadDef != null && replyBarRoot != null)
            {
                for (int i = 0; i < threadDef.replies.Count; i++)
                {
                    var opt = threadDef.replies[i];
                    if (opt == null) continue;
                    if (ctx.Loop.Chats.DeliveredIds.Contains(selectedContact.id + "::p_" + opt.id)) continue;
                    if (!ConditionEvaluator.Evaluate(opt.condition, ctx)) continue;

                    var btnGo = new GameObject("Reply_" + opt.id, typeof(RectTransform), typeof(Image), typeof(Button), typeof(LayoutElement));
                    btnGo.transform.SetParent(replyBarRoot, false);
                    btnGo.GetComponent<Image>().color = new Color(0.84f, 0.92f, 0.85f, 1f);
                    btnGo.GetComponent<LayoutElement>().preferredWidth = 170f;
                    btnGo.GetComponent<LayoutElement>().preferredHeight = 30f;

                    var tGo = new GameObject("Label", typeof(RectTransform), typeof(Text));
                    tGo.transform.SetParent(btnGo.transform, false);
                    var tr = (RectTransform)tGo.transform;
                    tr.anchorMin = Vector2.zero; tr.anchorMax = Vector2.one;
                    var txt = tGo.GetComponent<Text>();
                    txt.font = GameFonts.UI;
                    txt.fontSize = 13;
                    txt.alignment = TextAnchor.MiddleCenter;
                    txt.color = new Color(0.12f, 0.18f, 0.14f, 1f);
                    txt.text = opt.label;

                    string charId = selectedContact.id;
                    string replyId = opt.id;
                    btnGo.GetComponent<Button>().onClick.AddListener(() =>
                    {
                        ctx.Bus.Run(new SendChatReplyCommand(charId, replyId));
                        RefreshMessages();
                    });
                    spawnedReplies.Add(btnGo);
                }
            }

            if (messageScroll != null)
            {
                Canvas.ForceUpdateCanvases();
                messageScroll.verticalNormalizedPosition = 0f;
            }
        }

        void RefreshCallHeader()
        {
            if (activeNameText != null)
                activeNameText.text = selectedContact != null ? selectedContact.displayName : "";
            if (activeAvatarImage != null)
            {
                activeAvatarImage.sprite = selectedContact != null ? selectedContact.portrait : null;
                activeAvatarImage.enabled = selectedContact != null && selectedContact.portrait != null;
            }

            if (slottedItem != null && !ctx.OwnsItem(slottedItem.id))
                slottedItem = null;

            if (itemSlotIcon != null)
            {
                itemSlotIcon.sprite = slottedItem != null ? slottedItem.icon : null;
                itemSlotIcon.enabled = slottedItem != null && slottedItem.icon != null;
            }
            if (itemSlotLabel != null)
                itemSlotLabel.text = slottedItem != null ? slottedItem.displayName : "◇";

            bool canCall = selectedContact != null && slottedItem != null &&
                ctx.CallResolver.Resolve(selectedContact, slottedItem, ctx, out _) != null;

            if (callButtonImage != null)
                callButtonImage.color = canCall
                    ? new Color(0.18f, 0.78f, 0.34f, 1f)
                    : new Color(0.70f, 0.73f, 0.71f, 1f);
        }

        void Update()
        {
            if (shakeTimer > 0f && callButton != null && hasCallRestPos)
            {
                shakeTimer = Mathf.Max(0f, shakeTimer - Time.unscaledDeltaTime);
                float offset = Mathf.Sin(shakeTimer * 48f) * 5f * (shakeTimer / 0.45f);
                ((RectTransform)callButton.transform).anchoredPosition = callBtnRestPos + new Vector2(offset, 0f);
                if (shakeTimer <= 0f) ((RectTransform)callButton.transform).anchoredPosition = callBtnRestPos;
            }

            if (flashSlotTimer > 0f && itemSlotBg != null)
            {
                flashSlotTimer = Mathf.Max(0f, flashSlotTimer - Time.unscaledDeltaTime);
                float blink = Mathf.Abs(Mathf.Sin(flashSlotTimer * 24f));
                itemSlotBg.color = Color.Lerp(new Color(0.86f, 0.85f, 0.79f, 1f), new Color(0.95f, 0.55f, 0.48f, 1f), blink);
                if (flashSlotTimer <= 0f) itemSlotBg.color = new Color(0.86f, 0.85f, 0.79f, 1f);
            }
        }
    }
}
