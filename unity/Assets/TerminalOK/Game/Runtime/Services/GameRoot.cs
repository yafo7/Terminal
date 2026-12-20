using TerminalOK.Game.Core;
using UnityEngine;

namespace TerminalOK.Game.Runtime
{
    // Central GameRoot serialized in Game_Main. Owns GameContext and bridges all services & UI.
    public sealed class GameRoot : MonoBehaviour, IGameHost
    {
        public static GameRoot Instance { get; private set; }

        [Header("Data")]
        public GameDatabase database;

        [Header("Services")]
        public SaveService saveService;
        public MetaBridge metaBridge;
        public LoopManager loopManager;
        public ModuleManager moduleManager;
        public InterNetService interNetService;
        public CallService callService;
        public NoteService noteService;
        public DialogueRunner dialogueRunner;
        public CollapseDirector collapseDirector;

        [Header("Presentation")]
        public TerminalView terminalView;
        public DesktopShell desktopShell;
        public FilesApp filesApp;
        public TextEditorApp textEditorApp;
        public InterNetApp interNetApp;
        public NotEApp noteApp;
        public CallWindow callWindow;
        public ViewHost viewHost;

        public GameContext Context { get; private set; }
        public bool IsDesktopActive => desktopShell != null && desktopShell.IsVisible;

        public string PlayerUserName => metaBridge != null ? metaBridge.RealUserName : "you";

        void Awake()
        {
            Instance = this;
            InitializeGame();
        }

        void OnDestroy()
        {
            if (Instance == this) Instance = null;
        }

        void InitializeGame()
        {
            var settings = saveService != null ? saveService.LoadSettings() : new SettingsData();
            var persistent = saveService != null ? saveService.LoadPersistent() : null;
            var loop = saveService != null ? saveService.LoadLoop() : null;
            bool freshLoop = loop == null;

            Context = new GameContext(database, loop, persistent, settings)
            {
                Host = this
            };
            if (freshLoop)
                Context.SeedNewLoopDefaults();

            if (metaBridge != null)
            {
                metaBridge.Initialize(Context);
                metaBridge.WriteConfirmationRequested += HandleMetaWriteRequested;
                metaBridge.InboxEntryConsumed += HandleMetaInboxConsumed;
            }
            if (loopManager != null) loopManager.Initialize(Context, collapseDirector, saveService);
            if (moduleManager != null) moduleManager.Initialize(Context);
            if (interNetService != null) interNetService.Initialize(Context);
            if (callService != null) callService.Initialize(Context, viewHost, loopManager);
            if (noteService != null) noteService.Initialize(Context);
            if (dialogueRunner != null) dialogueRunner.Initialize(Context);

            if (terminalView != null) terminalView.Initialize(Context, loopManager, metaBridge);
            if (desktopShell != null) desktopShell.Initialize(Context, moduleManager, loopManager);
            if (filesApp != null) filesApp.Initialize(Context);
            if (textEditorApp != null) textEditorApp.Initialize(Context);
            if (interNetApp != null) interNetApp.Initialize(Context, interNetService, callService);
            if (noteApp != null) noteApp.Initialize(Context, noteService);
            if (callWindow != null) callWindow.Initialize(Context, callService, viewHost, dialogueRunner);
            if (viewHost != null) viewHost.Initialize(Context, callWindow);

            if (interNetService != null) interNetService.EvaluatePendingMessages();
            if (loopManager != null)
            {
                loopManager.PhaseChanged += HandlePhaseChanged;
                loopManager.StartSession();
            }
        }

        void Update()
        {
            if (Input.GetKeyDown(KeyCode.Escape))
            {
                if (callWindow != null && callWindow.IsVisible)
                    callService?.HangUp(true);
                else if (IsDesktopActive && desktopShell != null && desktopShell.HasAnyOpenWindow)
                    desktopShell.CloseFocusedWindow();
                else if (!IsDesktopActive && Context != null && Context.Loop.Modules.IsInstalled("desktop") && loopManager.Phase == LoopPhase.Day)
                    SwitchToDesktop();
            }
        }

        void HandlePhaseChanged(LoopPhase phase)
        {
            switch (phase)
            {
                case LoopPhase.Opening:
                    desktopShell?.SetVisible(false);
                    terminalView?.SetVisible(true);
                    terminalView?.BeginOpening();
                    break;
                case LoopPhase.Day:
                    if (!IsDesktopActive)
                    {
                        terminalView?.SetVisible(true);
                        terminalView?.EnterShellMode(Context.Loop.LoopIndex > 1);
                    }
                    desktopShell?.RefreshAll();
                    interNetService?.EvaluatePendingMessages();
                    break;
                case LoopPhase.Ending:
                    callService?.HangUp(false);
                    desktopShell?.SetVisible(false);
                    terminalView?.SetVisible(true);
                    terminalView?.PlayEnding();
                    break;
            }
        }

