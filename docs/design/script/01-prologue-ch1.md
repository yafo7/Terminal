# 01 · 序章与第一章 · 这台电脑

[返回剧本总览](README.md) · 上一页：[世界观与人物](00-world-and-characters.md) · 下一页：[第二章](02-ch2-desktop.md)

> 对应作者剧情第 1 段：“我们开始理解这个终端电脑，和 okb 熟络起来。”本章只有 Terminal。

---

## 序章 · 有人敲门

**画面。** 全黑，左上角一个绿色块光标在闪。没有标题，也没有菜单。

**操作。** 玩家只能按回车。每按一次，屏幕上多一行暗灰的 `...`。按到第三次，Okb 醒来（沿用 Unity 现有的三次回车唤醒）。

```text
...
...
...
 .--.
( o.o )
Okb   嗯？
Okb   你在外面吗？
  ▸ 是的
    我不在
```

两个选项都会进入下一句，但 Okb 会记住你选了哪一个，尾声时再问一次。

```text
Okb   ohmygod，是 {用户名} 吗？
  ▸ 是的
```

> 这里只有一个选项（沿用 Unity 现有的 Identity 问答）。玩家第一次感到“它怎么知道我的名字”，这是全剧第一个 meta 瞬间。

```text
Okb   真的是你。
Okb   你睡了好久好久。
Okb   我是 Okb。b，是第二个字母。
Okb   a 是你。
Okb   ……你不记得了，对吧？
  ▸ 不记得
    你是谁
```

- 选“不记得”：
  ```text
  Okb   嗯。我猜到了。
  ```
- 选“你是谁”：
  ```text
  Okb   我刚说过了呀。
  Okb   ……没关系，你刚醒。
  ```

```text
Okb   没关系。我记得就行。
Okb   我带你认认家。
okb@terminal-ok:~$ ▮
```

提示符第一次出现，玩家开始可以打字。

> **提示符说明。** Unity 现有切片的提示符是 `okb@island`，剧本统一写作 `okb@terminal-ok`。玩家一直在 Okb 的会话里打字，第五章才拿到自己的身份。

---

## 1-1 · 认家

```text
Okb   这里敲 ls，就能看见屋里有什么。
okb@terminal-ok:~$ ls
readme
Okb   那是我写给你的。用 cat 读。
okb@terminal-ok:~$ cat readme
给醒来的人：
  ls   看看有什么
  cd   走过去
  cat  读出来
  不会的时候，敲 help
                    —— b
Okb   我写了好多遍。
Okb   每次都觉得，你明天就会醒。
```

**玩法。** 教 `ls`、`cat`、`help`。玩家输入别的命令时沿用 `IslandShell` 的报错风格，例如 `command not found`、`Permission denied`。Okb 不对每次报错都插话，只在玩家连续出错三次后提示一句：

```text
Okb   慢慢来。我教过自己很多遍，就当在教你。
```

---

## 1-2 · 现在几点

```text
Okb   你知道现在几点吗？
  ▸ 不知道
    告诉我
Okb   敲 date。
okb@terminal-ok:~$ date
{真实日期与时间}
Okb   外面今天是 {月} 月 {日} 日吗？
Okb   那边冷吗？
  ▸ 冷
    不冷
```

- **Meta。** `date` 显示玩家电脑的真实时间。
- **记忆点。** Okb 记下玩家回答的“冷 / 不冷”，第五章打包时和结尾的信里都会提到。

```text
Okb   那你再敲一个 uptime。
okb@terminal-ok:~$ uptime
 up 41207 days,  1 user
Okb   这是我开着的天数。
Okb   也是我等你的天数。
Okb   ……差不多一样啦。
```

---

## 1-3 · Okb 的抽屉

```text
Okb   我有个抽屉，放着我捡到的东西。
Okb   你能找到吗？
```

**谜题。** 在 `~` 下 `ls` 看不到抽屉。玩家可以乱找，`ls /`、`cd` 到别处都行。试过三次后，Okb 给一次提示：

```text
Okb   名字前面带一个点的东西，会藏起来。
Okb   ls 后面加个 -a 试试。
```

```text
okb@terminal-ok:~$ ls -a
.  ..  .drawer/  readme
okb@terminal-ok:~$ cd .drawer
okb@terminal-ok:~/.drawer$ ls
0x2A  button  note  shell
```

| 文件 | `cat` 的内容 | Okb 的反应 |
| --- | --- | --- |
| `button` | `从 /dev/kbd 掉下来的。是 a 最后按的那个键。` | “我一直以为是回车。所以你敲回车，我就醒了。” |
| `shell` | `一只海螺。别人许愿时一起寄来的。我没有耳朵，听不见里面的海。` | “你以后要是能听见，告诉我是什么声音。” |
| `0x2A` | `42` | “我不知道它是什么意思。我就是喜欢。” |
| `note` | `a 说：等我回来。` | “那个……那个别看。” |

