using System.Collections.Generic;
using UnityEngine;

namespace TerminalOK.Game.Core
{
    [CreateAssetMenu(fileName = "ModuleDef", menuName = "TerminalOK/Data/ModuleDef")]
    public sealed class ModuleDef : ScriptableObject
    {
        public string id;
        public string displayName;
        public int sizeKB = 2048;
        public List<ModuleDef> dependsOn = new List<ModuleDef>();
        public Sprite icon;
        public GameObject appPrefab;
        public string windowId;
        public List<string> terminalCommands = new List<string>();
    }
}
