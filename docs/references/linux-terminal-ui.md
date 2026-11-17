# Terminal OK 的 Linux 终端外观参考

查阅于 2026-11-12。这里选 GNOME Terminal 和 GNOME 桌面的上游配置作为一套可核对的 Linux 桌面终端参考。发行版可以覆盖这些默认值。

## 字体、底色与光标

| 部位 | 参考配置 | Terminal OK 建议 |
| --- | --- | --- |
| 字体 | GNOME Terminal 默认读取桌面等宽字体。查阅的 GNOME 桌面配置为 Adwaita Mono 11，字号单位为点 | 拉丁字母、数字和命令标点用 Adwaita Mono Regular，Web 首轮可沿用现有 18 px，中文对白单独检查等宽回退字体 |
| 背景与正文 | 终端可以分别设定默认背景、默认前景和供程序使用的 16 色表 | 背景用作者指定的纯黑 `#000000`，一般输入和输出沿用原型的灰白 `#F1F1F1` |
| 提示符 | Shell 可以给提示符的各段指定样式 | 整个 `[agent@terminal-ok ~]$` 沿用 Xshell 参考的亮绿 `#00FF00`，玩家输入从下一个空格起恢复正文色 |
| 光标 | GNOME Terminal 默认形状是方块，闪烁默认跟随系统。桌面设定的完整周期是 1200 ms，空闲闪烁超时是 10 秒 | 绿色实心字符块，可按亮 600 ms、灭 600 ms 试做。原型已支持用户开启“减少动态效果”时保持常亮 |

字体、主题色和光标形状可以在终端配置中分别查到。字体名称、闪烁周期和超时见桌面配置的 `monospace-font-name`、`cursor-blink-time` 和 `cursor-blink-timeout`。[GNOME Terminal 配色说明](https://help.gnome.org/gnome-terminal/app-colors.html) · [终端配置文件](https://github.com/GNOME/gnome-terminal/blob/master/src/org.gnome.Terminal.gschema.xml) · [桌面配置文件](https://github.com/GNOME/gsettings-desktop-schemas/blob/master/schemas/org.gnome.desktop.interface.gschema.xml.in)

## 输入命令时的颜色

如果参考效果是字还在输入时就变色，对应的插件是 `zsh-syntax-highlighting`。它的默认主规则把已识别的命令词显示为绿色，未知命令词显示为加粗红色，引号字符串为黄色，已有路径加下划线，普通单横线和双横线选项使用正常样式。例如输入 `ls -l "docs"`，命令词、选项和带引号的字符串各自使用对应样式。这些规则适用于 Zsh 编辑中的命令。[插件主规则说明](https://github.com/zsh-users/zsh-syntax-highlighting/blob/master/docs/highlighters/main.md) · [默认样式定义](https://github.com/zsh-users/zsh-syntax-highlighting/blob/master/highlighters/main/main-highlighter.zsh)

## 输出文件名时的颜色

GNU 的 `dircolors` 提供 `LS_COLORS`，供启用彩色输出的 `ls` 按文件类型选择颜色。在安装了 GNU Coreutils 的 Linux 环境运行 `dircolors -p` 可以查看本机版本的内置规则。下表用 GNOME Terminal 色板中的亮色色值为本项目提供可试用的具体值。GNU 规则里的 `01` 表示加粗，终端可以单独设定粗体是否同时显示为亮色。[GNU dircolors 手册](https://www.gnu.org/software/coreutils/manual/html_node/dircolors-invocation.html) · [GNU 文件类型颜色表](https://github.com/coreutils/coreutils/blob/master/src/dircolors.hin) · [GNOME 色板配置](https://github.com/GNOME/gnome-terminal/blob/master/src/org.gnome.Terminal.gschema.xml)

| 显示内容 | GNU 规则 | 项目可试用的颜色 |
| --- | --- | --- |
| 无特殊属性的普通文本文件 | 默认前景 | 灰白 `#F1F1F1` |
| 目录 | `01;34` 蓝色加粗 | 蓝 `#2A7BDE` |
| 可执行文件 | `01;32` 绿色加粗 | 绿 `#33D17A` |
| 完好的符号链接 | `01;36` 青色加粗 | 青 `#33C7DE` |
| 压缩包，如 .zip、.tar.gz | `01;31` 红色加粗 | 红 `#F66151` |
| 图片，如 .png、.jpg | `01;35` 品红加粗 | 紫 `#C061CB` |

## 与 Web 原型对照

当前 CSS 为纯黑背景、灰白前景、亮绿提示符和块光标。字体优先取 Consolas，桌面字号为 18 px，光标每 1.1 秒一个周期。命令输入和一般输出各使用单一前景色。Web 与 Unity 如果选定同一款拉丁字体，可随项目提供字体资源，使 Windows 玩家也能看到相同字形。[项目终端样式](../../web/src/app/style.css) · [命令输入和输出](../../web/src/app/main.ts)