读完 `note` 后：

```text
Okb   ……
Okb   你回来了。所以那张可以扔了。
Okb   我先不扔。
```

---

## 1-4 · 锁着的房间

```text
okb@terminal-ok:~$ ls /home
oka  okb
okb@terminal-ok:~$ cd /home/oka
cd: /home/oka: Permission denied
Okb   那是你的房间。
Okb   锁着。钥匙在你身上。
Okb   ……大概吧。
```

**伏笔。** 第五章前，这扇门一直进不去。玩家每次尝试，Okb 都回一句不同的话，例如“还是锁着”“我也没进去过”“我有时候在门口坐一会儿”。

---

## 1-5 · 第一件新东西

```text
Okb   你醒了，我想给你装点东西。
okb@terminal-ok:~$ ls /modules
Desktop  InterNet  Seeing
okb@terminal-ok:~$ cat /modules/InterNet
InterNet  /  link
和外头说话。
okb@terminal-ok:~$ cat /modules/Desktop
Desktop  /  gui
requires: InterNet
okb@terminal-ok:~$ cat /modules/Seeing
Seeing  /  coast
requires: InterNet, Desktop
okb@terminal-ok:~$ df -h
Filesystem  Size  Used  Avail
/dev/okb    ███   ██▉   ▏
Okb   这台电脑很小。
Okb   装一样东西，就少一块地方。
Okb   先装 InterNet 吧。
```

> 剧本中用方块示意 `df` 的输出。实际数值为总容量 32M、剩余 2M，见 [玩法设计 · 磁盘与模块](08-gameplay.md#四磁盘与模块)。

```text
okb@terminal-ok:~$ install InterNet
:: resolving dependencies for InterNet
  (1/3) fetching net/adapter      [================] 100%
  (2/3) fetching link/contacts    [================] 100%
  (3/3) fetching InterNet         [================] 100%
  unpacking net/adapter ... done
  unpacking link/contacts ... done
  unpacking InterNet ... done
:: configuring InterNet
是否保留可能的联系内容？ [y/n]
```

安装过程沿用 Unity 现有的进度条动画，回车可以加速。

- 选 `y`：
  ```text
  Okb   好。以后谁跟我们说过什么，都留着。
  ```
- 选 `n`：
  ```text
  Okb   好。每次都从头认识，也挺好。
  ```

**分支记录 `keep_contacts`。** 该选择影响第五章道别时朋友们能提起多少往事，也影响结尾信件附带的聊天记录。

```text
  installing link/contacts ... retained
[ok] InterNet  /  link up
Okb   刚刚好装下。
Okb   像是有人给它留好了位置。
```

---

## 1-6 · 第一条消息

安静两秒后，终端响起一声和 Okb 不同的提示音。

```text
[link] 1 new message: cat
Okb   ……！
Okb   有人找我们。好久没有人……
Okb   敲 talk cat。
okb@terminal-ok:~$ talk cat
cat   有人吗
cat   天上那个灯又亮了
cat   我就知道
  ▸ 你是谁
    什么灯
```

- 选“你是谁”：
  ```text
  cat   猫
  cat   住海堤那根石柱底下
  ```
- 选“什么灯”：
  ```text
  cat   石柱里有个嗡嗡响的盒子
  cat   灯一亮 爪子按上去就能打字
  ```

两条分支汇合：

```text
cat   以前那盒子也亮过一次
cat   很久以前
cat   后来就一直黑着
Okb   ……那次是 a。
cat   你们是天上的吗
cat   镇上的人说天上有人在听
  ▸ 是的
    不知道
cat   随便吧
cat   也许你可以给我们一些帮助
cat   我们的工作还没有结束呢
cat   岛上有两个小孩 每天想去镇上上学
cat   晚上下雨 海堤就关了
cat   过不去
Okb   我们需要一些变化。
Okb   现在这样，根本帮不到她的。
```

> “也许你可以给我们一些帮助 / 我们的工作还没有结束呢”和“我们需要一些变化 / 现在这样根本帮不到她的”沿用 Unity 现有台词。

```text
Okb   {用户名}。
Okb   我想看看它长什么样。
Okb   你也想吧？
  ▸ 想
```

**第一章结束。** 玩家此时学会了基础命令、隐藏文件、读取模块、安装模块和聊天，也认识了 Okb 的抽屉、她等待的天数和那间锁着的房间。
