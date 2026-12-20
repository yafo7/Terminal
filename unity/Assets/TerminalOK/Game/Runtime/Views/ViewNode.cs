using System.Collections.Generic;
using TerminalOK.Game.Core;
using UnityEngine;

namespace TerminalOK.Game.Runtime
{
    // One 16:9 side-view screen node inside a View scene. Holds StateLayers and hotspots.
    public sealed class ViewNode : MonoBehaviour
    {
        public string nodeId = "main";
        public List<StateLayer> stateLayers = new List<StateLayer>();

        public void SetNodeActive(bool active, GameContext ctx)
        {
            gameObject.SetActive(active);
            if (active) RefreshStates(ctx);
        }

        public void RefreshStates(GameContext ctx)
        {
            var navs = GetComponentsInChildren<NavHotspot>(true);
            for (int i = 0; i < navs.Length; i++)
                if (navs[i].GetComponent<StateLayer>() == null)
                    navs[i].gameObject.SetActive(navs[i].IsAvailable(ctx));

            var interacts = GetComponentsInChildren<InteractHotspot>(true);
            for (int i = 0; i < interacts.Length; i++)
                if (interacts[i].GetComponent<StateLayer>() == null)
                    interacts[i].gameObject.SetActive(interacts[i].IsVisible(ctx));

            for (int i = 0; i < stateLayers.Count; i++)
                if (stateLayers[i] != null) stateLayers[i].Refresh(ctx);
        }
    }
}
