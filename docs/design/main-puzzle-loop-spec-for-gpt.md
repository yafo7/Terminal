# Terminal OK · 主线解密全流程逻辑闭环开发指引（交 GPT 今晚跑通）

> 版本依据：第 131 轮 · `v1.50`（2026-12-26 22:33 授权）  
> **今晚核心目标**：**只打通完整主线逻辑闭环（从开局到 `del all` 触发 `404 not found` + 持久化通关标记 + 二次打开彩蛋占位）**；不纠结引导文案、不自行创作正式画作，所有占位参数集中配置，文本与正式图由作者最后一步统一替换。

---

## 一、核心工程约束（先看这 4 条再动代码）

1. **集中配置化（`puzzleConfig.ts`）**：把所有占位参数收口到同一个配置文件，确保作者明天换正式地址/频道/文案时**零逻辑代码改动**：
   ```ts
   export const PUZZLE_CONFIG = {
     labPhone: "11098",
     roomPhone: "82460",
     targetRadioChannel: "FM 97.5",        // 单波段，宽松匹配大小写与空格（FM97.5 / 97.5）
     targetMicPhrase: "draw ur dream",     // 同时兼容手打字符串与选择 draw_your_dream.txt
     dreamDiaryName: "2026-12-25",         // Studio 对应梦境日记（后缀不敏感）
     dreamPaintingFile: "dream.png",       // easel 生成并跨时空流转的画作文件名
     qrDecodeText: "07-03-4",              // 拓图板背光二维码解码值 -> 指向 x07-y03/4.txt
     finalDeleteAddress: "114514",         // 【临时占位符】作者最后统一替换
     finalDeleteCommand: "del all",        // 最终输入：del all <finalDeleteAddress>
     dreamNormalTexture: "/assets/puzzle/dream_normal.png",   // 可直接同名替换
     dreamQrLitTexture: "/assets/puzzle/dream_qr_lit.png",    // 可直接同名替换
   };
   ```
2. **梦境画作与二维码图片处理（不要花时间做美术！）**：
   - 作者后续会自行找图替换，**无需手绘或 AI 生图**；
   - 只需接好上述两个固定贴图路径槽位（常态画作 `dream_normal.png` + 拓图板背光显码 `dream_qr_lit.png`）；
   - 今晚先用脚本生成两张极简占位 PNG，其中 **`dream_qr_lit.png` 必须包含高对比度、真实手机可扫的二维码（编码内容严格为 `07-03-4`）**，确保挂上 3D 拓图板后手机能扫通逻辑。
3. **缺失 `.txt` 填料来源（禁止编造无意义占位符）**：
   - 任意柜子、书墙格、日记本缺少 `.txt` 文件时，**直接从本地仓库已提取好的作者语雀原文目录 `docs/world_texts/00_作者手稿原文/`**（共 9 篇作者原稿）以及 **`docs/world_texts/01_`～`09_`** 中挑选放入即可；
   - 特别注意：`docs/example/Room/fileroom/cb2-1` 已注明「这里会放很多小说手稿」，优先放 `docs/world_texts/00_作者手稿原文/` 中的小说篇目。
4. **严格以 `docs/example/` 现有路径为基准**（附两处小修补）：
   - `Room` 档案室路径为 **`fileroom/`**；`Lab` 二级路径为 **`workbench/`**、**`bookshelf/`**；
   - 修复 `docs/example/Studio/keyboar.device` 拼写笔误，代码中统一识别 **`keyboard`**；
   - 画家日记中人物拼写统一修正为 **`DavidT`**（原稿笔误 `daivdT`）；
   - 全指令严格保持 **后缀不敏感**（`card` = `card.txt`、`4` = `4.txt`、`key` = `key.obj`、`dream` = `dream.png`）。

---

## 二、三间房关键跨时空同步机制（底层数据真源）

在写流程前，先把全作仅有的 **2 条跨时空同步规则** 做进文件系统底层：

