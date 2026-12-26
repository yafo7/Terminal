# Terminal OK · Terminal Seven

当前游戏采用 **Vite、TypeScript、Three.js**。三间房使用同一套终端、房间文件和场景交互。项目保留原仓库名 Terminal OK，Web 入口沿用现有标题 Terminal Seven。

## 本机验收

[模型库](http://127.0.0.1:5208/library.html#models) · [场景库](http://127.0.0.1:5208/library.html#scenes) · [游戏入口](http://127.0.0.1:5208/)

开发与验收分开。首次安装使用 Node.js 24，在 `web/` 执行 `npm ci`。已有依赖时可直接运行以下命令。

```powershell
cd web
npm run verify
npm run acceptance:publish
```

发布成功后刷新上方稳定地址。已打开的旧版本可以继续测试。重启电脑后用 `npm run acceptance:serve` 恢复已发布的版本。

## 工程导航

| 位置 | 用途 |
| --- | --- |
| [web/](web/README.md) | 运行、检查、构建、验收和历史原型命令 |
| [web/desk3d/](web/desk3d/README.md) | 三维游戏、场景预览、独立模型交互 |
| [docs/example/](docs/example/) | Room、Lab、Studio 的作者源文件与目录规则 |
| [主线实测](docs/design/main-puzzle-loop-check-2026-12-26.md) | 谜题联动、透光读码、通关与复测记录，含剧透 |
| [工程交接](docs/technical/web-release.md) | 模块职责、资源缺口、验证范围、Windows 打包建议 |
| [art/assets_by_scene/](art/assets_by_scene/) | Blender 源文件及按场景整理的美术素材 |
| [examples/](examples/) | 参考图和作者提供的素材 |
| [worka/](worka/) | 早期演示文稿与旧 Windows 交付物，不用于本次 Web 发布 |
| [AGENTS.md](AGENTS.md) | 协作边界和本机发布约定 |

## 历史资料

[设计演进](docs/design/design-evolution.md) · [早期 Web](web/README.legacy.md) · [Unity 进度](docs/project-progress.md) · [旧工程布局](docs/technical/project-structure.md)

### Unity 存档

Unity 后续仅供查阅。归档工程版本为 **2022.3.62f3c1**。在 Unity Hub 中使用「从磁盘添加项目」，选择仓库内的 `unity/` 文件夹。

三个可编辑示例场景位于 `Assets/TerminalOK/Examples/Scenes/`：`Example_Terminal`、`Example_Desktop`、`Example_World2D`。可通过 Unity 顶部 `Terminal OK > Examples` 菜单打开。[UI 内容与手动修改指南](docs/technical/unity-example-scenes.md)。可从终端进入桌面，在模组软件中插拔卡块，再打开海岸控制小猫。

工程从原 `Unity_Hub/Project/Terminal` 整体迁入。`Assets/`、`Packages/`、`ProjectSettings/` 和资源的 `.meta` 文件进入版本控制；`Library/`、`Temp/`、`Logs/`、`UserSettings/` 等本地生成内容由根目录 `.gitignore` 排除。

## Git

远程仓库：[yafo7/Terminal](https://github.com/yafo7/Terminal)，SSH 地址为 `git@github.com:yafo7/Terminal.git`。

在仓库根目录统一提交 Web、Unity、文档和美术的改动。`web/` 与 `unity/` 不各自建立嵌套 Git 仓库。
