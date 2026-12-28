# 三维 Web 工程交接与 Windows 打包

> 2026-12-29 的入口、音乐、验收与打包记录见 [terminal1229](../qa/terminal1229.md)。普通标题接片头，通关后重开先进入公转菜单，再由“进入房间”打开猫猫房间。下文保留 12 月 27 日的工程记录。

2026-12-27 晚更新。[三室文案、交互与实测汇总](../design/closing-2026-12-27.md)。当前以 [Web 启动表](../../web/README.md) 和 [三维实装](../../web/desk3d/) 为准。下文涉及主线解法。

## 入口与数据流

| 部位 | 负责文件 | 维护边界 |
| --- | --- | --- |
| 素材导航 | `library.html`、`library.ts`、`catalog.ts`、`model-view.ts` | 统一入口。模型详情按需加载 Three，收藏按原模型或场景编号保存 |
| 启动 | `entry.ts`、`postgame.ts`、`main.ts` | 先判定正常开局、已通关或预览，再加载三维。首次进入正式游戏时记录开局，后续直接等来电。标题和场景预览不写开局记录 |
| 三间房 | `docs/example/{Room,Lab,Studio}` → `web/scripts/room-index.ts` → `room-package.ts` | 读取作者文件、设备、规则、媒体清单，从书墙模型补齐 56 格。构建只发出识别过的房间文件 |
| 本局状态 | `room-storage.ts`、`room-files.ts`、`studio-files.ts` | 同步快照、跨房文件、归档副本、变更版本号、重置。浏览器只改本局内存，桌面版另同步游戏目录 |
| 终端 | `scene-command-bus.ts`、`directory-index.ts`、`terminal-screen.ts`、`phosphor.ts` | 命令处理生成当前帧，索引翻页，底栏输入。屏幕配色集中在 palettes |
| 主线 | `opening.ts`、`countdown.ts`、`puzzleConfig.ts`、`mainline.ts` | 教程、计时、匹配和配置。修改关键值后检查作者文件、实际录音与画面是否仍吻合 |
| 画面 | `shots.ts`、`stage.ts`、`walk.ts`、`bookshelf-view.ts`、`optics.ts` | 网页顺序映射到 Blender 编号，加载场景，移动镜头，处理光照与后期 |
| 道具与声音 | `scene-props.ts`、`prop-motion.ts`、`scene-sound.ts`、`sound-mix.ts` | 由命令动作驱动，唱机、DVD、画册、柜子与特效分别维护 |
| 发布 | `vite.config.ts`、`scripts/game-assets.ts`、`scripts/project-check.ts`、`scripts/acceptance.mjs` | 资源清单、产物验证、独立版本与本机切换。构建脚本位于 `web/scripts/` |

## 已实现的主线

| 阶段 | 关键结果 | 回归点 |
| --- | --- | --- |
| 开场 | 首次教学从 `run computer` 开始，合照归位三秒后响铃。再次开局跳过教学，仍等三秒。执行 `run phone`，听完来电才开始 420 秒计时 | `terminal_ok_opening_calls` 不存在时是首次，0 表示已开局但未接听，1 至 3 记录已接听次数，之后随机播放 |
| 调查员 → 研究员 | 名片给出电话。到 Lab 书墙，点击首排中央电脑格，拿起电脑，进入 x02-y02 的蓝盒 | 书墙全景也可按键进入。`cd box` 与 `ls box` 区分有无钥匙 |
| 钥匙 → 日记 | 钥匙经互通抽屉抵达调查员档案室，打开 cb3-2 的日记。cb4-2 提供广播线索 | 两端共用库存。新送入的物品在发件端消失，收件端列出实物。开锁后钥匙与锁一起落到 cb3-2 下方 |
| 广播 → 画室 | `run radio` 选 `FM 97.5`，`run mic` 后输入任意一句话 | 频道决定是否进入画室。`draw ur dream` 或 `draw your dream` 触发画家低声重复，其他话触发另一句回应 |
| 画室 → 档案室 | `run easel` 后选择梦境日记，等 5 秒，移入画册，用 `cat easel` 确认穿越。调查员 cb4-1 画册收到副本 | 取消、未归档、错误日期均有独立测试 |
| 拓图 → 书墙 | 画册中的副本经互通抽屉返回研究员，移动到拓图板。背光与画作都正确才显示背印 | 读取指定书格里的地址，画家原件仍在 |
| 超时 | `scene-signal.ts` 先截取当下画面，再重置本局文件。`signal-loss.ts` 控制撕裂、停顿、旋转和定格。开启减少动态效果时保留轻微倾斜 | 不写通关记录，封存最后一帧并停止渲染。定格后没有命令入口，桌面版需关闭再打开，Web 可刷新 |
| 通关 | 完整输入 `sudo del all 114514` 触发 404，刷新进入俯视字符房间。已知答案可以直接输入 | 房间电脑只接受 `reset`，清除本轮进度、开局和通关标记，保留设置。命令只由游戏解释 |

完整流程见 [12 月 27 日收尾](../design/closing-2026-12-27.md)、[主线测试](../../web/tests/mainline.test.ts) 和 [三室交互测试](../../web/tests/closing-flow.test.ts)。[前一天的检查记录](../design/main-puzzle-loop-check-2026-12-26.md)保留当时的输入。自动测试验证状态与资源，不能代替声音感受、连续帧表现和手机实扫。

## 资源盘点

