using TerminalOK.Game.Core;
using UnityEngine;
using UnityEngine.UI;

namespace TerminalOK.Game.Runtime
{
    // CallWindow: viewfinder frame, pulsing red REC dot, dialing rings + static snow transition,
    // NO era/timestamp label (v0.43), hover-reveal bottom-center Hangup button, Maximize toggle,
    // plus bottom DialoguePanel and right slide-in ItemPanel.
    public sealed class CallWindow : MonoBehaviour
    {
        public GameWindow window;
        public Image liveRecDot;
        public GameObject dialingOverlay;
        public Image dialRingA;
        public Image dialRingB;
        public Image staticNoiseOverlay;
        public Button hangupButton;
        public CanvasGroup hangupGroup;
        public Button carryUseButton;
        public Text carryUseLabel;
        public ViewDialoguePanel dialoguePanel;
        public ViewItemPanel itemPanel;
        public AudioSource sfx;

        GameContext ctx;
        CallService callService;
        ViewHost viewHost;

        bool hoveringScreen;
        bool activeCoolJitter;
        float staticFade;
        AudioClip ringTone, connectTone, hangupTone;

        public bool IsVisible => window != null ? window.IsOpen : gameObject.activeSelf;

        void Awake()
        {
            ringTone = GameFonts.MakeTone("DialRing", 440f, 520f, 0.34f, 0.09f);
            connectTone = GameFonts.MakeTone("DialConnect", 523f, 784f, 0.18f, 0.11f);
            hangupTone = GameFonts.MakeTone("DialHangup", 350f, 220f, 0.16f, 0.10f);
            if (carryUseLabel != null) carryUseLabel.font = GameFonts.UI;
        }

        public void Initialize(GameContext context, CallService calls, ViewHost host, DialogueRunner dialogue)
        {
            ctx = context;
            callService = calls;
            viewHost = host;

            if (dialoguePanel != null) dialoguePanel.Initialize(dialogue);
            if (hangupButton != null)
            {
                hangupButton.onClick.RemoveAllListeners();
                hangupButton.onClick.AddListener(OnHangUpClicked);
            }
            if (carryUseButton != null)
            {
                carryUseButton.onClick.RemoveAllListeners();
                carryUseButton.onClick.AddListener(TryDeliverCarriedItemToView);
            }
            if (dialingOverlay != null) dialingOverlay.SetActive(false);
            if (staticNoiseOverlay != null) staticNoiseOverlay.enabled = false;
        }

        public void BeginDialTransition(ViewDef view, bool coolEraFx, bool fast)
        {
            activeCoolJitter = coolEraFx;
            if (window != null) window.OpenFrom(new Vector2(-120f, 80f));
            else gameObject.SetActive(true);

            dialoguePanel?.Hide();
            itemPanel?.HideImmediate();

            if (dialingOverlay != null) dialingOverlay.SetActive(true);
            if (staticNoiseOverlay != null)
            {
                staticNoiseOverlay.enabled = true;
                staticNoiseOverlay.color = coolEraFx
                    ? new Color(0.75f, 0.88f, 0.96f, 0.45f)
                    : new Color(0.92f, 0.92f, 0.92f, 0.35f);
            }
            if (!fast && sfx != null && ringTone != null) sfx.PlayOneShot(ringTone);
            RefreshCarryUseButton();
        }

        public void TickDialTransition(float elapsed, float total)
        {
            AnimateRing(dialRingA, elapsed, 0f);
            AnimateRing(dialRingB, elapsed, 0.5f);
        }

        public void FinishDialTransition(ViewDef view, bool coolEraFx)
        {
            if (dialingOverlay != null) dialingOverlay.SetActive(false);
            staticFade = 1f;
            if (sfx != null && connectTone != null) sfx.PlayOneShot(connectTone);
            RefreshCarryUseButton();
        }

        public void HideCallWindow()
        {
            dialoguePanel?.Hide();
            itemPanel?.HideImmediate();
            if (dialingOverlay != null) dialingOverlay.SetActive(false);
            if (staticNoiseOverlay != null) staticNoiseOverlay.enabled = false;
            if (window != null) window.CloseToOrigin();
            else gameObject.SetActive(false);
        }

