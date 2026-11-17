# Linux 风格系统原型：实现与设定边界

**界面更新：**2026-11-11 已改为 [Xshell 风格终端与小猫场景](xshell-terminal.md)。下文保留原系统底层说明；原侧栏、应用页签与机器人演出不再属于当前页面。

日期：2026-11-11。当前范围来自用户本次明确要求：基础命令行、Okb、GUI、网卡、浏览器、通讯工具，以及 A/D 移动、空格跳跃的二维操作场景。这里记录技术实现和可配置项，不增加剧情、任务、关卡目标或玩法调优。

## 1. 当前原型是什么

Vite + TypeScript 的本地 Web 应用，终端和 GUI 共用 `VirtualSystem`。所有命令只操作浏览器内的虚拟状态；没有宿主 shell、真实 Linux 内核、真实硬盘分区或远程账号。没有把输入交给 PowerShell、系统命令执行或 `eval`。

选择 Linux 风格的依据是路径、命令职责和状态语义；APT 属于 Debian 系发行版的软件管理习惯，并非所有 Linux 发行版的通用包管理器。

当前没有接入实时大模型。Okb 是本地助手进程的交互表现，使用固定操作说明和系统状态回应，不生成故事或身份揭示。

## 2. 系统盘容量

用户澄清：256MB 只是有限容量的示意，希望找小型 Linux 的参考；各模块容量仍待配置。

技术原型暂用 **512MiB = 536,870,912 bytes**，可在 `web/src/content/system.ts` 的 `DISK.capacityBytes` 修改。`df -h` 的 `512M` 是 1024 进制显示，不是十进制 MB。

