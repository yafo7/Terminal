# 三维 Web 工程交接与 Windows 打包路线

2026-12-26 工程盘点。当前以 [Web 启动表](../../web/README.md) 和 [三维实装](../../web/desk3d/) 为准。下文涉及主线解法。

## 入口与数据流

| 部位 | 负责文件 | 维护边界 |
| --- | --- | --- |
| 素材导航 | `library.html`、`library.ts`、`catalog.ts`、`model-view.ts` | 统一入口。模型详情按需加载 Three，收藏按原模型或场景编号保存 |
| 启动 | `entry.ts`、`postgame.ts`、`main.ts` | 先判定正常开局、已通关或预览，再加载三维。游戏中途刷新不会借场景哈希跳过教程 |
| 三间房 | `docs/example/{Room,Lab,Studio}` → `web/scripts/room-index.ts` → `room-package.ts` | 读取作者文件、设备、规则、媒体清单，从书墙模型补齐 56 格。构建只发出识别过的房间文件 |
| 本局状态 | `room-storage.ts`、`room-files.ts`、`studio-files.ts` | 同步快照、跨房文件、归档副本、变更版本号、重置。当前为内存实现 |
| 终端 | `scene-command-bus.ts`、`directory-index.ts`、`terminal-screen.ts`、`phosphor.ts` | 命令处理生成当前帧，索引翻页，底栏输入。屏幕配色集中在 palettes |
| 主线 | `opening.ts`、`countdown.ts`、`puzzleConfig.ts`、`mainline.ts` | 教程、计时、匹配和配置。修改关键值后检查作者文件、实际录音与画面是否仍吻合 |
| 画面 | `shots.ts`、`stage.ts`、`walk.ts`、`bookshelf-view.ts`、`optics.ts` | 网页顺序映射到 Blender 编号，加载场景，移动镜头，处理光照与后期 |
| 道具与声音 | `scene-props.ts`、`prop-motion.ts`、`scene-sound.ts`、`sound-mix.ts` | 由命令动作驱动，唱机、DVD、画册、柜子与特效分别维护 |
| 发布 | `vite.config.ts`、`scripts/game-assets.ts`、`scripts/project-check.ts`、`scripts/acceptance.mjs` | 资源清单、产物验证、独立版本与本机切换。构建脚本位于 `web/scripts/` |

## 已实现的主线

| 阶段 | 关键结果 | 回归点 |
| --- | --- | --- |
| 开场 | 七步教学结束，合照归位，再响铃。执行 `run phone`，听完来电才开始 420 秒计时 | 教程和等待接听不耗时 |
| 调查员 → 研究员 | 名片给出电话。到 Lab 书墙，点击首排中央电脑格，拿起电脑，进入 x02-y02 的蓝盒 | 抽屉只在进入 cb2-2 后打开 |
| 钥匙 → 日记 | 钥匙经互通抽屉抵达调查员档案室，打开 cb3-2 的日记。cb4-2 提供广播线索 | 两端抽屉共用同一个文件集合 |
| 广播 → 画室 | 调频后输入播音内容或脚本文件 | 频道错和内容错分开处理 |
| 画室 → 档案室 | 指定梦境日记作画并移到画册，阅读画架后确认穿越。调查员 cb4-1 画册收到副本 | 取消、未归档、错误日期均有独立测试 |
| 拓图 → 书墙 | 画册中的副本经互通抽屉返回研究员，移动到拓图板。背光与画作都正确才显示背印 | 读取指定书格里的地址，画家原件仍在 |
| 终局 | 正确地址触发结局，刷新显示双猫。已知答案可以直接输入。超时重置本局文件，不写通关标志 | 网页停在结束帧。游戏指令不执行宿主系统删除 |

准确输入与来源见 [已有浏览器验收记录](../design/main-puzzle-loop-check-2026-12-26.md) 和 [可执行流程测试](../../web/tests/mainline.test.ts)。自动测试验证状态与资源，不能代替声音感受、连续帧表现和手机实扫。

## 资源盘点

素材库 103 个模型、16 个预览机位。主线取网页 01–06，Blender 编号依次为 01、12、13、14、15、16。01 和 12 共用 desk.glb，13 和 14 共用实验室模型。正式游玩另用 M-078、M-096 与 diary.json。跟踪清单在 [game-assets.ts](../../web/scripts/game-assets.ts)。

| 输出目录 | 含根目录的目录数 | 非目录条目 | TXT | 输出空白 |
| --- | ---: | ---: | ---: | ---: |
| Room | 24 | 17 | 12 | 3 |
| Lab | 66 | 25 | 15 | 9 |
| Studio | 4 | 12 | 5 | 2 |

这里统计的是处理过的正文，设备和交互说明不会直接当作正文。空白可能是刻意预留或由图像呈现。以下均保留原样。

- Room 有 `photo1.txt`、`photo2.txt`、`fileroom/cb1-1/history_01.txt`。
- Lab 有可写的 `note.txt`。书墙有 `note68.txt`、`note69.txt`，x01-y01 的 1、2，x02-y02/folder1 的 lab_log_01，x07-y03 的 1、2、3。
- Studio 有 2026-12-23 和 2026-12-24 两份日记。
- [媒体清单](../example/Lab/workbench/cd-rack/_media.json) 的七张音频盘、三张视频盘目前没有对应同名实体文件。已有环境声、机械音、电话和播音录音独立放在 `desk3d/public/audio/`。开场两版字幕共用同一份录音。
- 中央背印的处理后识别结果见原验收记录。手机实扫仍需确认，不能把印版本身解码成功视作完整实机验证。

## Windows 技术建议

当前完成到纯游玩 Web 构建。下面是建议的下一阶段，尚未接入 Electron 或真实磁盘。

1. 在独立桌面壳目录使用 Electron 和 Electron Forge。先运行 `npm run verify`、`npm run build:player`，仅复制 `web/.build/player/`。将其作为只读模板，避免将开发源码、历史应用、测试、素材库和验收快照一起收进安装包。
2. 通过标准本地应用协议加载入口，启用 Fetch 和媒体流，正确处理中文路径、MIME 和视频范围请求。保持稳定来源以保留通关标记。渲染进程保持隔离、沙盒、关闭 Node 集成，预加载脚本只公开房间数据操作。参见 [Electron 协议](https://www.electronjs.org/docs/latest/api/protocol) 和 [隔离建议](https://www.electronjs.org/docs/latest/tutorial/security)。
3. 主进程维护玩家可写的 `Room/`、`Lab/`、`Studio/`，建议放在用户数据下可直接打开的专用目录。用 [RoomMirror](../../web/desk3d/room-storage.ts) 连接本局快照。导出队列按版本顺序执行，过滤自己的写入事件，外部编辑按版本导回。路径限制在指定根目录，拒绝穿越和链接跳转。游戏终端始终只解释游戏命令。
4. 实体化移动中的虚拟对象和媒体映射。清单中有名字的虚拟盘不等于已有音视频文件。重置时暂停旧队列，撤销上一局的写入与监听通知，用只读模板恢复受管文件。玩家另存的非受管文件须保留，超时和通关标志分开处理。
5. 在桌面壳项目执行 Forge 的 `package`，先验收解包目录中的 Windows x64 可执行程序。用离线、中文用户名、无管理员权限、外部改文件、超时重置、通关重启和跨版本升级做复测。最后再执行 `make` 生成安装包，公开发布前核对签名和第三方许可。见 [Forge 构建流程](https://www.electronforge.io/core-concepts/build-lifecycle) 和 [Windows 安装包](https://www.electronforge.io/config/makers/squirrel.windows)。