        void HandleMetaWriteRequested(string fullPath, string fileName, string reason)
        {
            SwitchToTerminal();
            terminalView?.PromptMetaWriteConfirm(fullPath, reason);
        }

        void HandleMetaInboxConsumed(MetaInboxEntry entry)
        {
            if (entry != null && !string.IsNullOrEmpty(entry.terminalNotice))
                terminalView?.AppendSystemLine(entry.terminalNotice);
            interNetService?.EvaluatePendingMessages();
            SaveAll();
        }

        // ---------- IGameHost ----------
        public void SwitchToDesktop()
        {
            if (terminalView != null) terminalView.SetVisible(false);
            if (desktopShell != null)
            {
                desktopShell.SetVisible(true);
                desktopShell.RefreshAll();
            }
        }

        public void SwitchToTerminal()
        {
            if (callWindow != null && callWindow.IsVisible) callService?.HangUp(false);
            if (desktopShell != null) desktopShell.SetVisible(false);
            if (terminalView != null)
            {
                terminalView.SetVisible(true);
                terminalView.EnterShellMode(false);
            }
        }

        public void OpenApp(string windowId)
        {
            if (!IsDesktopActive && Context.Loop.Modules.IsInstalled("desktop"))
                SwitchToDesktop();
            desktopShell?.OpenWindow(windowId);
        }

        public void OpenChat(CharacterDef who)
        {
            if (IsDesktopActive)
            {
                desktopShell?.OpenWindow("internet");
                interNetApp?.SelectContact(who);
            }
        }

        public void OpenFileInEditor(string path)
        {
            if (IsDesktopActive && textEditorApp != null)
            {
                desktopShell?.OpenWindow("editor");
                textEditorApp.LoadFile(path);
            }
        }

        public void StartCall(ViewDef view)
        {
            if (Context.Loop.Modules.IsInstalled("desktop") && !IsDesktopActive)
                SwitchToDesktop();
            callService?.BeginCall(view);
        }

        public void RejectCall(CharacterDef who, ItemDef item, CallBlock reason)
        {
            callService?.NotifyRejected(who, item, reason);
        }

        public void HangUpCall()
        {
            callService?.HangUp(true);
        }

        public void StartDialogue(DialogueDef dialogue)
        {
            dialogueRunner?.StartDialogue(dialogue);
        }

        public void PushChatMessage(CharacterDef who, string msgId, string text, bool fromPlayer)
        {
            interNetService?.PushDirect(who, msgId, text, fromPlayer);
        }

        public void PlayLocalCollapse(string targetId, float duration)
        {
            collapseDirector?.PlayLocalTarget(targetId, duration);
        }

        public void FyySay(string text, bool showFace)
        {
            terminalView?.EnqueueFyyLine(text, showFace);
        }

        public void RequestWriteOutsideFile(string relativeFileName, string content, string promptReason)
        {
            metaBridge?.RequestOutsideWrite(relativeFileName, content, promptReason);
        }

        public void OpenExternalFolder(string subFolder)
        {
            metaBridge?.OpenFolder(subFolder);
        }

        public void TriggerGlobalCollapse()
        {
            loopManager?.BeginGlobalCollapse(
                onBeforeReset: () =>
                {
                    dialogueRunner?.Close();
                    if (callWindow != null && callWindow.IsVisible)
                        callService?.HangUp(false);
                },
                onAfterReset: () =>
                {
                    desktopShell?.SetVisible(false);
                    desktopShell?.RefreshAll();
                    noteApp?.RefreshBoard();
                    terminalView?.SetVisible(true);
                    terminalView?.EnterShellMode(true);
                });
        }

        public void TriggerEnding()
        {
            loopManager?.EnterEnding();
        }

        public void RequestReinstall()
        {
            callService?.HangUp(false);
            dialogueRunner?.Close();
            saveService?.WipeAll();
            Context.WipeAllForReinstall();
            desktopShell?.SetVisible(false);
            desktopShell?.RefreshAll();
            noteApp?.RefreshBoard();
            terminalView?.SetVisible(true);
            loopManager?.RestartAfterReinstall();
        }

        public void ClearTerminal()
        {
            terminalView?.ClearHistory();
        }

        public void SaveAll()
        {
            saveService?.SaveAll(Context);
        }
    }
}
