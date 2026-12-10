# Terminal OK

工作坊 solo 游戏项目。一个 Git 仓库统一管理 Web 测试原型、Unity 正式工程、策划文档和美术资料。

玩法、规则、数值与调优由用户设计，助手按明确授权实现。协作约定见 [AGENTS.md](AGENTS.md)。Web 原型中的实验内容不自动成为 Unity 项目的正式需求。

## 目录

| 目录 | 用途 |
| --- | --- |
| [web/](web/) | Vite + TypeScript + HTML/CSS/Canvas 测试原型，用于验证效果和交互 |
| [unity/](unity/) | Unity 工程；在 Unity Hub 中添加这个目录 |
| [docs/](docs/) | 策划、技术记录、美术说明与验证记录 |
| [art/](art/) | 美术源文件、参考素材与终端视觉参数 |

- [策划与设计演进](docs/design/design-evolution.md)
- [剧本 v2](docs/design/script/README.md) · [玩法设计](docs/design/script/08-gameplay.md) · [美术与 UI 方向](docs/art/art-ui-direction-v1.md)
- [完整剧情试玩包](unity/Build/TerminalOK/TerminalOK.exe) · [Unity 实装说明](docs/technical/unity-story-full.md)
- [项目进度与当前 Windows 试玩包](docs/project-progress.md)
- [Web 原型说明](web/README.md)
- [完整目录说明](docs/technical/project-structure.md)
- [终端字体与视觉参数](art/terminal/README.md)

## Web

需要 Node.js 24+。从仓库根目录运行：

```sh
cd web
npm ci
npm run dev -- --port 4173 --strictPort
```

访问 http://127.0.0.1:4173/ 。浏览器存档按来源区分，继续使用相同的主机和端口即可保留原有试玩存档。

检查与构建也在 `web/` 中运行：

```sh
npm test
npm run build
```

构建产物位于 `web/dist/`。

## Unity

当前工程版本为 **2022.3.62f3c1**。在 Unity Hub 中使用「从磁盘添加项目」，选择仓库内的 `unity/` 文件夹。

三个可编辑示例场景位于 `Assets/TerminalOK/Examples/Scenes/`：`Example_Terminal`、`Example_Desktop`、`Example_World2D`。可通过 Unity 顶部 `Terminal OK > Examples` 菜单打开。[UI 内容与手动修改指南](docs/technical/unity-example-scenes.md)。可从终端进入桌面，在模组软件中插拔卡块，再打开海岸控制小猫。

工程从原 `Unity_Hub/Project/Terminal` 整体迁入。`Assets/`、`Packages/`、`ProjectSettings/` 和资源的 `.meta` 文件进入版本控制；`Library/`、`Temp/`、`Logs/`、`UserSettings/` 等本地生成内容由根目录 `.gitignore` 排除。

## Git

远程仓库：[yafo7/Terminal](https://github.com/yafo7/Terminal)，SSH 地址为 `git@github.com:yafo7/Terminal.git`。

在仓库根目录统一提交 Web、Unity、文档和美术的改动。`web/` 与 `unity/` 不各自建立嵌套 Git 仓库。
