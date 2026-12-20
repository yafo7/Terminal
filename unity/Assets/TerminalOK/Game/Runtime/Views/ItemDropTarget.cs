using System.Collections.Generic;
using TerminalOK.Game.Core;
using UnityEngine;

namespace TerminalOK.Game.Runtime
{
    // Receives carried items from NotE inside a ViewNode (supports Carry-to-View & Rescue hooks).
    [RequireComponent(typeof(BoxCollider2D))]
    public sealed class ItemDropTarget : MonoBehaviour
    {
        public string targetId;
        public CharacterDef rescueCharacter;
        public ItemDef requiredItem;
        [SerializeReference] public Condition condition;
        [SerializeReference] public List<Effect> onAccepted = new List<Effect>();

        public bool TryAcceptItem(ItemDef item, GameContext ctx)
        {
            if (item == null || ctx == null) return false;
            if (!ConditionEvaluator.Evaluate(condition, ctx)) return false;
            if (requiredItem != null && item != requiredItem) return false;

            if (rescueCharacter != null)
            {
                var res = ctx.Bus.Run(new RescueCharacterCommand(rescueCharacter.id, item.id));
                if (!res.Success) return false;
            }

            EffectRunner.Run(onAccepted, ctx);
            return true;
        }
    }
}
