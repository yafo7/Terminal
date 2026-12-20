using System;
using TerminalOK.Game.Core;
using UnityEngine;

namespace TerminalOK.Game.Runtime
{
    public sealed class CallService : MonoBehaviour
    {
        public ViewDef ActiveView { get; private set; }
        public event Action<ViewDef> CallStarted;
        public event Action<ViewDef> CallEnded;
        public event Action<CharacterDef, ItemDef, CallBlock> CallRejected;

        GameContext ctx;
        ViewHost viewHost;
        LoopManager loopManager;

        public void Initialize(GameContext context, ViewHost host, LoopManager loop)
        {
            ctx = context;
            viewHost = host;
            loopManager = loop;
        }

        public void BeginCall(ViewDef view)
        {
            if (view == null) return;
            ActiveView = view;
            ctx.ActiveView = view;
            bool fast = !string.IsNullOrEmpty(Environment.GetEnvironmentVariable("TERMINALOK_TEST"));
            if (viewHost != null)
                viewHost.OpenView(view, fast);
            CallStarted?.Invoke(view);
        }

        public void NotifyRejected(CharacterDef who, ItemDef item, CallBlock reason)
        {
            CallRejected?.Invoke(who, item, reason);
        }

        public void HangUp(bool advanceTime = true)
        {
            var prev = ActiveView;
            ActiveView = null;
            if (ctx != null) ctx.ActiveView = null;
            if (viewHost != null) viewHost.CloseView();
            if (prev != null)
            {
                CallEnded?.Invoke(prev);
                if (advanceTime) loopManager?.OnViewClosed(prev);
            }
        }
    }
}
