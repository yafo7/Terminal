namespace TerminalOK.Game.Core
{
    public interface IRescueRule
    {
        bool CanRescue(CharacterDef who, ItemDef item, GameContext ctx);
        void Apply(CharacterDef who, ItemDef item, GameContext ctx);
    }

    public sealed class DefaultRescueRule : IRescueRule
    {
        public bool CanRescue(CharacterDef who, ItemDef item, GameContext ctx)
        {
            if (who == null || item == null || ctx == null) return false;
            if (!ctx.Persistent.Note.HasCap(NoteCap.Rescue)) return false;
            if (!ctx.Persistent.Note.IsCarried(item.id)) return false;
            return ctx.Loop.GetFate(who.id) != CharacterFate.Saved;
        }

        public void Apply(CharacterDef who, ItemDef item, GameContext ctx)
        {
            if (!CanRescue(who, item, ctx)) return;
            ctx.Loop.SetFate(who.id, CharacterFate.Saved);
            ctx.Loop.Flags.Set("rescued_" + who.id, true);
            ctx.NotifyWorldChanged("rescued_" + who.id);
        }
    }
}
