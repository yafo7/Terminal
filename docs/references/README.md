# 工程参考记录

查阅日期：2026-11-10。

其他参考资料：[OneShot 评价、鉴赏与系统叙事作品参考](oneshot-and-system-narrative-games.md)（2026-11-11）。

体验筛选：[Meta 的定义、表达感受与优先体验清单](meta-games-experience-guide.md)（2026-11-11）。

本次只借鉴工程职责划分。没有下载、复制或引入参考项目的代码、素材、依赖或玩法。下列目录组织是针对当前项目作出的技术安排，不宣称是参考项目的原样结构。

## DarkNet：浏览器终端与 GUI 的组织参考

- [项目仓库](https://github.com/pr0h0/DarkNet)
- [已查看的 README](https://github.com/pr0h0/DarkNet#readme)

作者将项目描述为浏览器中的终端与虚构桌面游戏。README 的 Project structure 列出了 `src/game/`、`src/term/`、`src/os/`、`src/apps/`，并区分内容、核心动作、终端适配和界面。

本项目借鉴之处：将游戏规则、终端交互和 GUI 分开存放。没有采纳其任务内容、玩法系统，也没有据此选定 xterm.js、just-bash 或相同存储方案。

## Ink / inkjs：内容与运行程序分离的参考

- [Ink 官方仓库](https://github.com/inkle/ink)
- [inkjs 仓库与使用说明](https://github.com/y-lohse/inkjs)

Ink 面向互动叙事；inkjs 的文档展示了将故事内容交给运行程序加载的方式，包括独立内容文件与运行 API。

本项目借鉴之处：为用户的叙事内容预留独立的 `src/content/`，使内容文件与界面、规则实现分别维护。没有安装 Ink/inkjs，也没有决定使用 Ink 语言或设计剧情结构。

## Vite：运行资源和直接发布文件的区分

- [官方静态资源说明](https://vite.dev/guide/assets)

官方文档区分了由源码引用并交给构建工具处理的资源，以及 `public/` 中原样复制的文件；文档通常优先建议通过引用使用资源，特殊需求再使用 `public/`。

本项目的 Web 原型使用 `web/src/assets/` 与 `web/public/`，原图和编辑工程放在 `art/`。当前 Web 已使用 Vite，Unity 工程独立位于 `unity/`。

