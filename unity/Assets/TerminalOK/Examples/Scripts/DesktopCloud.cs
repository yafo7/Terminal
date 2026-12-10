using UnityEngine;
using UnityEngine.EventSystems;

namespace TerminalOK.Examples
{
    // Click drifting wallpaper clouds for a gentle puff!
    public sealed class DesktopCloud : MonoBehaviour, IPointerClickHandler
    {
        public void OnPointerClick(PointerEventData e)
        {
            var pop = GetComponent<UIPop>();
            if (!pop) { pop = gameObject.AddComponent<UIPop>(); pop.fade = false; pop.from = 1.18f; pop.duration = .3f; }
            pop.Play();
        }
    }
}
