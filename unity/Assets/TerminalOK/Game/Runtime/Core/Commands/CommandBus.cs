using System;

namespace TerminalOK.Game.Core
{
    public sealed class CommandBus
    {
        readonly GameContext ctx;
        public event Action<IGameCommand, CommandResult> Executed;

        public CommandBus(GameContext context)
        {
            ctx = context;
        }

        public CommandResult Run(IGameCommand cmd)
        {
            if (cmd == null) return CommandResult.Fail("");
            var result = cmd.Execute(ctx);
            ctx.CheckEndingCondition();
            Executed?.Invoke(cmd, result);
            ctx.Host?.SaveAll();
            return result;
        }
    }
}
