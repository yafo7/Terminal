# Terminal OK 项目进度

> 本页记录早期 Unity 版本。现行版本请看 [12 月 27 日三室交接与验收](design/closing-2026-12-27.md) 和 [三维 Web 工程与 Windows 打包](technical/web-release.md)。

更新于 2026-12-10。Unity 操作工作页《unity》负责实现与操作验证，本页将其中的交付情况与策划记录对齐。[当前策划](design/design-evolution.md) · [最新反馈 v0.19](design/history/v0.19-terminal-videocall-desktop-2026-12-10.md)

## 当前可玩版本 · 完整剧情（v0.19）

2026-12-10 完成 v0.19 交互升级，按[剧本 v2](design/script/README.md)与最新反馈实装全屏终端回归、InterNet 视频通话对方视角与常规桌面文件/垃圾桶/抽屉玩法，并已重新打包 Windows 可玩版本：[启动 Terminal OK](../unity/Build/TerminalOK/TerminalOK.exe) · [实装说明](technical/unity-story-full.md)

- **全屏纯黑终端 + 字符画头像**：进入桌面后再点 `Terminal` 图标会回到与开场一致的全屏纯黑屏（敲 `startx`、`exit` 或按 `Esc` 回桌面）；桌面阶段 Okb 的消息与回复选项改由 `InterNet`（置顶 `Okb`）和通知条承接（[唤醒截图](qa/screenshots/story/s01-wake.png) · [回到全屏终端](qa/screenshots/story/s04b-terminal-back.png)）。
- **InterNet 视频通话直连对方视角**：点开朋友聊天窗口右上角视频通话按钮，经拨号振铃接入对方视角（无文字 LIVE 信号/头像徽标 + 挂断按钮）；连线 Cat 时切换为近景低机位“猫猫视角”与视野边角遮罩（[猫猫视角与 Harness](qa/screenshots/story/s05-harness.png) · [尾声重访](qa/screenshots/story/s21-home-again.png)）。
- **桌面文件、垃圾桶与抽屉玩法**：右侧支持自由拖拽临时文件进垃圾桶并点击清空，拖入旧愿望包或愿望纪念品会被 Okb 温柔弹回，第五章也可直接拖 `Seeing`/`Harness` 图标进垃圾桶卸载；左下可打开 Okb 的抽屉听海螺海声、看收藏品，也可切换桌面壁纸色系及戳 Okb/云朵（[桌面与抽屉/垃圾桶](qa/screenshots/story/s03b-desktop-play.png) · [告别前关闭规律](qa/screenshots/story/s18-rules-off.png)）。
- **验证状态**：Play Mode 全路线自动验证（`StoryValidation.BuildAndRun`）已通过（`STORY_ROUTE_PASS`，脚本 GUID 缺失 0、日志零异常），且已完成独立 Windows EXE 启动冒烟检查。进度自动存档，如需从头体验，在终端输入 `reinstall`。

以下为海岛愿望部分（2026-11-24）的说明。

Windows 从命令行开始。按三次回车唤醒 Okb，使用 ↑ / ↓ 和回车选答，输入 `install InterNet`、回答 `y` 或 `n`，再输入 `install Seeing` 进入海岸。

Cat 用 A / D 移动、空格跳跃、W / S 上下看、E 互动。岛屋、海堤、镇上学校是三幅独立画面，可从边缘往返。姐弟的对白使用中文合成试听音轨，角色头顶显示图形气泡。

靠近海堤石柱按 E 进入原版灰绿色 Desktop。点击底栏中央图标打开装配窗口，五枚卡带沿用原版图形、点击与拖放操作。左侧显示当前指向的卡带。按 E 或点击底栏的猫返回 Cat。沙漏在本次试玩中暂时启用昼夜选择，晴天与白天共同决定通道是否开放。[装配界面](qa/screenshots/island-wish/assembly-fitted.png) · [镇上学校](qa/screenshots/island-wish/town.png)

