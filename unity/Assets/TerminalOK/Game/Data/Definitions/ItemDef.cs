using UnityEngine;

namespace TerminalOK.Game.Core
{
    [CreateAssetMenu(fileName = "ItemDef", menuName = "TerminalOK/Data/ItemDef")]
    public sealed class ItemDef : ScriptableObject
    {
        public string id;
        public string displayName;
        public Sprite icon;
        [TextArea(2, 6)] public string inspectText;
        public TimePointDef linkedTimePoint;
        public bool carryable = true;
        public EraKind sourceEra = EraKind.Now;
    }
}