        public void ShowItemInspect(ItemDef item, string textOverride)
        {
            itemPanel?.Show(item, textOverride);
        }

        public bool ConsumeBlockingOverlayClick()
        {
            if (itemPanel != null && itemPanel.IsShowing)
            {
                itemPanel.Hide();
                return true;
            }
            return dialoguePanel != null && dialoguePanel.IsShowing;
        }

        public void SetHoveringScreen(bool hovering) => hoveringScreen = hovering;

        void OnHangUpClicked()
        {
            if (sfx != null && hangupTone != null) sfx.PlayOneShot(hangupTone);
            ctx?.Bus.Run(new HangUpCommand());
        }

        void RefreshCarryUseButton()
        {
            if (carryUseButton == null || ctx == null) return;
            bool show = ctx.Persistent.Note.HasCap(NoteCap.Rescue) && ctx.Persistent.Note.CarriedItems.Count > 0;
            carryUseButton.gameObject.SetActive(show);
            if (show && carryUseLabel != null)
            {
                var item = ctx.Database.FindItem(ctx.Persistent.Note.CarriedItems[0]);
                carryUseLabel.text = item != null ? "★ " + item.displayName : "★";
            }
        }

        void TryDeliverCarriedItemToView()
        {
            if (ctx == null || viewHost == null || viewHost.ActiveViewRoot == null) return;
            if (ctx.Persistent.Note.CarriedItems.Count == 0) return;
            var item = ctx.Database.FindItem(ctx.Persistent.Note.CarriedItems[0]);
            if (item == null) return;
            var targets = viewHost.ActiveViewRoot.CurrentNode != null
                ? viewHost.ActiveViewRoot.CurrentNode.GetComponentsInChildren<ItemDropTarget>(true)
                : new ItemDropTarget[0];
            for (int i = 0; i < targets.Length; i++)
            {
                if (targets[i].TryAcceptItem(item, ctx))
                {
                    viewHost.ActiveViewRoot.CurrentNode?.RefreshStates(ctx);
                    break;
                }
            }
        }

        void Update()
        {
            if (!IsVisible) return;

            if (liveRecDot != null)
            {
                var c = liveRecDot.color;
                c.a = 0.45f + 0.55f * Mathf.Abs(Mathf.Sin(Time.unscaledTime * 3.2f));
                liveRecDot.color = c;
            }

            if (hangupGroup != null)
            {
                float targetAlpha = hoveringScreen ? 1f : 0.15f;
                hangupGroup.alpha = Mathf.MoveTowards(hangupGroup.alpha, targetAlpha, Time.unscaledDeltaTime * 5f);
            }

            if (staticFade > 0f && staticNoiseOverlay != null)
            {
                staticFade = Mathf.MoveTowards(staticFade, 0f, Time.unscaledDeltaTime * 3.5f);
                var c = staticNoiseOverlay.color;
                c.a = staticFade * 0.4f;
                staticNoiseOverlay.color = c;
                staticNoiseOverlay.rectTransform.anchoredPosition = new Vector2(Random.Range(-4f, 4f), Random.Range(-4f, 4f));
                if (staticFade <= 0.001f) staticNoiseOverlay.enabled = false;
            }

            if (activeCoolJitter && viewHost != null && viewHost.screenImage != null && viewHost.screenImage.enabled)
            {
                viewHost.screenImage.rectTransform.anchoredPosition = new Vector2(Random.Range(-0.8f, 0.8f), Random.Range(-0.5f, 0.5f));
            }
        }

        static void AnimateRing(Image ring, float t, float phase)
        {
            if (ring == null) return;
            float k = (t * 1.4f + phase) % 1f;
            ring.rectTransform.localScale = Vector3.one * Mathf.Lerp(0.7f, 2.2f, k);
            var c = ring.color;
            c.a = (1f - k) * 0.65f;
            ring.color = c;
        }
    }
}