素材库 104 个模型、16 个预览机位。主线取网页 01–06，Blender 编号依次为 01、12、13、14、15、16。01 和 12 共用 desk.glb，13 和 14 共用实验室模型。正式游玩另用 M-078、M-096、M-104 挂锁与 diary.json。跟踪清单在 [game-assets.ts](../../web/scripts/game-assets.ts)。

| 输出目录 | 含根目录的目录数 | 非目录条目 | TXT | 输出空白 |
| --- | ---: | ---: | ---: | ---: |
| Room | 24 | 21 | 10 | 1 |
| Lab | 66 | 27 | 15 | 9 |
| Studio | 4 | 12 | 5 | 2 |

这里按构建结果统计。12 个空 TXT 中，1 个是只写数字的初始化便签，余下 11 个是可阅读的正文空位。

- Room 留空 `fileroom/cb1-1/history_01.txt`。照片用 PNG 展示，说明仍编辑同名 TXT。
- Lab 的 `note.txt` 只接收 `echo 数字 > note`，保留前导零。书墙有 `note68.txt`、`note69.txt`，x01-y01 的 1、2，x02-y02/folder1 的 lab_log_01，x07-y03 的 1、2、3。
- Studio 有 2026-12-23 和 2026-12-24 两份日记。
- [媒体清单](../example/Lab/workbench/cd-rack/_media.json) 的七张音频盘、三张视频盘目前没有对应同名实体文件。已有环境声、机械音、电话和播音录音独立放在 `desk3d/public/audio/`。开场三段各有录音，字幕见 [voice-subtitles.json](../../web/desk3d/voice-subtitles.json)。唱盘和 DVD 退盘后可直接播放默认内容，换盘会把原盘归架。
- 背光画纸保留小码模式。作者实扫过先前的两个版本，[印刷实验记录](../design/history/print-lab-2026-12-27.md)单独列出条码测试。更换贴图后应在对应画面重新实扫。

## Windows x64 试玩包

在 Windows 上使用 Node 24，进入 `web/` 后依次运行 `npm ci`、`npm run verify` 和 `npm run package:win`。首次打包从 Electron 官方发布页获取 45.8.2 的 Windows x64 运行时，使用 npm 包记录的 SHA-256 核对。后续复用 `.build/runtime/` 下校验通过的同版压缩包。

[打包脚本](../../web/scripts/package-win.mjs) 先构建纯游玩版。播放器、三个房间的只读种子和桌面入口进入应用归档。不会带入编辑器、测试工具、完整素材库、Blender 源工程或开发服务。每次构建另建一个 UTC 时间标记的目录，避免覆盖试玩中的版本。

- 解压 `.build/release/TerminalSeven-时间标记-win-x64.zip` 的全部内容。保留 EXE 旁边的资源和运行库，双击 `TerminalSeven.exe`。无需启动 Vite。F11 切换全屏。正常游玩时 Ctrl+R 重置本局文件并重新加载，保留已通关标志。超时后禁用窗口内的重新加载，系统关闭快捷键照常使用。
- 构建脚本先运行本地 EXE 自检，再将 ZIP 解压到含中文和空格的新路径，核对 EXE 与应用归档的哈希，再次自检。两个阶段都通过才输出 ZIP 的 `.sha256` 文件。
- 这是本机测试的便携版。尚未签名，没有安装器、增量更新或自动升级。公开发布前要在其他 Windows 机器上复测，核对许可、签名和升级行为。

### 文件同步边界

[主进程](../../web/desktop/main.cjs) 通过应用内部协议 `terminal://game/index.html` 加载只读资源。渲染页禁用 Node 集成，使用沙盒和上下文隔离。预加载仅提供一个房间同步接口。命令行仍由游戏解释。[协议参考](https://www.electronjs.org/docs/latest/api/protocol) 和 [Electron 隔离建议](https://www.electronjs.org/docs/latest/tutorial/security)。

首次启动时在 EXE 旁创建 `GameFiles/Room`、`GameFiles/Lab`、`GameFiles/Studio`。若目录已被其他文件占用或不可写，使用应用用户数据目录，并提示实际路径。切勿把作者原稿目录当作可写的游戏目录。

- [桌面适配](../../web/desk3d/desktop-storage.ts) 把游戏快照按顺序送到 [磁盘镜像](../../web/desktop/mirror.cjs)。外部修改由文件通知和定期扫描发现，按版本号导回当前游戏。两处 cb2-2 共享一份逻辑库存。桌面版可用游戏目录内的钥匙文件触发开锁，游戏将钥匙与锁放到 cb3-2。到期时丢弃旧队列的响应，恢复受管文件。正常关闭有变更的游戏也会复原本局文件。通关标志与房间文件分开。
- 支持既有目录内 UTF-8 TXT 的内容变动、添加、移动和移除，以及已知物品的位置变化。单份文本上限 256 KiB。note67 是只读提示。新建子目录、替换图片或音视频的二进制内容不会被加载。游戏的十个目录媒体名缺少同名素材时只生成占位文件。
- 受管文件会重置，游戏便签也在其中。额外 TXT 在复原时移到 `GameFiles/.kept/`，无关后缀不纳入清单。不要在这里保存唯一副本。文件监听与游戏动作异步，同一文件的同时编辑没有冲突合并界面。
- 网页和校样都不接触这套真实目录。编辑正文使用 [作者文件](../example/)，更新后重新校样和构建。技术验收记录见 [长测报告](./overnight-check-2026-12-27.md)。
