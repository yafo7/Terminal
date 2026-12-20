using System.Collections.Generic;
using System.IO;
using System.Linq;
using TerminalOK.Game.Core;
using TerminalOK.Game.Runtime;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;

namespace TerminalOK.Game.Editor
{
    // Validates all data references, scenes, conditions, effects and hotspots per architecture §13.
    public static class ContentValidator
    {
        [MenuItem("TerminalOK/Game/Validate Content")]
        public static void ValidateMenu()
        {
            var errors = ValidateAll(out var warnings);
            foreach (var w in warnings) Debug.LogWarning("[ContentValidator] " + w);
            foreach (var e in errors) Debug.LogError("[ContentValidator] " + e);
            if (errors.Count == 0)
                Debug.Log($"CONTENT_VALIDATION_PASS (warnings={warnings.Count})");
            else
                Debug.LogError($"CONTENT_VALIDATION_FAIL (errors={errors.Count}, warnings={warnings.Count})");
        }

        public static List<string> ValidateAll(out List<string> warnings)
        {
            var errors = new List<string>();
            warnings = new List<string>();

            var dbGuids = AssetDatabase.FindAssets("t:GameDatabase", new[] { "Assets/TerminalOK/Game" });
            if (dbGuids.Length == 0)
            {
                errors.Add("No GameDatabase asset found under Assets/TerminalOK/Game.");
                return errors;
            }

            string dbPath = AssetDatabase.GUIDToAssetPath(dbGuids[0]);
            var db = AssetDatabase.LoadAssetAtPath<GameDatabase>(dbPath);
            if (db == null) { errors.Add("Failed to load GameDatabase."); return errors; }
            if (db.loopConfig == null) errors.Add("GameDatabase.loopConfig is null.");

            var buildScenes = new HashSet<string>(EditorBuildSettings.scenes
                .Where(s => s.enabled)
                .Select(s => Path.GetFileNameWithoutExtension(s.path)));

            // 1. Check every ItemDef.linkedTimePoint has at least one ViewDef (except Special ending items)
            foreach (var item in db.items)
            {
                if (item == null) { errors.Add("Null entry in GameDatabase.items."); continue; }
                if (item.linkedTimePoint == null) continue;
                bool hasView = db.views.Any(v => v != null && v.timePoint == item.linkedTimePoint);
                if (!hasView)
                {
                    if (item.linkedTimePoint.era == EraKind.Special)
                        warnings.Add($"Special TimePoint '{item.linkedTimePoint.id}' (item '{item.id}') has no ViewDef (ending item).");
                    else
                        errors.Add($"ItemDef '{item.id}' links to TimePoint '{item.linkedTimePoint.id}' which has NO ViewDef.");
                }
            }

            // Capture plain metadata before OpenScene(..., Single) triggers UnloadUnusedAssets
            var viewChecks = new List<(string id, string sceneName, string entryNode)>();
            foreach (var view in db.views)
            {
                if (view == null) { errors.Add("Null entry in GameDatabase.views."); continue; }
                if (view.timePoint == null) errors.Add($"ViewDef '{view.id}' missing timePoint.");
                if (view.character == null) errors.Add($"ViewDef '{view.id}' missing character.");
                viewChecks.Add((view.id, view.sceneName, view.entryNode));
            }

            // 2. Check every ViewDef.sceneName exists on disk and in EditorBuildSettings, plus internal nodes/hotspots
            string prevScene = UnityEngine.SceneManagement.SceneManager.GetActiveScene().path;
            foreach (var vc in viewChecks)
            {
                string scenePath = $"Assets/TerminalOK/Game/Scenes/{vc.sceneName}.unity";
                if (!File.Exists(scenePath))
                {
                    errors.Add($"ViewDef '{vc.id}' references missing scene file: {scenePath}");
                    continue;
                }
                if (!buildScenes.Contains(vc.sceneName))
                    errors.Add($"ViewDef '{vc.id}' scene '{vc.sceneName}' is not enabled in EditorBuildSettings.");

                var sc = EditorSceneManager.OpenScene(scenePath, OpenSceneMode.Single);
                db = AssetDatabase.LoadAssetAtPath<GameDatabase>(dbPath);
                ViewRoot root = null;
                foreach (var go in sc.GetRootGameObjects())
                {
                    if (root == null) root = go.GetComponentInChildren<ViewRoot>(true);
                    CheckMissingScripts(go, vc.sceneName, errors);
                }

                if (root == null)
                {
                    errors.Add($"Scene '{vc.sceneName}' has no ViewRoot component.");
                }
                else
                {
                    var nodeIds = new HashSet<string>(root.nodes.Where(n => n != null).Select(n => n.nodeId));
                    if (!nodeIds.Contains(vc.entryNode))
                        errors.Add($"Scene '{vc.sceneName}' missing entryNode '{vc.entryNode}'.");

                    foreach (var nav in root.GetComponentsInChildren<NavHotspot>(true))
                    {
                        if (!nodeIds.Contains(nav.targetNodeId))
                            errors.Add($"Scene '{vc.sceneName}' NavHotspot '{nav.name}' targets missing node '{nav.targetNodeId}'.");
                        ValidateCondition(nav.visibleCondition, $"{vc.sceneName}/{nav.name}.visibleCondition", errors);
                    }
                    foreach (var ih in root.GetComponentsInChildren<InteractHotspot>(true))
                    {
                        ValidateCondition(ih.visibleCondition, $"{vc.sceneName}/{ih.name}.visibleCondition", errors);
                        ValidateCondition(ih.interactCondition, $"{vc.sceneName}/{ih.name}.interactCondition", errors);
                        ValidateEffects(ih.onInteract, db, $"{vc.sceneName}/{ih.name}.onInteract", errors);
                    }
                    foreach (var sl in root.GetComponentsInChildren<StateLayer>(true))
                        ValidateCondition(sl.condition, $"{vc.sceneName}/{sl.name}.condition", errors);
                }
            }

            // 3. Check Game_Main scene exists and has zero missing scripts
            const string mainScenePath = "Assets/TerminalOK/Game/Scenes/Game_Main.unity";
            if (!File.Exists(mainScenePath))
                errors.Add("Missing Game_Main.unity scene.");
            else
            {
                if (!buildScenes.Contains("Game_Main"))
                    errors.Add("Game_Main is not enabled in EditorBuildSettings.");
                var mainSc = EditorSceneManager.OpenScene(mainScenePath, OpenSceneMode.Single);
                foreach (var go in mainSc.GetRootGameObjects())
                    CheckMissingScripts(go, "Game_Main", errors);
            }

            // Reload db after opening scenes before validating ScriptableObject graphs
            db = AssetDatabase.LoadAssetAtPath<GameDatabase>(dbPath);

            // 4. Validate Dialogues, ChatThreads, WorldFiles & LoopConfig conditions/effects
            foreach (var d in db.dialogues)
            {
                if (d == null) continue;
                foreach (var n in d.nodes)
                {
                    if (n == null) continue;
                    ValidateCondition(n.condition, $"Dialogue:{d.id}/{n.id}", errors);
                    ValidateEffects(n.effects, db, $"Dialogue:{d.id}/{n.id}", errors);
                    foreach (var c in n.choices)
                        ValidateCondition(c?.condition, $"Dialogue:{d.id}/{n.id}.choice", errors);
                }
            }
            foreach (var ct in db.chatThreads)
            {
                if (ct == null) continue;
                foreach (var e in ct.entries)
                {
                    ValidateCondition(e?.triggerCondition, $"Chat:{ct.id}/{e?.id}", errors);
                    ValidateEffects(e?.onDelivered, db, $"Chat:{ct.id}/{e?.id}", errors);
                }
                foreach (var r in ct.replies)
                {
                    ValidateCondition(r?.condition, $"Chat:{ct.id}/reply:{r?.id}", errors);
                    ValidateEffects(r?.effects, db, $"Chat:{ct.id}/reply:{r?.id}", errors);
                }
            }
            foreach (var wf in db.worldFiles)
            {
                if (wf == null) continue;
                ValidateEffects(wf.onValid, db, $"WorldFile:{wf.path}.onValid", errors);
                ValidateEffects(wf.onRead, db, $"WorldFile:{wf.path}.onRead", errors);
            }
            if (db.loopConfig != null)
                ValidateCondition(db.loopConfig.endingCondition, "LoopConfig.endingCondition", errors);

            if (!string.IsNullOrEmpty(prevScene) && File.Exists(prevScene))
                EditorSceneManager.OpenScene(prevScene, OpenSceneMode.Single);

            return errors;
        }