这是工程预览值，不是已确定的游戏参数，也不声称 Linux 有统一的“经典系统盘大小”。参考的 Damn Small Linux 曾以 50MB 发行镜像著称，现项目说明采用小于单张 CD 的镜像目标。**发行镜像大小、安装后占用、分区容量是三件不同的事情**，512MiB 不是从该镜像数字直接换算出的安装要求。[DSL 官方说明](https://www.damnsmalllinux.org/)

### 块设备与挂载

| 层次 | 原型中的对象 | 职责 |
| --- | --- | --- |
| 虚拟块设备 | `/dev/vda`，由 `lsblk` 显示 | 表示有限磁盘设备；没有真实分区表 |
| 根分区 | `/dev/vda1` | 挂载到 `/`；不另设游戏“系统盘文件夹” |
| 根文件系统 | 界面标记 `ext4*` | 采用简化的 ext4 风格文件块计量，不是真实 ext4 实现 |
| 内核接口 | `/proc`、`/sys` | 动态或虚拟目录，不计入根盘占用 |
| 临时状态 | `/run`、`/tmp` | 模拟 tmpfs，不计入根盘占用；尚未实现 Linux 重启时的清空行为 |

### 计量规则

- 内部统一使用字节；登记文件按 4096-byte 文件块向上取整。
- 文件内容为 UTF-8；空文件数据块为 0，目录按一块计量，短符号链接不额外计数据块。
- 根分区已用量来自同一份文件树；`df`、`du`、侧栏使用同一套计量函数。
- 未模拟真实 ext4 的 inode 表、日志、superblock、保留块、压缩或稀疏文件；不能据此估算实际 Linux 安装占用。
- 写入、安装与邮件保存先在副本中处理，再检查容量。空间不足则整体撤回，避免安装一半或数据被截断。
- 浏览器下载包的大小、JavaScript 内存、浏览器存储配额，与这块游戏内虚拟磁盘分别计算。
- tmpfs 在当前原型也受页面存储与文件数量上限约束，不表示宿主内存无限。

参考：[GNU 文件块与显示单位](https://www.gnu.org/s/coreutils/manual/html_node/Block-size.html)。

## 3. Linux 目录结构

| 路径 | 使用方式 |
| --- | --- |
| `/` | 整个文件系统的根 |
| `/usr/bin` | 已安装应用的虚拟程序入口登记文件 |
| `/usr/lib/modules/6.6.0-ok` | 驱动包登记文件；版本名是虚拟系统标识 |
| `/usr/share/applications` | 应用登记；存在 `.desktop` 文件 |
| `/usr/share/doc` | 系统操作说明 |
| `/etc` | 系统与应用配置；如 `os-release`、`fstab`、软件源 |
| `/var/lib/dpkg/status` | 从当前软件包状态生成的登记信息 |
| `/var/cache/apt/archives` | 预留 APT 缓存目录；当前安装不保留 `.deb` 缓存 |
| `/home/agent` | 当前用户文件；GUI 和终端共享此目录 |
| `/home/agent/.local/share/ok-comms/mailbox.json` | 通讯工具的本地邮箱；是消息的唯一数据源 |
| `/media/repository` | 随应用提供的本地软件源，不是互联网服务 |
| `/proc/modules` | 读取时根据已加载驱动生成 |
| `/sys/class/net` | 模拟网络接口的系统目录 |
| `/bin`、`/lib` | 指向 `/usr/bin`、`/usr/lib` 的内置别名／符号链接 |

当前一般文件写入只开放个人目录与 `/tmp`；系统目录由包管理器维护。没有实现完整 Linux 用户权限与访问控制。

参考：[systemd 文件系统层次说明](https://www.freedesktop.org/software/systemd/man/254/file-hierarchy.html)。

## 4. 五个模块在 Linux 中分别是什么

它们以原型自定义软件包登记，不冒充真实 Debian 包。程序入口是虚拟登记文件，实际功能由 Web 运行时实现。

| 用户要求 | 软件包 | Linux 层次 | 安装后的使用方式 |
| --- | --- | --- | --- |
| GUI | `ok-desktop` | 用户空间图形会话 | `startx`；也可以由 `systemctl` 启停 |
| 网卡 | `ok-net` | 虚拟网卡驱动包 | 先安装文件，再 `sudo modprobe ok_net`，随后配置 `eth0` |
| 浏览器 | `ok-browser` | GUI 应用，依赖 `ok-desktop` | `ok-browser` 或应用页签 |
| 通讯 | `ok-comms` | GUI 应用，依赖 `ok-desktop` | `ok-comms` 或应用页签 |
| 二维操作场景 | `ok-platformer` | GUI 应用，依赖 `ok-desktop` | `ok-platformer` 或应用页签 |

### 各包容量为何暂时很小

`web/src/content/modules/catalog.ts` 的所有 `installedSizeBytes` 均为 `null`，保留用户要求的“容量待配置”。此时只计算原型已经登记的文件与目录，不虚构浏览器、驱动或小游戏的几十 MB 占用，因此当前五个包可以全部装入暂定磁盘。

这些数值不代表真实可执行文件的体积。后续填入 `installedSizeBytes` 时，它表示包文件的逻辑体积参考值，主要入口文件承载额外登记字节，磁盘还会按文件块取整并计目录；不是下载量、RAM 或严格相等的总分区增量。具体玩法容量由用户确定。

### 安装、运行、卸载

- `apt list`：查询本地目录；`apt show 包名`：依赖和说明。
- `sudo apt install 包名`：登记依赖和文件；**不自动启动 GUI、应用或网络接口**。
- 重复安装已经安装的包不重复占用空间；共享依赖只安装一次。
- `sudo apt remove 包名`：移除程序登记文件，保留包配置；`dpkg -l` 显示 `rc`。
- `sudo apt purge 包名`：同时移除系统级包配置；保留个人目录中的文件和消息。
- 移除 GUI 前，需要先移除依赖它的应用。原型拒绝留下断裂依赖；真实 APT 可以提出连带移除方案，这部分交互未实现。
- 原型移除网卡包时会一起清理其加载与接口状态，属于简化清理策略，不是所有 Linux 卸包脚本的通用行为。
- 当前软件源是随应用提供的本地目录。网卡未安装也能装软件，不使用虚构的互联网下载过程。

参考：[Debian APT 安装与移除说明](https://www.debian.org/doc/manuals/debian-handbook/sect.apt-get.html)。

## 5. 网卡、驱动与网络

`apt install` 安装文件；`modprobe` 加载驱动；`ip` 管理接口和地址。它们不是同一个状态。

```sh
sudo apt install ok-net
sudo modprobe ok_net
ip link
sudo ip link set eth0 up
sudo ip addr add 192.0.2.2/24 dev eth0
ip addr
lsmod
```

上面是工程操作检查命令，不是新增游玩流程或任务。`192.0.2.0/24` 用作文档示例，不是外部真实服务。

- 驱动未加载时只有回环接口 `lo`；加载后才出现 `eth0`。
- 驱动加载不等于接口已启用，接口启用也不等于有 IP 地址。
- `sudo modprobe -r ok_net` 卸载驱动，释放接口状态；磁盘上的驱动文件仍在。
- `lo` 不依赖以太网。浏览器本地系统页、通讯回环可在未配置 `eth0` 时使用。
- 没有实现 DHCP、DNS、网关、路由表、真实服务器或互联网传输。界面中的 `configured` 只表示驱动、接口与地址均已配置。

参考：[modprobe](https://www.man7.org/linux/man-pages/man8/modprobe.8.html)、[lsmod](https://man7.org/linux/man-pages/man8/lsmod.8.html)。

## 6. Okb、浏览器、通讯与二维场景

### Okb

- 以动态符号形象显示，包含浮动、眨眼与回应状态；尊重系统的减少动态效果设置。
- `okb help [命令]` 说明语法；`okb status` 读取当前状态。
- `systemctl status okb` 查询服务；`sudo systemctl stop/start/restart okb` 管理。
- 帮助文案仅说明操作，没有创作身份背景、剧情对话、愿望或结局。

### 浏览器

支持 `http://localhost/`、`about:system`、`about:blank`。地址栏可操作，错误地址有错误反馈。当前内容在本地解析，不使用 iframe 加载外站，也没有开放任意脚本 URL。外部网页和故事站点等待用户提供需求与内容。

### 通讯

当前账号 `agent@localhost`，使用本地回环收发，只验证界面与数据通路。发送的消息写入个人目录，终端可读；移除应用不会删除个人邮箱。网页显示文本时转义 HTML。邮箱被终端改坏时显示可读错误，不让整块文件系统无法恢复。

### 二维操作

场景为平坦地面，只检查 A/D 移动和空格跳跃，没有谜题、敌人、收集、胜负、愿望或故事目标。点击画面获得键盘焦点，返回终端后按键只进入命令行；切走焦点会清除按住的键，画面不再模拟。

速度、重力、跳跃初速度与画布大小放在 `web/src/presentation/physics.ts`，只是使动作可运行的工程默认值；没有把它们标为已确认的玩法调优。当前切换走场景再打开会重新创建动作状态，没有承诺游戏进度保存。

## 7. 输入与存档

支持历史、Tab 命令／包名／路径补全、Ctrl+L 清屏、Ctrl+C 清空当前未选中的输入，以及中文输入法组合状态。只实现 `help` 中列出的 shell 子集；不支持管道、命令组合、变量执行和命令替换。支持引号，以及 `echo` 的 `>` / `>>`。

虚拟状态与最近 100 条命令存入当前网站来源的 `localStorage`，键为 `terminal-ok.system.v1`。刷新恢复会话，不是模拟 Linux 重启。不同端口、不同主机名或浏览器有不同存储；清理网站数据会清除会话。

读档校验格式、包依赖、基础文件类型和设备状态，异常则启动新会话并提示。浏览器存储配额不足时显示“会话未保存”；没有云存档、Steam Cloud、导入导出或真实磁盘镜像。

## 8. 本地运行与验证

环境：Node.js 24+。锁文件已提供。

```sh
npm ci
npm run dev
npm test
npm run build
npm run preview
```

`npm run build` 同时执行类型检查和生产构建。正式交付文件在 `dist/`；Vite 的开发服务和 preview 不是 Steam 打包方案。当前没有发布网站或生成 Windows 可执行包。

## 9. 待用户确定

- 最终磁盘容量，以及五个模块的体积数值。
- 浏览器的页面、地址和是否需要真实网络。
- 通讯对象、协议和故事消息。
- Okb 的正式引导文案与人物表达。
- 二维场景的正式美术、内容和具体规则。

这些缺失项不由助手自行补写。
