namespace TerminalOK.Game.Core
{
    public sealed class CallResolver
    {
        readonly GameDatabase database;

        public CallResolver(GameDatabase db)
        {
            database = db;
        }

        public ViewDef Resolve(CharacterDef who, ItemDef item, GameContext ctx, out CallBlock reason)
        {
            reason = CallBlock.None;
            if (who == null || ctx == null || !ctx.Persistent.Note.KnowsContact(who.id))
            {
                reason = CallBlock.NoContact;
                return null;
            }
            if (item == null || item.linkedTimePoint == null)
            {
                reason = CallBlock.NoItem;
                return null;
            }
            if (!ctx.OwnsItem(item.id))
            {
                reason = CallBlock.NoItem;
                return null;
            }
            var view = database != null ? database.FindView(item.linkedTimePoint, who) : null;
            if (view == null)
            {
                reason = CallBlock.NotPresent;
                return null;
            }
            return view;
        }
    }
}
