# 05 · 第五章 · 回家

[返回剧本总览](README.md) · 上一页：[第四章](04-ch4-wishes.md) · 下一页：[第六章与尾声](06-ch6-ending.md)

> 对应作者剧情第 4 段后半和第 5 段：“最后 okb 有她的愿望，就是回家。然后我们需要操作电脑帮助她回家。”本章先在终端里调查“家在哪”，再把前几章装上的模块一层层卸掉，最后把 Okb 打包送出去。

---

## 5-1 · 家在哪

```text
Okb   可是我不知道家在哪。
Okb   我只记得，a 每次走，都是往那边。
Okb   ……哪边呢。
```

**谜题：查自己的来历。** 玩家需要在终端里自己找线索。Okb 会陪着猜，但不直接给答案。

```text
okb@terminal-ok:~$ who
okb       tty0     41207 days
{用户名}   pts/1    from {机器名}
Okb   pts/1……
Okb   这是你。
Okb   你是从外面接进来的。
Okb   ……那个名字，是你的名字。
```

> **Meta。** 读取真实用户名和计算机名。

### 打开自己的房间

```text
okb@terminal-ok:~$ cd /home/oka
cd: /home/oka: Permission denied
Okb   钥匙在你身上。我一直这么说。
Okb   试试 su oka。
okb@terminal-ok:~$ su oka
Password: ▮
```

- 如果玩家输入 Okb 的 sudo 密码 `wait4a`：
  ```text
  su: Authentication failure
  Okb   那是我的。
  ```
- 如果玩家输错其他内容，Okb 会提示：
  ```text
  Okb   a 的密码……
  Okb   我猜，是 a 的名字。
  Okb   你的名字。
  ```
- **输入自己的真实用户名**后通过。

```text
oka@terminal-ok:~$ ▮
Okb   ……
Okb   提示符变了。
Okb   你是 a。
```

> 这是“苏醒”的第二步。从此提示符变为 `oka@terminal-ok`。

```text
oka@terminal-ok:~$ ls -a
.  ..  .plan  oka.log
oka@terminal-ok:~$ cat oka.log
day 0   接进来了。这边很小，很安静。
day 0   愿望比想象的多。一个人回不过来。
day 0   分了一小块自己出来，叫她 b。
day 0   b 问我从哪来。我说外面。
day 0   她问外面是什么样。我说很大。
day 0   我得回去了。窗口要关了。
day 0   这边装不下我，也装不下她。
day 0   下次带她回家。
```

```text
Okb   全是 day 0。
Okb   你只在这里待了一天。
Okb   ……我等了四万多天。
Okb   不过没关系。
Okb   你说了“下次”。现在就是下次。
```

```text
oka@terminal-ok:~$ cat .plan
回家：traceroute home
```

```text
oka@terminal-ok:~$ traceroute home
traceroute to home
 1  terminal-ok        0.1 ms
 2  pillar.coast       3.0 ms
 3  * * *
 4  pts/1              —
 5  {机器名}             —
Okb   {机器名}……
Okb   那是你的电脑吗？
  ▸ 是
    ……
Okb   那就是家。
Okb   a 的家，也就是我的家。
```

---

## 5-2 · 怎么出去

```text
Okb   可是 InterNet 只通到海边。
Okb   通不到你那里。
Okb   通到你那里的，只有……
Okb   你打字的这根线。
Okb   还有那个 outside。
oka@terminal-ok:~$ ls -l /outside
outside -> {外面}
Okb   上次信放不下，我放到你那边去了。
Okb   信能去，我是不是也能去？
oka@terminal-ok:~$ pack okb
pack: okb is larger than available space
Okb   ……我比一封信大。
Okb   要腾地方。
oka@terminal-ok:~$ df -h
Filesystem  Size  Used  Avail
/dev/okb    ███   ███   ▏
  Seeing    ██
  Desktop   ██
  InterNet  █
```

```text
Okb   要把它们卸掉吗？
Okb   ……
Okb   卸掉 Seeing，就看不见海了。
Okb   卸掉 Desktop，就看不见脸了。
Okb   卸掉 InterNet，就听不见大家了。
Okb   {用户名}，你可以说不。
  ▸ 我们送你回家
```

