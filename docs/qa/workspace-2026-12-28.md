# terminalOk 工作区检查

2026-12-28 22:51 起，UTC+08:00 · `3ddesktop` · [作者要求](../design/history/workspace-2026-12-28.md) · [回到项目首页](../../README.md)

主线在正常倒计时下通过。自动脚本走到终局指令时剩 13 秒，15 条引导全部出现。这是自动操作结果，不能推断初次试玩者的通关时间。开始页由另一位协作者同步开发，本次只调整测试、文档和本机文件归档。

## 查找文件

| 目的 | 位置 |
| --- | --- |
| 进入验收版 | [游戏](http://127.0.0.1:5208/) · [场景库](http://127.0.0.1:5208/library.html#scenes) · [模型库](http://127.0.0.1:5208/library.html#models) · [本机版本清单](http://127.0.0.1:5208/versions) |
| 查看当前文案 | [三间房原稿](../example/) · [按场景查找](../TerminalOK_文案工作台/场景与文件夹写作清单.html) · [引导与配音](../TerminalOK_文案工作台/1228_引导与对白定稿.md) |
| 试排终端文字 | [离线校样](../../web/.build/proof/TerminalSeven-proof.html) · [校样 CSV](../../web/.build/proof/copy-index.csv)。在 `web/` 下运行 `npm run proof` 可重建 |
| 查阅试玩版 | [晚间试玩及校验值](terminalOk1228Playtest.md) · [上一版](terminalOk1228Forever.md)。12 月 29 日按作者要求另存两份 `GameFiles`，见[最新交付](terminal1229.md) |
| 查找模型与配音 | [Blender 源文件](../../art/assets_by_scene/) · [Web 资源](../../web/desk3d/public/) · [工作坊音轨表](../../web/desk3d/workshop-tracks.json) |
| 复查测试和归档 | [本机检查日志](../../web/.build/qa/workspace-20261228-2251/) · [旧文件清单](../../web/.build/archive/20261228-2251/files.csv) |

## 结果

| 范围 | 实测结果 |
| --- | --- |
| 仓库和依赖 | `git fsck --full --no-dangling`、`npm ls --depth=0` 通过。Node.js 24.15.0 |
| 类型、资源和单元测试 | `npm run verify` 最后一次复查通过 399 项，失败和跳过均为 0。104 个模型、16 个机位、6 个可玩视角 |
| 房间 | 94 个目录。Room 123、Lab 1,341、Studio 13，共 1,477 份运行时 TXT，空正文 0 |
| 阅读 | 20 个抽屉，档案室正文遍历 122 份，名片单独验证。54 个藏书格共有 1,336 本编号正文、4,086 页。另有 `x02-y02` 交换格及 `x04-y01` 电脑格 |
| 压力测试 | 1,000 轮，59,342 次输入，200 次通关、800 次中断、1,000 次重置，互通柜、画作、地址与归位检查通过 |
| 浏览器 | `story` 主线、`controls` 操作和暂停重开、`gallery` 16 个机位、`proof` 校样均通过。使用隔离的浏览器配置 |
| 工作台 | 6 项测试通过。校样重新读取原稿，1,480 个可阅读条目、94 个目录描述、17 个设备。可阅读条目还包含照片说明，并排除只写便签 |
| 资源文件 | 源文件及导出范围内 143 个 GLB 结构校验通过，418 张图片通过格式检查。游戏音频 71 个 MP3、17 个 WAV 均可读取，62 段工作坊语音与时长表最大相差 2 毫秒 |
| Web 构建 | 完整版及纯游玩版均通过内存构建。并行发布后另检查 `v20261228-150519181`，3 个页面、164 个 HTTP 资源及导出目录校验通过 |
| Windows 只读核验 | Forever、Playtest 分别核对 1,759、1,767 个 ASAR 内文件的长度和 SHA-256。两版各自的包内散文件与合并目录一致。Playtest 的 EXE 和 ASAR 与交付记录一致。没有启动、重打包或改动存档 |

## 处理记录

- [压力测试](../../web/scripts/stress.ts)已跟上名片、读日记、作画与观察、背光来电的现行顺序，增加画作回到档案室、背光响铃和物理地址实际显示的检查。
- [校样搜索检查](../../web/scripts/proof-check.js)改为核对结果列表，打开 `note67.txt` 和 `card.txt` 比对正文。两处名称也会出现在其他文件中。校样中名片原稿路径已更新为 [cb2-2/card.txt](../example/Room/fileroom/cb2-2/card.txt)。
- 原地保留两个 Windows 版本、验收站点、开始页素材、Unity 参考工程和缓存。已将 3,508 个旧测试文件按原路径归到 `web/.build/archive/20261228-2251/`，合计约 1.54 GiB，逐个核对 SHA-256。归档仍占用本机磁盘。在 `files.csv` 查 `OriginalPath`，需要时将对应项复制回仓库内同名位置。
- 本次检查日志的 `before/` 存放修复前结果，`pre-check-proof/` 存放更新前的校样。最终检查见 `verify-current.log`、`stress-final.log`、`story.log`、`controls.log`、`gallery.log` 和 `proof-browser-after.log`。
- [忽略规则](../../.gitignore)覆盖本机参考资料、Blender 自动备份、Python 缓存和工作台自动备份。`examples/LE CONTAINER_ dav_.jpg` 已由 Git 跟踪，本次没有修改索引。当前本地还有开发中的改动和新增资源，未提交或推送。
- fyy 的日语录音和中文字幕保留原样。工作台把英文译稿标为备查。报告中的旧包链接已改指向在用的试玩记录。

## 仍需留意

- [光盘架清单](../example/Lab/workbench/cd-rack/_media.json)有 7 个 MP3 和 3 个 MP4 槽位，未放入同名独立文件。[候选库](../mp7/来源与许可.md)保持独立，未替作者选用。这 10 个槽位与上述已接入的配音、音乐和音效分开统计。
- 本机 `5208` 的旧服务对无版本号的 `/print-lab.html` 返回 404。使用[开发服透光试印](http://127.0.0.1:5207/print-lab.html)或[本次验收快照](http://127.0.0.1:5208/v20261228-150519181/print-lab.html)。游戏和素材库的固定地址正常。自动审批拒绝重启共享服务，原服务保持运行。
- 自动审批未放行删除空临时目录的操作。`tmp/pdfs/` 仍为空目录，未移除。