        static void CheckMissingScripts(GameObject root, string sceneName, List<string> errors)
        {
            foreach (var tr in root.GetComponentsInChildren<Transform>(true))
            {
                var comps = tr.GetComponents<Component>();
                for (int i = 0; i < comps.Length; i++)
                    if (comps[i] == null)
                        errors.Add($"Missing script component on '{sceneName}/{tr.name}'.");
            }
        }

        static void ValidateCondition(Condition cond, string origin, List<string> errors)
        {
            if (cond == null) return;
            switch (cond)
            {
                case HasTag ht when ht.tag == null: errors.Add($"{origin}: HasTag.tag is null."); break;
                case HasItem hi when hi.item == null: errors.Add($"{origin}: HasItem.item is null."); break;
                case KnowsContact kc when kc.who == null: errors.Add($"{origin}: KnowsContact.who is null."); break;
                case ModuleInstalled mi when mi.module == null: errors.Add($"{origin}: ModuleInstalled.module is null."); break;
                case CharacterHasFate cf when cf.who == null: errors.Add($"{origin}: CharacterHasFate.who is null."); break;
                case All all when all.items != null:
                    foreach (var sub in all.items) ValidateCondition(sub, origin + ".All", errors);
                    break;
                case Any any when any.items != null:
                    foreach (var sub in any.items) ValidateCondition(sub, origin + ".Any", errors);
                    break;
                case Not not:
                    ValidateCondition(not.inner, origin + ".Not", errors);
                    break;
            }
        }

        static void ValidateEffects(List<Effect> effects, GameDatabase db, string origin, List<string> errors)
        {
            if (effects == null) return;
            foreach (var eff in effects)
            {
                if (eff == null) continue;
                switch (eff)
                {
                    case GiveTag gt when gt.tag == null:
                        errors.Add($"{origin}: GiveTag.tag is null."); break;
                    case GiveItem gi when gi.item == null:
                        errors.Add($"{origin}: GiveItem.item is null."); break;
                    case GiveContact gc:
                        if (gc.who == null) errors.Add($"{origin}: GiveContact.who is null.");
                        else if (gc.who.chatThread == null && db.FindChatThread(gc.who.id) == null)
                            errors.Add($"{origin}: GiveContact targets '{gc.who.id}' which has NO ChatThreadDef.");
                        break;
                    case StartDialogue sd when sd.dialogue == null:
                        errors.Add($"{origin}: StartDialogue.dialogue is null."); break;
                    case SetCharacterFate sf when sf.who == null:
                        errors.Add($"{origin}: SetCharacterFate.who is null."); break;
                }
            }
        }
    }
}
