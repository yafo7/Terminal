using UnityEngine;

namespace TerminalOK.Game.Core
{
    [CreateAssetMenu(fileName = "CharacterDef", menuName = "TerminalOK/Data/CharacterDef")]
    public sealed class CharacterDef : ScriptableObject
    {
        public string id;
        public string displayName;
        public Sprite portrait;
        [TextArea(4, 10)] public string textArtFace;
        public ChatThreadDef chatThread;
    }
}
