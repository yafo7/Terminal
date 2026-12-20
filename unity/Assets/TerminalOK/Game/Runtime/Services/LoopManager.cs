using System;
using System.Collections;
using TerminalOK.Game.Core;
using UnityEngine;

namespace TerminalOK.Game.Runtime
{
    public sealed class LoopManager : MonoBehaviour
    {
        public LoopPhase Phase { get; private set; } = LoopPhase.Boot;
        public event Action<LoopPhase> PhaseChanged;

        GameContext ctx;
        CollapseDirector collapseDirector;
        SaveService saveService;

        public float OmenIntensity
        {
            get
            {
                if (ctx == null || ctx.Database == null || ctx.Database.loopConfig == null) return 0f;
                int start = ctx.Database.loopConfig.collapseOmenStartDay;
                if (ctx.Loop.Day < start) return 0f;
                int span = Mathf.Max(1, ctx.DaysPerLoop - start + 1);
                float progress = (ctx.Loop.Day - start + ctx.Loop.Hour / 24f) / span;
                return Mathf.Clamp01(progress);
            }
        }

        public void Initialize(GameContext context, CollapseDirector collapse, SaveService save)
        {
            ctx = context;
            collapseDirector = collapse;
            saveService = save;
        }

        public void StartSession()
        {
            bool skip = ctx.Persistent.Meta.OpeningSeen &&
                (ctx.Database == null || ctx.Database.loopConfig == null || ctx.Database.loopConfig.skipOpeningAfterFirstLoop) &&
                ctx.Persistent.Meta.SkipOpening;
            SetPhase(skip ? LoopPhase.Day : LoopPhase.Opening);
        }

        public void CompleteOpening()
        {
            ctx.Persistent.Meta.OpeningSeen = true;
            saveService?.SavePersistent(ctx.Persistent);
            SetPhase(LoopPhase.Day);
        }

        public void OnViewClosed(ViewDef view)
        {
            if (Phase != LoopPhase.Day) return;
            ctx.DayAdvancePolicy?.OnViewClosed(view, ctx);
        }

        public void BeginGlobalCollapse(Action onBeforeReset, Action onAfterReset)
        {
            if (Phase == LoopPhase.Collapse || Phase == LoopPhase.Reset || Phase == LoopPhase.Ending) return;
            StartCoroutine(CollapseAndResetRoutine(onBeforeReset, onAfterReset));
        }

        IEnumerator CollapseAndResetRoutine(Action onBeforeReset, Action onAfterReset)
        {
            SetPhase(LoopPhase.Collapse);
            onBeforeReset?.Invoke();

            float duration = ctx.Database != null && ctx.Database.loopConfig != null
                ? ctx.Database.loopConfig.globalCollapseDuration
                : 8f;
            if (!string.IsNullOrEmpty(Environment.GetEnvironmentVariable("TERMINALOK_TEST")))
                duration = Mathf.Min(duration, 0.35f);

            if (collapseDirector != null)
                yield return collapseDirector.PlayGlobalCollapse(duration);
            else
                yield return new WaitForSecondsRealtime(duration);

            SetPhase(LoopPhase.Reset);
            saveService?.SavePersistent(ctx.Persistent);
            saveService?.ClearLoopOnly();
            ctx.ResetLoopForNewCycle();
            saveService?.SaveLoop(ctx.Loop);

            onAfterReset?.Invoke();
            SetPhase(LoopPhase.Day);
        }

        public void EnterEnding()
        {
            if (Phase == LoopPhase.Ending) return;
            SetPhase(LoopPhase.Ending);
        }

        public void RestartAfterReinstall()
        {
            SetPhase(LoopPhase.Opening);
        }

        void SetPhase(LoopPhase next)
        {
            if (Phase == next) return;
            Phase = next;
            PhaseChanged?.Invoke(Phase);
        }
    }
}