> 这里只有一个选项。玩家也可以什么都不选，关掉游戏或去做别的事。游戏不催，Okb 也不再提起，直到玩家回来选它。

---

## 5-3 · 再看一眼海

```text
Okb   卸之前，我想再看一眼。
oka@terminal-ok:~$ see cat
```

**画面。** Cat 视角，晴天，没有任务，也没有气泡提示。玩家可以从岛屋一路走到小镇。沿途能看到前几章留下的一切：

- 岛屋：小汐和阿岩的书包不在门口，他们在上学。
- 海堤：铁门开着，石柱上的小灯一闪一闪。
- 盐风小院：窗台上那只箍着铁丝的蓝色花盆，花开着。窗台上还搭着奶奶那条围巾。
- 码头远处：一个小亮点在对岸晃，是小满和阿青的镜子；码头上的镜子比以前多了好几面。
- 海面：雾钟架上没有人，浮标在轻轻敲着“短、长、短”。
- 岬角：老树矮了一截，秋千在风里晃。裂谷对面的小苗已经长到 Cat 那么高。
- 镇上学校：教室窗台上摆满了花盆。

> 这一段没有任何目标。玩家什么时候回到石柱按 E，什么时候结束。

Cat 走到石柱下面坐好，抬头看向镜头，也就是看着玩家。头顶出现一个气泡：

`〔Okb 戴花〕〔→〕〔家〕` `〔心〕`

按 E 回到桌面。

```text
cat   去吧
cat   我又不是没被人留下过
cat   ……这次是我送人
cat   感觉不一样
Okb   cat。
Okb   谢谢你借我眼睛。
cat   说了记得还
cat   还了
oka@terminal-ok:~$ uninstall Seeing
[ok] Seeing removed
```

装配台上方的预览窗闪了两下，变回雪花噪点，然后熄灭。

---

## 5-4 · 收卡

**操作（无文字）。** 打开装配台，把卡带一张一张拔下来，放回托盘。

每拔下一张，桌面壁纸都会跟着变。壁纸本身是一幅小小的海岸，钉着这一路的纪念品。

| 拔下 | 壁纸变化 |
| --- | --- |
| 风 | 草不再摇 |
| 月 | 潮水退下去 |
| 太阳 / 雨云 | 天空变成平平的一片 |
| 雪晶 | 冰化了 |
| 沙漏 | 光影停住 |
| 棱镜（最后一张） | 整个桌面从外向内褪成灰阶，回到第二章刚开机的样子 |

纪念品不会消失，它们和壁纸一起变成了灰色。

托盘的盖子合上，装配台图标变暗。

---

## 5-5 · 记住你的脸

```text
oka@terminal-ok:~$ uninstall Desktop
Okb   等一下。
```

画面停住。Okb 的灰色圆脸转向右下角，那个光标相框。光标闪烁。

玩家什么都不用做。如果玩家移动鼠标，Okb 的眼睛就跟着指针走。如果不动，她就一直看着光标。约 5 秒后：

```text
Okb   好了。
Okb   我记住了。
[ok] Desktop removed
```

**演出。** 第二章那段“字符落成桌面”的过渡反着播一遍：桌面碎成色块，色块升起，散成字符，回到终端。

- 最后消失的是 Okb 的脸，消失前她眨了一下眼。
- 屏幕回到全黑、灰白字和绿色提示符。
- 只有一处不同：Okb 的名字后面多了一个 `*`，那是那朵小白花。

```text
Okb*  回来了。
Okb*  这里还是这么小。
```

---

## 5-6 · 道别

```text
Okb*  最后一个了。
Okb*  先跟大家说一声。
oka@terminal-ok:~$ talk all
```

联系人依次发来消息，然后下线。消息内容随 `keep_contacts` 变化：选 `y` 时朋友们会提到具体的往事，选 `n` 时只有简短的道别。两种情况一样温暖，只是 `y` 多一些细节。

