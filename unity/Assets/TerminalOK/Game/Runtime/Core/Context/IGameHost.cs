namespace TerminalOK.Game.Core
{
    public interface IGameHost
    {
        string PlayerUserName { get; }
        void SwitchToDesktop();
        void SwitchToTerminal();
        void OpenApp(string windowId);
        void OpenChat(CharacterDef who);
        void OpenFileInEditor(string path);
        void StartCall(ViewDef view);
        void RejectCall(CharacterDef who, ItemDef item, CallBlock reason);
        void HangUpCall();
        void StartDialogue(DialogueDef dialogue);
        void PushChatMessage(CharacterDef who, string msgId, string text, bool fromPlayer);
        void PlayLocalCollapse(string targetId, float duration);
        void FyySay(string text, bool showFace);
        void RequestWriteOutsideFile(string relativeFileName, string content, string promptReason);
        void OpenExternalFolder(string subFolder);
        void TriggerGlobalCollapse();
        void TriggerEnding();
        void RequestReinstall();
        void ClearTerminal();
        void SaveAll();
    }
}
