using System;
using System.IO;
using System.Linq;
using TerminalOK.Game.Core;
using TerminalOK.Game.Runtime;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEditor.SceneManagement;
using UnityEngine;

namespace TerminalOK.Game.Editor
{
    [InitializeOnLoad]
    public static class GameAutomatedVerification
    {
        const string SessionKey = "TerminalOK.Game.V042.VerifyStep";
        static double nextTick;
        static double stepEntered;
        static int subStep;
        static string testRoot;

        static GameAutomatedVerification()
        {
            EditorApplication.update += OnEditorUpdate;
        }

        [MenuItem("TerminalOK/Game/Run Core Unit Tests")]
        public static void RunCoreUnitTestsMenu()
        {
            var db = GameProjectBuilder.BuildAll(overwrite: false);
            RunCoreUnitTests(db);
            Debug.Log("CORE_UNIT_TESTS_PASS");
        }

        [MenuItem("TerminalOK/Game/Build & Run Full Verification")]
        public static void BuildAndRunFullVerification()
        {
            try
            {
                var db = GameProjectBuilder.BuildAll(overwrite: true);

                // 1. Content Validator
                var errors = ContentValidator.ValidateAll(out var warnings);
                foreach (var w in warnings) Debug.LogWarning("[Validator] " + w);
                if (errors.Count > 0)
                {
                    foreach (var e in errors) Debug.LogError("[Validator] " + e);
                    throw new Exception($"ContentValidator failed with {errors.Count} error(s).");
                }
                Debug.Log("CONTENT_VALIDATION_PASS");

                // 2. Pure C# Core Unit Tests (reload db after ContentValidator opened scenes)
                db = AssetDatabase.LoadAssetAtPath<GameDatabase>($"{GameProjectBuilder.DataRoot}/OuterWilds_GameDatabase.asset");
                RunCoreUnitTests(db);
                Debug.Log("CORE_UNIT_TESTS_PASS");

                // 3. Enter PlayMode for full End-to-End verification
                testRoot = Path.GetFullPath("Temp/GameV042Verify");
                if (Directory.Exists(testRoot)) Directory.Delete(testRoot, true);
                Directory.CreateDirectory(testRoot);
                Environment.SetEnvironmentVariable("TERMINALOK_TEST", testRoot);

                EditorSceneManager.OpenScene($"{GameProjectBuilder.ScenesRoot}/Game_Main.unity", OpenSceneMode.Single);
                SessionState.SetInt(SessionKey, 1);
                subStep = 0;
                stepEntered = EditorApplication.timeSinceStartup;
                nextTick = stepEntered + 0.2;
                EditorApplication.EnterPlaymode();
            }
            catch (Exception ex)
            {
                SessionState.SetInt(SessionKey, 0);
                Debug.LogException(ex);
                if (Application.isBatchMode) EditorApplication.Exit(1);
            }
        }

        public static void BuildWindowsStandalone()
        {
            try
            {
                var db = GameProjectBuilder.BuildAll(overwrite: false);
                var errors = ContentValidator.ValidateAll(out _);
                if (errors.Count > 0) throw new Exception("ContentValidator failed before build: " + string.Join("; ", errors));

                var scenes = new[] { $"{GameProjectBuilder.ScenesRoot}/Game_Main.unity" }
                    .Concat(db.views.Where(v => v != null).Select(v => $"{GameProjectBuilder.ScenesRoot}/{v.sceneName}.unity"))
                    .Distinct()
                    .ToArray();

                string outDir = Path.GetFullPath("Build/TerminalOK_v042");
                Directory.CreateDirectory(outDir);
                var opts = new BuildPlayerOptions
                {
                    scenes = scenes,
                    locationPathName = Path.Combine(outDir, "TerminalOK.exe"),
                    target = BuildTarget.StandaloneWindows64,
                    options = BuildOptions.None
                };
                var report = BuildPipeline.BuildPlayer(opts);
                if (report.summary.result != BuildResult.Succeeded)
                    throw new Exception("Standalone build failed: " + report.summary.result);
                Debug.Log($"STANDALONE_BUILD_PASS ({report.summary.totalSize} bytes)");
                if (Application.isBatchMode) EditorApplication.Exit(0);
            }
            catch (Exception ex)
            {
                Debug.LogException(ex);
                if (Application.isBatchMode) EditorApplication.Exit(1);
            }
        }

