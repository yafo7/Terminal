# terminalOk

**[打开游戏](http://127.0.0.1:5208/)** · [场景库](http://127.0.0.1:5208/library.html#scenes) · [模型库](http://127.0.0.1:5208/library.html#models) · [1229 交付与验收](docs/qa/terminal1229.md) · [上一轮工程检查](docs/qa/workspace-2026-12-28.md)

游戏采用 Vite、TypeScript 和 Three.js。日常开发在 `web/desk3d/`，三间房共用终端和文件系统。`Terminal Seven` 是部分旧文档和生成文件沿用的名称。

## 工作坊常用文件

| 要做的事 | 打开这里 |
| --- | --- |
| 在本机试玩 Windows 版 | [terminal1229](dist/terminal1229.zip) · [保留的 1228 原版](dist/terminalOk1228.zip) |
| 查阅与修改文案 | [工作台使用说明](docs/TerminalOK_文案工作台/使用说明.md) · [按场景查文案](docs/TerminalOK_文案工作台/场景与文件夹写作清单.html) · [引导与对白](docs/TerminalOK_文案工作台/1228_引导与对白定稿.md) |
| 查看游戏中的文件 | [调查员](docs/example/Room/) · [研究员](docs/example/Lab/) · [画家](docs/example/Studio/) |
| 打印试玩指南 | [单面版](output/pdf/terminalOk_A4.pdf) · [双面版](output/pdf/terminalOk_A4_v2.pdf) · [纯文本](docs/terminalOk_试玩指南.txt) |

本机 `dist/` 只保留交付 ZIP。将新版完整解压到可写目录，双击 `terminal1229.exe`。游戏会创建 `GameFiles`。各次 Windows 发行共用玩家进度，Web 进度独立。制作新包需作者单独明确授权。

普通启动显示 Room 电视。回车或单击“开始游戏”播放片头。通关后重启会显示三台公转的电脑，选择黄色电视的“进入房间”即可进入猫猫房间。

## 本机验收

开发服使用 `5207`，网页验收使用 `5208`，文案工作台使用 `5216`。首次安装使用 Node.js 24，在 `web/` 执行 `npm ci`。已有依赖时可直接运行以下检查。

```powershell
cd web
npm run verify
npm run stress
```

需要更新本机网页验收版时，在 `web/` 运行 `npm run acceptance:publish`。发布成功后自行刷新游戏入口，已打开的旧版可继续测试。重启电脑后用 `npm run acceptance:serve` 恢复已发布的版本。

## 工程导航

| 位置 | 用途 |
| --- | --- |
| [web/](web/README.md) | 运行、检查、构建、验收和历史原型命令 |
| [web/desk3d/](web/desk3d/README.md) | 三维游戏、场景预览、独立模型交互 |
| [docs/example/](docs/example/) | Room、Lab、Studio 的作者源文件与目录规则 |
| [交接总览](docs/design/refactor-guide.md) | 作者原文、历次决策和文案变更索引，含剧透 |
| [工程交接](docs/technical/web-release.md) | 模块职责、资源和构建流程，12 月 27 日记录 |
| [art/assets_by_scene/](art/assets_by_scene/) | Blender 源文件及按场景整理的美术素材 |
| [候选音视频](docs/mp7/来源与许可.md) | 试听、来源和使用说明，游戏中的媒体文件按 [光盘架清单](docs/example/Lab/workbench/cd-rack/_media.json) 核对 |
| [examples/](examples/) · [worka/](worka/) | 本机参考图和早期演示文稿，按作者约定不提交 |
| [AGENTS.md](AGENTS.md) | 协作边界和本机发布约定 |

## 历史资料

[设计演进](docs/design/design-evolution.md) · [早期 Web](web/README.legacy.md) · [Unity 进度](docs/project-progress.md) · [旧工程布局](docs/technical/project-structure.md)

### Unity 存档

Unity 后续仅供查阅。归档工程版本为 **2022.3.62f3c1**。在 Unity Hub 中使用「从磁盘添加项目」，选择仓库内的 `unity/` 文件夹。

三个可编辑示例场景位于 `Assets/TerminalOK/Examples/Scenes/`：`Example_Terminal`、`Example_Desktop`、`Example_World2D`。可通过 Unity 顶部 `Terminal OK > Examples` 菜单打开。[UI 内容与手动修改指南](docs/technical/unity-example-scenes.md)。可从终端进入桌面，在模组软件中插拔卡块，再打开海岸控制小猫。

工程从原 `Unity_Hub/Project/Terminal` 整体迁入。`Assets/`、`Packages/`、`ProjectSettings/` 和资源的 `.meta` 文件进入版本控制；`Library/`、`Temp/`、`Logs/`、`UserSettings/` 等本地生成内容由根目录 `.gitignore` 排除。

## Git

远程仓库：[yafo7/Terminal](https://github.com/yafo7/Terminal)，SSH 地址为 `git@github.com:yafo7/Terminal.git`。

在仓库根目录按本次修改范围选择文件。`web/` 与 `unity/` 共用根仓库。提交前留意新增素材和本机备份，保留作者的原稿路径。