1. **双向实时互通柜（现在 `Room` ◄──► 未来 `Lab`）**：
   - 绑定路径：**`Room:/fileroom/cb2-2/` ◄──► `Lab:/bookshelf/x02-y02/cb2-2/`**（对应模型 `M-083` 单层金属柜）。
   - 规则：**两个路径共享同一份底层文件列表**。任意一侧通过 `mv` 放入物品（如 `key.obj`、`dream.png`，或后续彩蛋光盘），无需关门、无需额外确认，另一侧立刻可见并可取出。
2. **单向跨时间同步画册（过去 `Studio` ──► 现在 `Room`）**：
   - 绑定路径：**`Studio:/sketchbook/` ──► `Room:/fileroom/cb4-1/sketchbook/`**。
   - 规则：画家在 `Studio` 用 `mv` 把画作放进 `sketchbook` 后，该画作自动同步出现在 `Room:/fileroom/cb4-1/sketchbook/` 中供调查员取出。
3. **`mv` 跨目录移动支持（防卡关关键）**：
   - `mv <源文件> <目标路径>` 必须同时支持相对路径（`../cb2-2`）和房间内绝对路径（`/fileroom/cb2-2`、`/bookshelf/x02-y02/cb2-2`、`/workbench/drafting-board`、`/sketchbook`），避免玩家搬运 `key` 和 `dream.png` 时因层级折腾卡死。

---

## 三、全流程 10 步逻辑闭环状态机（今晚必跑通）

### Step 0 · 启动分流与 7 分钟倒计时
- **启动检查本地持久化通关标记**（如 `localStorage` / exe 本地文件 `terminal_ok_cleared`；同步预留开发者重置开关 `?reset=1` 或 CLI `--reset` 方便反复测试）：
  - `true`（已通关 `del all`）：直接进入**通关后彩蛋占位页**（全屏纯文本动态 ASCII 字符小猫玩耍画面，细节可周日继续丰富）；
  - `false`（未通关）：进入 `Room:/$`，**不记录第几次打开**，随机播放 2～3 版略有不同的开场电话占位文案，同时启动 **7 分钟倒计时**：
    - 最后 60 秒：每秒两次滴滴警报；
    - 最后 20 秒：顶栏 ASCII 小猫触发 P0 逐格向右走出屏幕消失（见 [`crt-topbar-cat-spec.md`](crt-topbar-cat-spec.md)）；
    - 归零：长鸣 → 全屏白屏 → **自动关闭游戏窗口/退出进程**（取消原独白室；开发网页态可展示关闭占位页并提示刷新重开）。

### Step 1 · `Room` 起步 → 拨电话切未来 `Lab`
- `Room:/$` 存在 `card.txt`（内含研究员号码 `11098`）。
- 玩家 `cat card` 读号 → `run phone`（壁挂电话听筒微离挂槽、`<< WAIT >>`）→ 输入 `11098` → 切至 **`Lab:/$`**。

### Step 2 · `Lab` 找钥匙 → 放进互通抽屉 `cb2-2`
- 玩家 `cd bookshelf`（镜头直接落至书墙现有 `computer` 所在格；同层级含 `computer`、`note67.txt` 及全部书格，支持 `mount computer` / `umount computer` 与 `x01-x04` 左侧 / `x05-x07` 右侧停靠，详见 [`lab-bookshelf-mount-spec.md`](lab-bookshelf-mount-spec.md)）。
- 进 `cd x02-y02` → `cd box` 找到 **`key.obj`**。
- 执行 **`mv key ../cb2-2`**（或 `mv key /bookshelf/x02-y02/cb2-2`）→ 触发双向互通同步，**`key.obj` 立刻出现于 `Room:/fileroom/cb2-2/`**。
- 返回 `Lab:/$` → `run phone` 拨 **`82460`** → 切回 **`Room:/$`**。

