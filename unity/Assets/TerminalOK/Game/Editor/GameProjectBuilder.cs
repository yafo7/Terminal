using System.Collections.Generic;
using System.IO;
using System.Linq;
using TerminalOK.Game.Core;
using TerminalOK.Game.Runtime;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.SceneManagement;
using UnityEngine.UI;

namespace TerminalOK.Game.Editor
{
    // Generates missing Placeholder_OuterWilds ScriptableObject pack, serialized Game_Main scene,
    // and all 7 serialized View_* scenes (never overwrites existing scenes unless Rebuild is chosen).
    public static class GameProjectBuilder
    {
        public const string DataRoot = "Assets/TerminalOK/Game/Data/Placeholder_OuterWilds";
        public const string ScenesRoot = "Assets/TerminalOK/Game/Scenes";

        [MenuItem("TerminalOK/Game/Build Missing Assets & Scenes")]
        public static void BuildMissing() => BuildAll(overwrite: false);

        [MenuItem("TerminalOK/Game/Rebuild Placeholder Pack & Scenes (Overwrite)")]
        public static void RebuildAll() => BuildAll(overwrite: true);

        public static GameDatabase BuildAll(bool overwrite)
        {
            Directory.CreateDirectory(DataRoot + "/TimePoints");
            Directory.CreateDirectory(DataRoot + "/Characters");
            Directory.CreateDirectory(DataRoot + "/Items");
            Directory.CreateDirectory(DataRoot + "/Tags");
            Directory.CreateDirectory(DataRoot + "/Views");
            Directory.CreateDirectory(DataRoot + "/WorldFiles");
            Directory.CreateDirectory(DataRoot + "/Modules");
            Directory.CreateDirectory(DataRoot + "/Dialogues");
            Directory.CreateDirectory(DataRoot + "/Chats");
            Directory.CreateDirectory(ScenesRoot);

            PlaceholderArtGenerator.GenerateAllMissing(overwrite);

            var db = CreateOrLoad<GameDatabase>($"{DataRoot}/OuterWilds_GameDatabase.asset", overwrite);
            var cfg = CreateOrLoad<LoopConfig>($"{DataRoot}/OuterWilds_LoopConfig.asset", overwrite);
            db.loopConfig = cfg;

            // --- Modules ---
            var modDesktop = CreateOrLoad<ModuleDef>($"{DataRoot}/Modules/mod_desktop.asset", overwrite);
            modDesktop.id = "desktop"; modDesktop.displayName = "Desktop"; modDesktop.sizeKB = 6144;
            modDesktop.windowId = "desktop"; modDesktop.icon = LoadSprite("Icons/icon_files");
            modDesktop.terminalCommands = new List<string> { "startx", "exit" };

            var modInterNet = CreateOrLoad<ModuleDef>($"{DataRoot}/Modules/mod_internet.asset", overwrite);
            modInterNet.id = "internet"; modInterNet.displayName = "InterNet"; modInterNet.sizeKB = 2048;
            modInterNet.windowId = "internet"; modInterNet.icon = LoadSprite("Icons/icon_internet");
            modInterNet.terminalCommands = new List<string> { "contacts", "msg", "call", "hangup" };

            var modNotE = CreateOrLoad<ModuleDef>($"{DataRoot}/Modules/mod_note.asset", overwrite);
            modNotE.id = "note"; modNotE.displayName = "NotE"; modNotE.sizeKB = 2048;
            modNotE.windowId = "note"; modNotE.icon = LoadSprite("Icons/icon_note");
            modNotE.terminalCommands = new List<string> { "note", "carry", "uncarry" };

            db.modules = new List<ModuleDef> { modDesktop, modInterNet, modNotE };

            // --- Characters ---
            var chFyy = MakeChar("fyy", "fyy", "Portraits/portrait_fyy", "  ▄▀▀▀▀▄  \n █ ▪  ▪ █ \n █  ▀▀  █ \n  ▀▄▄▄▄▀  ", overwrite);
            var chSlate = MakeChar("slate", "Slate", "Portraits/portrait_slate", "  ▄████▄  \n █ ▀  ▀ █ \n  ▀▄▄▄▄▀  ", overwrite);
            var chHornfels = MakeChar("hornfels", "Hornfels", "Portraits/portrait_hornfels", "  ▄▀▀▀▀▄  \n █ ◉  ◉ █ \n  ▀▄▄▄▄▀  ", overwrite);
            var chGabbro = MakeChar("gabbro", "Gabbro", "Portraits/portrait_gabbro", "  ▄▀▀▀▀▄  \n █ ─  ─ █ \n  ▀▄▄▄▄▀  ", overwrite);
            var chStatue = MakeChar("statue", "Nomai 石像", "Portraits/portrait_statue", " ████████ \n ██◉██◉██ \n ████████ ", overwrite);
            var chChert = MakeChar("chert", "Chert", "Portraits/portrait_chert", "  ▄▀▀▀▀▄  \n █ •  • █ \n  ▀▄▄▄▄▀  ", overwrite);
            var chNomaiA = MakeChar("nomai_a", "Nomai 研究者 A", "Portraits/portrait_nomai_a", "  ▄▀██▀▄  \n █ ◈◈◈ █ \n  ▀▄▄▄▄▀  ", overwrite);
            var chNomaiB = MakeChar("nomai_b", "Nomai 研究者 B", "Portraits/portrait_nomai_b", "  ▄▀██▀▄  \n █ ◇◆◇ █ \n  ▀▄▄▄▄▀  ", overwrite);
            var chSolanum = MakeChar("solanum", "Solanum", "Portraits/portrait_solanum", "  ▄▀██▀▄  \n █ ✦◈✦ █ \n  ▀▄▄▄▄▀  ", overwrite);

            db.fyyCharacter = chFyy;
            db.fyyOpeningLines = new List<string>
            {
                "(#`O′)喂，有人在吗？",
                "……太好了，{user}，终于连上了。",
                "我只是刚好路过这里。先敲 `ls` 或 `df` 看看吧，装上 `Desktop`、`InterNet` 和 `NotE` 就能进桌面了。"
            };
            db.fyyResetBootLines = new List<string>
            {
                "kernel: workspace flush complete (7s -> 7y)",
                "mount: /note [persistent] ok",
                "cycle restarted · Day 1 08:00"
            };
            db.characters = new List<CharacterDef> { chSlate, chHornfels, chGabbro, chStatue, chChert, chNomaiA, chNomaiB, chSolanum };

            // --- TimePoints & Items ---
            var tpVillage = MakeTimePoint("tp_now_d1_village", EraKind.Now, 1, "木炉星村庄", overwrite);
            var tpIsland = MakeTimePoint("tp_now_d3_island", EraKind.Now, 3, "巨人深渊小岛", overwrite);
            var tpCamp = MakeTimePoint("tp_now_d7_camp", EraKind.Now, 7, "余烬双星营地", overwrite);
            var tpSunStation = MakeTimePoint("tp_7y_sunstation", EraKind.SevenYearsAgo, 1, "太阳站点火测试日", overwrite);
            var tpQuantumMoon = MakeTimePoint("tp_7y_quantummoon", EraKind.SevenYearsAgo, 1, "量子卫星第六地点", overwrite);
            var tpAtp = MakeTimePoint("tp_special_atp", EraKind.Special, 1, "灰烬双星计划核心", overwrite);
            db.timePoints = new List<TimePointDef> { tpVillage, tpIsland, tpCamp, tpSunStation, tpQuantumMoon, tpAtp };

            var itMarshmallow = MakeItem("marshmallow", "棉花糖", "Items/item_marshmallow", "烤得微焦的棉花糖，带着木炉星营火的烟味。", tpVillage, true, EraKind.Now, overwrite);
            var itFlute = MakeItem("flute", "Gabbro 的长笛", "Items/item_flute", "海风吹久了的木笛，留着巨人深渊的潮气。", tpIsland, true, EraKind.Now, overwrite);
            var itDrum = MakeItem("drum", "Chert 的鼓", "Items/item_drum", "小巧的旅行鼓，鼓面上沾着余烬双星的红沙。", tpCamp, true, EraKind.Now, overwrite);
            var itProjStone = MakeItem("projection_stone", "投影石", "Items/item_projection_stone", "刻着太阳站纹样的石片，边缘已经开始微微泛冷。", tpSunStation, true, EraKind.SevenYearsAgo, overwrite);
            var itQuantumShard = MakeItem("quantum_shard", "量子碎片", "Items/item_quantum_shard", "你不看它的时候，它似乎会换一个角度。", tpQuantumShard(tpQuantumMoon), true, EraKind.SevenYearsAgo, overwrite);
            var itWarpCore = MakeItem("warp_core", "高级跃迁核心", "Items/item_warp_core", "灰烬双星核心组件，拆下后循环将不再重启。", tpAtp, true, EraKind.Special, overwrite);

            tpVillage.keyItem = itMarshmallow;
            tpIsland.keyItem = itFlute;
            tpCamp.keyItem = itDrum;
            tpSunStation.keyItem = itProjStone;
            tpQuantumMoon.keyItem = itQuantumShard;
            tpAtp.keyItem = itWarpCore;
            db.items = new List<ItemDef> { itMarshmallow, itFlute, itDrum, itProjStone, itQuantumShard, itWarpCore };

            // --- Views (TimePoint x Present Character = 7 View scenes) ---
            var vSlate = MakeView("view_village_slate", tpVillage, chSlate, "View_NowD1Village_Slate", "campfire", 12, Color.white, overwrite);
            var vHornfels = MakeView("view_village_hornfels", tpVillage, chHornfels, "View_NowD1Village_Hornfels", "hall", 12, Color.white, overwrite);
            var vGabbro = MakeView("view_island_gabbro", tpIsland, chGabbro, "View_NowD3Island_Gabbro", "hammock", 12, Color.white, overwrite);
            var vStatue = MakeView("view_island_statue", tpIsland, chStatue, "View_NowD3Island_Statue", "lens", 12, new Color(0.90f, 0.96f, 0.96f, 1f), overwrite);
            var vChert = MakeView("view_camp_chert", tpCamp, chChert, "View_NowD7Camp_Chert", "camp", 12, new Color(1f, 0.93f, 0.88f, 1f), overwrite);
            var vNomaiA = MakeView("view_sunstation_nomai_a", tpSunStation, chNomaiA, "View_7YAgoSunStation_NomaiA", "console", 12, new Color(0.84f, 0.91f, 0.96f, 1f), overwrite);
            var vNomaiB = MakeView("view_sunstation_nomai_b", tpSunStation, chNomaiB, "View_7YAgoSunStation_NomaiB", "window", 12, new Color(0.84f, 0.91f, 0.96f, 1f), overwrite);
            var vSolanum = MakeView("view_qmoon_solanum", tpQuantumMoon, chSolanum, "View_7YAgoQuantumMoon_Solanum", "shrine", 12, new Color(0.86f, 0.85f, 0.96f, 1f), overwrite);
            db.views = new List<ViewDef> { vSlate, vHornfels, vGabbro, vStatue, vChert, vNomaiA, vNomaiB, vSolanum };

            // --- Tags (NotE sticky notes + Contact tags + Related auto-link graph) ---
            var tagContactSlate = MakeTag("c_slate", "Slate", "木炉星营火旁的造船师", vSlate, EraKind.Now, "contacts", true, chSlate, overwrite);
            var tagContactHornfels = MakeTag("c_hornfels", "Hornfels", "天文台馆长，掌管发射密码", vSlate, EraKind.Now, "contacts", true, chHornfels, overwrite);
            var tagContactGabbro = MakeTag("c_gabbro", "Gabbro", "在巨人深渊小岛吊床上", vHornfels, EraKind.Now, "contacts", true, chGabbro, overwrite);
            var tagContactStatue = MakeTag("c_statue", "Nomai 石像", "突然睁眼的石头雕像", vGabbro, EraKind.Now, "contacts", true, chStatue, overwrite);
            var tagContactChert = MakeTag("c_chert", "Chert", "余烬双星营地观星者", vHornfels, EraKind.Now, "contacts", true, chChert, overwrite);
            var tagContactNomaiA = MakeTag("c_nomai_a", "Nomai 研究者 A", "投影石署名：太阳站控制台", vStatue, EraKind.SevenYearsAgo, "contacts", true, chNomaiA, overwrite);
            var tagContactNomaiB = MakeTag("c_nomai_b", "Nomai 研究者 B", "投影石署名：太阳站观测窗", vNomaiA, EraKind.SevenYearsAgo, "contacts", true, chNomaiB, overwrite);
            var tagContactSolanum = MakeTag("c_solanum", "Solanum", "来自外部文件夹的量子信号", vNomaiB, EraKind.SevenYearsAgo, "contacts", true, chSolanum, overwrite);

            var tagLaunchCodes = MakeTag("tag_launch_codes", "发射密码 42-09-17", "写入 /world/timberhearth/launch.codes 可点亮发射电梯", vHornfels, EraKind.Now, "village", false, null, overwrite);
            var tagStatueStare = MakeTag("tag_statue_stare", "石像盯着镜头后面", "切换石像视角才看见：它盯着的是屏幕外的观察者", vStatue, EraKind.Now, "loop", false, null, overwrite);
            var tagMemoryLoop = MakeTag("tag_memory_loop", "记忆会被送回去", "Gabbro：只有被记录下的东西能跨过循环（NotE 携带解锁）", vGabbro, EraKind.Now, "loop", false, null, overwrite);
            var tagSunDying = MakeTag("tag_sun_dying", "太阳正在衰老", "Chert：并非外力袭击，这轮宇宙正自然走到尽头", vChert, EraKind.Now, "loop", false, null, overwrite);
            var tagIgniteFail = MakeTag("tag_ignite_failed", "太阳站点火失败", "ignite.log 显示七年前人工触发超新星并未成功", vNomaiA, EraKind.SevenYearsAgo, "nomai", false, null, overwrite);
            var tagAtpCode = MakeTag("tag_atp_code", "灰烬双星锁码", "/world/atp/core.lock 解锁口令：UNLOCK-ATP-22", vNomaiA, EraKind.SevenYearsAgo, "nomai", false, null, overwrite);
            var tagEyeCoords = MakeTag("tag_eye_coords", "宇宙之眼坐标", "写入 /world/vessel/nav.coords -> coords=EYE-7-3-9", vSolanum, EraKind.SevenYearsAgo, "ending", false, null, overwrite);

            // Auto-link graph (Ship Log style)
            tagContactSlate.relatedTags = new List<TagDef> { tagContactHornfels };
            tagContactHornfels.relatedTags = new List<TagDef> { tagLaunchCodes, tagContactGabbro, tagContactChert };
            tagContactGabbro.relatedTags = new List<TagDef> { tagMemoryLoop, tagContactStatue };
            tagContactStatue.relatedTags = new List<TagDef> { tagStatueStare, tagContactNomaiA };
            tagMemoryLoop.relatedTags = new List<TagDef> { tagStatueStare, tagSunDying };
            tagIgniteFail.relatedTags = new List<TagDef> { tagSunDying, tagAtpCode };
            tagContactNomaiA.relatedTags = new List<TagDef> { tagIgniteFail, tagContactNomaiB };
            tagContactNomaiB.relatedTags = new List<TagDef> { tagContactSolanum };
            tagContactSolanum.relatedTags = new List<TagDef> { tagEyeCoords };
            tagEyeCoords.relatedTags = new List<TagDef> { tagAtpCode };

            db.tags = new List<TagDef>
            {
                tagContactSlate, tagContactHornfels, tagContactGabbro, tagContactStatue,
                tagContactChert, tagContactNomaiA, tagContactNomaiB, tagContactSolanum,
                tagLaunchCodes, tagStatueStare, tagMemoryLoop, tagSunDying,
                tagIgniteFail, tagAtpCode, tagEyeCoords
            };

            // --- WorldFiles (§5.4) ---
            var wfLaunch = CreateOrLoad<WorldFileDef>($"{DataRoot}/WorldFiles/wf_launch_codes.asset", overwrite);
            wfLaunch.id = "launch_codes";
            wfLaunch.path = "/world/timberhearth/launch.codes";
            wfLaunch.kind = FileKind.Editable;
            wfLaunch.initialContent = "00-00-00";
            wfLaunch.validator = new ExactMatchValidator { expected = "42-09-17", ignoreCase = true, ignoreWhitespace = true };
            wfLaunch.onValid = new List<Effect> { new SetFlag { key = "launch_elevator_lit", value = true } };
            wfLaunch.onValidMessage = "launch.codes accepted -> timberhearth elevator online";
            wfLaunch.onRead = new List<Effect>();

            var wfIgnite = CreateOrLoad<WorldFileDef>($"{DataRoot}/WorldFiles/wf_ignite_log.asset", overwrite);
            wfIgnite.id = "ignite_log";
            wfIgnite.path = "/world/sunstation/ignite.log";
            wfIgnite.kind = FileKind.ReadOnly;
            wfIgnite.initialContent = "[SUN STATION LOG]\nfiring sequence complete.\nresult: FAILED — solar output unchanged.\nstatus: project suspended.";
            wfIgnite.validator = null;
            wfIgnite.onValid = new List<Effect>();
            wfIgnite.onRead = new List<Effect> { new GiveTag { tag = tagIgniteFail } };

            var wfCoords = CreateOrLoad<WorldFileDef>($"{DataRoot}/WorldFiles/wf_nav_coords.asset", overwrite);
            wfCoords.id = "nav_coords";
            wfCoords.path = "/world/vessel/nav.coords";
            wfCoords.kind = FileKind.Editable;
            wfCoords.initialContent = "coords=UNKNOWN";
            wfCoords.validator = new KeyValueValidator { key = "coords", expectedValue = "EYE-7-3-9", ignoreCase = true };
            wfCoords.onValid = new List<Effect> { new SetFlag { key = "eye_coords_set", value = true } };
            wfCoords.onValidMessage = "vessel navigation locked: EYE-7-3-9";
            wfCoords.onRead = new List<Effect>();

            var wfCoreLock = CreateOrLoad<WorldFileDef>($"{DataRoot}/WorldFiles/wf_core_lock.asset", overwrite);
            wfCoreLock.id = "core_lock";
            wfCoreLock.path = "/world/atp/core.lock";
            wfCoreLock.kind = FileKind.Lock;
            wfCoreLock.initialContent = "LOCKED";
            wfCoreLock.validator = new ExactMatchValidator { expected = "UNLOCK-ATP-22", ignoreCase = true, ignoreWhitespace = true };
            wfCoreLock.onValid = new List<Effect>
            {
                new SetFlag { key = "loop_stopped", value = true },
                new GiveItem { item = itWarpCore }
            };
            wfCoreLock.onValidMessage = "ATP warp core released -> cycle loop disengaged";
            wfCoreLock.onRead = new List<Effect>();

            db.worldFiles = new List<WorldFileDef> { wfLaunch, wfIgnite, wfCoords, wfCoreLock };

            // --- ChatThreads (No era labels!) ---
            db.chatThreads = new List<ChatThreadDef>
            {
                MakeChat("chat_slate", chSlate, true, new List<ChatEntry> {
                    new ChatEntry {
                        id = "intro",
                        text = "早啊！今天是发射日，营火边的棉花糖烤好了，先接通视频来看看发射台吧。",
                        onDelivered = new List<Effect> { new GiveItem { item = itMarshmallow } }
                    },
                    new ChatEntry {
                        id = "elevator_done",
                        text = "哇，电梯灯自己亮了！你在那头改了什么？",
                        triggerCondition = new WorldFlag { key = "launch_elevator_lit", value = true }
                    }
                }, new List<ChatReplyOption> {
                    new ChatReplyOption {
                        id = "ask_codes",
                        label = "发射密码在哪？",
                        playerText = "电梯的发射密码在谁那里？",
                        responseText = "在天文台 Hornfels 那儿，他的名片就贴在我这边的柱子上。"
                    }
                }, overwrite),

                MakeChat("chat_hornfels", chHornfels, false, new List<ChatEntry> {
                    new ChatEntry { id = "intro", text = "你好，找发射密码的话，用同一份棉花糖接通我的视角吧。" }
                }, new List<ChatReplyOption>(), overwrite),

                MakeChat("chat_gabbro", chGabbro, false, new List<ChatEntry> {
                    new ChatEntry { id = "intro", text = "嘘，海风挺舒服。带上我的长笛打过来，我有件怪事想给你看。" }
                }, new List<ChatReplyOption>(), overwrite),

                MakeChat("chat_statue", chStatue, false, new List<ChatEntry> {
                    new ChatEntry { id = "intro", text = "……（低沉的石质共鸣声）" }
                }, new List<ChatReplyOption>(), overwrite),

                MakeChat("chat_chert", chChert, false, new List<ChatEntry> {
                    new ChatEntry { id = "intro", text = "奇怪，今天的星图和昨天对不上……带上我的鼓来看看营地的天空吧。" }
                }, new List<ChatReplyOption>(), overwrite),

                MakeChat("chat_nomai_a", chNomaiA, false, new List<ChatEntry> {
                    new ChatEntry { id = "intro", text = "信号接通了？如果你手头有投影石，随时接入控制台视角。" }
                }, new List<ChatReplyOption>(), overwrite),

                MakeChat("chat_nomai_b", chNomaiB, false, new List<ChatEntry> {
                    new ChatEntry { id = "intro", text = "点火读数不对劲。接入观测窗这边，我把另一份联络信息发了出去。" }
                }, new List<ChatReplyOption>(), overwrite),

                MakeChat("chat_solanum", chSolanum, false, new List<ChatEntry> {
                    new ChatEntry { id = "intro", text = "你是新的访客吗？若你带着量子碎片，请接通这里。" }
                }, new List<ChatReplyOption>(), overwrite)
            };

            // --- Dialogues (Imported via DialogueScriptImporter §4.8!) ---
            var dlgHornfels = CreateOrLoad<DialogueDef>($"{DataRoot}/Dialogues/dlg_hornfels.asset", overwrite);
            DialogueScriptImporter.PopulateDialogue(dlgHornfels, "dlg_hornfels", @"
# view: tp_now_d1_village / hornfels
@hornfels: 你可算来了，发射密码是 42-09-17。回去改一下 /world/timberhearth/launch.codes 就行。
!give_tag tag_launch_codes
? 问问 Gabbro 在哪 -> ask_gabbro
? 问问天上的星象 -> ask_chert
? 先这样 -> end
== ask_gabbro
@hornfels: 他在巨人深渊的小岛上躺着呢，联系方式我抄给你，旁边的柜子里还有他落下的长笛。
!give_contact gabbro
!give_item flute
== ask_chert
@hornfels: Chert 正在余烬双星守着天空，这是他的联系方式和旅行鼓。
!give_contact chert
!give_item drum
", db);

            var dlgGabbro = CreateOrLoad<DialogueDef>($"{DataRoot}/Dialogues/dlg_gabbro.asset", overwrite);
            DialogueScriptImporter.PopulateDialogue(dlgGabbro, "dlg_gabbro", @"
# view: tp_now_d3_island / gabbro
@gabbro: 嘿，你看见海边那尊石像了吗？它刚睁开眼睛死死盯着这边。
@gabbro: 我怀疑每次世界重来，只有被记录进某种东西里的记忆才不会被刷掉。
!give_tag tag_memory_loop
!unlock_cap Carry
@gabbro: 对了，我给那尊石像也挂了个频段，你可以直接打进石像自己的视角看看。
!give_contact statue
", db);

            var dlgChert = CreateOrLoad<DialogueDef>($"{DataRoot}/Dialogues/dlg_chert.asset", overwrite);
            DialogueScriptImporter.PopulateDialogue(dlgChert, "dlg_chert", @"
# view: tp_now_d7_camp / chert
@chert: 天上的恒星一颗接一颗暗下去了……不是谁按下了开关，是这轮宇宙自然走到了第七天。
!give_tag tag_sun_dying
@chert: 我桌角半边刚刚突然卡死消失了。但愿你的笔记不会跟着碎掉。
!collapse_local chert_desk
", db);

            var dlgNomaiA = CreateOrLoad<DialogueDef>($"{DataRoot}/Dialogues/dlg_nomai_a.asset", overwrite);
            DialogueScriptImporter.PopulateDialogue(dlgNomaiA, "dlg_nomai_a", @"
# view: tp_7y_sunstation / nomai_a
@nomai_a: 点火失败了。我们的太阳站根本没能触发超新星——你可以去读 /world/sunstation/ignite.log。
@nomai_a: 如果有朝一日循环自行启动，关闭灰烬双星核心的锁码是 UNLOCK-ATP-22。
!give_tag tag_atp_code
@nomai_a: 观测窗那边的同事刚把一份联络信号写到了外面，给你他的频段。
!give_contact nomai_b
", db);

            var dlgNomaiB = CreateOrLoad<DialogueDef>($"{DataRoot}/Dialogues/dlg_nomai_b.asset", overwrite);
            DialogueScriptImporter.PopulateDialogue(dlgNomaiB, "dlg_nomai_b", @"
# view: tp_7y_sunstation / nomai_b
@nomai_b: 窗外的太阳纹丝不动……但量子卫星那边传回了一段微弱的联络文件。
@nomai_b: 我把 solanum.contact 写到外面的文件夹了，你把它拖进 inbox 就能联系上她。顺便带走这块量子碎片。
!give_item quantum_shard
!drop_meta solanum.contact|CONTACT:solanum|太阳站发来的外部联络文件 solanum.contact，是否写入外部 outside 目录？
", db);

            var dlgSolanum = CreateOrLoad<DialogueDef>($"{DataRoot}/Dialogues/dlg_solanum.asset", overwrite);
            DialogueScriptImporter.PopulateDialogue(dlgSolanum, "dlg_solanum", @"
# view: tp_7y_quantummoon / solanum
@solanum: 很高兴遇见你。这片第六地点并不在寻常时间流里。
@solanum: 宇宙之眼的坐标已经记录完成：在 /world/vessel/nav.coords 中写入 coords=EYE-7-3-9。
!give_tag tag_eye_coords
@solanum: 另外，你的 NotE 空间似乎比你想象的更牢固——它甚至能护住一个人越过刷新。
!unlock_cap Rescue
", db);

            db.dialogues = new List<DialogueDef> { dlgHornfels, dlgGabbro, dlgChert, dlgNomaiA, dlgNomaiB, dlgSolanum };

            // --- Meta Inbox Entry (Solanum contact via player folder drag §5.2 & §9) ---
            db.metaInboxEntries = new List<MetaInboxEntry>
            {
                new MetaInboxEntry
                {
                    fileName = "solanum.contact",
                    expectedToken = "CONTACT:solanum",
                    unlockContact = chSolanum,
                    terminalNotice = "[inbox] received solanum.contact -> added contact Solanum"
                }
            };

            // --- Ending Config (§5.6) ---
            cfg.daysPerLoop = 7;
            cfg.startDay = 1;
            cfg.startHour = 8;
            cfg.diskCapacityKB = 32768;
            cfg.systemBaseKB = 4096;
            cfg.carrySlotCount = 1;
            cfg.globalCollapseDuration = 8f;
            cfg.collapseOmenStartDay = 6;
            cfg.resetModulesEachLoop = true;
            cfg.skipOpeningAfterFirstLoop = true;
            cfg.showSevenYearsAgoTransitionFx = false;
            cfg.useRealUsernameInPrompt = true;
            cfg.endingCondition = new All
            {
                items = new List<Condition>
                {
                    new WorldFlag { key = "eye_coords_set", value = true },
                    new WorldFlag { key = "loop_stopped", value = true }
                }
            };
            cfg.endingTitle = "Terminal OK · 循环已终止（占位结局）";
            cfg.endingLines = new List<string>
            {
                "高级跃迁核心已脱离，宇宙之眼坐标已锁定。",
                "第七天结束的刷新没有到来。",
                "({user}，占位流程已全通；替换 Data/Placeholder_OuterWilds 即可接入正式故事。)"
            };

            // Mark every ScriptableObject dirty so Unity serializes all mutated fields & SerializeReference objects!
            EditorUtility.SetDirty(cfg);
            foreach (var a in db.modules) if (a) EditorUtility.SetDirty(a);
            foreach (var a in db.timePoints) if (a) EditorUtility.SetDirty(a);
            foreach (var a in db.characters) if (a) EditorUtility.SetDirty(a);
            if (db.fyyCharacter) EditorUtility.SetDirty(db.fyyCharacter);
            foreach (var a in db.items) if (a) EditorUtility.SetDirty(a);
            foreach (var a in db.views) if (a) EditorUtility.SetDirty(a);
            foreach (var a in db.tags) if (a) EditorUtility.SetDirty(a);
            foreach (var a in db.worldFiles) if (a) EditorUtility.SetDirty(a);
            foreach (var a in db.chatThreads) if (a) EditorUtility.SetDirty(a);
            foreach (var a in db.dialogues) if (a) EditorUtility.SetDirty(a);
            EditorUtility.SetDirty(db);
            AssetDatabase.SaveAssets();

            string dbPath = $"{DataRoot}/OuterWilds_GameDatabase.asset";

            // --- Build Serialized View Scenes (reload db after each NewScene so UnloadUnusedAssets never drops refs) ---
            BuildViewScene_Slate(dbPath, overwrite);
            BuildViewScene_Hornfels(dbPath, overwrite);
            BuildViewScene_Gabbro(dbPath, overwrite);
            BuildViewScene_Statue(dbPath, overwrite);
            BuildViewScene_Chert(dbPath, overwrite);
            BuildViewScene_NomaiA(dbPath, overwrite);
            BuildViewScene_NomaiB(dbPath, overwrite);
            BuildViewScene_Solanum(dbPath, overwrite);

            // --- Build Serialized Game_Main Scene ---
            BuildMainScene(dbPath, overwrite);

            // --- Register scenes in EditorBuildSettings (Game_Main first, keeping Examples preserved!) ---
            db = AssetDatabase.LoadAssetAtPath<GameDatabase>(dbPath);
            RegisterBuildScenes(db);

            AssetDatabase.SaveAssets();
            AssetDatabase.Refresh();
            Debug.Log("[GameProjectBuilder] Placeholder pack and all scenes ready.");
            return AssetDatabase.LoadAssetAtPath<GameDatabase>(dbPath);
        }

        static TimePointDef tpQuantumShard(TimePointDef tp) => tp;

        static T CreateOrLoad<T>(string path, bool overwrite) where T : ScriptableObject
        {
            var existing = AssetDatabase.LoadAssetAtPath<T>(path);
            if (existing != null && !overwrite) return existing;
            if (existing != null) return existing; // Reuse asset to keep GUIDs stable!
            var asset = ScriptableObject.CreateInstance<T>();
            AssetDatabase.CreateAsset(asset, path);
            return asset;
        }

        static Sprite LoadSprite(string rel) =>
            AssetDatabase.LoadAssetAtPath<Sprite>($"{PlaceholderArtGenerator.ArtRoot}/{rel}.png");

        static Texture2D LoadTex(string rel) =>
            AssetDatabase.LoadAssetAtPath<Texture2D>($"{PlaceholderArtGenerator.ArtRoot}/{rel}.png");

        static CharacterDef MakeChar(string id, string displayName, string portraitRel, string textFace, bool overwrite)
        {
            var c = CreateOrLoad<CharacterDef>($"{DataRoot}/Characters/ch_{id}.asset", overwrite);
            c.id = id; c.displayName = displayName; c.portrait = LoadSprite(portraitRel); c.textArtFace = textFace;
            EditorUtility.SetDirty(c);
            return c;
        }

        static TimePointDef MakeTimePoint(string id, EraKind era, int day, string place, bool overwrite)
        {
            var tp = CreateOrLoad<TimePointDef>($"{DataRoot}/TimePoints/{id}.asset", overwrite);
            tp.id = id; tp.era = era; tp.day = day; tp.placeLabel = place;
            EditorUtility.SetDirty(tp);
            return tp;
        }

        static ItemDef MakeItem(string id, string name, string iconRel, string inspect, TimePointDef tp, bool carryable, EraKind era, bool overwrite)
        {
            var it = CreateOrLoad<ItemDef>($"{DataRoot}/Items/item_{id}.asset", overwrite);
            it.id = id; it.displayName = name; it.icon = LoadSprite(iconRel);
            it.inspectText = inspect; it.linkedTimePoint = tp; it.carryable = carryable; it.sourceEra = era;
            EditorUtility.SetDirty(it);
            return it;
        }

        static ViewDef MakeView(string id, TimePointDef tp, CharacterDef ch, string scene, string entryNode, int hours, Color tint, bool overwrite)
        {
            var v = CreateOrLoad<ViewDef>($"{DataRoot}/Views/{id}.asset", overwrite);
            v.id = id; v.timePoint = tp; v.character = ch; v.sceneName = scene; v.entryNode = entryNode;
            v.timeCostHours = hours; v.eraAmbientTint = tint;
            EditorUtility.SetDirty(v);
            return v;
        }

        static TagDef MakeTag(string id, string title, string text, ViewDef src, EraKind era, string group, bool isContact, CharacterDef who, bool overwrite)
        {
            var t = CreateOrLoad<TagDef>($"{DataRoot}/Tags/tag_{id}.asset", overwrite);
            t.id = id; t.title = title; t.text = text; t.sourceView = src; t.sourceEra = era;
            t.group = group; t.isContact = isContact; t.contactOf = who;
            EditorUtility.SetDirty(t);
            return t;
        }

        static ChatThreadDef MakeChat(string id, CharacterDef ch, bool autoIntro, List<ChatEntry> entries, List<ChatReplyOption> replies, bool overwrite)
        {
            var ct = CreateOrLoad<ChatThreadDef>($"{DataRoot}/Chats/{id}.asset", overwrite);
            ct.id = id; ct.character = ch; ct.autoIntroWhenUnseen = autoIntro;
            ct.entries = entries; ct.replies = replies;
            ch.chatThread = ct;
            EditorUtility.SetDirty(ct);
            EditorUtility.SetDirty(ch);
            return ct;
        }

        // ==================== VIEW SCENE BUILDERS ====================

        static Scene BeginViewScene(string sceneName, ViewDef def, out ViewRoot root)
        {
            var sc = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
            var rootGo = new GameObject("ViewRoot");
            root = rootGo.AddComponent<ViewRoot>();
            root.viewDef = def;

            var camGo = new GameObject("ViewCamera");
            camGo.transform.SetParent(rootGo.transform, false);
            camGo.transform.position = new Vector3(0f, 0f, -10f);
            var cam = camGo.AddComponent<Camera>();
            cam.orthographic = true;
            cam.orthographicSize = 4.5f; // 16:9 -> 16x9 world units matching 320x180 @ 20 PPU
            cam.clearFlags = CameraClearFlags.SolidColor;
            cam.backgroundColor = new Color(0.10f, 0.14f, 0.15f, 1f);
            cam.cullingMask = 1 << ViewHost.ViewLayer;
            root.viewCamera = cam;
            return sc;
        }

        static ViewNode AddViewNode(ViewRoot root, string nodeId, string bgSpriteRel, Color tint)
        {
            var go = new GameObject("Node_" + nodeId);
            go.transform.SetParent(root.transform, false);
            var node = go.AddComponent<ViewNode>();
            node.nodeId = nodeId;
            root.nodes.Add(node);

            var bgGo = new GameObject("Background");
            bgGo.transform.SetParent(go.transform, false);
            var sr = bgGo.AddComponent<SpriteRenderer>();
            sr.sprite = LoadSprite(bgSpriteRel);
            sr.color = tint;
            sr.sortingOrder = 0;
            return node;
        }

        static NavHotspot AddNav(ViewNode node, string name, Vector2 pos, Vector2 size, string targetNode, NavDirection dir)
        {
            var go = new GameObject(name);
            go.transform.SetParent(node.transform, false);
            go.transform.localPosition = new Vector3(pos.x, pos.y, 0f);
            var col = go.AddComponent<BoxCollider2D>();
            col.size = size;
            var nav = go.AddComponent<NavHotspot>();
            nav.targetNodeId = targetNode;
            nav.direction = dir;
            return nav;
        }

        static InteractHotspot AddPropHotspot(ViewNode node, string id, Vector2 pos, string spriteRel, InteractKind kind, string observeText = "", ItemDef item = null, DialogueDef dlg = null, List<Effect> effects = null)
        {
            var go = new GameObject("Hotspot_" + id);
            go.transform.SetParent(node.transform, false);
            go.transform.localPosition = new Vector3(pos.x, pos.y, 0f);
            var sr = go.AddComponent<SpriteRenderer>();
            sr.sprite = LoadSprite(spriteRel);
            sr.sortingOrder = 10;
            var col = go.AddComponent<BoxCollider2D>();
            col.size = sr.sprite != null ? (Vector2)sr.sprite.bounds.size : new Vector2(1.6f, 1.6f);
            var ih = go.AddComponent<InteractHotspot>();
            ih.hotspotId = id;
            ih.kind = kind;
            ih.observeTextOverride = observeText;
            ih.item = item;
            ih.dialogue = dlg;
            if (effects != null) ih.onInteract = effects;
            return ih;
        }

        static void SaveViewScene(Scene sc, string sceneName)
        {
            foreach (var r in sc.GetRootGameObjects())
                foreach (var tr in r.GetComponentsInChildren<Transform>(true))
                    tr.gameObject.layer = ViewHost.ViewLayer;
            EditorSceneManager.SaveScene(sc, $"{ScenesRoot}/{sceneName}.unity");
        }

        static void BuildViewScene_Slate(string dbPath, bool overwrite)
        {
            string path = $"{ScenesRoot}/View_NowD1Village_Slate.unity";
            if (!overwrite && File.Exists(path)) return;
            var sc = BeginViewScene("View_NowD1Village_Slate", null, out var root);
            var db = AssetDatabase.LoadAssetAtPath<GameDatabase>(dbPath);
            var def = db.FindView("view_village_slate");
            var hornfels = db.FindCharacter("hornfels");
            root.viewDef = def;

            // Node 1: campfire & pillar with Hornfels card
            var n1 = AddViewNode(root, "campfire", "Views/bg_village_launchpad", def.eraAmbientTint);
            AddPropHotspot(n1, "hornfels_card", new Vector2(-2.2f, 0.2f), "Views/prop_card", InteractKind.Observe,
                "柱子上钉着天文台馆长 Hornfels 的名片，背面写着联络方式。",
                effects: new List<Effect> { new GiveContact { who = hornfels } });
            AddNav(n1, "Nav_ToTower", new Vector2(6.8f, 0f), new Vector2(2.2f, 7f), "tower", NavDirection.Right);

            // Node 2: launch tower elevator (StateLayer switches Off <-> Lit when /world/timberhearth/launch.codes edited!)
            var n2 = AddViewNode(root, "tower", "Views/bg_village_launchpad", def.eraAmbientTint);
            AddNav(n2, "Nav_BackCampfire", new Vector2(-6.8f, 0f), new Vector2(2.2f, 7f), "campfire", NavDirection.Left);

            var offObj = AddPropHotspot(n2, "elevator_off", new Vector2(1.5f, 0.2f), "Views/prop_elevator_off", InteractKind.Observe,
                "飞船发射台电梯指示灯熄灭着。需要往 /world/timberhearth/launch.codes 写入正确密码。");
            var slOff = offObj.gameObject.AddComponent<StateLayer>();
            slOff.label = "Elevator Off";
            slOff.condition = new WorldFlag { key = "launch_elevator_lit", value = true };
            slOff.invert = true;
            n2.stateLayers.Add(slOff);

            var litObj = AddPropHotspot(n2, "elevator_lit", new Vector2(1.5f, 0.2f), "Views/prop_elevator_lit", InteractKind.Observe,
                "发射台电梯亮起了绿灯！从桌面改写底层文件真的影响了这里。");
            var slLit = litObj.gameObject.AddComponent<StateLayer>();
            slLit.label = "Elevator Lit";
            slLit.condition = new WorldFlag { key = "launch_elevator_lit", value = true };
            n2.stateLayers.Add(slLit);

            SaveViewScene(sc, def.sceneName);
        }

        static void BuildViewScene_Hornfels(string dbPath, bool overwrite)
        {
            string path = $"{ScenesRoot}/View_NowD1Village_Hornfels.unity";
            if (!overwrite && File.Exists(path)) return;
            var sc = BeginViewScene("View_NowD1Village_Hornfels", null, out var root);
            var db = AssetDatabase.LoadAssetAtPath<GameDatabase>(dbPath);
            var def = db.FindView("view_village_hornfels");
            var dlg = db.FindDialogue("dlg_hornfels");
            var flute = db.FindItem("flute");
            var drum = db.FindItem("drum");
            var gabbro = db.FindCharacter("gabbro");
            var chert = db.FindCharacter("chert");
            root.viewDef = def;

            var n1 = AddViewNode(root, "hall", "Views/bg_village_observatory", def.eraAmbientTint);
            AddPropHotspot(n1, "hornfels_talk", new Vector2(-1.4f, -0.2f), "Views/prop_desk_pc", InteractKind.Dialogue, dlg: dlg);
            AddPropHotspot(n1, "gabbro_note", new Vector2(2.6f, -0.3f), "Views/prop_card", InteractKind.Pickup,
                "桌上的字条写着 Gabbro 的联系频段，旁边压着他落下的长笛。", item: flute,
                effects: new List<Effect> { new GiveContact { who = gabbro } });
            AddNav(n1, "Nav_Alcove", new Vector2(6.8f, 0f), new Vector2(2.2f, 7f), "alcove", NavDirection.Right);

            var n2 = AddViewNode(root, "alcove", "Views/bg_village_observatory", def.eraAmbientTint);
            AddNav(n2, "Nav_BackHall", new Vector2(-6.8f, 0f), new Vector2(2.2f, 7f), "hall", NavDirection.Left);
            AddPropHotspot(n2, "chert_chart", new Vector2(0.8f, 0.2f), "Items/item_drum", InteractKind.Pickup,
                "天文台记录着 Chert 的联络频段，角落摆着他的旅行鼓。", item: drum,
                effects: new List<Effect> { new GiveContact { who = chert } });

            SaveViewScene(sc, def.sceneName);
        }

        static void BuildViewScene_Gabbro(string dbPath, bool overwrite)
        {
            string path = $"{ScenesRoot}/View_NowD3Island_Gabbro.unity";
            if (!overwrite && File.Exists(path)) return;
            var sc = BeginViewScene("View_NowD3Island_Gabbro", null, out var root);
            var db = AssetDatabase.LoadAssetAtPath<GameDatabase>(dbPath);
            var def = db.FindView("view_island_gabbro");
            var dlg = db.FindDialogue("dlg_gabbro");
            var statue = db.FindCharacter("statue");
            root.viewDef = def;

            var n1 = AddViewNode(root, "hammock", "Views/bg_giantsdeep_island", def.eraAmbientTint);
            AddPropHotspot(n1, "gabbro_talk", new Vector2(-2.2f, -0.4f), "Items/item_flute", InteractKind.Dialogue, dlg: dlg);
            AddNav(n1, "Nav_Shore", new Vector2(6.8f, 0f), new Vector2(2.2f, 7f), "shore", NavDirection.Right);

            var n2 = AddViewNode(root, "shore", "Views/bg_giantsdeep_island", def.eraAmbientTint);
            AddNav(n2, "Nav_BackHammock", new Vector2(-6.8f, 0f), new Vector2(2.2f, 7f), "hammock", NavDirection.Left);
            AddPropHotspot(n2, "statue_front", new Vector2(1.4f, 0.4f), "Views/prop_statue", InteractKind.Observe,
                "石像睁着发绿光的眼睛，正死死盯着这边。你记录下了它的频段。",
                effects: new List<Effect> { new GiveContact { who = statue } });

            SaveViewScene(sc, def.sceneName);
        }

        static void BuildViewScene_Statue(string dbPath, bool overwrite)
        {
            string path = $"{ScenesRoot}/View_NowD3Island_Statue.unity";
            if (!overwrite && File.Exists(path)) return;
            var sc = BeginViewScene("View_NowD3Island_Statue", null, out var root);
            var db = AssetDatabase.LoadAssetAtPath<GameDatabase>(dbPath);
            var def = db.FindView("view_island_statue");
            var projStone = db.FindItem("projection_stone");
            var stareTag = db.FindTag("tag_statue_stare");
            var nomaiA = db.FindCharacter("nomai_a");
            root.viewDef = def;

            // "Behind the baby" multi-perspective demo: from the Statue's POV, it's staring straight at the lens/player!
            var n1 = AddViewNode(root, "lens", "Views/bg_giantsdeep_statue_pov", def.eraAmbientTint);
            AddPropHotspot(n1, "lens_stare", new Vector2(0f, 0.5f), "Views/prop_lens_eye", InteractKind.Observe,
                "从石像的视角看回去，你才猛然意识到——它根本不是在看小岛，它一直在透过镜头盯着你。",
                effects: new List<Effect> { new GiveTag { tag = stareTag } });
            AddPropHotspot(n1, "proj_stone_pickup", new Vector2(3.6f, -1.6f), "Items/item_projection_stone", InteractKind.Pickup,
                "石像底座缝里卡着一块冰凉的投影石，刻着 Nomai 研究者 A 的署名。", item: projStone,
                effects: new List<Effect> { new GiveContact { who = nomaiA } });

            SaveViewScene(sc, def.sceneName);
        }

        static void BuildViewScene_Chert(string dbPath, bool overwrite)
        {
            string path = $"{ScenesRoot}/View_NowD7Camp_Chert.unity";
            if (!overwrite && File.Exists(path)) return;
            var sc = BeginViewScene("View_NowD7Camp_Chert", null, out var root);
            var db = AssetDatabase.LoadAssetAtPath<GameDatabase>(dbPath);
            var def = db.FindView("view_camp_chert");
            var dlg = db.FindDialogue("dlg_chert");
            root.viewDef = def;

            var n1 = AddViewNode(root, "camp", "Views/bg_embertwin_camp", def.eraAmbientTint);
            var desk = AddPropHotspot(n1, "chert_talk", new Vector2(-0.8f, -0.4f), "Views/prop_desk_pc", InteractKind.Dialogue, dlg: dlg);
            var ct = desk.gameObject.AddComponent<CollapseTarget>();
            ct.targetId = "chert_desk";
            ct.maskTexture = LoadTex("UI/half_collapse_mask");
            ct.spriteCollapseShader = Shader.Find("TerminalOK/CollapseSprite");

            SaveViewScene(sc, def.sceneName);
        }

        static void BuildViewScene_NomaiA(string dbPath, bool overwrite)
        {
            string path = $"{ScenesRoot}/View_7YAgoSunStation_NomaiA.unity";
            if (!overwrite && File.Exists(path)) return;
            var sc = BeginViewScene("View_7YAgoSunStation_NomaiA", null, out var root);
            var db = AssetDatabase.LoadAssetAtPath<GameDatabase>(dbPath);
            var def = db.FindView("view_sunstation_nomai_a");
            var dlg = db.FindDialogue("dlg_nomai_a");
            root.viewDef = def;

            var n1 = AddViewNode(root, "console", "Views/bg_sunstation_console", def.eraAmbientTint);
            AddPropHotspot(n1, "nomai_a_console", new Vector2(0f, -0.2f), "Views/prop_console", InteractKind.Dialogue, dlg: dlg);

            SaveViewScene(sc, def.sceneName);
        }

        static void BuildViewScene_NomaiB(string dbPath, bool overwrite)
        {
            string path = $"{ScenesRoot}/View_7YAgoSunStation_NomaiB.unity";
            if (!overwrite && File.Exists(path)) return;
            var sc = BeginViewScene("View_7YAgoSunStation_NomaiB", null, out var root);
            var db = AssetDatabase.LoadAssetAtPath<GameDatabase>(dbPath);
            var def = db.FindView("view_sunstation_nomai_b");
            var dlg = db.FindDialogue("dlg_nomai_b");
            var shard = db.FindItem("quantum_shard");
            root.viewDef = def;

            var n1 = AddViewNode(root, "window", "Views/bg_sunstation_window", def.eraAmbientTint);
            AddPropHotspot(n1, "nomai_b_window", new Vector2(-0.5f, 0.1f), "Views/prop_console", InteractKind.Dialogue, dlg: dlg);
            AddPropHotspot(n1, "shard_table", new Vector2(3.4f, -1.2f), "Items/item_quantum_shard", InteractKind.Pickup,
                "观测窗边静静放着一块量子碎片。", item: shard);

            SaveViewScene(sc, def.sceneName);
        }

        static void BuildViewScene_Solanum(string dbPath, bool overwrite)
        {
            string path = $"{ScenesRoot}/View_7YAgoQuantumMoon_Solanum.unity";
            if (!overwrite && File.Exists(path)) return;
            var sc = BeginViewScene("View_7YAgoQuantumMoon_Solanum", null, out var root);
            var db = AssetDatabase.LoadAssetAtPath<GameDatabase>(dbPath);
            var def = db.FindView("view_qmoon_solanum");
            var dlg = db.FindDialogue("dlg_solanum");
            var solanum = db.FindCharacter("solanum");
            root.viewDef = def;

            var n1 = AddViewNode(root, "shrine", "Views/bg_quantummoon_shrine", def.eraAmbientTint);
            AddPropHotspot(n1, "solanum_talk", new Vector2(-1.0f, 0f), "Views/prop_statue", InteractKind.Dialogue, dlg: dlg);

            // Rescue hook drop target for automated & manual testing (§4.7 & §5.5)
            var dropGo = new GameObject("RescueTarget_Solanum");
            dropGo.transform.SetParent(n1.transform, false);
            dropGo.transform.localPosition = new Vector3(2.8f, -0.2f, 0f);
            var sr = dropGo.AddComponent<SpriteRenderer>();
            sr.sprite = LoadSprite("Items/item_quantum_shard");
            sr.color = new Color(0.75f, 0.96f, 0.84f, 0.85f);
            sr.sortingOrder = 11;
            var col = dropGo.AddComponent<BoxCollider2D>();
            col.size = new Vector2(2f, 2f);
            var dt = dropGo.AddComponent<ItemDropTarget>();
            dt.targetId = "rescue_solanum";
            dt.rescueCharacter = solanum;

            SaveViewScene(sc, def.sceneName);
        }

        // ==================== MAIN SERIALIZED SCENE (Game_Main) ====================

        static void BuildMainScene(string dbPath, bool overwrite)
        {
            string path = $"{ScenesRoot}/Game_Main.unity";
            if (!overwrite && File.Exists(path)) return;

            var sc = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
            var db = AssetDatabase.LoadAssetAtPath<GameDatabase>(dbPath);

            // Camera + EventSystem
            var camGo = new GameObject("MainCamera");
            camGo.tag = "MainCamera";
            var cam = camGo.AddComponent<Camera>();
            cam.clearFlags = CameraClearFlags.SolidColor;
            cam.backgroundColor = Color.black;
            cam.cullingMask = ~(1 << ViewHost.ViewLayer);
            camGo.AddComponent<AudioListener>();

            var esGo = new GameObject("EventSystem");
            esGo.AddComponent<EventSystem>();
            esGo.AddComponent<StandaloneInputModule>();

            // GameRoot + Services
            var rootGo = new GameObject("GameRoot");
            var gameRoot = rootGo.AddComponent<GameRoot>();
            gameRoot.database = db;
            gameRoot.saveService = rootGo.AddComponent<SaveService>();
            gameRoot.metaBridge = rootGo.AddComponent<MetaBridge>();
            gameRoot.loopManager = rootGo.AddComponent<LoopManager>();
            gameRoot.moduleManager = rootGo.AddComponent<ModuleManager>();
            gameRoot.interNetService = rootGo.AddComponent<InterNetService>();
            gameRoot.callService = rootGo.AddComponent<CallService>();
            gameRoot.noteService = rootGo.AddComponent<NoteService>();
            gameRoot.dialogueRunner = rootGo.AddComponent<DialogueRunner>();
            gameRoot.collapseDirector = rootGo.AddComponent<CollapseDirector>();
            var globalAudio = rootGo.AddComponent<AudioSource>();
            globalAudio.playOnAwake = false;
            gameRoot.collapseDirector.sfx = globalAudio;

            // Main Canvas (1280x720)
            var canvasGo = new GameObject("UICanvas", typeof(RectTransform), typeof(Canvas), typeof(CanvasScaler), typeof(GraphicRaycaster));
            var canvas = canvasGo.GetComponent<Canvas>();
            canvas.renderMode = RenderMode.ScreenSpaceOverlay;
            var scaler = canvasGo.GetComponent<CanvasScaler>();
            scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
            scaler.referenceResolution = new Vector2(1280f, 720f);
            scaler.matchWidthOrHeight = 0.5f;

            // 1. Desktop Layer (Sage green #6F7F75)
            var desktopGo = MakeFullPanel(canvasGo.transform, "DesktopRoot", new Color(0.435f, 0.498f, 0.459f, 1f));
            var desktopShell = desktopGo.AddComponent<DesktopShell>();
            desktopShell.rootObject = desktopGo;
            gameRoot.desktopShell = desktopShell;
            gameRoot.collapseDirector.desktopShell = desktopShell;

            // Desktop Icons (left column, clean layout)
            desktopShell.icons.Add(MakeDesktopIcon(desktopGo.transform, "Icon_Terminal", "", "terminal", true, "Terminal", LoadSprite("Icons/icon_terminal"), new Vector2(-565f, 280f)));
            desktopShell.icons.Add(MakeDesktopIcon(desktopGo.transform, "Icon_Files", "", "files", true, "Files", LoadSprite("Icons/icon_files"), new Vector2(-565f, 175f)));
            desktopShell.icons.Add(MakeDesktopIcon(desktopGo.transform, "Icon_InterNet", "internet", "internet", false, "InterNet", LoadSprite("Icons/icon_internet"), new Vector2(-565f, 70f)));
            desktopShell.icons.Add(MakeDesktopIcon(desktopGo.transform, "Icon_NotE", "note", "note", false, "NotE", LoadSprite("Icons/icon_note"), new Vector2(-565f, -35f)));

            // Desktop Windows Container
            var winLayer = MakeFullPanel(desktopGo.transform, "WindowsLayer", Color.clear);
            winLayer.GetComponent<Image>().raycastTarget = false;

            // Files Window
            var filesWin = MakeGameWindow(winLayer.transform, "files", "Files", new Vector2(-240f, 40f), new Vector2(440f, 400f), new Color(0.953f, 0.941f, 0.902f, 1f));
            gameRoot.filesApp = BuildFilesAppUI(filesWin);
            desktopShell.windows.Add(filesWin);

            // TextEditor Window
            var editorWin = MakeGameWindow(winLayer.transform, "editor", "Editor", new Vector2(220f, 40f), new Vector2(480f, 400f), new Color(0.953f, 0.941f, 0.902f, 1f));
            gameRoot.textEditorApp = BuildTextEditorUI(editorWin);
            desktopShell.windows.Add(editorWin);

            // InterNet Window
            var netWin = MakeGameWindow(winLayer.transform, "internet", "InterNet", new Vector2(-80f, 25f), new Vector2(680f, 460f), new Color(0.953f, 0.941f, 0.902f, 1f));
            gameRoot.interNetApp = BuildInterNetUI(netWin, globalAudio);
            desktopShell.windows.Add(netWin);

            // NotE Window (ONLY warm paper surface, immune to collapse!)
            var noteWin = MakeGameWindow(winLayer.transform, "note", "NotE", new Vector2(120f, 20f), new Vector2(740f, 500f), new Color(0.937f, 0.902f, 0.824f, 1f));
            gameRoot.noteApp = BuildNotEUI(noteWin, globalAudio);
            desktopShell.windows.Add(noteWin);

            // CallWindow (floats above normal windows); ViewHost lives on always-active GameRoot so hiding Desktop never kills scene unload coroutines!
            var callWin = MakeGameWindow(winLayer.transform, "call", "LIVE", new Vector2(0f, 25f), new Vector2(880f, 520f), new Color(0.08f, 0.10f, 0.10f, 1f));
            var viewHost = rootGo.AddComponent<ViewHost>();
            BuildCallWindowUI(callWin, viewHost, globalAudio, out var callWindow);
            gameRoot.callWindow = callWindow;
            gameRoot.viewHost = viewHost;
            gameRoot.collapseDirector.callWindow = callWindow;

            // Taskbar (bottom strip with Day/Hour clock + owned items strip)
            BuildTaskbarUI(desktopGo.transform, desktopShell);

            // 2. Full-Screen Pure Black Terminal Layer (above Desktop)
            var termGo = MakeFullPanel(canvasGo.transform, "TerminalRoot", Color.black);
            gameRoot.terminalView = BuildTerminalUI(termGo, globalAudio);

            // 3. Global Collapse Blackout Overlay
            var fadeGo = MakeFullPanel(canvasGo.transform, "CollapseBlackout", new Color(0f, 0f, 0f, 0f));
            var fadeImg = fadeGo.GetComponent<Image>();
            fadeImg.raycastTarget = false;
            gameRoot.collapseDirector.blackoutFade = fadeImg;

            EditorSceneManager.SaveScene(sc, path);
        }

        static GameObject MakeFullPanel(Transform parent, string name, Color color)
        {
            var go = new GameObject(name, typeof(RectTransform), typeof(Image));
            go.transform.SetParent(parent, false);
            var r = (RectTransform)go.transform;
            r.anchorMin = Vector2.zero; r.anchorMax = Vector2.one;
            r.offsetMin = Vector2.zero; r.offsetMax = Vector2.zero;
            go.GetComponent<Image>().color = color;
            return go;
        }

        static DesktopIcon MakeDesktopIcon(Transform parent, string name, string modId, string winId, bool always, string label, Sprite iconSprite, Vector2 pos)
        {
            var go = new GameObject(name, typeof(RectTransform), typeof(Image), typeof(Button), typeof(DesktopIcon), typeof(CollapseTarget));
            go.transform.SetParent(parent, false);
            var r = (RectTransform)go.transform;
            r.sizeDelta = new Vector2(82f, 84f);
            r.anchoredPosition = pos;
            go.GetComponent<Image>().color = new Color(1f, 1f, 1f, 0.04f);

            var imgGo = new GameObject("Icon", typeof(RectTransform), typeof(Image));
            imgGo.transform.SetParent(go.transform, false);
            var ir = (RectTransform)imgGo.transform;
            ir.sizeDelta = new Vector2(48f, 48f);
            ir.anchoredPosition = new Vector2(0f, 12f);
            var img = imgGo.GetComponent<Image>();
            img.sprite = iconSprite;
            img.preserveAspect = true;

            var lblGo = new GameObject("Label", typeof(RectTransform), typeof(Text));
            lblGo.transform.SetParent(go.transform, false);
            var lr = (RectTransform)lblGo.transform;
            lr.anchorMin = new Vector2(0f, 0f); lr.anchorMax = new Vector2(1f, 0f);
            lr.sizeDelta = new Vector2(0f, 22f);
            lr.anchoredPosition = new Vector2(0f, 12f);
            var txt = lblGo.GetComponent<Text>();
            txt.text = label;
            txt.fontSize = 13;
            txt.alignment = TextAnchor.MiddleCenter;
            txt.color = new Color(0.95f, 0.94f, 0.90f, 1f);

            var badgeGo = new GameObject("Badge", typeof(RectTransform), typeof(Image));
            badgeGo.transform.SetParent(go.transform, false);
            var br = (RectTransform)badgeGo.transform;
            br.sizeDelta = new Vector2(10f, 10f);
            br.anchoredPosition = new Vector2(22f, 30f);
            badgeGo.GetComponent<Image>().color = new Color(0.18f, 0.92f, 0.36f, 1f);
            badgeGo.SetActive(false);

            var di = go.GetComponent<DesktopIcon>();
            di.moduleId = modId;
            di.windowId = winId;
            di.alwaysVisible = always;
            di.button = go.GetComponent<Button>();
            di.iconImage = img;
            di.labelText = txt;
            di.badgeDot = badgeGo.GetComponent<Image>();
            go.GetComponent<CollapseTarget>().uiCollapseShader = Shader.Find("TerminalOK/CollapseUI");
            return di;
        }

        static GameWindow MakeGameWindow(Transform parent, string id, string title, Vector2 pos, Vector2 size, Color bodyColor)
        {
            var go = new GameObject("Win_" + id, typeof(RectTransform), typeof(Image), typeof(CanvasGroup), typeof(GameWindow), typeof(CollapseTarget));
            go.transform.SetParent(parent, false);
            var r = (RectTransform)go.transform;
            r.sizeDelta = size;
            r.anchoredPosition = pos;
            go.GetComponent<Image>().color = bodyColor;

            var shadow = go.AddComponent<Shadow>();
            shadow.effectColor = new Color(0f, 0f, 0f, 0.22f);
            shadow.effectDistance = new Vector2(4f, -4f);

            var win = go.GetComponent<GameWindow>();
            win.id = id;
            win.group = go.GetComponent<CanvasGroup>();
            go.GetComponent<CollapseTarget>().uiCollapseShader = Shader.Find("TerminalOK/CollapseUI");

            // Title bar
            var barGo = new GameObject("TitleBar", typeof(RectTransform), typeof(Image), typeof(WindowDragBar));
            barGo.transform.SetParent(go.transform, false);
            var br = (RectTransform)barGo.transform;
            br.anchorMin = new Vector2(0f, 1f); br.anchorMax = new Vector2(1f, 1f);
            br.pivot = new Vector2(0.5f, 1f);
            br.sizeDelta = new Vector2(0f, 32f);
            br.anchoredPosition = Vector2.zero;
            barGo.GetComponent<Image>().color = id == "call" ? new Color(0.14f, 0.16f, 0.16f, 1f) : new Color(0.84f, 0.83f, 0.78f, 1f);
            barGo.GetComponent<WindowDragBar>().targetWindow = win;

            var titleGo = new GameObject("Title", typeof(RectTransform), typeof(Text));
            titleGo.transform.SetParent(barGo.transform, false);
            var tr = (RectTransform)titleGo.transform;
            tr.anchorMin = Vector2.zero; tr.anchorMax = Vector2.one;
            tr.offsetMin = new Vector2(12f, 0f); tr.offsetMax = new Vector2(-72f, 0f);
            var tTxt = titleGo.GetComponent<Text>();
            tTxt.text = title;
            tTxt.fontSize = 14;
            tTxt.alignment = TextAnchor.MiddleLeft;
            tTxt.color = id == "call" ? new Color(0.92f, 0.94f, 0.92f, 1f) : new Color(0.18f, 0.20f, 0.19f, 1f);

            // Maximize & Close buttons
            win.maximizeButton = MakeBarButton(barGo.transform, "MaxBtn", "□", new Vector2(-42f, 0f), new Color(0.72f, 0.75f, 0.72f, 1f));
            win.closeButton = MakeBarButton(barGo.transform, "CloseBtn", "×", new Vector2(-14f, 0f), new Color(0.86f, 0.45f, 0.40f, 1f));

            // Body container
            var bodyGo = new GameObject("Body", typeof(RectTransform));
            bodyGo.transform.SetParent(go.transform, false);
            var bodyR = (RectTransform)bodyGo.transform;
            bodyR.anchorMin = Vector2.zero; bodyR.anchorMax = Vector2.one;
            bodyR.offsetMin = new Vector2(6f, 6f); bodyR.offsetMax = new Vector2(-6f, -34f);

            return win;
        }

        static Button MakeBarButton(Transform bar, string name, string glyph, Vector2 pos, Color bg)
        {
            var go = new GameObject(name, typeof(RectTransform), typeof(Image), typeof(Button));
            go.transform.SetParent(bar, false);
            var r = (RectTransform)go.transform;
            r.anchorMin = new Vector2(1f, 0.5f); r.anchorMax = new Vector2(1f, 0.5f);
            r.sizeDelta = new Vector2(22f, 22f);
            r.anchoredPosition = pos;
            go.GetComponent<Image>().color = bg;

            var tGo = new GameObject("Text", typeof(RectTransform), typeof(Text));
            tGo.transform.SetParent(go.transform, false);
            var tr = (RectTransform)tGo.transform;
            tr.anchorMin = Vector2.zero; tr.anchorMax = Vector2.one;
            var txt = tGo.GetComponent<Text>();
            txt.text = glyph; txt.fontSize = 14; txt.alignment = TextAnchor.MiddleCenter;
            txt.color = Color.white;
            return go.GetComponent<Button>();
        }

        static FilesApp BuildFilesAppUI(GameWindow win)
        {
            var body = win.transform.Find("Body");
            var app = win.gameObject.AddComponent<FilesApp>();

            var topBar = new GameObject("TopBar", typeof(RectTransform));
            topBar.transform.SetParent(body, false);
            var tr = (RectTransform)topBar.transform;
            tr.anchorMin = new Vector2(0f, 1f); tr.anchorMax = new Vector2(1f, 1f);
            tr.pivot = new Vector2(0.5f, 1f); tr.sizeDelta = new Vector2(0f, 30f);

            app.upButton = MakeSmallBtn(topBar.transform, "UpBtn", "..", new Vector2(20f, -15f), new Vector2(36f, 26f));
            app.pathText = MakeLabel(topBar.transform, "Path", "/", new Vector2(46f, 0f), new Vector2(-110f, 0f), 14, TextAnchor.MiddleLeft);
            app.diskStatusText = MakeLabel(topBar.transform, "Disk", "4M / 32M", new Vector2(280f, 0f), new Vector2(-6f, 0f), 12, TextAnchor.MiddleRight);

            var listGo = new GameObject("List", typeof(RectTransform), typeof(VerticalLayoutGroup));
            listGo.transform.SetParent(body, false);
            var lr = (RectTransform)listGo.transform;
            lr.anchorMin = Vector2.zero; lr.anchorMax = Vector2.one;
            lr.offsetMin = new Vector2(0f, 0f); lr.offsetMax = new Vector2(0f, -34f);
            var vlg = listGo.GetComponent<VerticalLayoutGroup>();
            vlg.spacing = 3f; vlg.childControlWidth = true; vlg.childForceExpandWidth = true; vlg.childControlHeight = false; vlg.childForceExpandHeight = false;
            app.listContainer = lr;
            return app;
        }

        static TextEditorApp BuildTextEditorUI(GameWindow win)
        {
            var body = win.transform.Find("Body");
            var app = win.gameObject.AddComponent<TextEditorApp>();

            var topBar = new GameObject("TopBar", typeof(RectTransform));
            topBar.transform.SetParent(body, false);
            var tr = (RectTransform)topBar.transform;
            tr.anchorMin = new Vector2(0f, 1f); tr.anchorMax = new Vector2(1f, 1f);
            tr.pivot = new Vector2(0.5f, 1f); tr.sizeDelta = new Vector2(0f, 30f);

            app.filePathText = MakeLabel(topBar.transform, "FilePath", "", new Vector2(6f, 0f), new Vector2(-84f, 0f), 13, TextAnchor.MiddleLeft);
            var saveGo = new GameObject("SaveBtn", typeof(RectTransform), typeof(Image), typeof(Button));
            saveGo.transform.SetParent(topBar.transform, false);
            var sr = (RectTransform)saveGo.transform;
            sr.anchorMin = new Vector2(1f, 0.5f); sr.anchorMax = new Vector2(1f, 0.5f);
            sr.sizeDelta = new Vector2(68f, 24f); sr.anchoredPosition = new Vector2(-38f, 0f);
            saveGo.GetComponent<Image>().color = new Color(0.24f, 0.66f, 0.36f, 1f);
            MakeLabel(saveGo.transform, "Txt", "Save", Vector2.zero, Vector2.zero, 13, TextAnchor.MiddleCenter, Color.white);
            app.saveButton = saveGo.GetComponent<Button>();

            var fieldGo = new GameObject("EditorField", typeof(RectTransform), typeof(Image), typeof(InputField));
            fieldGo.transform.SetParent(body, false);
            var fr = (RectTransform)fieldGo.transform;
            fr.anchorMin = Vector2.zero; fr.anchorMax = Vector2.one;
            fr.offsetMin = new Vector2(0f, 24f); fr.offsetMax = new Vector2(0f, -34f);
            fieldGo.GetComponent<Image>().color = Color.white;
            var txtGo = new GameObject("Text", typeof(RectTransform), typeof(Text));
            txtGo.transform.SetParent(fieldGo.transform, false);
            var tR = (RectTransform)txtGo.transform;
            tR.anchorMin = Vector2.zero; tR.anchorMax = Vector2.one;
            tR.offsetMin = new Vector2(8f, 8f); tR.offsetMax = new Vector2(-8f, -8f);
            var fTxt = txtGo.GetComponent<Text>();
            fTxt.fontSize = 15; fTxt.color = new Color(0.12f, 0.14f, 0.13f, 1f); fTxt.alignment = TextAnchor.UpperLeft;
            var inp = fieldGo.GetComponent<InputField>();
            inp.textComponent = fTxt;
            inp.lineType = InputField.LineType.MultiLineNewline;
            app.contentField = inp;

            var statusGo = new GameObject("Status", typeof(RectTransform), typeof(Text));
            statusGo.transform.SetParent(body, false);
            var stR = (RectTransform)statusGo.transform;
            stR.anchorMin = Vector2.zero; stR.anchorMax = new Vector2(1f, 0f);
            stR.pivot = new Vector2(0.5f, 0f); stR.sizeDelta = new Vector2(0f, 22f);
            var stTxt = statusGo.GetComponent<Text>();
            stTxt.fontSize = 12; stTxt.color = new Color(0.32f, 0.36f, 0.34f, 1f); stTxt.alignment = TextAnchor.MiddleLeft;
            app.statusText = stTxt;

            return app;
        }

        static InterNetApp BuildInterNetUI(GameWindow win, AudioSource sfx)
        {
            var body = win.transform.Find("Body");
            var app = win.gameObject.AddComponent<InterNetApp>();
            app.sfx = sfx;

            // Left sidebar (Contacts)
            var left = new GameObject("ContactsPane", typeof(RectTransform), typeof(Image), typeof(VerticalLayoutGroup));
            left.transform.SetParent(body, false);
            var lr = (RectTransform)left.transform;
            lr.anchorMin = Vector2.zero; lr.anchorMax = new Vector2(0.32f, 1f);
            lr.offsetMin = Vector2.zero; lr.offsetMax = new Vector2(-4f, 0f);
            left.GetComponent<Image>().color = new Color(0.90f, 0.89f, 0.84f, 1f);
            var lv = left.GetComponent<VerticalLayoutGroup>();
            lv.spacing = 4f; lv.padding = new RectOffset(6, 6, 6, 6);
            lv.childControlWidth = true; lv.childForceExpandWidth = true; lv.childControlHeight = false; lv.childForceExpandHeight = false;
            app.contactListRoot = lr;

            // Right chat pane
            var right = new GameObject("ChatPane", typeof(RectTransform));
            right.transform.SetParent(body, false);
            var rr = (RectTransform)right.transform;
            rr.anchorMin = new Vector2(0.33f, 0f); rr.anchorMax = Vector2.one;
            rr.offsetMin = Vector2.zero; rr.offsetMax = Vector2.zero;

            // Header with [PhoneBtn] + [Diamond ItemSlot]
            var header = new GameObject("Header", typeof(RectTransform), typeof(Image));
            header.transform.SetParent(right.transform, false);
            var hr = (RectTransform)header.transform;
            hr.anchorMin = new Vector2(0f, 1f); hr.anchorMax = new Vector2(1f, 1f);
            hr.pivot = new Vector2(0.5f, 1f); hr.sizeDelta = new Vector2(0f, 44f);
            header.GetComponent<Image>().color = new Color(0.91f, 0.90f, 0.85f, 1f);

            var avGo = new GameObject("Avatar", typeof(RectTransform), typeof(Image));
            avGo.transform.SetParent(header.transform, false);
            var avr = (RectTransform)avGo.transform;
            avr.anchorMin = new Vector2(0f, 0.5f); avr.anchorMax = new Vector2(0f, 0.5f);
            avr.sizeDelta = new Vector2(32f, 32f); avr.anchoredPosition = new Vector2(22f, 0f);
            app.activeAvatarImage = avGo.GetComponent<Image>();

            app.activeNameText = MakeLabel(header.transform, "Name", "", new Vector2(46f, 0f), new Vector2(-175f, 0f), 16, TextAnchor.MiddleLeft);

            // Diamond item slot
            var slotGo = new GameObject("ItemSlot", typeof(RectTransform), typeof(Image), typeof(Button));
            slotGo.transform.SetParent(header.transform, false);
            var slR = (RectTransform)slotGo.transform;
            slR.anchorMin = new Vector2(1f, 0.5f); slR.anchorMax = new Vector2(1f, 0.5f);
            slR.sizeDelta = new Vector2(106f, 30f); slR.anchoredPosition = new Vector2(-104f, 0f);
            app.itemSlotBg = slotGo.GetComponent<Image>();
            app.itemSlotBg.color = new Color(0.86f, 0.85f, 0.79f, 1f);
            app.itemSlotButton = slotGo.GetComponent<Button>();

            var slotIconGo = new GameObject("Icon", typeof(RectTransform), typeof(Image));
            slotIconGo.transform.SetParent(slotGo.transform, false);
            var siR = (RectTransform)slotIconGo.transform;
            siR.anchorMin = new Vector2(0f, 0.5f); siR.anchorMax = new Vector2(0f, 0.5f);
            siR.sizeDelta = new Vector2(22f, 22f); siR.anchoredPosition = new Vector2(14f, 0f);
            app.itemSlotIcon = slotIconGo.GetComponent<Image>();
            app.itemSlotLabel = MakeLabel(slotGo.transform, "Label", "◇", new Vector2(26f, 0f), new Vector2(-4f, 0f), 13, TextAnchor.MiddleCenter);

            // Call button
            var callGo = new GameObject("CallBtn", typeof(RectTransform), typeof(Image), typeof(Button));
            callGo.transform.SetParent(header.transform, false);
            var cR = (RectTransform)callGo.transform;
            cR.anchorMin = new Vector2(1f, 0.5f); cR.anchorMax = new Vector2(1f, 0.5f);
            cR.sizeDelta = new Vector2(42f, 30f); cR.anchoredPosition = new Vector2(-26f, 0f);
            app.callButtonImage = callGo.GetComponent<Image>();
            app.callButtonImage.color = new Color(0.70f, 0.73f, 0.71f, 1f);
            app.callButton = callGo.GetComponent<Button>();
            MakeLabel(callGo.transform, "Icon", "☎", Vector2.zero, Vector2.zero, 16, TextAnchor.MiddleCenter, Color.white);

            // Message scroll list
            var scrollGo = new GameObject("Scroll", typeof(RectTransform), typeof(ScrollRect), typeof(Image), typeof(Mask));
            scrollGo.transform.SetParent(right.transform, false);
            var scR = (RectTransform)scrollGo.transform;
            scR.anchorMin = Vector2.zero; scR.anchorMax = Vector2.one;
            scR.offsetMin = new Vector2(0f, 40f); scR.offsetMax = new Vector2(0f, -48f);
            scrollGo.GetComponent<Image>().color = new Color(0.95f, 0.94f, 0.90f, 1f);
            scrollGo.GetComponent<Mask>().showMaskGraphic = true;

            var contentGo = new GameObject("Content", typeof(RectTransform), typeof(VerticalLayoutGroup), typeof(ContentSizeFitter));
            contentGo.transform.SetParent(scrollGo.transform, false);
            var ctR = (RectTransform)contentGo.transform;
            ctR.anchorMin = new Vector2(0f, 1f); ctR.anchorMax = new Vector2(1f, 1f);
            ctR.pivot = new Vector2(0.5f, 1f); ctR.sizeDelta = new Vector2(0f, 0f);
            var cv = contentGo.GetComponent<VerticalLayoutGroup>();
            cv.spacing = 6f; cv.padding = new RectOffset(8, 8, 8, 8);
            cv.childControlWidth = true; cv.childForceExpandWidth = true; cv.childControlHeight = false; cv.childForceExpandHeight = false;
            contentGo.GetComponent<ContentSizeFitter>().verticalFit = ContentSizeFitter.FitMode.PreferredSize;
            var sr = scrollGo.GetComponent<ScrollRect>();
            sr.content = ctR; sr.viewport = scR; sr.horizontal = false;
            app.messageScroll = sr;
            app.messageListRoot = ctR;

            // Reply bar
            var replyBar = new GameObject("ReplyBar", typeof(RectTransform), typeof(HorizontalLayoutGroup));
            replyBar.transform.SetParent(right.transform, false);
            var rbR = (RectTransform)replyBar.transform;
            rbR.anchorMin = Vector2.zero; rbR.anchorMax = new Vector2(1f, 0f);
            rbR.pivot = new Vector2(0.5f, 0f); rbR.sizeDelta = new Vector2(0f, 36f);
            var hlg = replyBar.GetComponent<HorizontalLayoutGroup>();
            hlg.spacing = 6f; hlg.childControlWidth = false; hlg.childForceExpandWidth = false; hlg.childControlHeight = false; hlg.childForceExpandHeight = false;
            app.replyBarRoot = rbR;

            // Item picker dropdown
            var pickerGo = new GameObject("ItemPicker", typeof(RectTransform), typeof(Image), typeof(VerticalLayoutGroup));
            pickerGo.transform.SetParent(right.transform, false);
            var pkR = (RectTransform)pickerGo.transform;
            pkR.anchorMin = new Vector2(1f, 1f); pkR.anchorMax = new Vector2(1f, 1f);
            pkR.pivot = new Vector2(1f, 1f); pkR.sizeDelta = new Vector2(160f, 150f);
            pkR.anchoredPosition = new Vector2(-46f, -44f);
            pickerGo.GetComponent<Image>().color = new Color(0.88f, 0.87f, 0.81f, 1f);
            var pkv = pickerGo.GetComponent<VerticalLayoutGroup>();
            pkv.spacing = 3f; pkv.padding = new RectOffset(4, 4, 4, 4);
            pkv.childControlWidth = true; pkv.childForceExpandWidth = true; pkv.childControlHeight = false; pkv.childForceExpandHeight = false;
            app.itemPickerPanel = pickerGo;
            app.itemPickerRoot = pkR;

            return app;
        }

        static NotEApp BuildNotEUI(GameWindow win, AudioSource sfx)
        {
            var body = win.transform.Find("Body");
            var app = win.gameObject.AddComponent<NotEApp>();
            app.sfx = sfx;

            // Paper texture background
            var paperGo = MakeFullPanel(body, "PaperBg", Color.white);
            var paperImg = paperGo.GetComponent<Image>();
            paperImg.sprite = LoadSprite("UI/note_paper");
            paperImg.type = Image.Type.Tiled;

            // Rescue green border aura (disabled until NoteCap.Rescue unlocked)
            var glowGo = MakeFullPanel(body, "RescueGlow", new Color(0f, 1f, 0.25f, 0.14f));
            var glowImg = glowGo.GetComponent<Image>();
            glowImg.raycastTarget = false;
            glowImg.enabled = false;
            app.rescueBorderGlow = glowImg;

            // Link lines layer
            var linkGo = new GameObject("LinkLines", typeof(RectTransform), typeof(NoteLinkCanvas));
            linkGo.transform.SetParent(body, false);
            var lr = (RectTransform)linkGo.transform;
            lr.anchorMin = Vector2.zero; lr.anchorMax = Vector2.one;
            lr.offsetMin = Vector2.zero; lr.offsetMax = Vector2.zero;
            var lc = linkGo.GetComponent<NoteLinkCanvas>();
            lc.raycastTarget = false;
            app.linkCanvas = lc;

            // Sticky notes board container
            var boardGo = new GameObject("Board", typeof(RectTransform));
            boardGo.transform.SetParent(body, false);
            var br = (RectTransform)boardGo.transform;
            br.anchorMin = Vector2.zero; br.anchorMax = Vector2.one;
            br.offsetMin = Vector2.zero; br.offsetMax = Vector2.zero;
            app.boardRoot = br;

            // Carry pocket (bottom-left)
            var carryGo = new GameObject("CarrySlot", typeof(RectTransform), typeof(Image), typeof(Button), typeof(NoteCarrySlot));
            carryGo.transform.SetParent(body, false);
            var cr = (RectTransform)carryGo.transform;
            cr.anchorMin = Vector2.zero; cr.anchorMax = Vector2.zero;
            cr.pivot = Vector2.zero; cr.sizeDelta = new Vector2(146f, 44f);
            cr.anchoredPosition = new Vector2(12f, 10f);
            carryGo.GetComponent<Image>().color = new Color(0.86f, 0.80f, 0.68f, 1f);
            var slot = carryGo.GetComponent<NoteCarrySlot>();
            slot.rootObject = carryGo;
            slot.slotButton = carryGo.GetComponent<Button>();

            var cIconGo = new GameObject("Icon", typeof(RectTransform), typeof(Image));
            cIconGo.transform.SetParent(carryGo.transform, false);
            var ciR = (RectTransform)cIconGo.transform;
            ciR.anchorMin = new Vector2(0f, 0.5f); ciR.anchorMax = new Vector2(0f, 0.5f);
            ciR.sizeDelta = new Vector2(30f, 30f); ciR.anchoredPosition = new Vector2(22f, 0f);
            slot.itemIcon = cIconGo.GetComponent<Image>();
            slot.itemLabel = MakeLabel(carryGo.transform, "Label", "◇", new Vector2(40f, 0f), new Vector2(-6f, 0f), 14, TextAnchor.MiddleLeft);
            app.carrySlot = slot;

            // Carry picker popover
            var cpGo = new GameObject("CarryPicker", typeof(RectTransform), typeof(Image), typeof(VerticalLayoutGroup));
            cpGo.transform.SetParent(body, false);
            var cpr = (RectTransform)cpGo.transform;
            cpr.anchorMin = Vector2.zero; cpr.anchorMax = Vector2.zero;
            cpr.pivot = Vector2.zero; cpr.sizeDelta = new Vector2(160f, 130f);
            cpr.anchoredPosition = new Vector2(12f, 58f);
            cpGo.GetComponent<Image>().color = new Color(0.90f, 0.86f, 0.76f, 1f);
            var cpv = cpGo.GetComponent<VerticalLayoutGroup>();
            cpv.spacing = 3f; cpv.padding = new RectOffset(4, 4, 4, 4);
            cpv.childControlWidth = true; cpv.childForceExpandWidth = true; cpv.childControlHeight = false; cpv.childForceExpandHeight = false;
            app.carryPickerPanel = cpGo;
            app.carryPickerRoot = cpr;

            return app;
        }

        static void BuildCallWindowUI(GameWindow win, ViewHost viewHost, AudioSource sfx, out CallWindow callWindow)
        {
            var body = win.transform.Find("Body");
            callWindow = win.gameObject.AddComponent<CallWindow>();
            callWindow.window = win;
            callWindow.sfx = sfx;

            // Live 16:9 View RawImage + Rusty Lake pointer input
            var screenGo = new GameObject("ViewScreen", typeof(RectTransform), typeof(RawImage), typeof(ViewScreenInput));
            screenGo.transform.SetParent(body, false);
            var sr = (RectTransform)screenGo.transform;
            sr.anchorMin = Vector2.zero; sr.anchorMax = Vector2.one;
            sr.offsetMin = Vector2.zero; sr.offsetMax = Vector2.zero;
            viewHost.screenImage = screenGo.GetComponent<RawImage>();

            var screenInput = screenGo.GetComponent<ViewScreenInput>();
            screenInput.viewHost = viewHost;
            screenInput.callWindow = callWindow;

            // Red REC dot top-left (NO timestamp!)
            var recGo = new GameObject("RecDot", typeof(RectTransform), typeof(Image));
            recGo.transform.SetParent(body, false);
            var recR = (RectTransform)recGo.transform;
            recR.anchorMin = new Vector2(0f, 1f); recR.anchorMax = new Vector2(0f, 1f);
            recR.sizeDelta = new Vector2(12f, 12f); recR.anchoredPosition = new Vector2(18f, -18f);
            callWindow.liveRecDot = recGo.GetComponent<Image>();
            callWindow.liveRecDot.color = new Color(0.92f, 0.22f, 0.20f, 1f);
            callWindow.liveRecDot.raycastTarget = false;

            // Static noise overlay
            var staticGo = MakeFullPanel(body, "StaticOverlay", new Color(0.9f, 0.9f, 0.9f, 0.35f));
            callWindow.staticNoiseOverlay = staticGo.GetComponent<Image>();
            callWindow.staticNoiseOverlay.raycastTarget = false;
            callWindow.staticNoiseOverlay.enabled = false;

            // Dialing overlay
            var dialGo = MakeFullPanel(body, "DialingOverlay", new Color(0.06f, 0.08f, 0.08f, 0.88f));
            dialGo.GetComponent<Image>().raycastTarget = false;
            callWindow.dialingOverlay = dialGo;
            callWindow.dialRingA = MakeRingImage(dialGo.transform, "RingA");
            callWindow.dialRingB = MakeRingImage(dialGo.transform, "RingB");

            // Custom green player cursor
            var cursorGo = new GameObject("ViewCursor", typeof(RectTransform), typeof(ViewCursorOverlay));
            cursorGo.transform.SetParent(body, false);
            var cur = cursorGo.GetComponent<ViewCursorOverlay>();
            cur.cursorRect = (RectTransform)cursorGo.transform;
            cur.cursorRect.sizeDelta = new Vector2(28f, 28f);
            var blkGo = new GameObject("Block", typeof(RectTransform), typeof(Image));
            blkGo.transform.SetParent(cursorGo.transform, false);
            ((RectTransform)blkGo.transform).sizeDelta = new Vector2(10f, 10f);
            cur.blockImage = blkGo.GetComponent<Image>();
            cur.blockImage.color = Color.green;
            cur.blockImage.raycastTarget = false;
            var glGo = new GameObject("Glyph", typeof(RectTransform), typeof(Text));
            glGo.transform.SetParent(cursorGo.transform, false);
            ((RectTransform)glGo.transform).sizeDelta = new Vector2(32f, 24f);
            cur.glyphText = glGo.GetComponent<Text>();
            cur.glyphText.color = Color.green;
            cur.glyphText.fontSize = 18;
            cur.glyphText.alignment = TextAnchor.MiddleCenter;
            cur.glyphText.raycastTarget = false;
            cur.glyphText.enabled = false;
            cursorGo.SetActive(false);
            screenInput.cursorOverlay = cur;

            // Hangup button bottom-center (hover reveal)
            var hangGo = new GameObject("HangupBtn", typeof(RectTransform), typeof(Image), typeof(Button), typeof(CanvasGroup));
            hangGo.transform.SetParent(body, false);
            var hR = (RectTransform)hangGo.transform;
            hR.anchorMin = new Vector2(0.5f, 0f); hR.anchorMax = new Vector2(0.5f, 0f);
            hR.sizeDelta = new Vector2(76f, 28f); hR.anchoredPosition = new Vector2(0f, 20f);
            hangGo.GetComponent<Image>().color = new Color(0.84f, 0.25f, 0.22f, 0.92f);
            MakeLabel(hangGo.transform, "Text", "挂断", Vector2.zero, Vector2.zero, 13, TextAnchor.MiddleCenter, Color.white);
            callWindow.hangupButton = hangGo.GetComponent<Button>();
            callWindow.hangupGroup = hangGo.GetComponent<CanvasGroup>();

            // Carried-item Rescue delivery button (visible only when Rescue cap unlocked)
            var cuGo = new GameObject("CarryDeliverBtn", typeof(RectTransform), typeof(Image), typeof(Button));
            cuGo.transform.SetParent(body, false);
            var cuR = (RectTransform)cuGo.transform;
            cuR.anchorMin = new Vector2(1f, 1f); cuR.anchorMax = new Vector2(1f, 1f);
            cuR.sizeDelta = new Vector2(124f, 28f); cuR.anchoredPosition = new Vector2(-72f, -18f);
            cuGo.GetComponent<Image>().color = new Color(0.18f, 0.64f, 0.34f, 0.92f);
            callWindow.carryUseButton = cuGo.GetComponent<Button>();
            callWindow.carryUseLabel = MakeLabel(cuGo.transform, "Text", "★", Vector2.zero, Vector2.zero, 13, TextAnchor.MiddleCenter, Color.white);
            cuGo.SetActive(false);

            // Bottom Dialogue Panel
            var dlgGo = new GameObject("DialoguePanel", typeof(RectTransform), typeof(Image), typeof(ViewDialoguePanel));
            dlgGo.transform.SetParent(body, false);
            var dR = (RectTransform)dlgGo.transform;
            dR.anchorMin = new Vector2(0.03f, 0.04f); dR.anchorMax = new Vector2(0.97f, 0.32f);
            dR.offsetMin = Vector2.zero; dR.offsetMax = Vector2.zero;
            dlgGo.GetComponent<Image>().color = new Color(0.953f, 0.941f, 0.902f, 0.96f);
            var dp = dlgGo.GetComponent<ViewDialoguePanel>();
            dp.rootObject = dlgGo;

            var pGo = new GameObject("Portrait", typeof(RectTransform), typeof(Image));
            pGo.transform.SetParent(dlgGo.transform, false);
            var pR = (RectTransform)pGo.transform;
            pR.anchorMin = new Vector2(0f, 0.5f); pR.anchorMax = new Vector2(0f, 0.5f);
            pR.sizeDelta = new Vector2(68f, 68f); pR.anchoredPosition = new Vector2(48f, 0f);
            dp.speakerPortrait = pGo.GetComponent<Image>();

            dp.speakerNameText = MakeLabel(dlgGo.transform, "Speaker", "", new Vector2(96f, 92f), new Vector2(-20f, -8f), 15, TextAnchor.MiddleLeft);
            dp.speakerNameText.fontStyle = FontStyle.Bold;
            dp.bodyText = MakeLabel(dlgGo.transform, "Body", "", new Vector2(96f, 34f), new Vector2(-110f, -34f), 15, TextAnchor.UpperLeft);

            var advGo = new GameObject("NextBtn", typeof(RectTransform), typeof(Image), typeof(Button));
            advGo.transform.SetParent(dlgGo.transform, false);
            var aR = (RectTransform)advGo.transform;
            aR.anchorMin = new Vector2(1f, 0f); aR.anchorMax = new Vector2(1f, 0f);
            aR.sizeDelta = new Vector2(76f, 28f); aR.anchoredPosition = new Vector2(-50f, 22f);
            advGo.GetComponent<Image>().color = new Color(0.24f, 0.62f, 0.36f, 1f);
            MakeLabel(advGo.transform, "Text", "▸", Vector2.zero, Vector2.zero, 16, TextAnchor.MiddleCenter, Color.white);
            dp.advanceButton = advGo.GetComponent<Button>();

            var chGo = new GameObject("Choices", typeof(RectTransform), typeof(VerticalLayoutGroup));
            chGo.transform.SetParent(dlgGo.transform, false);
            var chR = (RectTransform)chGo.transform;
            chR.anchorMin = new Vector2(0.55f, 0.08f); chR.anchorMax = new Vector2(0.98f, 0.92f);
            chR.offsetMin = Vector2.zero; chR.offsetMax = Vector2.zero;
            var chv = chGo.GetComponent<VerticalLayoutGroup>();
            chv.spacing = 4f; chv.childControlWidth = true; chv.childForceExpandWidth = true; chv.childControlHeight = false; chv.childForceExpandHeight = false;
            dp.choicesRoot = chR;
            callWindow.dialoguePanel = dp;

            // Right slide-in Item Inspect Paper Panel
            var itemRoot = MakeFullPanel(body, "ItemInspectOverlay", new Color(0f, 0f, 0f, 0.01f));
            var ip = itemRoot.AddComponent<ViewItemPanel>();
            ip.rootObject = itemRoot;
            ip.dismissBackdrop = itemRoot.AddComponent<Button>();

            var cardGo = new GameObject("Card", typeof(RectTransform), typeof(Image));
            cardGo.transform.SetParent(itemRoot.transform, false);
            var cRect = (RectTransform)cardGo.transform;
            cRect.anchorMin = new Vector2(1f, 0.5f); cRect.anchorMax = new Vector2(1f, 0.5f);
            cRect.pivot = new Vector2(1f, 0.5f); cRect.sizeDelta = new Vector2(220f, 260f);
            cardGo.GetComponent<Image>().color = new Color(0.953f, 0.933f, 0.875f, 0.98f);
            ip.cardRect = cRect;

            var iiGo = new GameObject("Icon", typeof(RectTransform), typeof(Image));
            iiGo.transform.SetParent(cardGo.transform, false);
            var iiR = (RectTransform)iiGo.transform;
            iiR.anchorMin = new Vector2(0.5f, 1f); iiR.anchorMax = new Vector2(0.5f, 1f);
            iiR.sizeDelta = new Vector2(64f, 64f); iiR.anchoredPosition = new Vector2(0f, -52f);
            ip.itemIcon = iiGo.GetComponent<Image>();

            ip.itemTitleText = MakeLabel(cardGo.transform, "Title", "", new Vector2(12f, 130f), new Vector2(-12f, -92f), 15, TextAnchor.MiddleCenter);
            ip.itemTitleText.fontStyle = FontStyle.Bold;
            ip.itemDescText = MakeLabel(cardGo.transform, "Desc", "", new Vector2(14f, 16f), new Vector2(-14f, -126f), 14, TextAnchor.UpperLeft);
            callWindow.itemPanel = ip;
        }

        static Image MakeRingImage(Transform parent, string name)
        {
            var go = new GameObject(name, typeof(RectTransform), typeof(Image));
            go.transform.SetParent(parent, false);
            ((RectTransform)go.transform).sizeDelta = new Vector2(84f, 84f);
            var img = go.GetComponent<Image>();
            img.color = new Color(0.18f, 0.88f, 0.42f, 0.5f);
            img.raycastTarget = false;
            return img;
        }

        static void BuildTaskbarUI(Transform desktop, DesktopShell shell)
        {
            var barGo = new GameObject("Taskbar", typeof(RectTransform), typeof(Image), typeof(CollapseTarget));
            barGo.transform.SetParent(desktop, false);
            var br = (RectTransform)barGo.transform;
            br.anchorMin = Vector2.zero; br.anchorMax = new Vector2(1f, 0f);
            br.pivot = new Vector2(0.5f, 0f); br.sizeDelta = new Vector2(0f, 36f);
            barGo.GetComponent<Image>().color = new Color(0.24f, 0.29f, 0.27f, 0.96f);
            barGo.GetComponent<CollapseTarget>().uiCollapseShader = Shader.Find("TerminalOK/CollapseUI");
            shell.taskbarRoot = br;

            shell.inventoryStripText = MakeLabel(barGo.transform, "InventoryStrip", "", new Vector2(16f, 0f), new Vector2(-140f, 0f), 14, TextAnchor.MiddleLeft, new Color(0.92f, 0.93f, 0.88f, 1f));

            var clkGo = new GameObject("Clock", typeof(RectTransform), typeof(Image), typeof(Button));
            clkGo.transform.SetParent(barGo.transform, false);
            var cr = (RectTransform)clkGo.transform;
            cr.anchorMin = new Vector2(1f, 0f); cr.anchorMax = Vector2.one;
            cr.pivot = new Vector2(1f, 0.5f); cr.sizeDelta = new Vector2(126f, 0f);
            clkGo.GetComponent<Image>().color = new Color(0.18f, 0.22f, 0.20f, 1f);
            shell.taskbarClockButton = clkGo.GetComponent<Button>();
            shell.taskbarClockText = MakeLabel(clkGo.transform, "ClockText", "D1  08:00", Vector2.zero, Vector2.zero, 15, TextAnchor.MiddleCenter, new Color(0.92f, 0.96f, 0.92f, 1f));
        }

        static TerminalView BuildTerminalUI(GameObject termRoot, AudioSource sfx)
        {
            var tv = termRoot.AddComponent<TerminalView>();
            tv.rootObject = termRoot;
            tv.audioSource = sfx;

            // Scroll view
            var scrollGo = new GameObject("TerminalScroll", typeof(RectTransform), typeof(ScrollRect), typeof(Image), typeof(Mask));
            scrollGo.transform.SetParent(termRoot.transform, false);
            var scR = (RectTransform)scrollGo.transform;
            scR.anchorMin = Vector2.zero; scR.anchorMax = Vector2.one;
            scR.offsetMin = new Vector2(10f, 44f); scR.offsetMax = new Vector2(-10f, -8f);
            scrollGo.GetComponent<Image>().color = Color.black;
            scrollGo.GetComponent<Mask>().showMaskGraphic = true;

            var contentGo = new GameObject("Output", typeof(RectTransform), typeof(Text), typeof(ContentSizeFitter));
            contentGo.transform.SetParent(scrollGo.transform, false);
            var cR = (RectTransform)contentGo.transform;
            cR.anchorMin = new Vector2(0f, 1f); cR.anchorMax = new Vector2(1f, 1f);
            cR.pivot = new Vector2(0.5f, 1f); cR.sizeDelta = new Vector2(0f, 0f);
            var outTxt = contentGo.GetComponent<Text>();
            outTxt.fontSize = 18;
            outTxt.lineSpacing = 1.23f;
            outTxt.color = new Color(0.945f, 0.945f, 0.945f, 1f);
            outTxt.alignment = TextAnchor.UpperLeft;
            outTxt.supportRichText = true;
            contentGo.GetComponent<ContentSizeFitter>().verticalFit = ContentSizeFitter.FitMode.PreferredSize;

            var sr = scrollGo.GetComponent<ScrollRect>();
            sr.content = cR; sr.viewport = scR; sr.horizontal = false;
            tv.scrollRect = sr;
            tv.outputText = outTxt;

            // Opening blinking green block cursor (#00FF00)
            var curGo = new GameObject("BlockCursor", typeof(RectTransform), typeof(Image));
            curGo.transform.SetParent(termRoot.transform, false);
            var curR = (RectTransform)curGo.transform;
            curR.anchorMin = new Vector2(0f, 1f); curR.anchorMax = new Vector2(0f, 1f);
            curR.pivot = new Vector2(0f, 1f); curR.sizeDelta = new Vector2(11f, 21f);
            curR.anchoredPosition = new Vector2(12f, -12f);
            tv.blockCursor = curGo.GetComponent<Image>();
            tv.blockCursor.color = new Color(0f, 1f, 0f, 1f);

            // Command Input Row (bottom)
            var rowGo = new GameObject("InputRow", typeof(RectTransform), typeof(HorizontalLayoutGroup));
            rowGo.transform.SetParent(termRoot.transform, false);
            var rr = (RectTransform)rowGo.transform;
            rr.anchorMin = Vector2.zero; rr.anchorMax = new Vector2(1f, 0f);
            rr.pivot = new Vector2(0.5f, 0f); rr.sizeDelta = new Vector2(-20f, 34f);
            rr.anchoredPosition = new Vector2(0f, 8f);
            var hlg = rowGo.GetComponent<HorizontalLayoutGroup>();
            hlg.childControlWidth = true; hlg.childControlHeight = true; hlg.childForceExpandWidth = false; hlg.childForceExpandHeight = true;
            tv.inputRow = rr;

            var pGo = new GameObject("Prompt", typeof(RectTransform), typeof(Text), typeof(LayoutElement));
            pGo.transform.SetParent(rowGo.transform, false);
            var pTxt = pGo.GetComponent<Text>();
            pTxt.fontSize = 18; pTxt.color = new Color(0f, 1f, 0f, 1f); pTxt.alignment = TextAnchor.MiddleLeft;
            pTxt.supportRichText = true;
            tv.promptText = pTxt;

            var inpGo = new GameObject("InputField", typeof(RectTransform), typeof(InputField), typeof(LayoutElement));
            inpGo.transform.SetParent(rowGo.transform, false);
            inpGo.GetComponent<LayoutElement>().flexibleWidth = 1f;
            var inpTxtGo = new GameObject("Text", typeof(RectTransform), typeof(Text));
            inpTxtGo.transform.SetParent(inpGo.transform, false);
            var itR = (RectTransform)inpTxtGo.transform;
            itR.anchorMin = Vector2.zero; itR.anchorMax = Vector2.one;
            itR.offsetMin = Vector2.zero; itR.offsetMax = Vector2.zero;
            var inpTxt = inpTxtGo.GetComponent<Text>();
            inpTxt.fontSize = 18; inpTxt.color = new Color(0.945f, 0.945f, 0.945f, 1f); inpTxt.alignment = TextAnchor.MiddleLeft;
            var field = inpGo.GetComponent<InputField>();
            field.textComponent = inpTxt;
            field.caretColor = new Color(0f, 1f, 0f, 1f);
            field.customCaretColor = true;
            field.caretWidth = 8;
            tv.commandInput = field;

            return tv;
        }

        static Button MakeSmallBtn(Transform parent, string name, string label, Vector2 pos, Vector2 size)
        {
            var go = new GameObject(name, typeof(RectTransform), typeof(Image), typeof(Button));
            go.transform.SetParent(parent, false);
            var r = (RectTransform)go.transform;
            r.anchorMin = new Vector2(0f, 1f); r.anchorMax = new Vector2(0f, 1f);
            r.sizeDelta = size; r.anchoredPosition = pos;
            go.GetComponent<Image>().color = new Color(0.84f, 0.83f, 0.78f, 1f);
            MakeLabel(go.transform, "Text", label, Vector2.zero, Vector2.zero, 14, TextAnchor.MiddleCenter);
            return go.GetComponent<Button>();
        }

        static Text MakeLabel(Transform parent, string name, string text, Vector2 offsetMin, Vector2 offsetMax, int size, TextAnchor align, Color? col = null)
        {
            var go = new GameObject(name, typeof(RectTransform), typeof(Text));
            go.transform.SetParent(parent, false);
            var r = (RectTransform)go.transform;
            r.anchorMin = Vector2.zero; r.anchorMax = Vector2.one;
            r.offsetMin = offsetMin; r.offsetMax = offsetMax;
            var txt = go.GetComponent<Text>();
            txt.text = text;
            txt.fontSize = size;
            txt.alignment = align;
            txt.color = col ?? new Color(0.16f, 0.18f, 0.17f, 1f);
            return txt;
        }

        static void RegisterBuildScenes(GameDatabase db)
        {
            var desired = new List<string> { $"{ScenesRoot}/Game_Main.unity" };
            foreach (var v in db.views)
                if (v != null && !string.IsNullOrEmpty(v.sceneName))
                    desired.Add($"{ScenesRoot}/{v.sceneName}.unity");

            var list = new List<EditorBuildSettingsScene>();
            var added = new HashSet<string>();
            foreach (var p in desired)
            {
                if (File.Exists(p) && added.Add(p))
                    list.Add(new EditorBuildSettingsScene(p, true));
            }
            // Keep existing Examples scenes intact after Game scenes
            foreach (var existing in EditorBuildSettings.scenes)
            {
                if (!string.IsNullOrEmpty(existing.path) && added.Add(existing.path))
                    list.Add(existing);
            }
            EditorBuildSettings.scenes = list.ToArray();
        }
    }
}
