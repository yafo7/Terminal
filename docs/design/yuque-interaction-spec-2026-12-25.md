# 语雀《Terminal Ok》完整交互定稿只读快照（2026-12-25 21:47 终版同步）

- **来源**：[`https://www.yuque.com/fyy777/bkge5e/vltxc763ea7ozo17`](https://www.yuque.com/fyy777/bkge5e/vltxc763ea7ozo17)（作者完成全部修订后的最新只读全文，未改动语雀原文）
- **用途**：供 GPT 改模型及阶段 2 交互开发直接本地查阅（`v1.40` 全项闭环）。

---

## 作者语雀「交互和谜题」最新完整原文

```text
【房间视角切换】
调查员《---》研究员：相互拨打电话
研究员---》画家：收音机，发出信号
画家---》调查员，cat阅读画架上的画，实现穿越到 那个档案室；

【命令行】
Lab:/Workbench$
Lab:/$
【道具】【run xxx】：
【加一个后缀不敏感，不加后缀也行，不然玩家太累了，例如card和card.txt】
【这里我们阅读交互的时候，没有特殊说明时，就是这个物品原力漂浮起来然后来到镜头正中间，我们在电脑中quit回车就可以退出】

room
1.可以直接使用的，输入run xxx后，回车就会发生作用；
【灯】【light】run light：每次运行可以在亮暗之间切换
【clock】run clock：运行后，计时器哔哔发出一阵电子音
【computer】run computer ：运行后，电脑从上到下刷新一遍，一边发出滋滋的声音
【keyboard】run keyboard：运行后无反应，屏幕显示：不是在你手中了吗？
【key】run key： 运行后，钥匙竖直浮起来，移动到镜头前；然后可以会打开档案柜中那个上锁的柜子cb3-2
【card】cat card.txt，卡片竖直浮起来，移动到镜头前；然后屏幕中出现他的信息
【cup】run cup，cup竖直浮起来；屏幕显示：现在时间比你更渴了。
【photo1】cat photo1，合照竖直浮起来，移动到镜头前；显示：这是和你最爱之人的合影
【photo2】cat photo2，独照竖直浮起来，移动到镜头前；显示：so cute！Just save the world for her
【file-cabinet】cd file-cabinet，视角转到档案柜；在档案柜处的电脑输入cd ..可以返回来
【cbx-y】cd cbx-y，会拉开对应的柜门，当我们再阅读然后其中的物品，或者使用的时候，这个物品就会悬浮来到画面中心，也就是说 当我们cd这个柜子中的文件夹时，这个文件夹不用浮出来，会漂浮到视野中间的也就是终端上方，只有单独的这个物品或者阅读的文本或者照片；然后终端出现其对应的信息；当拉到上锁的柜门时，屏幕会显示permission denied这种无权限的提示。
2.需要后续补充的，输入run xxx后，出现 / 此时需要后续操作
【phone】run phone：拿起听筒，只需要听筒离开这个槽，然后漂浮在离开一点的距离就可以；出现/ 需要输入电话号码，再按回车，可以拨出。

lab
同理的是【computer】【keyboard】【phone】
【photo3】cat photo3；上面那一张照片；因为是订着的，所以没有变化，屏幕显示：旅游时的照片
【photo4】cat photo4；下面那一张照片；因为是订着的，所以没有变化，屏幕显示：自拍ing
【Note】cat note；便签竖直浮起来，移动到镜头前；屏幕显示：（你写了什么就显示什么，如果是空白的，显示“用echo <内容> >note；实现记录；所以便签是可以随时写入东西的；然后长度不超过15字。
【radio】run radio；收音机出现沙沙声；再输入xxx,yyy也就是 am 和fm后，开始播放对应频道的内容。
【mic】run mic；收音机暂停播放，然后麦克风的灯开始闪烁；再选择讲述的内容，则研究员开始播音这个内容。若播音内容与 频道正确；会切换到画家视角；若不正确。屏幕显示：1频道错误时：我不知道自己在和谁对话；2内容错误：我到底在说什么呢？这太蠢了！
【Workbench】cd Workbench，打开这个，视角进入场景工作台；cd ..是退到桌子前
【Bookshelf】cd Bookshelf，打开这个，视角进入图书墙；cd ..是退到桌子前
【需要两个二级视角直接切换就需要输入直接路径，cd /workbench；想要直接回到桌子前就是 cd /】
【drafting-board】cd drafting-board；打开这个，里面有一个borad是板子，然后其他就是可以放上去的图纸。现在默认是drafting1
【board】run board，板子开始变得更亮，屏幕显示：你想要放上去查看的图纸是：drafting1；xxx；yyy这种；然后玩家输入想查看的内容，于是那个图纸被放上去。
【player】这是一个只能容纳一个物品的文件夹，并且只能放进mp3格式的文件，因为这是放唱片的地方。可以 cd player；mv  xxx.mp3 player；对应动画是，针头划开，然后唱片放入，指针再归位。
注意：当控制播放唱片时player转动，暂停时则停止
【controller】唱片播放机；run controller；屏幕显示：do u want to play it？
输入y/yes则开始播放，输入n/no则不播放；再次run controller显示：do u want to stop it；同理；
【DVD】目前先没做DVD的内容，可以mv xxx.mp4 dvd；run dvd，电脑屏幕开始播放内容；结束后则电脑屏幕恢复。
run DVD，开始播放，那个数字码 显示的是剩余的播放市场
【Cd-rack】cd架；cd cd-rack；可以打开cd架 挑选其中的cd，有mp3也有mp4
【x02-y02】书架上的格子；cd x02-y02；进入这片格子的选择区域，屏幕显示：里面的内容；可以cd继续打开或者cat 读取资料。与文件夹同理
【light】同理；注意light在对应的格子里面
【computer】同理，注意computer在对应的格子里面

studio
【同理】【computer】【keyboard】【radio】
【easel】
1.run easel；屏幕显示：你想要画下的内容是？这里可以输入自己想要画下的那天日记名字，回车确定；作画时，屏幕显示其内容的文字描述；完成后恢复，画架上出现这幅画。
2.cd easel；可以打开 看到其中的画；相当于easel是一个可以run 可以cd的一个东西；可以把画或者什么东西放上去；mv xxx easel就可以了。
3cat easel；阅读画架上的画作，当阅读时，屏幕显示画作内容，然后询问
may u want back to room？y/n
这是y/yes回车，就会回到调查员房间；n/no回车，就会退出cat。
【sketchbook】cd sketchbook；打开画册，场景中的画册会打开其封面页；
mv xxx sketchbook；可以把画作放进去，也可以拿出来。
【diary】cd diary；桌面上的日记本翻开，里面有许多日记，按天记载；格式为txt，可以直接cat 阅读，当阅读时，日记本竖直浮起来，移动到镜头前；屏幕显示：《日记内容》
```

---

## 终审备忘
- 全作电话：以现有已建模型 `M-008` 壁挂电话为准，输入 `11098`（研究员）/ `82460`（调查员）回车直接切换视角，不再选文件念出。
- 便利贴 `note`：仅 `Lab` 有（`M-067` 已有模型，≤15 字）；`Room` 与 `Studio` 无便利贴。
- 语雀微末笔误备忘（不影响阅读）：`【drafting-board】` 句内 `borad` → `board`、`DVD` 句内 `播放市场` → `播放时长`、`【谜题流程】` 步 10 末尾旧字 `然后使用录音机` → `然后 cat easel 切回调查员`。
