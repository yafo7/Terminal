using UnityEngine;
using UnityEngine.UI;

namespace TerminalOK.Examples
{
    [AddComponentMenu("Terminal OK/Examples/Module Selection Preview")]
    public sealed class ExampleModuleSelection : MonoBehaviour
    {
        [Tooltip("仅展示选中状态；不安装模块，不改变世界规则。")]
        public Image[] tiles;
        public Color selectedColor = new Color32(160, 183, 148, 255);
        public Color normalColor = new Color32(224, 219, 202, 0);
        public void Select(int index)
        {
            for (int i = 0; i < tiles.Length; i++)
                if (tiles[i] != null) tiles[i].color = i == index ? selectedColor : normalColor;
        }
    }
}
