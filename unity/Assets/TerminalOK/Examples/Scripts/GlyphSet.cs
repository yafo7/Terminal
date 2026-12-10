using UnityEngine;

namespace TerminalOK.Examples
{
    // Wordless speech: pictograms shown in bubbles.
    [CreateAssetMenu(menuName = "Terminal OK/Glyph Set")]
    public sealed class GlyphSet : ScriptableObject
    {
        public string[] names = new string[0];
        public Sprite[] sprites = new Sprite[0];
        public Sprite Get(string id)
        {
            for (int i = 0; i < names.Length; i++) if (names[i] == id) return sprites[i];
            return null;
        }
    }
}
