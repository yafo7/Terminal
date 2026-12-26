# Terminal OK · 当前游戏层级与交互

**2026-12-26 · web/desk3d 运行版**　[开场试玩](http://127.0.0.1:5207/index.html#01)　[自由预览](http://127.0.0.1:5207/index.html?preview=1#01)　[原示意与作者文本](../README.md)

这里记录当前游戏实际接受的输入、画面动作和下一步。每个目录的 **_交互.md** 都列出原始 `ls` 回显和实际入口。可以在对应条目旁直接写改法。游戏不自动读取这些批注。

## 从哪里看

| 想核对的内容 | 打开 |
|---|---|
| 新手教程、首轮来电、计时结束、重开 | [开场与时间](00_全局流程文本/01_开场与时间.md) |
| 各层如何进入、返回、取消，哪些命令能用 | [终端与控制](00_全局流程文本/02_终端与控制.md) |
| 电脑桌、相片、名片、台灯、拨号 | [Room](Room/_交互.md) |
| 二十个抽屉、相通柜、上锁柜 | [档案柜](Room/file-cabinet/_交互.md) |
| 频道、麦克风、便签、电话 | [Lab](Lab/_交互.md) |
| 黑胶、光盘、控制器、拓图板 | [工作台](Lab/Workbench/_交互.md) |
| 钥匙、档案盒、书格、物理地址 | [图书墙](Lab/Bookshelf/_交互.md) |
| 日记、画册、画架、回房 | [Studio](Studio/_交互.md) |
| 对照前后步骤，查谜题在哪一步断开 | [跨房与谜题状态](00_全局流程文本/03_跨房与谜题状态.md) |
| 核对屏幕上的实际用词和报错 | [逐条命令回显](00_全局流程文本/04_逐条命令回显.md) |
| 对照单件预览和场景内动作 | [103 件道具与 16 个机位](00_全局流程文本/05_道具与机位.md) |

## 目录速览

```text
Room:/  01 家用电脑桌
  card.txt  photo1.txt  photo2.txt  clock.device  computer.device  light.device  phone.device
  file-cabinet/  02 调查员 · 档案柜
    cb1-1 … cb4-5  共 4 列 × 5 层
      cb2-2/  可收到 key.obj
      cb3-1/  diary.txt
      cb3-2/  初始上锁 → sketchbook/  只列名
      cb4-2/  20c_broadcast.txt

Lab:/  03 无线电台
  computer.device  phone.device  radio.device  mic.device  note.txt
  board/ → Workbench/drafting-board/    cd-player.device → cd DVD
  Workbench/  04 工作台  根目录未列出
    drafting-board/  board  drafting1
    player/  player
    controller.device
    DVD/
    cd-rack/  未列出
  Bookshelf/  05 图书墙  根目录显示 bookshelf/
    x01-y01/  空
    x02-y02/  box/  folder1/  两项都只列名
    x07-y03/  1.txt  2.txt  3.txt  4.txt

Studio:/  06 画室
  computer.device  radio.device  easel.device
  diary/  2026-12-23.txt  2026-12-24.txt  2026-12-25.txt
  sketchbook/  coast_v03.png
  easel/  painting.png  可直接进入，根目录只列设备

```

## 阅读时留意

- **能列出**、**能进入**、**有正文**、**有模型动作**是四种不同的情况。`[ok]` 也可能只是通用回复。文档保留这些区别。
- **没有后续**的地方按现状写到停止处。例如传画只登记路径，终局地址没有校验。原示意里的设计没有自动算作已实现。
- 为了能在资源管理器里直接找东西，目录按终端实际路径放置。别名不复制。只列名的目录里面有说明文件。图片名后加 `.txt` 存放操作说明，`.device` 是可直接编辑的纯文本。下划线开头的说明均不参与游戏。
- [原始示意](../README.md)中的房间文件与剧情保留原样。这里没有新增对白、频道、物理地址或谜题条件。

## 核对来源

[开场](../../../web/desk3d/opening.ts) · [命令解析](../../../web/desk3d/scene-command-bus.ts) · [机位切换](../../../web/desk3d/main.ts) · [场景节点](../../../web/desk3d/stage.ts) · [动作](../../../web/desk3d/scene-props.ts) · [单件预览](../../../web/desk3d/prop-preview.ts) · [音效](../../../web/desk3d/scene-sound.ts)

快照按当前代码、模型节点和命令回显整理。后续改动不会自动同步，批注可直接保留。
