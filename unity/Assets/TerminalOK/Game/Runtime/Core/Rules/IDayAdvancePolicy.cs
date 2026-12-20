namespace TerminalOK.Game.Core
{
    public interface IDayAdvancePolicy
    {
        void OnViewClosed(ViewDef view, GameContext ctx);
        void OnEvent(string eventId, GameContext ctx);
    }

    public sealed class StoryBeatPolicy : IDayAdvancePolicy
    {
        public void OnViewClosed(ViewDef view, GameContext ctx)
        {
            if (view == null || ctx == null) return;
            if (view.timeCostHours > 0)
                ctx.AdvanceTime(view.timeCostHours);
        }

        public void OnEvent(string eventId, GameContext ctx)
        {
            // Story events may advance time explicitly via Effect.AdvanceTime.
        }
    }
}