### Step 3 · `Room` 取钥匙 → 解锁 `cb3-2` → 读日记
- 初始状态下，`Room:/fileroom/cb3-2` 上锁，玩家尝试 `cd cb3-2` 返回 `permission denied` 类无权限提示。
- 玩家 `cd fileroom` → `cd cb2-2` 看到跨时空传来的 `key.obj`。
- 执行 **`run key`** → 播放钥匙竖直浮起开锁动画（`<< WAIT >>`）→ **`cb3-2` 变为已解锁态**。
- 进 `cd /fileroom/cb3-2/diary` → `cat 1225` 读到画家日记占位线索（含 `DavidT` 频道出现 `"draw ur dream"`）。

### Step 4 · 查获目标频道 `FM 97.5`
- 频道线索文本（`Room:/fileroom/cb4-2/20c_broadcast.txt`，作者亦可后续挪至 `Lab:/bookshelf`）给出目标单波段频道 **`FM 97.5`**（替换旧版 `xxx,yyy` 占位）。
- 玩家回 `Room:/$` 拨 `11098` 切至 **`Lab:/$`**。

### Step 5 · `Lab` 调频 `FM 97.5` + `run mic` 播报 → 切至过去 `Studio`
- **`run radio`（更新为单波段输入）**：收音机响沙沙声 → 等待输入频点，宽松匹配 **`FM 97.5` / `FM97.5` / `fm 97.5` / `97.5`**（其余 80 年代邵阳氛围频点见 [`radio-channels-1980s-shaoyang.md`](radio-channels-1980s-shaoyang.md)，今晚可先配 2～3 个测试频点，未配置频点播电流白噪）。
- **`run mic`**：收音机暂停、麦克风红灯闪烁 → 等待玩家输入播报内容（**同时兼容两种方式**：① 直接键入 `draw ur dream` 回车；② 输入或选择已有文件 `draw_your_dream` / `draw_your_dream.txt`，忽略大小写与首尾空格）：
  - 当前收音机频道 ≠ `FM 97.5` → 上区屏显：`我不知道自己在和谁对话`
  - 频道 = `FM 97.5` 但内容不匹配 → 上区屏显：`我到底在说什么呢？这太蠢了！`
  - 频道 = `FM 97.5` 且内容匹配 → `<< WAIT >>` 无缝切至过去 **`Studio:/$`**！

### Step 6 · `Studio` 作画 → 放入 `sketchbook` → `cat easel` 切回 `Room`
- `cd diary` 查看日记（含关键日记 `2026-12-25.txt` 及若干取自 `docs/world_texts/00_作者手稿原文/` 的填充文本）。
- **`run easel`**：屏幕询问要画下的日记名 → 玩家输入 `2026-12-25`（后缀不敏感）→ `<< WAIT >>` 作画完成，画架上出现 **`dream.png`**（贴图绑定 `dream_normal.png`）。
- **`mv dream.png sketchbook`**（在 `Studio:/$` 或 `cd easel` 内执行 `mv dream.png /sketchbook` 均可）：触发跨时间单向同步，**`dream.png` 立刻出现在 `Room:/fileroom/cb4-1/sketchbook/`**。
- **`cat easel`**：展示当前画架（即使画已移进画册、画架为空也必须允许 `cat easel` 防死锁！）并询问 **`may u want back to room？y/n`**：
  - 输入 `n` / `no` → 退出 `cat`；
  - 输入 `y` / `yes` → 全屏画作拉远动画（`<< WAIT >>`）→ 切回 **`Room:/fileroom/cb4-1`**（自动展开 `cb4-1`，显示占位提示「这是刚才的画，但是好像已经过去很多年了」）。
  - *(注意：在 `Studio/sketchbook` 内 `cat` 画作只正常阅读、`quit` 退出，绝不弹切房询问！)*

