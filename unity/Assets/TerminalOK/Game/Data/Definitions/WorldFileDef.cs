using System.Collections.Generic;
using UnityEngine;

namespace TerminalOK.Game.Core
{
    [CreateAssetMenu(fileName = "WorldFileDef", menuName = "TerminalOK/Data/WorldFileDef")]
    public sealed class WorldFileDef : ScriptableObject
    {
        public string id;
        public string path;
        [TextArea(3, 12)] public string initialContent;
        public FileKind kind = FileKind.Editable;
        [SerializeReference] public IFileValidator validator;
        [SerializeReference] public List<Effect> onValid = new List<Effect>();
        public string onValidMessage;
        [SerializeReference] public List<Effect> onRead = new List<Effect>();
    }
}
