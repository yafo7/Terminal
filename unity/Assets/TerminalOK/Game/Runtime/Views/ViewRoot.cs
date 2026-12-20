using System.Collections.Generic;
using TerminalOK.Game.Core;
using UnityEngine;

namespace TerminalOK.Game.Runtime
{
    // Scene root for every View_<TimePoint>_<Character> scene. Handles node jumps, raycasts and live flag updates.
    public sealed class ViewRoot : MonoBehaviour
    {
        public ViewDef viewDef;
        public Camera viewCamera;
        public List<ViewNode> nodes = new List<ViewNode>();

        GameContext ctx;
        CallWindow callWindow;
        public ViewNode CurrentNode { get; private set; }

        public void Bind(GameContext context, CallWindow ui, ViewDef runtimeDef)
        {
            ctx = context;
            callWindow = ui;
            if (viewDef == null) viewDef = runtimeDef;
            if (ctx != null) ctx.WorldChanged += HandleWorldChanged;

            string entry = viewDef != null && !string.IsNullOrEmpty(viewDef.entryNode) ? viewDef.entryNode : "main";
            SwitchNode(entry);
        }

        void OnDestroy()
        {
            if (ctx != null) ctx.WorldChanged -= HandleWorldChanged;
        }

        void HandleWorldChanged(string _)
        {
            if (CurrentNode != null) CurrentNode.RefreshStates(ctx);
        }

        public bool SwitchNode(string nodeId)
        {
            ViewNode next = nodes.Find(n => n != null && n.nodeId == nodeId);
            if (next == null && nodes.Count > 0) next = nodes[0];
            if (next == null) return false;

            for (int i = 0; i < nodes.Count; i++)
                if (nodes[i] != null) nodes[i].SetNodeActive(nodes[i] == next, ctx);

            CurrentNode = next;
            return true;
        }

        public void EvaluateHover(Vector2 viewportUv, out NavHotspot nav, out InteractHotspot interact, out ItemDropTarget dropTarget)
        {
            nav = null;
            interact = null;
            dropTarget = null;
            if (viewCamera == null || CurrentNode == null) return;

            Vector3 world = viewCamera.ViewportToWorldPoint(new Vector3(viewportUv.x, viewportUv.y, Mathf.Abs(viewCamera.transform.position.z)));
            var hits = Physics2D.OverlapPointAll(new Vector2(world.x, world.y), 1 << ViewHost.ViewLayer);
            for (int i = 0; i < hits.Length; i++)
            {
                var h = hits[i];
                if (h == null || !h.gameObject.activeInHierarchy) continue;
                if (interact == null)
                {
                    var ih = h.GetComponent<InteractHotspot>();
                    if (ih != null && ih.CanInteract(ctx)) interact = ih;
                }
                if (nav == null)
                {
                    var nh = h.GetComponent<NavHotspot>();
                    if (nh != null && nh.IsAvailable(ctx)) nav = nh;
                }
                if (dropTarget == null)
                {
                    var dt = h.GetComponent<ItemDropTarget>();
                    if (dt != null) dropTarget = dt;
                }
            }
        }

        public bool HandleClick(Vector2 viewportUv)
        {
            EvaluateHover(viewportUv, out var nav, out var interact, out _);
            if (interact != null)
            {
                interact.Execute(ctx, callWindow);
                CurrentNode?.RefreshStates(ctx);
                return true;
            }
            if (nav != null)
            {
                return SwitchNode(nav.targetNodeId);
            }
            return false;
        }

        public bool HandleItemDrop(Vector2 viewportUv, ItemDef item)
        {
            EvaluateHover(viewportUv, out _, out _, out var dropTarget);
            if (dropTarget != null && dropTarget.TryAcceptItem(item, ctx))
            {
                CurrentNode?.RefreshStates(ctx);
                return true;
            }
            return false;
        }

        // Direct invocation helper for automated verification tests.
        public bool TriggerHotspotById(string hotspotId)
        {
            if (CurrentNode == null) return false;
            var all = CurrentNode.GetComponentsInChildren<InteractHotspot>(true);
            for (int i = 0; i < all.Length; i++)
            {
                if (all[i].hotspotId == hotspotId && all[i].CanInteract(ctx))
                {
                    all[i].Execute(ctx, callWindow);
                    CurrentNode.RefreshStates(ctx);
                    return true;
                }
            }
            return false;
        }

        public bool TriggerRescueByTargetId(string targetId, ItemDef item)
        {
            if (CurrentNode == null) return false;
            var all = CurrentNode.GetComponentsInChildren<ItemDropTarget>(true);
            for (int i = 0; i < all.Length; i++)
            {
                if (all[i].targetId == targetId && all[i].TryAcceptItem(item, ctx))
                {
                    CurrentNode.RefreshStates(ctx);
                    return true;
                }
            }
            return false;
        }
    }
}
