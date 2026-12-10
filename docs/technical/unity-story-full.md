# Unity 实装 · 完整剧情

2026-12-10（v0.19）。按[剧本 v2](../design/script/README.md)、[v0.18 桌面与 Harness 改版](../design/history/v0.18-desktop-harness-2026-12-05.md)与[v0.19 终端/视频通话/桌面玩法改进](../design/history/v0.19-terminal-videocall-desktop-2026-12-10.md)，将序章到尾声全部实装进 Unity。旧的[第一章说明](unity-story-ch1.md)已被本文取代。

## 试玩

运行 [TerminalOK.exe](../../unity/Build/TerminalOK/TerminalOK.exe)（默认 1280×720 可调大小窗口）。也可以在 Unity 中打开 `Wish_Terminal` 场景，点 Play。

- 进度自动存档，关掉再开会接着玩。
- 想从头开始，在终端输入 `reinstall`（剧本里的“命令行重装 = 重置”）。
- 输入 `privacy` 可以关掉用户名和计算机名的显示。
- 游戏只会写入 `文档\My Games\Terminal OK\` 这一个文件夹，写入前都会先问你。

## v0.18 – v0.19 重点特性

1. **全屏纯黑 Terminal + 字符画头像**：开场与进入桌面后点击 `Terminal` 图标，都会回到一致的全屏纯黑终端（保留全部历史，敲 `startx`、`exit` 或按 `Esc` 回桌面）；Okb、Cat 及海边朋友说话时以方块字符画显示一次头像。桌面操作期间，Okb 的台词与回复选项改由 `InterNet`（置顶联系人 `Okb`）和右上角通知条呈现，不再用小黑窗遮挡桌面。
2. **InterNet 聊天 + 视频通话直连对方视角**：`InterNet` 提供类似 Telegram 的聊天体验；装上 `Seeing` 后点击朋友右上角视频通话按钮，会播放拨号振铃动画、进入对方视角（带无文字 LIVE 信号/头像徽标与挂断按钮）。连线 Cat 时镜头切换为低机位近景、带前视偏移与柔和猫眼视野边角的“猫猫视角”。
3. **世界规律软件 `Harness` + 常规桌面玩法**：`Harness` 按色彩、天气、空气、时间四轨实时改写世界；桌面右侧新增可自由拖拽的临时缓存文件、旧愿望包裹、壁纸色板、小纸条、愿望纪念品与**垃圾桶**（丢入垃圾文件并可点击清空；拖入旧愿望或纪念品会被 Okb 温柔弹回；第五章可直接拖 `Seeing`/`Harness` 图标进垃圾桶卸载），左下新增 Okb 的**抽屉文件夹**（点击海螺可听海浪声、点键帽/卡片/收藏品互动），且可戳 Okb 与云朵。桌面本体、文件、垃圾桶、抽屉、`Harness` 与 `Seeing` 均保持无文字。

## 场景

| 场景 | 内容 |
| --- | --- |
| `Wish_Terminal` | 纯黑全屏终端：序章、第一章、第二章打包、第五章卸载桌面后的道别、第六章与尾声 |
| `Story_Desktop` | 桌面主场景：模块图标、五扇可拖动窗口（`Terminal`、`InterNet`、`Seeing`、`Harness`、`Wishes`）、右上角跟随鼠标的 Okb、右下角光标脸、飘云与消息通知条 |
| `Wish_Coast` | Cat 的海岸（通过 `WorldHost` 加法加载进 `Seeing` 窗口）：第三章过海堤、5-3 最后一次看海、尾声回访 |
| `Wish_Body` | 第四章五具身体（通过 `WorldHost` 加法加载进 `Seeing` 窗口）：旧电视、海鸥、雾钟、老树、阿岩，每次仅激活当前身体 |

`Story_Desktop` 和 `Wish_Body` 由菜单 `Terminal OK / Story / Build Story Scenes` 生成，**只在缺失时生成**。生成之后，所有物体、位置、图片都可以在 Hierarchy / Inspector 里直接修改，运行时不会重建覆盖编辑。

## 代码

| 文件 | 职责 |
| --- | --- |
| [IslandTerminal.cs](../../unity/Assets/TerminalOK/Examples/Scripts/IslandTerminal.cs) | 终端表现：方块字符画头像、逐字输出、选择、y/n、密码、历史、Ctrl+C、缩放重排，并把桌面阶段的朋友消息路由到 InterNet |
| [IslandStory.cs](../../unity/Assets/TerminalOK/Examples/Scripts/IslandStory.cs) | 剧情核心、序章、第一章、第二章与 `startx` 桌面过渡 |
| [IslandStoryWishes.cs](../../unity/Assets/TerminalOK/Examples/Scripts/IslandStoryWishes.cs) | 第三章、第四章：安装 `Harness`、愿望板、`see`、信、睡一觉、“大家一起” |
| [IslandStoryHome.cs](../../unity/Assets/TerminalOK/Examples/Scripts/IslandStoryHome.cs) | 第五章、第六章：找家、逐一关闭 `Harness` 规律并卸载、道别、打包、开门、四种尾声、尾声重访 |
| [IslandShell.cs](../../unity/Assets/TerminalOK/Examples/Scripts/IslandShell.cs) | 只读文件系统与 32M 磁盘（含 `/modules/Harness` 与 `/opt/Harness`） |
| [IslandSession.cs](../../unity/Assets/TerminalOK/Examples/Scripts/IslandSession.cs) | 剧情状态、磁盘容量计算（系统 4M + Okb 12M + 压缩旧愿望 2M + InterNet 2M + Desktop 6M + Seeing 4M + Harness 2M = 32M）与存档 |
| [WorkbenchSession.cs](../../unity/Assets/TerminalOK/Examples/Scripts/WorkbenchSession.cs) | 八枚世界规律模块、四条轨道状态与天气变化日志 |
| [DesktopShell.cs](../../unity/Assets/TerminalOK/Examples/Scripts/DesktopShell.cs) · [DesktopWindow.cs](../../unity/Assets/TerminalOK/Examples/Scripts/DesktopWindow.cs) · [WindowTitle.cs](../../unity/Assets/TerminalOK/Examples/Scripts/WindowTitle.cs) · [UIPop.cs](../../unity/Assets/TerminalOK/Examples/Scripts/UIPop.cs) | 桌面窗口管理、图标弹入/收起、终端进出动画、Okb 眼神追踪与表情、飘云与通知条 |
| [ChatLog.cs](../../unity/Assets/TerminalOK/Examples/Scripts/ChatLog.cs) · [Messenger.cs](../../unity/Assets/TerminalOK/Examples/Scripts/Messenger.cs) | InterNet 聊天记录持久化与类似 Telegram 的聊天窗口（未读、输入中、照片、贴纸、滚轮滚动、视频连线） |
| [HarnessApp.cs](../../unity/Assets/TerminalOK/Examples/Scripts/HarnessApp.cs) · [WorldHost.cs](../../unity/Assets/TerminalOK/Examples/Scripts/WorldHost.cs) | Harness 四轨世界规律控制面板、Layer 8 隔离的加法世界宿主与 `Seeing` 窗口输入门控 |
| [StoryOutside.cs](../../unity/Assets/TerminalOK/Examples/Scripts/StoryOutside.cs) | 所有 meta：外面的文件夹、剪贴板（用完恢复）、窗口标题 |
| [StoryBody.cs](../../unity/Assets/TerminalOK/Examples/Scripts/StoryBody.cs) 及 `TvBody` / `GullBody` / `BellBody` / `TreeBody` / `BoyBody` | 五具身体，实时响应 `Harness` 规律变化 |
| [GlyphBubble.cs](../../unity/Assets/TerminalOK/Examples/Scripts/GlyphBubble.cs) · [GlyphSet.cs](../../unity/Assets/TerminalOK/Examples/Scripts/GlyphSet.cs) | 图语气泡 |
| [StoryArt.cs](../../unity/Assets/TerminalOK/Examples/Editor/StoryArt.cs) | 程序生成像素美术：约 50 个图语、桌面与模块图标、圆角气泡、Okb 表情与画像、道具及角色 |
| [StoryDesktopBuild.cs](../../unity/Assets/TerminalOK/Examples/Editor/StoryDesktopBuild.cs) · [StoryBuild.cs](../../unity/Assets/TerminalOK/Examples/Editor/StoryBuild.cs) | 生成 `Story_Desktop` 与 `Wish_Body`，配置 BuildSettings 并打包 Windows 版本 |

**改台词：** 终端台词都在三个 `IslandStory*.cs` 里，按 `Say(...)`、`CatSay(...)`、`From(...)`、`Photo(...)`、`Choose(...)` 顺序书写（桌面阶段 `CatSay` / `From` / `Photo` 自动进入 InterNet）。图语气泡在各个 `*Body.cs` 里，按 `bubble.Show(对象, 秒数, "图语"...)` 书写，图语名称见 `StoryArt.Glyphs`。

**改美术：** 生成的 PNG 位于 `Assets/TerminalOK/Examples/Art/Story/`，可以直接替换成手绘或生成的图。注意：重新运行 `Build Story Scenes` 会重新生成这些 PNG，替换后请不要再运行它，或者先把 `StoryArt.Generate()` 那一行注释掉。

## 与早期剧本的差异

- **桌面与 InterNet 文字范围**：按 2026-12-05 作者明确要求，InterNet 聊天窗口（含联系人名、消息预览与右上角通知条）可显示文字；桌面图标、`Harness`、`Seeing`、愿望板与 2D World 继续严格保持无文字。
- **桌面拆分为 `Desktop`（6M）+ `Harness`（2M）**：磁盘总容量维持 32M，打包 `okb.pkg`（15M）仍需要依次卸掉 `Seeing`、`Harness`、`Desktop`、`InterNet`。
- **空气槽**：沿用四条轨道，雪晶、东风、西风共用“空气”轨。
- **老树的空地**在学校门前；**4-3 与 4-4 的场景**复用了已确认的海堤与小镇背景。

## 验证

- **全路线 Play Mode 自动验证**：编辑器入口 `TerminalOK.Examples.Editor.StoryValidation.Run`（及 `.BuildAndRun`）从三次回车一路跑到尾声重装回海边，覆盖终端字符画、桌面与 InterNet、Harness 规律开关、五具身体谜题，以及写信到外面、失焦、重启睡一夜、把文件夹拖进“家”、回信与尾声重访。2026-12-05 复跑返回 `STORY_ROUTE_PASS` 且日志零异常；使用 `Temp/StoryValidation` 隔离路径，不碰真实存档。
- **16:9 截图**：位于 [docs/qa/screenshots/story](../qa/screenshots/story/)（含 [s01-wake.png](../qa/screenshots/story/s01-wake.png)、[s03-desktop.png](../qa/screenshots/story/s03-desktop.png)、[s04-internet.png](../qa/screenshots/story/s04-internet.png)、[s05-harness.png](../qa/screenshots/story/s05-harness.png)、[s16-friends.png](../qa/screenshots/story/s16-friends.png)、[s18-rules-off.png](../qa/screenshots/story/s18-rules-off.png)、[s21-home-again.png](../qa/screenshots/story/s21-home-again.png)）。
- **独立 EXE 启动冒烟验证**：在隔离 `TERMINALOK_TEST` 路径下启动 [TerminalOK.exe](../../unity/Build/TerminalOK/TerminalOK.exe)，Direct3D 11、程序集与输入初始化正常，无异常退出。手动全流程试玩手感仍需由作者亲自游玩确认。
