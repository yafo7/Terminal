using System;
using System.Collections.Generic;
using TerminalOK.Game.Core;
using UnityEngine;

namespace TerminalOK.Game.Runtime
{
    public sealed class DialogueRunner : MonoBehaviour
    {
        public DialogueDef ActiveDialogue { get; private set; }
        public DialogueNode CurrentNode { get; private set; }
        public bool IsRunning => ActiveDialogue != null && CurrentNode != null;

        public event Action<DialogueNode, List<DialogueChoice>> NodePresented;
        public event Action DialogueClosed;

        GameContext ctx;

        public void Initialize(GameContext context)
        {
            ctx = context;
        }

        public void StartDialogue(DialogueDef def)
        {
            if (def == null) return;
            ActiveDialogue = def;
            StepTo(def.entryNodeId);
        }

        public void Advance()
        {
            if (!IsRunning) return;
            if (CurrentNode.kind == DialogueNodeKind.Choice) return;
            StepTo(CurrentNode.nextNodeId);
        }

        public void PickChoice(int index)
        {
            if (!IsRunning || CurrentNode.kind != DialogueNodeKind.Choice) return;
            var available = GetAvailableChoices(CurrentNode);
            if (index < 0 || index >= available.Count) return;
            StepTo(available[index].nextNodeId);
        }

        public void Close()
        {
            ActiveDialogue = null;
            CurrentNode = null;
            DialogueClosed?.Invoke();
        }

        void StepTo(string nodeId)
        {
            int guard = 0;
            while (guard++ < 32)
            {
                var node = ActiveDialogue != null ? ActiveDialogue.FindNode(nodeId) : null;
                if (node == null || node.kind == DialogueNodeKind.End)
                {
                    Close();
                    return;
                }

                if (node.effects != null && node.effects.Count > 0)
                    EffectRunner.Run(node.effects, ctx);

                if (node.kind == DialogueNodeKind.Branch)
                {
                    bool pass = ConditionEvaluator.Evaluate(node.condition, ctx);
                    nodeId = pass ? node.nextNodeId : node.falseNextNodeId;
                    continue;
                }

                if (node.kind == DialogueNodeKind.Effect)
                {
                    nodeId = node.nextNodeId;
                    continue;
                }

                CurrentNode = node;
                var choices = node.kind == DialogueNodeKind.Choice ? GetAvailableChoices(node) : null;
                NodePresented?.Invoke(node, choices);
                return;
            }
            Close();
        }

        List<DialogueChoice> GetAvailableChoices(DialogueNode node)
        {
            var list = new List<DialogueChoice>();
            if (node == null || node.choices == null) return list;
            for (int i = 0; i < node.choices.Count; i++)
            {
                var c = node.choices[i];
                if (c != null && ConditionEvaluator.Evaluate(c.condition, ctx))
                    list.Add(c);
            }
            return list;
        }
    }
}
