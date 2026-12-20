using System.Collections.Generic;
using UnityEngine;

namespace TerminalOK.Game.Core
{
    [CreateAssetMenu(fileName = "TagDef", menuName = "TerminalOK/Data/TagDef")]
    public sealed class TagDef : ScriptableObject
    {
        public string id;
        public string title;
        [TextArea(2, 5)] public string text;
        public ViewDef sourceView;
        public EraKind sourceEra = EraKind.Now;
        public string group;
        public List<TagDef> relatedTags = new List<TagDef>();
        public bool isContact;
        public CharacterDef contactOf;
    }
}
