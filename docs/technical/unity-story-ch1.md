# Unity 实装 · 序章与第一章

2026-12-03。对应 [剧本 01 · 序章与第一章](../design/script/01-prologue-ch1.md)，实装在现有的 `Wish_Terminal` 场景里。

## 怎么玩

运行 [海岛愿望试玩包](../../unity/Build/IslandWish/TerminalOK.exe)，或在 Unity 中打开 `Wish_Terminal` 点 Play。

1. 按三次回车唤醒 Okb，用 ↑ / ↓ 和回车回答。
2. 跟着 Okb 依次学 `ls`、`cat readme`、`date`、`uptime`。
3. 找到隐藏的抽屉（`ls -a`、`cd .drawer`），逐个 `cat` 里面的四样东西。
4. `ls /home`，试着进入锁着的 `/home/oka`。
5. `ls /modules`、`df -h`，然后 `install InterNet`，回答 `y` 或 `n`。
6. `talk cat`，和 Cat 聊完后 `install Seeing`。空间不够时，Okb 会把旧愿望压缩起来，再装一次即可进入海岸。之后是原有的海岛愿望流程。

↑ / ↓ 在输入状态下可以翻看历史命令。卡住时，Okb 会按时间和出错次数分级提示；输入 `help` 也会附带一句当前提示。

## 代码

| 文件 | 职责 |
| --- | --- |
| [IslandTerminal.cs](../../unity/Assets/TerminalOK/Examples/Scripts/IslandTerminal.cs) | 终端表现：逐字输出、提示音、选择、y/n、输入与历史、渲染 |
| [IslandStory.cs](../../unity/Assets/TerminalOK/Examples/Scripts/IslandStory.cs) | 序章与第一章的剧情状态机：目标、Okb 的反应、分级提示、安装、Cat 对话 |
| [IslandShell.cs](../../unity/Assets/TerminalOK/Examples/Scripts/IslandShell.cs) | terminal-ok 的只读文件系统：`/home/okb`、`.drawer`、锁着的 `/home/oka`、`/modules`、18 万条旧愿望、`/var/log/okb.log` 等；`df`、`du` 按 32M 磁盘计算 |
| [IslandSession.cs](../../unity/Assets/TerminalOK/Examples/Scripts/IslandSession.cs) | 本次运行的剧情状态和磁盘数值 |

`IslandTerminal` 拆成两个 partial 文件，场景中的组件和序列化字段不变。Okb 的 ASCII 脸改为圆脸，可以在 `Wish_Terminal / Canvas / Console` 的 `face` 字段中直接修改。提示符改为 `okb@terminal-ok`。

**剧情台词**集中在 `IslandStory.cs`，以 `Say(...)`、`CatSay(...)`、`Choose(...)` 的形式按顺序书写，可以直接改字。

## 与剧本的差异

- **临时桥接。** 第二章（Desktop）尚未实装，所以第一章结束后直接 `install Seeing` 进入海岸。空间不够时由 Okb 自己压缩旧愿望，代替第二章里玩家用 `sudo pack` 和剪贴板完成的那一段。
- 剧情状态只在本次运行中有效，还没有存档。

## 验证

编辑器入口 `TerminalOK.Examples.Editor.IslandValidation.Run` 在 Play Mode 中依次执行整个序章、第一章（每一步都检查剧情目标），随后接上原有的海岛愿望路线，直到姐弟抵达学校。2026-12-03 运行结果为 `ISLAND_WISH_ROUTE_PASS`。

截图：[序章](../qa/screenshots/island-wish/terminal.png) · [Cat 的第一条消息](../qa/screenshots/island-wish/chat.png) · [压缩旧愿望](../qa/screenshots/island-wish/story-bridge.png)
