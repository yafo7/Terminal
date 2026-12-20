using System.Collections.Generic;
using TerminalOK.Game.Core;
using UnityEngine;

namespace TerminalOK.Game.Runtime
{
    // Clickable interactive object inside a ViewNode: Observe / Pickup / UseItem / Dialogue / Trigger.
    [RequireComponent(typeof(BoxCollider2D))]
    public sealed class InteractHotspot : MonoBehaviour
    {
        public string hotspotId;
        public InteractKind kind = InteractKind.Observe;
        [SerializeReference] public Condition visibleCondition;
        [SerializeReference] public Condition interactCondition;
        public ItemDef item;
        public DialogueDef dialogue;
        [TextArea(2, 5)] public string observeTextOverride;
        public bool oneShot;
        [SerializeReference] public List<Effect> onInteract = new List<Effect>();

        public bool IsVisible(GameContext ctx)
        {
            if (oneShot && ctx != null && !string.IsNullOrEmpty(hotspotId) && ctx.Loop.Flags.Get("used_" + hotspotId))
                return false;
            return ConditionEvaluator.Evaluate(visibleCondition, ctx);
        }

        public bool CanInteract(GameContext ctx)
        {
            if (!IsVisible(ctx)) return false;
            if (kind == InteractKind.UseItem && item != null && ctx != null && !ctx.OwnsItem(item.id))
                return false;
            return ConditionEvaluator.Evaluate(interactCondition, ctx);
        }

        public void Execute(GameContext ctx, CallWindow ui)
        {
            if (!CanInteract(ctx)) return;
            if (oneShot && !string.IsNullOrEmpty(hotspotId))
                ctx.Loop.Flags.Set("used_" + hotspotId, true);

            switch (kind)
            {
                case InteractKind.Observe:
                    ui?.ShowItemInspect(item, observeTextOverride);
                    break;
                case InteractKind.Pickup:
                    if (item != null) new GiveItem { item = item }.Apply(ctx);
                    ui?.ShowItemInspect(item, observeTextOverride);
                    break;
                case InteractKind.Dialogue:
                    if (dialogue != null) new StartDialogue { dialogue = dialogue }.Apply(ctx);
                    break;
                case InteractKind.UseItem:
                case InteractKind.Trigger:
                    if (!string.IsNullOrEmpty(observeTextOverride))
                        ui?.ShowItemInspect(item, observeTextOverride);
                    break;
            }

            EffectRunner.Run(onInteract, ctx);
        }
    }
}
