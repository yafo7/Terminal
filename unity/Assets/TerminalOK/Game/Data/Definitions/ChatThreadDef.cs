using System;
using System.Collections.Generic;
using UnityEngine;

namespace TerminalOK.Game.Core
{
    [Serializable]
    public sealed class ChatReplyOption
    {
        public string id;
        public string label;
        [TextArea(1, 3)] public string playerText;
        [TextArea(1, 3)] public string responseText;
        [SerializeReference] public Condition condition;
        [SerializeReference] public List<Effect> effects = new List<Effect>();
    }

    [Serializable]
    public sealed class ChatEntry
    {
        public string id;
        public bool fromPlayer;
        [TextArea(1, 4)] public string text;
        [SerializeReference] public Condition triggerCondition;
        [SerializeReference] public List<Effect> onDelivered = new List<Effect>();
    }

    [CreateAssetMenu(fileName = "ChatThreadDef", menuName = "TerminalOK/Data/ChatThreadDef")]
    public sealed class ChatThreadDef : ScriptableObject
    {
        public string id;
        public CharacterDef character;
        public bool autoIntroWhenUnseen;
        public List<ChatEntry> entries = new List<ChatEntry>();
        public List<ChatReplyOption> replies = new List<ChatReplyOption>();
    }
}
