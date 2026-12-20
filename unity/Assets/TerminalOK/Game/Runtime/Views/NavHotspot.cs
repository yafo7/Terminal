using TerminalOK.Game.Core;
using UnityEngine;

namespace TerminalOK.Game.Runtime
{
    public enum NavDirection { None, Left, Right, In, Back }

    // Rusty Lake style node transition hotspot inside a ViewNode (no free walking!).
    [RequireComponent(typeof(BoxCollider2D))]
    public sealed class NavHotspot : MonoBehaviour
    {
        public string targetNodeId;
        public NavDirection direction = NavDirection.Right;
        [SerializeReference] public Condition visibleCondition;

        public bool IsAvailable(GameContext ctx) => ConditionEvaluator.Evaluate(visibleCondition, ctx);
    }
}
