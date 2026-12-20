using UnityEngine;
using UnityEngine.UI;

namespace TerminalOK.Game.Runtime
{
    // Custom player-green cursor inside CallWindow: green block (default), corner bracket (interact), arrow (nav).
    public sealed class ViewCursorOverlay : MonoBehaviour
    {
        public RectTransform cursorRect;
        public Text glyphText;
        public Image blockImage;

        public void SetVisible(bool visible)
        {
            gameObject.SetActive(visible);
        }

        public void UpdateCursor(Vector2 localPos, NavHotspot nav, InteractHotspot interact)
        {
            if (cursorRect != null) cursorRect.anchoredPosition = localPos;
            if (interact != null)
            {
                if (blockImage != null) blockImage.enabled = false;
                if (glyphText != null) { glyphText.enabled = true; glyphText.text = "[+]"; }
            }
            else if (nav != null)
            {
                if (blockImage != null) blockImage.enabled = false;
                if (glyphText != null)
                {
                    glyphText.enabled = true;
                    glyphText.text = nav.direction switch
                    {
                        NavDirection.Left => "◁",
                        NavDirection.Right => "▷",
                        NavDirection.Back => "▽",
                        _ => "△"
                    };
                }
            }
            else
            {
                if (blockImage != null) blockImage.enabled = true;
                if (glyphText != null) glyphText.enabled = false;
            }
        }
    }
}
