namespace TerminalOK.Game.Core
{
    public interface IGameCommand
    {
        string Verb { get; }
        CommandResult Execute(GameContext ctx);
    }
}