        static void Require(bool cond, string msg)
        {
            if (!cond) throw new Exception("ASSERTION FAILED: " + msg);
        }

        // ==================== PURE C# CORE UNIT TESTS ====================

        static void RunCoreUnitTests(GameDatabase db)
        {
            var ctx = new GameContext(db);
            ctx.SeedNewLoopDefaults();

            // Condition & Effect evaluation
            var flagCond = new WorldFlag { key = "test_flag", value = true };
            Require(!flagCond.Evaluate(ctx), "Flag should start false");
            new SetFlag { key = "test_flag", value = true }.Apply(ctx);
            Require(flagCond.Evaluate(ctx), "Flag should become true");

            // Terminal <-> Desktop CommandBus equivalence on WorldFile write
            var parser = new TerminalParser();
            Require(parser.TryParse("echo \"42-09-17\" > /world/timberhearth/launch.codes", out var termCmd, out var err), "Parse echo redirect failed: " + err);
            var r1 = ctx.Bus.Run(termCmd);
            Require(r1.Success && ctx.Loop.Flags.Get("launch_elevator_lit"), "Terminal write should trigger launch_elevator_lit");

            var ctx2 = new GameContext(db);
            var r2 = ctx2.Bus.Run(new WriteFileCommand("/world/timberhearth/launch.codes", "42-09-17"));
            Require(r2.Success && ctx2.Loop.Flags.Get("launch_elevator_lit"), "Desktop WriteFileCommand should match Terminal");

            // ReadOnly file triggers onRead tag and blocks write
            var readIgnite = ctx.Bus.Run(new ReadFileCommand("/world/sunstation/ignite.log"));
            Require(readIgnite.Success && ctx.Persistent.Note.HasTag("tag_ignite_failed"), "Reading ignite.log should grant tag_ignite_failed");
            var writeRo = ctx.Bus.Run(new WriteFileCommand("/world/sunstation/ignite.log", "hack"));
            Require(!writeRo.Success, "ReadOnly file must deny writes");

            // CallResolver all 4 outcomes
            var slate = db.FindCharacter("slate");
            var hornfels = db.FindCharacter("hornfels");
            var marshmallow = db.FindItem("marshmallow");
            var flute = db.FindItem("flute");

            Require(ctx.CallResolver.Resolve(slate, marshmallow, ctx, out var blk) == null && blk == CallBlock.NoContact, "Expected NoContact");
            new GiveContact { who = slate }.Apply(ctx);
            Require(ctx.CallResolver.Resolve(slate, marshmallow, ctx, out blk) == null && blk == CallBlock.NoItem, "Expected NoItem");
            new GiveItem { item = marshmallow }.Apply(ctx);
            Require(ctx.CallResolver.Resolve(slate, marshmallow, ctx, out blk) != null && blk == CallBlock.None, "Expected valid call Slate x Marshmallow");
            new GiveItem { item = flute }.Apply(ctx);
            Require(ctx.CallResolver.Resolve(slate, flute, ctx, out blk) == null && blk == CallBlock.NotPresent, "Expected NotPresent for Slate x Flute");

            // NotE Carry & Loop Reset isolation + SaveDataCodec roundtrip
            new UnlockNoteCapability { capability = NoteCap.Carry }.Apply(ctx);
            Require(ctx.Bus.Run(new CarryItemCommand("flute")).Success, "Carry flute should succeed");
            string loopJson = SaveDataCodec.SerializeLoop(ctx.Loop);
            string noteJson = SaveDataCodec.SerializePersistent(ctx.Persistent);
            var restoredLoop = SaveDataCodec.DeserializeLoop(loopJson);
            var restoredNote = SaveDataCodec.DeserializePersistent(noteJson);
            Require(restoredLoop.Flags.Get("launch_elevator_lit"), "LoopState roundtrip lost flag");
            Require(restoredNote.Note.IsCarried("flute") && restoredNote.Note.KnowsContact("slate"), "PersistentState roundtrip lost NotE data");

            ctx.ResetLoopForNewCycle();
            Require(ctx.Loop.LoopIndex == 2 && ctx.Loop.Day == 1, "Loop should reset to cycle 2 Day 1");
            Require(!ctx.Loop.Flags.Get("launch_elevator_lit"), "Loop flags must clear on reset");
            Require(!ctx.Loop.Inventory.Has("marshmallow"), "Loop inventory must clear on reset");
            Require(ctx.Persistent.Note.IsCarried("flute") && ctx.OwnsItem("flute"), "Carried item in NotE must survive reset");
            Require(ctx.Persistent.Note.KnowsContact("slate"), "NotE contact must survive reset");

            // Rescue rule hook
            var solanum = db.FindCharacter("solanum");
            Require(!ctx.RescueRule.CanRescue(solanum, flute, ctx), "Rescue should require NoteCap.Rescue");
            new UnlockNoteCapability { capability = NoteCap.Rescue }.Apply(ctx);
            Require(ctx.RescueRule.CanRescue(solanum, flute, ctx), "Rescue should pass once Rescue cap unlocked and item carried");
            ctx.RescueRule.Apply(solanum, flute, ctx);
            Require(ctx.Loop.GetFate("solanum") == CharacterFate.Saved, "Solanum fate should become Saved");
        }