三个剧情场景均可在 Inspector 中编辑。通过 `Terminal OK / Island Wish / Build Windows` 重建试玩包。运行编辑器入口 `TerminalOK.Examples.Editor.IslandValidation.Run` 可复验终端、跨屏、封路、原版卡带拖放、模块效果和姐弟抵达学校。[打包入口](../unity/Assets/TerminalOK/Examples/Editor/IslandBuild.cs) · [路线验证](../unity/Assets/TerminalOK/Examples/Editor/IslandValidation.cs)

## 11 月 22 日的操作模板

11 月 22 日 Windows 试玩包已经打通“终端 → 无文字桌面 → 模组装配 → 侧视海岸 → 返回桌面”的往返。启动本地构建时保留同目录的 UnityPlayer.dll 和 TerminalOK_Data。作者在 11 月 24 日确认这一版很符合预期。[打开本地试玩包](../unity/Build/Controls/TerminalOK.exe) · [Unity 操作与手动修改说明](technical/unity-example-scenes.md)

| 部分 | 当前包里的表现 |
| --- | --- |
| 终端 | 输入 `ask` 后可用 ↑ / ↓ 选答，Enter 确认。`startx` 可直接进桌面。当前入口用于验证操作；按剧情安装 GUI、装传输模组仍属正式流程设计。 |
| 装配台 | 卡块可拖拽或单击插拔，桌面预览和进入后的海岸沿用同一套装配。棱镜控制色彩，太阳与雨云共享天气槽，雨云加雪晶产生降雪与结冰。 |
| 时间 | 沙漏启用时间轨道。首次进入海岸记录起点，返回桌面记下离开时的时刻、猫的位置和朝向。选择已记录时刻后再次进入，恢复对应的光照和角色位置，沿用桌面当前装配。记录有效期为本次运行。 |
| 海岸 | 独立猫精灵支持左右走、跳跃、W/S 看向和镜头跟随，Esc 返回桌面。海岸使用 v03 背景，房屋与栈道仍在背景中。工程提供三层空 Tilemap 供后续铺设。 |

四类模组对应当前五张卡块，其中晴、雨各一张。这是本次模板的实现规模，正式容量和取舍由作者另定。[装配台截图](qa/screenshots/unity-workbench/assembly-1600x900.png) · [海岸低温效果](qa/screenshots/unity-workbench/world-frozen-1600x900.png)

## 剧情与制作进度

- **Web 原型**已有一条可从头走到结尾的愿望路线。小女孩跨岛通讯、奶奶通过视频学种花来自作者；雾钟和灯塔属于 Web Demo 创作内容。浏览器用页面重载演示重开。[Web 试玩验证](qa/coast-demo-2026-11-17.md)
- **11 月 22 日 Unity 交付**是世界模组与侧视操作的 Windows 可玩版本。正式愿望关卡、俯视搜查、跨进程的剧情重置与同伴记忆变化尚待接入。真实联网是已有需求，本包的桌面装配与天气效果使用本地状态。
- **后续内容制作**已有可手动修改的场景对象、独立角色与 Tilemap 分组。专用关卡和剧情编辑器仍在规划中。角色身份、故事规则继续以作者版本记录为准。

## 11 月 22 日操作模板的验证依据

Unity 工作页记录了编辑器 Play Mode 的三类操作检查，并在 Windows 独立窗口实测终端选答、快速拖入卡块和拔出。该页记录了早期快速拖拽不稳定以及修复后的回测。11 月 24 日同步时核对了构建的三个场景数据、工作台状态实现、运行检查和截图，并用 Direct3D 11 启动本地 EXE，确认引擎、图形设备及游戏程序集初始化。此次启动检查的范围为启动阶段，交互结论采用该工作页的实测记录。[构建入口](../unity/Assets/TerminalOK/Examples/Editor/PreviewBuild.cs) · [运行检查](../unity/Assets/TerminalOK/Examples/Editor/ExampleSceneValidation.cs)
