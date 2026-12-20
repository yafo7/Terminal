using UnityEngine;

namespace TerminalOK.Game.Core
{
    [CreateAssetMenu(fileName = "TimePointDef", menuName = "TerminalOK/Data/TimePointDef")]
    public sealed class TimePointDef : ScriptableObject
    {
        public string id;
        public EraKind era = EraKind.Now;
        [Range(1, 7)] public int day = 1;
        public string placeLabel;
        public ItemDef keyItem;
    }
}
