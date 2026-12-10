# Unity 示例场景

使用 Unity 2022.3.62f3c1，在菜单 `Terminal OK > Examples` 打开任一示例后点 Play。三个场景也可从 `Assets/TerminalOK/Examples/Scenes/` 打开。

| 场景 | 操作 |
| --- | --- |
| Terminal | 输入 `help` 查看命令。`ask` 提出是否打开桌面的问题，上下键选答，Enter 确认。`startx` 直接进桌面。 |
| Desktop | 底部三个图标从左到右打开终端、模组软件和小猫世界。将卡块拖入对应图案的插槽，或从槽中拖回下方托盘。单击卡块也可插拔。 |
| World 2D | A/D 或左右方向键移动，空格跳跃，按住 W/S 上下看，松开回位。Esc 记录当前时刻并回到桌面。 |

## 模组装配

色彩卡以三色棱镜表示。拔出后世界转为黑白。云雨卡和太阳卡共用天气插槽，换卡会把上一张送回托盘。雪晶卡代表低温，雨天会降雪，水面会结冰。海岸预览随插槽更新，打开世界后沿用同一组装配。

沙漏卡让预览窗底部的时间轨道可用。首次进入海岸会记录起点，之后每次从海岸返回桌面都会记下当时的世界时间、猫的位置和朝向。使用轨道两端三角可在已记录的时刻之间切换，再打开小猫世界即可从该位置和光照继续。模组装配保持当前桌面上的状态。时间记录和插槽状态仅在这次 Play 或试玩进程中有效。

## 在编辑器内修改

- `Example_Terminal / Canvas / Console` 的 Example Terminal 组件引用输出、输入框和行布局。Question、Accept、Cancel 可改为自己的问题与回答。终端字体来自 `Art/Fonts/`。
- `Example_Desktop / Canvas / Workbench` 的 Dock shadow 分组包含三个应用入口。Modules 分组中的 Live coast 是海岸预览，Patch field 是四个插槽，Parts tray 是卡块收纳位，Cartridges 是可拖动的独立 Image 对象。图案、色块、位置和点击事件均可在非 Play 状态编辑。进入 Play 时模组窗口收起。
- `Example_World2D / Actors / Coast cat` 的 Coast Cat 组件设置步速、跳跃、看向偏移和动作帧。相机在背景边界内跟随。猫沿横向栈道移动和落地。
- `VisualReference / Coast_Approved_v03` 保留确认稿，海岸材质在原图猫的位置采样相邻栈道。独立猫精灵负责运行时动画。建筑和栈道仍在背景中，WorldGrid 的三个 Tilemap 可继续手动制作。
- `Assets/TerminalOK/Examples/Art/Workbench/` 包含桌面壁纸、卡块、图标、角色帧与海岸材质。UI 的文字约定见 [AGENTS.md](../../AGENTS.md)。

编辑场景应退出 Play 后保存。`Create Missing Scenes` 仅创建缺失的示例。
