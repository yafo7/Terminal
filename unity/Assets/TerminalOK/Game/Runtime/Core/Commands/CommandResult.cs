namespace TerminalOK.Game.Core
{
    public sealed class CommandResult
    {
        public bool Success { get; }
        public string Output { get; }
        public CallBlock CallBlockReason { get; }

        public CommandResult(bool success, string output = "", CallBlock callBlock = CallBlock.None)
        {
            Success = success;
            Output = output ?? "";
            CallBlockReason = callBlock;
        }

        public static CommandResult Ok(string output = "") => new CommandResult(true, output);
        public static CommandResult Fail(string error, CallBlock block = CallBlock.None) => new CommandResult(false, error, block);
    }
}