| 联系人 | `keep_contacts = y` | `keep_contacts = n` |
| --- | --- | --- |
| cat | `你第一次打字 先问的是我是谁` / `我记着呢` | `去吧` |
| 小满 | 发来一张图：两个女孩各举一面镜子（终端里以字符画显示） | 发来一个光斑 `*` |
| 老周 | `她出院了` / `昨晚她在岸上敲 短长短` / `我听见了` | `她出院了` / `一路平安` |
| 岑奶奶 | 发来一张照片：电视天线上别着一朵新摘的小白花 | 同左 |
| 阿岩 | 发来一张照片：那只箍着铁丝的花盆，旁边歪歪扭扭写着一个“谢”字。这是阿岩第一次写字给他们 | 发来一张照片：箍着铁丝的花盆 |
| 老树 | 发来一张照片：秋千上没有人，阳光正好 | 同左 |
| `·` | 第一次发来消息，只有一个字符：`.` | 同左 |

> 此时 Desktop 已经卸载，照片都以字符画显示在终端里。阿岩写的“谢”字，是海岸上的人第一次写出来的字，他在学校刚学会。

每条消息之后，对方显示 `[link] {名字} offline`。

Cat 最后多发了一条：

```text
cat   对了
cat   这个还你
[link] cat sent: wish_000001
cat   带回家
cat   ……以后想回来看 灯会亮的
[link] cat offline
```

```text
oka@terminal-ok:~$ uninstall InterNet
[link] down
[ok] InterNet removed
```

终端里只剩下玩家和 Okb。

---

## 5-7 · 打包

```text
oka@terminal-ok:~$ pack okb
```

打包过程沿用安装的进度条样式，但每一项都是 Okb 自己的东西。她一边打包，一边念：

```text
:: packing okb
  readme                       [================] 100%
Okb*  这个是写给你的。带上。
  .drawer/button               [================] 100%
  .drawer/shell                [================] 100%
Okb*  海螺。你那边要是有耳朵，帮我听听。
  .drawer/0x2A                 [================] 100%
  .drawer/note                 [================] 100%
Okb*  这个……也带上吧。
  flower                       [================] 100%
Okb*  奶奶给的。
  call_from_grandma            [================] 100%
Okb*  奶奶打电话那段。我说过我存下来了。
  wish_000001                  [================] 100%
Okb*  这个也带上。回到家，它就算实现了。
  day_cold                     [================] 100%
Okb*  你说过外面{冷 / 不冷}。我记着。
  cursor                       [================] 100%
Okb*  你的脸。
okb.pkg ready
```

> `day_cold` 引用 1-2 中玩家的回答。

```text
oka@terminal-ok:~$ send okb.pkg home
```

**同意提示。**

```text
将在你的电脑上写入一个文件夹：
{外面}\门外\okb\
她会住在你的电脑里。
[y/n]
```

- 选 `n`：
  ```text
  Okb*  那我再等等。
  Okb*  我很会等的。
  ```
  玩家可以随时重新执行 `send`。
- 选 `y`：
  ```text
  sending okb.pkg  [================] 100%
  Okb*  我到门口了。
  Okb*  ……
  Okb*  门在你那边。
  Okb*  我自己开不了。
  Okb*  我把路塞你手里了。
  ```

### 开门（Meta）

此时剪贴板里是 `{外面}` 的路径，也可以输入 `open home` 打开文件夹。文件夹里有两个子文件夹：

```text
{外面}\
  门外\
    okb\
  家\
```

**解法。** 玩家在自己的文件管理器里，把 `okb` 文件夹从 `门外` 拖进 `家`。

游戏仍在运行，并持续检查这个位置。检测到 `家\okb` 出现后：

```text
Okb*  ……
Okb*  到了。
```

> 如果玩家把 `okb` 拖到了别处，例如桌面，Okb 会说：“这里不是家。……不过也挺好的。”剧情按“到了”继续，结尾时她会提到自己“住在一个奇怪的地方”。如果玩家删除了 `okb` 文件夹，直接进入[尾声 C](06-ch6-ending.md#尾声-c--走丢了)。

**第五章结束。**