        // ==================== FULL PLAYMODE ROUTE ====================

        static void OnEditorUpdate()
        {
            int step = SessionState.GetInt(SessionKey, 0);
            if (step == 0 || !EditorApplication.isPlaying) return;
            double now = EditorApplication.timeSinceStartup;
            if (now < nextTick) return;
            nextTick = now + 0.08;

            try
            {
                Require(now - stepEntered < 45.0, $"PlayMode verification timed out at step {step}.{subStep}");
                var root = GameRoot.Instance;
                if (root == null || root.Context == null) return;
                var ctx = root.Context;

                switch (step)
                {
                    case 1: // Opening: pure black -> 3 Enters -> fyy greeting -> Shell
                        if (subStep == 0)
                        {
                            Require(root.terminalView.IsOpening, "Should boot into Opening phase");
                            root.terminalView.PressOpeningEnter();
                            root.terminalView.PressOpeningEnter();
                            root.terminalView.PressOpeningEnter();
                            subStep = 1;
                            return;
                        }
                        if (!root.terminalView.IsInShell) return;
                        Require(root.terminalView.OutputSnapshot.Contains("喂，有人在吗？"), "Missing fyy greeting");
                        AdvanceStep(2);
                        return;

                    case 2: // Install modules via Terminal, enter Desktop, verify Slate stranger intro + marshmallow
                        Require(root.terminalView.SubmitCommand("df").Success, "df failed");
                        Require(root.terminalView.SubmitCommand("install desktop").Success, "install desktop failed");
                        Require(root.terminalView.SubmitCommand("install internet").Success, "install internet failed");
                        Require(root.terminalView.SubmitCommand("install note").Success, "install note failed");
                        Require(root.terminalView.SubmitCommand("startx").Success, "startx failed");
                        Require(root.IsDesktopActive, "Desktop should be active after startx");
                        Require(ctx.Persistent.Note.KnowsContact("slate"), "Slate auto-intro contact missing");
                        Require(ctx.OwnsItem("marshmallow"), "Marshmallow should be delivered by Slate intro");

                        // Call rejection tests
                        var rej1 = ctx.Bus.Run(new StartCallCommand("hornfels", "marshmallow"));
                        Require(!rej1.Success && rej1.CallBlockReason == CallBlock.NoContact, "Expected NoContact");
                        var rej2 = ctx.Bus.Run(new StartCallCommand("slate", ""));
                        Require(!rej2.Success && rej2.CallBlockReason == CallBlock.NoItem, "Expected NoItem");

                        // Call Slate with marshmallow
                        Require(ctx.Bus.Run(new StartCallCommand("slate", "marshmallow")).Success, "Call Slate failed");
                        AdvanceStep(3);
                        return;

                    case 3: // Wait for Slate view, get Hornfels contact, inspect tower (off), hangup, call Hornfels
                        if (root.viewHost.IsBusy || root.viewHost.ActiveViewRoot == null) return;
                        Require(root.viewHost.ActiveViewRoot.TriggerHotspotById("hornfels_card"), "Click hornfels_card failed");
                        Require(ctx.Persistent.Note.KnowsContact("hornfels"), "Hornfels contact should unlock");
                        Require(root.viewHost.ActiveViewRoot.SwitchNode("tower"), "Switch to tower node failed");
                        var offHs = root.viewHost.ActiveViewRoot.CurrentNode.transform.Find("Hotspot_elevator_off");
                        var litHs = root.viewHost.ActiveViewRoot.CurrentNode.transform.Find("Hotspot_elevator_lit");
                        Require(offHs != null && offHs.gameObject.activeSelf && litHs != null && !litHs.gameObject.activeSelf, "Elevator should start OFF");

                        ctx.Bus.Run(new HangUpCommand());
                        AdvanceStep(4);
                        return;

                    case 4: // Wait for unload, then call Hornfels
                        if (root.viewHost.IsBusy || root.viewHost.LoadedSceneName != null) return;
                        Require(ctx.Bus.Run(new StartCallCommand("hornfels", "marshmallow")).Success, "Call Hornfels failed");
                        AdvanceStep(5);
                        return;

                    case 5: // Hornfels dialogue -> launch codes tag + Gabbro contact + flute -> edit file via Desktop TextEditor -> re-call Slate
                        if (root.viewHost.IsBusy || root.viewHost.ActiveViewRoot == null) return;
                        Require(root.viewHost.ActiveViewRoot.TriggerHotspotById("hornfels_talk"), "Trigger Hornfels dialogue failed");
                        Require(root.dialogueRunner.IsRunning, "DialogueRunner should be running");
                        root.dialogueRunner.Advance(); // Line -> Choice
                        root.dialogueRunner.PickChoice(0); // ask_gabbro -> gabbro contact + flute
                        root.dialogueRunner.Advance(); // End
                        Require(ctx.Persistent.Note.HasTag("tag_launch_codes"), "tag_launch_codes missing");
                        Require(ctx.Persistent.Note.KnowsContact("gabbro") && ctx.OwnsItem("flute"), "Gabbro + flute missing");

                        // Verify NotPresent rejection (Slate x Flute)
                        ctx.Bus.Run(new HangUpCommand());
                        AdvanceStep(6);
                        return;

                    case 6: // Desktop TextEditor edits /world/timberhearth/launch.codes, then re-call Slate
                        if (root.viewHost.IsBusy || root.viewHost.LoadedSceneName != null) return;
                        var notPres = ctx.Bus.Run(new StartCallCommand("slate", "flute"));
                        Require(!notPres.Success && notPres.CallBlockReason == CallBlock.NotPresent, "Expected NotPresent");

                        root.textEditorApp.LoadFile("/world/timberhearth/launch.codes");
                        Require(root.textEditorApp.SaveContent("42-09-17").Success, "TextEditor save failed");
                        Require(ctx.Loop.Flags.Get("launch_elevator_lit"), "launch_elevator_lit should be true");

                        Require(ctx.Bus.Run(new StartCallCommand("slate", "marshmallow")).Success, "Re-call Slate failed");
                        AdvanceStep(7);
                        return;

                    case 7: // Verify StateLayer flipped to LIT in Slate's tower, then hangup and call Gabbro
                        if (root.viewHost.IsBusy || root.viewHost.ActiveViewRoot == null) return;
                        Require(root.viewHost.ActiveViewRoot.SwitchNode("tower"), "Switch to tower failed");
                        var lit2 = root.viewHost.ActiveViewRoot.CurrentNode.transform.Find("Hotspot_elevator_lit");
                        Require(lit2 != null && lit2.gameObject.activeSelf, "Elevator StateLayer MUST be LIT after file edit!");
                        ctx.Bus.Run(new HangUpCommand());
                        AdvanceStep(8);
                        return;

                    case 8: // Call Gabbro with flute -> unlock NotE Carry + Statue contact
                        if (root.viewHost.IsBusy || root.viewHost.LoadedSceneName != null) return;
                        Require(ctx.Bus.Run(new StartCallCommand("gabbro", "flute")).Success, "Call Gabbro failed");
                        AdvanceStep(9);
                        return;

                    case 9:
                        if (root.viewHost.IsBusy || root.viewHost.ActiveViewRoot == null) return;
                        Require(root.viewHost.ActiveViewRoot.TriggerHotspotById("gabbro_talk"), "Trigger Gabbro talk failed");
                        while (root.dialogueRunner.IsRunning) root.dialogueRunner.Advance();
                        Require(ctx.Persistent.Note.HasCap(NoteCap.Carry), "NotE Carry cap should be unlocked");
                        Require(ctx.Persistent.Note.KnowsContact("statue"), "Statue contact should be unlocked");
                        ctx.Bus.Run(new HangUpCommand());
                        AdvanceStep(10);
                        return;

                    case 10: // Call Statue with SAME flute (same timepoint, different POV!) -> get projection_stone + nomai_a
                        if (root.viewHost.IsBusy || root.viewHost.LoadedSceneName != null) return;
                        Require(ctx.Bus.Run(new StartCallCommand("statue", "flute")).Success, "Call Statue failed");
                        AdvanceStep(11);
                        return;

                    case 11:
                        if (root.viewHost.IsBusy || root.viewHost.ActiveViewRoot == null) return;
                        Require(root.viewHost.ActiveViewRoot.TriggerHotspotById("lens_stare"), "Click lens_stare failed");
                        Require(root.viewHost.ActiveViewRoot.TriggerHotspotById("proj_stone_pickup"), "Click proj_stone_pickup failed");
                        Require(ctx.Persistent.Note.HasTag("tag_statue_stare"), "tag_statue_stare missing");
                        Require(ctx.OwnsItem("projection_stone") && ctx.Persistent.Note.KnowsContact("nomai_a"), "ProjectionStone + NomaiA missing");
                        ctx.Bus.Run(new HangUpCommand());
                        AdvanceStep(12);
                        return;

                    case 12: // Call 7-Years-Ago NomaiA with projection_stone
                        if (root.viewHost.IsBusy || root.viewHost.LoadedSceneName != null) return;
                        Require(ctx.Bus.Run(new StartCallCommand("nomai_a", "projection_stone")).Success, "Call NomaiA failed");
                        AdvanceStep(13);
                        return;

                    case 13:
                        if (root.viewHost.IsBusy || root.viewHost.ActiveViewRoot == null) return;
                        Require(root.viewHost.ActiveViewRoot.TriggerHotspotById("nomai_a_console"), "Click nomai_a_console failed");
                        while (root.dialogueRunner.IsRunning) root.dialogueRunner.Advance();
                        Require(ctx.Persistent.Note.HasTag("tag_atp_code") && ctx.Persistent.Note.KnowsContact("nomai_b"), "ATP code + NomaiB missing");
                        ctx.Bus.Run(new HangUpCommand());
                        AdvanceStep(14);
                        return;

                    case 14: // Call NomaiB -> quantum_shard + Meta drop solanum.contact -> confirm [y/n] -> drag to inbox!
                        if (root.viewHost.IsBusy || root.viewHost.LoadedSceneName != null) return;
                        Require(ctx.Bus.Run(new StartCallCommand("nomai_b", "projection_stone")).Success, "Call NomaiB failed");
                        AdvanceStep(15);
                        return;

                    case 15:
                        if (root.viewHost.IsBusy || root.viewHost.ActiveViewRoot == null) return;
                        Require(root.viewHost.ActiveViewRoot.TriggerHotspotById("nomai_b_window"), "Click nomai_b_window failed");
                        while (root.dialogueRunner.IsRunning) root.dialogueRunner.Advance();
                        Require(ctx.OwnsItem("quantum_shard"), "QuantumShard missing");
                        Require(root.terminalView.IsConfirmingWrite, "Terminal must ask [y/n] before writing outside file");
                        Require(root.terminalView.SubmitCommand("y").Success, "Confirm outside write failed");
                        string outsideFile = Path.Combine(root.metaBridge.OutsideDir, "solanum.contact");
                        Require(File.Exists(outsideFile), "outside/solanum.contact was not written");

                        // Simulate player dragging file into inbox/
                        File.Copy(outsideFile, Path.Combine(root.metaBridge.InboxDir, "solanum.contact"), true);
                        root.metaBridge.PollInboxNow();
                        Require(ctx.Persistent.Note.KnowsContact("solanum"), "Meta inbox drag should unlock Solanum contact");

                        // Carry quantum_shard in NotE & create a persistent user link, then trigger Day 7 Collapse!
                        Require(ctx.Bus.Run(new CarryItemCommand("quantum_shard")).Success, "Carry quantum_shard failed");
                        Require(ctx.Bus.Run(new LinkTagsCommand("tag_memory_loop", "tag_statue_stare")).Success, "Note link failed");
                        ctx.Bus.Run(new HangUpCommand());
                        AdvanceStep(16);
                        return;

                    case 16: // Advance to Day 7 end -> verify Global Collapse -> Cycle 2 Day 1 with ONLY NotE surviving!
                        if (root.viewHost.IsBusy || root.viewHost.LoadedSceneName != null) return;
                        if (subStep == 0)
                        {
                            ctx.AdvanceTime(24 * 7); // Cross Day 7 -> triggers Global Collapse
                            subStep = 1;
                            return;
                        }
                        if (root.loopManager.Phase != LoopPhase.Day || ctx.Loop.LoopIndex < 2) return;
                        Require(ctx.Loop.Day == 1, "Loop should reset to Day 1");
                        Require(!ctx.Loop.Flags.Get("launch_elevator_lit"), "Loop flags must reset");
                        Require(!ctx.Loop.Inventory.Has("marshmallow"), "Loop items must reset");
                        Require(ctx.Persistent.Note.KnowsContact("solanum"), "NotE contact Solanum must survive collapse");
                        Require(ctx.Persistent.Note.IsCarried("quantum_shard") && ctx.OwnsItem("quantum_shard"), "Carried QuantumShard must survive collapse");
                        Require(ctx.Persistent.Note.Links.Count >= 1, "NotE links must survive collapse");

                        // Re-install modules on Cycle 2 & immediately call Solanum with carried QuantumShard!
                        Require(ctx.Bus.Run(new InstallModuleCommand("desktop")).Success, "Cycle 2 install desktop failed");
                        Require(ctx.Bus.Run(new InstallModuleCommand("internet")).Success, "Cycle 2 install internet failed");
                        Require(ctx.Bus.Run(new InstallModuleCommand("note")).Success, "Cycle 2 install note failed");
                        Require(ctx.Bus.Run(new StartCallCommand("solanum", "quantum_shard")).Success, "Cycle 2 call Solanum with carried shard failed");
                        AdvanceStep(17);
                        return;

                    case 17: // Solanum dialogue -> unlocks NotE Rescue + Eye coords -> test Rescue hook -> trigger Ending!
                        if (root.viewHost.IsBusy || root.viewHost.ActiveViewRoot == null) return;
                        Require(root.viewHost.ActiveViewRoot.TriggerHotspotById("solanum_talk"), "Click solanum_talk failed");
                        while (root.dialogueRunner.IsRunning) root.dialogueRunner.Advance();
                        Require(ctx.Persistent.Note.HasCap(NoteCap.Rescue), "NotE Rescue cap should unlock");
                        Require(ctx.Persistent.Note.HasTag("tag_eye_coords"), "tag_eye_coords missing");

                        // Test Rescue hook with carried QuantumShard
                        var qShard = ctx.Database.FindItem("quantum_shard");
                        Require(root.viewHost.ActiveViewRoot.TriggerRescueByTargetId("rescue_solanum", qShard), "Rescue ItemDropTarget failed");
                        Require(ctx.Loop.GetFate("solanum") == CharacterFate.Saved, "Solanum fate must be Saved");

                        // Write both ending WorldFiles -> triggers Ending!
                        Require(ctx.Bus.Run(new WriteFileCommand("/world/vessel/nav.coords", "coords=EYE-7-3-9")).Success, "Write nav.coords failed");
                        Require(ctx.Bus.Run(new WriteFileCommand("/world/atp/core.lock", "UNLOCK-ATP-22")).Success, "Unlock core.lock failed");
                        Require(root.loopManager.Phase == LoopPhase.Ending, "Game must enter Ending phase!");

                        // Finally test reinstall resets cleanly
                        ctx.Bus.Run(new ReinstallCommand());
                        Require(ctx.Persistent.Note.Tags.Count == 0 && root.loopManager.Phase == LoopPhase.Opening, "Reinstall must wipe and return to Opening");

                        SessionState.SetInt(SessionKey, 0);
                        Debug.Log("GAME_V042_ALL_PASS");
                        if (Application.isBatchMode) EditorApplication.Exit(0);
                        else EditorApplication.ExitPlaymode();
                        return;
                }
            }
            catch (Exception ex)
            {
                SessionState.SetInt(SessionKey, 0);
                Debug.LogException(ex);
                if (Application.isBatchMode) EditorApplication.Exit(1);
                else EditorApplication.ExitPlaymode();
            }
        }

        static void AdvanceStep(int next)
        {
            SessionState.SetInt(SessionKey, next);
            subStep = 0;
            stepEntered = EditorApplication.timeSinceStartup;
        }
    }
}
