# 历史资料 · Terminal OK 二维 Web 原型

本页保留早期测试方法。当前三维游戏请从 [Web 入口](README.md) 开始。

工作坊 solo 游戏项目。当前 Web Demo《潮汐海岸》从命令行启动桌面，再连接 Okb 进入二维地图。输入或点击 `sudo apt install ok-desktop` 开始。A/D 或左右方向键移动，空格跳跃，E 交互，也可以点击人物、电脑、道具和路标。

四个愿望分别使用 tele、video、echo 和 beacon。地图里的电脑用于安装模块，路标可打开海岸图。重装后画面熄灭，点击电源键会重新加载游戏。完成后可以沿岸回访或重新开始。进度自动保存在当前浏览器及地址中。[试玩内容与编辑入口](../docs/technical/coast-demo.md)

玩法与调优由用户负责；助手负责按明确要求实施，并提供技术实现建议。协作边界见 [AGENTS.md](../AGENTS.md)。

## 目录导航

```text
web/
├─ src/          Web 程序、内容与运行资源
├─ public/       原样发布的静态文件与字体许可证
├─ scripts/      Web 开发与资源处理工具
├─ tests/        自动化测试
├─ package.json  开发命令与依赖声明
└─ README.md     Web 原型说明
```

项目级策划位于 `../docs/`，美术源文件与参考位于 `../art/`，Unity 工程位于 `../unity/`。见[仓库入口](../README.md)。

- [完整目录说明与文件归属](../docs/technical/project-structure.md)
- [参考项目与借鉴范围](../docs/references/README.md)
- [One-page 中文填写模板](../docs/design/one-page.md)
- [设计思路与演进记录：当前想法、历史原文和版本总结](../docs/design/design-evolution.md)

## 当前状态

- 当前入口为海岸 Demo。原有小猫可使用 `sudo apt install ok-platformer` 或 `run ok-platformer` 打开。
- 技术栈：Vite + TypeScript + HTML/CSS/Canvas，不使用 React 或游戏引擎。
- 命令行底层保留虚拟文件树、包依赖和容量统计。海岸剧情当前使用独立存档及三个能力模块槽，容量为本轮试玩设定。
- 浏览器和通讯没有接入外部服务；Okb 没有接入实时大模型。
- 用户提供了跨岛通话与老人学习种花的故事，本轮授权下补写了雾钟、灯塔及其关卡交互。
- [Linux 系统原型详细说明](../docs/technical/linux-system-prototype.md)
- [当前验证记录与截图](../docs/qa/xshell-terminal-2026-11-11.md)
- [早期系统原型验证](../docs/qa/linux-prototype-2026-11-11.md)

## 启动

需要 Node.js 24+，在本目录执行：

```sh
npm ci
npm run dev:legacy
```

打开终端显示的本地地址。进入后为纯终端，刷新保留已安装模块与虚拟文件。`helloworld` 返回 `hello`；`help` 查看主要命令。

## 基础操作检查

下面是功能检查命令，不是新增游戏流程：

```sh
help
ls /
df -h
apt list
sudo apt install ok-desktop ok-net ok-browser ok-comms ok-platformer
startx
```

网卡分开安装驱动、加载驱动与启用接口：

```sh
sudo modprobe ok_net
sudo ip link set eth0 up
sudo ip addr add 192.0.2.2/24 dev eth0
ip addr
```

上方五包与网卡命令用于旧系统底层检查。`startx` 现在进入海岸桌面，`run ok-platformer` 打开小猫场景。

## 工程检查

```sh
npm test
npm run build:legacy
npm run preview:legacy
```

`build` 先类型检查，再输出 `dist/`。当前未做 Steam 或 Windows 桌面打包。

