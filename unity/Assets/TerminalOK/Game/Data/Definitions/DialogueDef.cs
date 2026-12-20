using System;
using System.Collections.Generic;
using UnityEngine;

namespace TerminalOK.Game.Core
{
    [Serializable]
    public sealed class DialogueChoice
    {
        public string text;
        public string nextNodeId;
        [SerializeReference] public Condition condition;
    }

    [Serializable]
    public sealed class DialogueNode
    {
        public string id;
        public DialogueNodeKind kind = DialogueNodeKind.Line;
        public CharacterDef speaker;
        public string speakerNameOverride;
        [TextArea(2, 5)] public string text;
        public string nextNodeId;
        public string falseNextNodeId;
        [SerializeReference] public Condition condition;
        public List<DialogueChoice> choices = new List<DialogueChoice>();
        [SerializeReference] public List<Effect> effects = new List<Effect>();
    }

    [CreateAssetMenu(fileName = "DialogueDef", menuName = "TerminalOK/Data/DialogueDef")]
    public sealed class DialogueDef : ScriptableObject
    {
        public string id;
        public string entryNodeId = "start";
        public List<DialogueNode> nodes = new List<DialogueNode>();

        public DialogueNode FindNode(string nodeId)
        {
            if (string.IsNullOrEmpty(nodeId)) return null;
            for (int i = 0; i < nodes.Count; i++)
                if (nodes[i] != null && nodes[i].id == nodeId)
                    return nodes[i];
            return null;
        }
    }
}
