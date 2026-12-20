using TerminalOK.Game.Core;
using UnityEngine;

namespace TerminalOK.Game.Runtime
{
    // Toggles objects inside a ViewNode based on a live Condition (e.g., world file edited!).
    public sealed class StateLayer : MonoBehaviour
    {
        public string label;
        [SerializeReference] public Condition condition;
        public bool invert;
        public GameObject targetObject;

        public void Refresh(GameContext ctx)
        {
            bool pass = ConditionEvaluator.Evaluate(condition, ctx);
            if (invert) pass = !pass;
            GameObject target = targetObject != null ? targetObject : gameObject;
            target.SetActive(pass);
        }

        public void PreviewInEditor(bool active)
        {
            GameObject target = targetObject != null ? targetObject : gameObject;
            target.SetActive(active);
        }
    }
}