### Step 7 · `Room` 取画 → 放入 `cb2-2` 传给未来 `Lab`
- 在 `Room:/fileroom/cb4-1/sketchbook` 看到跨时间保留下来的 **`dream.png`**。
- 执行 **`mv dream.png /fileroom/cb2-2`** → 实时双向互通同步至 **`Lab:/bookshelf/x02-y02/cb2-2/dream.png`**。
- 退回 `Room:/$` → `run phone` 拨 `11098` 切至 **`Lab:/$`**。

### Step 8 · `Lab` 移画至拓图板 → 背光照出二维码（`07-03-4`）
- 玩家进入 `Lab:/bookshelf/x02-y02/cb2-2` 找到 `dream.png`。
- 执行 **`mv dream.png /workbench/drafting-board`** 将画移至拓图板目录。
- `cd /workbench/drafting-board` → 执行 **`run board`** → 拓图板背光亮起，列出可选图纸（含默认 `drafting1` 与刚放入的 `dream.png`）→ 玩家输入 `dream`（后缀不敏感）。
- 拓图板贴图切换为 **`dream_qr_lit.png`**（高对比度可扫占位二维码，扫码结果为 **`07-03-4`**），镜头确保玩家用现实手机能清楚对准扫码。

### Step 9 · `Lab` 书墙查 `x07-y03/4.txt` → 获取终局物理地址
- 玩家手机扫码得到 `07-03-4` → `cd /bookshelf`（可 `mount computer`；因为 `x07 ∈ [x05..x07]`，进入 `cd x07-y03` 时书墙 `computer` 自动停靠镜头**右侧**）。
- 在 `Lab:/bookshelf/x07-y03$` 执行 **`cat 4`**（读 `4.txt`）→ 获取终局物理地址（当前占位 **`114514`**）。

### Step 10 · 回 `Room` 执行 `del all 114514` → 真结局闭环
- 回到 `Lab:/$` → `run phone` 拨 **`82460`** 切回 **`Room:/$`**。
- 玩家输入 **`del all 114514`**（与 `PUZZLE_CONFIG.finalDeleteCommand` + `finalDeleteAddress` 比对）：
  - 地址错误 → 上区输出简短中文报错，不触发结局；
  - 地址正确 → 顶栏 ASCII 小猫 P0 离场 → `<< WAIT >>` → 全屏白屏 → 居中显示 **`404 not found`** → 写入本地通关持久化标记 `terminal_ok_cleared = true` → 自动关闭游戏窗口（网页开发态停在结束页，手动刷新即可进入通关后动态 ASCII 小猫彩蛋页验收）。

---

## 四、今晚验收自检表（全部打勾即算闭环通过）

- [ ] **全链路零死锁**：从 Step 1 到 Step 10 可在单局内一口气走通，且每一步都有清晰的容错提示（后缀不敏感、大小写宽容、空画架 `cat easel` 可切回）。
- [ ] **跨时空同步准确**：`Room/fileroom/cb2-2` ◄──► `Lab/bookshelf/x02-y02/cb2-2` 实时双向镜像；`Studio/sketchbook` ──► `Room/fileroom/cb4-1/sketchbook` 单向同步。
- [ ] **单波段电台与麦克风通畅**：`run radio` 接受 `FM 97.5`；`run mic` 同时接受手打 `draw ur dream` 与文件 `draw_your_dream.txt`，错误分支分别出对应两句台词。
- [ ] **二维码实扫通过**：拓图板切出 `dream_qr_lit.png` 占位图后，现实手机对着屏幕直接能扫出 `07-03-4`。
- [ ] **书墙 `x07-y03` 与 `mount` 联动无穿模**：`mount computer` 后进 `x07-y03`，电脑停靠右侧且不挡书格，顺利 `cat 4` 读出 `114514`。
- [ ] **终局与重开彩蛋闭环**：`del all 114514` 正确落白屏 `404 not found` + 写入持久化标记 + 重开进入动态 ASCII 小猫彩蛋占位页 + `?reset=1` 可恢复新局。
