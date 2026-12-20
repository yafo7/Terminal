using UnityEngine;

namespace TerminalOK.Game.Core
{
    [CreateAssetMenu(fileName = "ViewDef", menuName = "TerminalOK/Data/ViewDef")]
    public sealed class ViewDef : ScriptableObject
    {
        public string id;
        public TimePointDef timePoint;
        public CharacterDef character;
        public string sceneName;
        public string entryNode = "main";
        [Min(0)] public int timeCostHours = 12;
        public Color eraAmbientTint = Color.white;
    }
}
