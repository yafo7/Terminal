# Terminal OK 命令行素材

[terminal.json](terminal.json) 保存 Web 和 Unity 可共用的界面参数。[Regular](fonts/AdwaitaMono-Regular.ttf) 用于正文、提示符和命令输入。[Bold](fonts/AdwaitaMono-Bold.ttf) 用于文件列表等需要加粗的部分。字体随附 [上游许可证](fonts/LICENSE.txt)。

## 页面外观

| 部位 | 配置 |
| --- | --- |
| 画布 | 纯黑 `#000000`，内容从左上角排列。内边距上方 5 px，下方 24 px，左右各 6 px。 |
| 字体 | Adwaita Mono Regular，字重 400。桌面 Web 取 18 px，视口宽度不超过 600 px 时取 15 px，行高为字号的 1.23 倍。GNOME 桌面设置中的 11 pt 另记在 JSON 中。 |
| 提示符 | `[agent@terminal-ok ~]$` 整段亮绿 `#00FF00`。当前路径代替 `~`，家目录缩写为 `~`。提示符与输入之间空一格。 |
| 输入和输出 | 灰白 `#F1F1F1`。输出保留空白和换行，长行自动折行。选中文本时用浅灰底 `#D4D4D4` 和黑字。 |
| 光标 | 亮绿色实心块，占一个等宽字符。一步切换亮灭，每次亮 600 ms、灭 600 ms。按 GNOME 桌面参考，空闲 10 秒后常亮。 |
| 输入状态 | 失去焦点或选中一段输入时，隐藏自绘块光标。中文输入法组字时使用原生插入光标，开启减少动态效果时使用静止光标。 |

黑底和提示符绿沿用 Xshell 视觉参考。ANSI 的黑色色槽与整屏背景可以分别取值。Web 试玩使用本目录 Adwaita Mono Regular 的运行副本（web/src/assets/fonts）；当前 CSS 的闪烁周期为 1100 ms。[原型样式](../../web/src/app/style.css) · [GNOME 终端配置](https://github.com/GNOME/gnome-terminal/blob/master/src/org.gnome.Terminal.gschema.xml) · [GNOME 桌面配置](https://github.com/GNOME/gsettings-desktop-schemas/blob/master/schemas/org.gnome.desktop.interface.gschema.xml.in)

## 颜色怎么用

`terminal.json` 的 `ansi16` 保存完整的 8 个常规色和 8 个亮色。`fileListingStyles` 与 `inputHighlightReference` 中的颜色名称引用该色板，`foreground` 引用页面正文色。

| 文件列表项目 | 本项目的颜色 |
| --- | --- |
| 普通文件 | 正文灰白 `#F1F1F1` |
| 目录 | 亮蓝 `#2A7BDE` |
| 可执行文件 | 亮绿 `#33D17A` |
| 符号链接 | 亮青 `#33C7DE` |
| 压缩包 | 亮红 `#F66151` |
| 图片 | 亮品红 `#C061CB` |

文件类型规则取自 GNU dircolors，项目参考色使用 GNOME 亮色色槽。输入中的语法高亮单独收在 `inputHighlightReference`，供选择 Zsh 插件风格时使用。默认页面输入色见 `colors.input`。[GNU 文件颜色配置](https://github.com/coreutils/coreutils/blob/master/src/dircolors.hin) · [Zsh 插件原始规则](https://github.com/zsh-users/zsh-syntax-highlighting/blob/master/highlighters/main/main-highlighter.zsh) · [项目调研记录](../../docs/references/linux-terminal-ui.md)

## 字体来源

两个 TTF 和许可证均来自 GNOME 官方镜像发行标签 **51.0**，提交为 `0c79765f2bef25b38902fd8497616ac28185254c`。Web 与 Unity 均可使用同一份 TTF。中文对白需要另配含中文字形的回退字体。[GNOME 原始发行文件](https://github.com/GNOME/adwaita-fonts/tree/0c79765f2bef25b38902fd8497616ac28185254c)

| 文件 | SHA-256 |
| --- | --- |
| AdwaitaMono-Regular.ttf | `ffc549b7fc28057d624086111f1ba0b1f752d2d7ff7c5363dfa064e4dca17d47` |
| AdwaitaMono-Bold.ttf | `9963c9a54805dd29cd803aa5f816c9f7c74c7bdae015467a485ae729868d2325` |
