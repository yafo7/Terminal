# 简洁终端与小猫场景

日期：2026-11-11。当前页面参照用户的 Xshell 截图：黑底、白色等宽文字、绿色提示符和闪烁块光标，从左上方连续输出。

```sh
helloworld
help
apt list
sudo apt install ok-platformer
```

`helloworld` 返回 `hello`。安装 `ok-platformer` 会补齐原有 GUI 依赖，成功后直接进入小猫场景；失败不会进入。

A/D 左右移动，空格跳跃；Esc 或右上角 × 返回终端。再次运行：

```sh
run ok-platformer
```

也保留直接输入 `ok-platformer` 的方式。`run` 是本原型命令，不是 Linux 通用内置命令。

## 文件职责

- `web/src/app/main.ts`：极简终端、连续输出、光标、历史、补全、场景切换。
- `web/src/app/style.css`：当前样式入口，去除仪表盘、侧栏和卡片。
- `web/src/terminal/session-command.ts`：在原包管理上连接安装与运行，提供 `run` 和 `helloworld`。
- `web/src/presentation/movement.ts`：程序绘制的小猫、走路动画、自适应画面与键盘控制。
- `web/src/presentation/physics.ts`：沿用的移动、跳跃、落地与边界计算；运动参数本轮未修改。

旧虚拟文件系统、五模块和存档数据保留；此前浏览器、通讯、文件 GUI 与 Okb 侧栏不在当前页面显示。刷新先进入终端，恢复已安装模块；每次打开小猫重新初始化位置。

命令仍在虚拟状态中执行，没有接入真实 shell 或 SSH；不复制参考图中的地址、连接记录或厂商声明。这些工程说明不显示为页面上的防御性提示。

```sh
npm run dev -- --port 4173
npm test
npm run build
```

本轮使用已有依赖，没有新增库或外部图片。
