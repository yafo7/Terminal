# Terminal OK · 新版游戏架构与 UI / 美术设计（v0.42）

> 编制日期：2026-12-16（同日按第 24 轮 `v0.43` 作者决定更新 §6 与 §11）
> 依据：[refactor-guide.md](refactor-guide.md) 第 1–24 轮作者已确认设定（截至 `v0.43`）。
> 用途：交给实现方（Gemini）按本文搭建完整可玩框架。**本文不修改任何代码。**
> 剧情内容：全部用《星际拓荒》（Outer Wilds）剧情作**占位符**，只为让每个系统都有数据可跑；作者写好自己的故事后，**只替换数据资产，不改系统代码**。

---

## 0. 阅读须知

### 0.1 三种标记

| 标记 | 含义 | 实现方怎么处理 |
| --- | --- | --- |
| **【已定】** | 作者在第 1–23 轮明确确认的设定 | 必须照做 |
| **【占位】** | 用《星际拓荒》填的剧情、角色、数值 | 照做，但全部放在数据资产里，不得写死进代码 |
| **【待定】** | 作者尚未决定的规则 | 做成可配置的接口或开关，默认值标在文中；不要自行发挥 |

### 0.2 不可违反的工程约定（来自项目 `AGENTS.md` 与历史教训）

1. 引擎：Unity `2022.3.62f3c1`，URP 2D，Windows 平台。
2. **每个可序列化的 `MonoBehaviour` 必须单独放在与类名同名的 `.cs` 文件里**（否则场景丢 GUID、打包失败）。
3. 所有 UI、图片、布局、引用**序列化在场景/Prefab 中**，非 Play 模式下可在 Hierarchy / Inspector 直接修改；**禁止每次运行时重建界面覆盖手动编辑**。生成器只用于首次创建缺失对象。
4. 游戏**绝不**把玩家输入接到宿主 PowerShell 或执行任意命令；Meta 功能只做只读读取和经确认的写入（见 §9）。
5. 界面风格：避免不必要的次要标签与说明，避免防御性 UI 提示，让布局自己说话。**旧版“桌面无文字 / 视角无文字”约束已于第 24 轮撤销**，各处可按设计使用文字。
6. 新代码放在 `Assets/TerminalOK/Game/`；旧原型 `Assets/TerminalOK/Examples/` **保留不动**，仅作参考与组件复用来源（见 §12）。

---

## 1. 已定设定速览（实现方需要知道的全部规则）

### 1.1 背景【已定】
- 世界是 Agent `fyy` 工作之余随手创造的小游戏；工作区每 **7 秒**刷新一次，世内感受为每 **7 年**毁灭一次：**粒子式崩塌**，物品局部（如桌子和半台电脑）**卡死并消失**。
- 玩家 = 用自己的系统打开这份“空间站”的电脑主人，拥有一切权限。
- `fyy` 全程自称“偶然经过的小女孩”，不透露身份；性格参考《OneShot》的 Niko。
- 开场：纯黑 Terminal，玩家敲**三下回车**后出现 `(#`O′)喂，有人在吗？`
- 氛围：轻微日常 + 末日 + 心理恐惧；小而精致。

### 1.2 核心机制 M【已定】
1. **Terminal**：命令行可完成全部操作，与 Desktop 应用**完全等价**；装了 Desktop 只是多了可视化操作。
2. **视角切换**：联系人 = 视角；通话画面为 **2D 侧视角**，**绣湖式跨越点击**，**无自由走动**；支持道具文字 UI 与剧情对话框。
3. **时间穿越**：**接通视频 = 穿越**。条件：① 已取得该角色联系方式；② 持有“当时”的重要道具。
   - **道具 = 时间点**（有的回溯到七年前，有的进入特定场合/空间）；
   - **角色 = 该时间点的角色视角**；
   - **只有当时在场的角色才有视角**；
   - 玩家始终在自己的世界，通话只是视角。
4. **Meta 操作**：读取系统用户名；在玩家真实电脑文件夹中找到文件，拖入游戏指定文件夹即可打开/触发。

### 1.3 七天循环【已定】
- 玩家经历**第七年的最后七天**；七天一到世界毁灭，**自动回到第一天**。
- 重置时**只有 `NotE` 保留**，其余一切重新发生。
- 每一轮故事完全相同，玩家可换视角再经历，逐步拼出真相，最终摆脱毁灭结局。
- 叙事结构：**一个事件的多视角讲述**，没有章节式递进。

### 1.4 核心玩法循环 D【已定】
```mermaid
flowchart LR
    A["取得联系<br/>陌生人消息 / 场景中发现 / Meta 文件夹"] --> B["取得当时的道具"]
    B --> C["InterNet 接通视频<br/>= 穿越到该时间点"]
    C --> D["2D 侧视角<br/>跨越点击观察与交互"]
    D --> E["获得 NotE 便利贴 / 联系方式 / 道具"]
    E --> F["回到桌面或 Terminal<br/>找到对应信息 修改解密"]
    F --> G["世界被从底层改变"]
    G --> C
    E --> H["NotE 梳理推理"]
    H --> A
    I["第 7 天结束 世界崩塌"] --> J["回到第 1 天<br/>只保留 NotE"]
    J --> A
```

### 1.5 `NotE`【已定】
- 桌面模块；每经历一件事得到一张 **tag 便利贴**（带描述），在板上梳理世界、推理真相。
- 是**不受轮回毁灭的文件区**。作用随游戏逐步被发现：① 记录 → ② **携带道具穿越**（道具和联系方式可带过重置）→ ③ **救人**。

---

## 2. 总体架构

### 2.1 分层

```mermaid
flowchart TB
    subgraph Data["数据层（ScriptableObject 资产，作者内容全部在这里）"]
        D1[TimePointDef] --- D2[CharacterDef] --- D3[ViewDef]
        D4[ItemDef] --- D5[TagDef] --- D6[WorldFileDef]
        D7[ModuleDef] --- D8[DialogueDef] --- D9[ChatThreadDef]
    end
    subgraph Core["核心逻辑层（纯 C#，可单元测试）"]
        C1[LoopState 可重置] --- C2[PersistentState 不重置]
        C3[CommandBus] --- C4[ConditionEvaluator] --- C5[EffectRunner]
        C6[VirtualFileSystem] --- C7[CallResolver]
    end
    subgraph Services["服务层（MonoBehaviour 单例，挂在 GameRoot）"]
        S1[LoopManager] --- S2[ModuleManager] --- S3[InterNetService]
        S4[CallService] --- S5[NoteService] --- S6[MetaBridge]
        S7[SaveService] --- S8[DialogueRunner] --- S9[CollapseDirector]
    end
    subgraph Presentation["表现层（场景中序列化的 UI 与视角场景）"]
        P1[TerminalView] --- P2[DesktopShell]
        P3[InterNetApp] --- P4[NotEApp] --- P5[FilesApp]
        P6[CallWindow + ViewHost]
    end
    Data --> Core
    Core --> Services
    Services --> Presentation
    P1 -- 文本命令 --> C3
    P2 -- 点击/拖拽 --> C3
```

**关键原则：Terminal 与 Desktop 等价，靠“统一命令总线”实现。** Terminal 把文本解析成命令，Desktop 的按钮/拖拽直接构造同一个命令对象，两者都交给 `CommandBus` 执行，结果再广播回所有界面。任何功能都只写一次。

### 2.2 场景组织

| 场景 | 内容 | 加载方式 |
| --- | --- | --- |
| `Game_Main` | `GameRoot`（全部服务）、Terminal 全屏层、Desktop 画布、CallWindow | 启动场景，常驻 |
| `View_<时间点>_<角色>` | 一个视角的全部画面节点、热点、物件 | 通话时 **Additive** 加载到独立 Layer，渲染到 RenderTexture，显示在 CallWindow 里；挂断时卸载 |
| `Collapse_Overlay`（可选） | 第 7 天崩塌全屏演出 | Additive |

视角场景渲染方式沿用 v0.19 已验证的 `WorldHost` 方案（独立 Layer + RenderTexture），见 §12。

### 2.3 目录结构

```text
Assets/TerminalOK/Game/
├─ Runtime/
│  ├─ Core/            # 纯 C#：状态、命令、条件、效果、文件系统（无 MonoBehaviour）
│  ├─ Services/        # GameRoot 与各服务（每个 MonoBehaviour 一个文件）
│  ├─ Terminal/        # 终端渲染、输入、解析器、命令实现
│  ├─ Desktop/         # 桌面外壳、窗口、图标、任务栏
│  ├─ Apps/            # InterNet / NotE / Files / TextEditor
│  ├─ Views/           # 视角运行时：节点、热点、物件、对话框、道具文字面板
│  ├─ Meta/            # 用户名、外部文件夹、收件箱轮询
│  └─ FX/              # 崩塌、通话转场、CRT 等表现
├─ Data/
│  ├─ Definitions/     # ScriptableObject 类定义
│  └─ Placeholder_OuterWilds/   # 全部占位内容资产（作者故事写好后整包替换）
├─ Art/  Audio/  Fonts/  Shaders/
├─ Scenes/            # Game_Main、View_*
└─ Editor/            # 内容校验器、剧本导入器、缺失对象生成器
```

程序集建议：`TerminalOK.Game.Core`（无 UnityEngine.UI 依赖）、`TerminalOK.Game.Runtime`、`TerminalOK.Game.Editor`。

---

## 3. 数据模型（作者内容的全部载体）

> 作者以后写故事，就是**新建/修改下面这些资产**。实现方需为每种资产做好 Inspector 可读性。

### 3.1 资产一览

| 资产 | 关键字段 | 说明 |
| --- | --- | --- |
| `TimePointDef` | `id`、`era`（Now / SevenYearsAgo / Special）、`day`（1–7，仅 Now）、`placeLabel`、`keyItem`（ItemDef） | **一个道具对应一个时间点**【已定】 |
| `CharacterDef` | `id`、`displayName`、`portrait`、`textArtFace`（终端字符头像）、`chatThread` | 联系人与视角的主人 |
| `ViewDef` | `timePoint`、`character`、`sceneName`、`entryNode`、`timeCostHours`【待定】 | **时间点 × 在场角色 = 一个视角**；不存在的组合即“不在场” |
| `ItemDef` | `id`、`displayName`、`icon`、`inspectText`、`linkedTimePoint`、`carryable` | 道具；`linkedTimePoint` 非空即可用于接通 |
| `TagDef` | `id`、`text`、`sourceView`、`group`、`relatedTags[]`、`isContact`、`contactOf` | NotE 便利贴；联系方式也是一种 tag |
| `WorldFileDef` | `path`、`initialContent`、`kind`（ReadOnly / Editable / Lock）、`validator`、`onValid` 效果列表 | “从底层修改世界”的文件 |
| `ModuleDef` | `id`、`sizeKB`【待定】、`dependsOn[]`、`appPrefab`、`terminalCommands[]` | Desktop / InterNet / NotE 等模块 |
| `DialogueDef` | 节点列表：台词、说话人、选项、条件、效果 | 视角内对话 |
| `ChatThreadDef` | 消息列表（发送方、文本、触发条件、效果） | InterNet 文字聊天 |
| `LoopConfig` | `daysPerLoop = 7`、`startDay = 1`、`dayAdvancePolicy`【待定】 | 全局循环配置 |

### 3.2 条件与效果（让作者不写代码就能编排内容）

所有热点、对话选项、聊天消息、文件校验都使用同一套 **Condition / Effect**。这是整个内容系统的骨架，**必须先实现**。

```csharp
// Runtime/Core/Conditions/Condition.cs  （纯 C#，[Serializable] + SerializeReference 多态）
[Serializable] public abstract class Condition {
    public abstract bool Evaluate(GameContext ctx);
}
[Serializable] public sealed class HasTag        : Condition { public TagDef tag;        public override bool Evaluate(GameContext c) => c.Persistent.Note.HasTag(tag.id); }
[Serializable] public sealed class HasItem       : Condition { public ItemDef item;      public override bool Evaluate(GameContext c) => c.Loop.Inventory.Has(item.id) || c.Persistent.Note.IsCarried(item.id); }
[Serializable] public sealed class KnowsContact  : Condition { public CharacterDef who;  public override bool Evaluate(GameContext c) => c.Persistent.Note.KnowsContact(who.id); }
[Serializable] public sealed class WorldFlag     : Condition { public string key; public bool value = true; public override bool Evaluate(GameContext c) => c.Loop.Flags.Get(key) == value; }
[Serializable] public sealed class DayAtLeast    : Condition { public int day;           public override bool Evaluate(GameContext c) => c.Loop.Day >= day; }
[Serializable] public sealed class ModuleInstalled : Condition { public ModuleDef module; public override bool Evaluate(GameContext c) => c.Loop.Modules.IsInstalled(module.id); }
[Serializable] public sealed class NoteCapability  : Condition { public NoteCap cap;     public override bool Evaluate(GameContext c) => c.Persistent.Note.Has(cap); }
[Serializable] public sealed class All : Condition { [SerializeReference] public List<Condition> items; public override bool Evaluate(GameContext c) => items.All(i => i.Evaluate(c)); }
[Serializable] public sealed class Any : Condition { [SerializeReference] public List<Condition> items; public override bool Evaluate(GameContext c) => items.Any(i => i.Evaluate(c)); }
[Serializable] public sealed class Not : Condition { [SerializeReference] public Condition inner;      public override bool Evaluate(GameContext c) => !inner.Evaluate(c); }
```

```csharp
// Runtime/Core/Effects/Effect.cs
[Serializable] public abstract class Effect { public abstract void Apply(GameContext ctx); }
// 内置效果：GiveTag / GiveItem / GiveContact / SetFlag / AdvanceTime / StartDialogue /
//          SendChatMessage / UnlockNoteCapability / WriteWorldFile / SetCharacterFate /
//          PlayCollapseLocal(对象局部卡死消失) / OpenApp / FyySay(终端里 fyy 说话)
```

> 编辑器：为 `[SerializeReference]` 列表写一个“+ 添加条件/效果”的下拉 Inspector（或使用 Unity 2022 自带的 `SerializeReference` 多态下拉方案），保证非程序人员可编辑。

### 3.3 状态：可重置 vs 不重置

```csharp
// Runtime/Core/State/LoopState.cs —— 每轮重置
public sealed class LoopState {
    public int LoopIndex;              // 第几轮（仅统计用，不影响剧情一致性）
    public int Day = 1; public int Hour = 8;
    public FlagSet Flags = new();      // 世界状态（门开没开、灯亮没亮……）
    public Inventory Inventory = new();// 本轮拿到的道具
    public ModuleSet Modules = new();  // 本轮装了哪些模块【待定：模块是否也每轮重装，默认重置】
    public VfsOverlay FileEdits = new();// 本轮对世界文件的修改
    public ChatProgress Chats = new(); // 本轮聊天进度
}

// Runtime/Core/State/PersistentState.cs —— 只有 NotE 跨轮保留【已定】
public sealed class PersistentState {
    public NoteState Note = new();     // 便利贴、联系方式、携带物、已解锁能力、板面布局
    public MetaFlags Meta = new();     // 是否已看过三下回车开场等“玩家本人”的记忆
}
```

> 【已定】重置时只保留 `NotE`。`MetaFlags` 只记录界面层面的“玩家已经看过开场”，不承载剧情进度；如作者希望连开场也每轮重演，把 `MetaFlags.skipOpening` 设为 false 即可。

---

## 4. 各系统设计

### 4.1 LoopManager（七天循环）

```mermaid
stateDiagram-v2
    [*] --> Boot
    Boot --> Opening: 首次游玩
    Boot --> Day: 非首次（跳过三下回车）
    Opening --> Day: 三下回车 + fyy 出场
    Day --> Day: 推进时间（通话/事件）
    Day --> Collapse: 第 7 天结束
    Collapse --> Reset: 崩塌演出
    Reset --> Day: 回到第 1 天，LoopState 清空，NotE 保留
    Day --> Ending: 满足结局条件
    Ending --> [*]
```

- **时间推进规则【待定】**：作者定过“7 天随故事推进，不与开关窗口挂钩”，但具体推进方式未定。实现为策略接口：

```csharp
public interface IDayAdvancePolicy { void OnViewClosed(ViewDef v, GameContext c); void OnEvent(string evt, GameContext c); }
// 默认占位：StoryBeatPolicy —— 每个 ViewDef 关闭时按 ViewDef.timeCostHours 推进（占位值见 §10），
// 另允许 Effect.AdvanceTime 由剧情直接推进。
```

- **重置流程**：
  1. `CollapseDirector.PlayGlobalCollapse()`（全部视角、桌面图标、窗口粒子化消失，**NotE 窗口除外**）；
  2. `SaveService.SavePersistent()`；
  3. `LoopState = new LoopState{ LoopIndex = old+1 }`；
  4. 回到 Terminal 黑屏 → 快速开机 → Day 1。

### 4.2 CommandBus 与 Terminal（终端与桌面等价）

```csharp
public interface IGameCommand { string Verb { get; } CommandResult Execute(GameContext ctx); }
public sealed class CommandBus {
    public event Action<IGameCommand, CommandResult> Executed;   // 所有界面监听，保持同步
    public CommandResult Run(IGameCommand cmd) { var r = cmd.Execute(ctx); Executed?.Invoke(cmd, r); return r; }
}
public interface ITerminalParser { bool TryParse(string line, out IGameCommand cmd, out string error); }
```

**命令 ↔ 桌面操作对照表**（实现时两边都调用同一个命令类）：

| 命令（占位语法） | 桌面等价操作 | 命令类 |
| --- | --- | --- |
| `ls` / `cd` / `cat <file>` | Files 应用中浏览、双击打开 | `ListDir` / `ChangeDir` / `ReadFile` |
| `edit <file>`（进入行编辑） / `echo "x" > <file>` | 在 TextEditor 中修改并保存 | `WriteFile` |
| `install <module>` / `uninstall <module>` / `df` | 模块图标安装/卸载、属性面板 | `InstallModule` / `UninstallModule` / `DiskInfo` |
| `contacts` / `msg <who>` | InterNet 联系人列表 / 发消息 | `ListContacts` / `OpenChat` |
| `call <who> --with <item>` | InterNet 视频按钮（拖入道具） | `StartCall` |
| `note` / `note add` / `note link a b` | NotE 打开 / 新建 / 连线 | `OpenNote` / `PinTag` / `LinkTags` |
| `carry <item>` | 把道具拖进 NotE 携带槽 | `CarryItem` |
| `open outside` / `open inbox` | 无（Meta：打开真实资源管理器目录） | `OpenExternalFolder` |
| `date` / `uptime` | 任务栏时钟悬停 | `ShowTime` |
| `startx` / `exit` | 进入桌面 / 回到全屏终端 | `SwitchShell` |

- 终端渲染、光标、字体、颜色严格按 [art/terminal/README.md](../../art/terminal/README.md) 与 `terminal.json`。
- 提示符【待定】：旧版为 `[agent@terminal-ok ~]$`。新版玩家是电脑主人，建议用真实用户名 `[<用户名>@terminal-ok ~]$`（隐私模式下回退为 `[you@terminal-ok ~]$`）；由作者确认。
- 未知命令输出保持 Linux 原生风格（`bash: xxx: command not found`），不加解释性提示。

### 4.3 VirtualFileSystem 与“从底层修改世界”

- 树状虚拟文件系统；普通文件只是文本；**世界文件**（`WorldFileDef`）绑定世界状态。
- 写入世界文件时运行 `validator`；通过则执行 `onValid` 效果（通常是 `SetFlag`），视角场景监听 flag 改变自身画面。

```csharp
public interface IFileValidator { bool Validate(string newContent, GameContext ctx); }
// 内置：ExactMatch(忽略空白/大小写)、ContainsAll(关键词)、Regex、KeyValue("coords=…")
public sealed class WorldFileBinding {
    public WorldFileDef def;
    public CommandResult OnWrite(string content, GameContext ctx) {
        if (def.kind == FileKind.ReadOnly) return CommandResult.Fail($"{def.path}: Permission denied");
        ctx.Loop.FileEdits.Set(def.path, content);
        if (def.validator.Validate(content, ctx)) EffectRunner.Run(def.onValid, ctx);
        return CommandResult.Ok();
    }
}
```

- 文件系统根目录占位：`/home/<用户名>`、`/apps`（模块）、`/world`（世界文件，按地点分子目录）、`/note`（NotE 的镜像，只读，用于 Terminal 查看便利贴）。

### 4.4 ModuleManager（模块与极小磁盘）

- 模块：`Desktop`、`InterNet`、`NotE`（Terminal 为系统自带）。
- 总容量 32MB【已定为暂定示意值】，各模块体积与依赖【待定】，全部在 `ModuleDef` 中配置；系统只负责“装得下 / 装不下 / 依赖不满足”的判定与反馈。
- 安装后：桌面出现图标（带入场动效），Terminal 注册对应命令。

### 4.5 InterNetService 与 CallService（通话 = 穿越）

**取得联系的三种来源【已定】**：
1. 陌生人主动发消息（`ChatThreadDef` 条件满足时推送）；
2. 在视角场景中发现联系方式（热点效果 `GiveContact`）；
3. Meta：在玩家真实文件夹找到联系方式文件，拖进游戏收件箱（§9）。

联系方式一律写入 `NotE`（`TagDef.isContact = true`），因此**跨轮保留**【已定】。

**接通判定**：

```csharp
public sealed class CallResolver {
    // 返回可接通的视角；任何一项不满足都返回 null 并说明原因（供 UI 显示图形化反馈）
    public ViewDef Resolve(CharacterDef who, ItemDef item, GameContext ctx, out CallBlock reason) {
        reason = CallBlock.None;
        if (!ctx.Persistent.Note.KnowsContact(who.id))            { reason = CallBlock.NoContact; return null; }
        if (item == null || item.linkedTimePoint == null)          { reason = CallBlock.NoItem;    return null; }
        if (!(ctx.Loop.Inventory.Has(item.id) || ctx.Persistent.Note.IsCarried(item.id)))
                                                                   { reason = CallBlock.NoItem;    return null; }
        var view = ViewRegistry.Find(item.linkedTimePoint, who);   // 时间点 × 角色
        if (view == null)                                          { reason = CallBlock.NotPresent; return null; } // 当时不在场【已定】
        return view;
    }
}
```

- 【已定】文字聊天时玩家并不知道对方处于哪个时代；**接通视频后才意识到**对方是七年前的人。因此 `ChatThreadDef` 里不显示对方时代，时代只在通话画面里暴露（表现见 §6.4）。

```mermaid
sequenceDiagram
    participant P as 玩家
    participant UI as InterNetApp / Terminal
    participant Bus as CommandBus
    participant Call as CallService
    participant Host as ViewHost
    P->>UI: 选择联系人 + 拖入道具（或 call 命令）
    UI->>Bus: StartCall(who, item)
    Bus->>Call: Resolve
    alt 不可接通
        Call-->>UI: CallBlock（无联系 / 无道具 / 不在场）
    else 可接通
        Call->>Host: Additive 加载 View 场景
        Host-->>UI: 拨号 → 接通转场 → 显示画面
        P->>Host: 跨越点击 / 对话 / 拾取
        Host->>Bus: Effects（GiveTag / GiveItem / SetFlag…）
        P->>UI: 挂断
        Call->>Host: 卸载场景
        Call->>Call: 按策略推进时间
    end
```

### 4.6 视角运行时（绣湖式跨越点击）

**结构**：一个视角场景 = 若干**画面节点**（`ViewNode`，每个是一张侧视构图），节点之间靠**跳转热点**切换；节点内有**交互热点**。

| 组件（各自独立 .cs 文件） | 职责 |
| --- | --- |
| `ViewRoot` | 场景入口，持有 `ViewDef`、节点列表、当前节点 |
| `ViewNode` | 一张画面；进入/离开时淡入淡出；可有多个状态层（随 flag 切换） |
| `NavHotspot` | 点击跳到另一个节点（画面边缘、门、窗、近景物件） |
| `InteractHotspot` | 条件 + 效果；类型：观察（弹道具文字面板）/ 拾取 / 使用道具 / 对话 / 触发事件 |
| `StateLayer` | 根据 `Condition` 显示或隐藏的图层（用于“修改世界后画面变化”） |
| `ItemDropTarget` | 接收从 NotE 携带槽或背包拖入的道具（用于“携带道具穿越”和“救人”） |
| `CollapseTarget` | 可被局部“卡死并消失”的物件（见 §7） |

- 输入：只用鼠标；悬停时光标变化（见 §6.5）；**没有 WASD、没有角色移动**【已定】。
- 物件状态必须可在编辑器中预览：每个 `StateLayer` 提供 Inspector 按钮“预览此状态”。

### 4.7 NoteService（NotE）

```csharp
public enum NoteCap { Record, Carry, Rescue }   // 【已定】三步逐步解锁
public sealed class NoteState {
    public HashSet<string> Tags;          // 已获得的便利贴
    public HashSet<string> Contacts;      // 联系方式（也是 tag）
    public List<string> CarriedItems;     // 携带槽中的道具（跨轮保留）
    public HashSet<NoteCap> Caps = new(){ NoteCap.Record };
    public Dictionary<string, Vector2> Layout; // 玩家在板上摆放的位置
    public List<(string a, string b)> Links;   // 玩家连的线
}
```

- **记录**：获得 tag 时便利贴“贴”到板上（自动找空位），右上角模块图标轻跳一下。
- **携带**：解锁后板上出现携带槽；道具拖入后，下一轮重置后依然可用于接通。携带槽数量【待定】，默认 1。
- **救人**：解锁后，可把携带物拖进视角中的 `ItemDropTarget`，触发 `SetCharacterFate`。具体规则【待定】，系统只提供钩子：

```csharp
public interface IRescueRule { bool CanRescue(CharacterDef who, ItemDef item, GameContext c); void Apply(CharacterDef who, GameContext c); }
```

- **推理判定形式【待定】**：作者尚未决定（自由摆放 / 连线 / 填入句式）。占位行为照搬《星际拓荒》飞船日志：**只记录与自动显示关联箭头，不做对错判定**；保留接口 `IDeductionRule`，以后换成哪种判定都不动其他代码。

### 4.8 DialogueRunner

- 数据驱动节点：`Line(speaker, text)` / `Choice(options[])` / `Branch(condition)` / `Effect(list)` / `End`。
- 显示：视角中用底部对话框（§6.4）；Terminal 中 `fyy` 的话按终端逐字打印。
- **剧本导入器（Editor）**：作者用纯文本写稿，导入器转换成 `DialogueDef`。建议格式（简单、可读）：

```text
# view: tp_now_d1_village / hornfels
@hornfels: 你可算来了，发射密码就在这儿。
? 问问 Gabbro 在哪 -> ask_gabbro
? 不了 -> end
== ask_gabbro
@hornfels: 他在巨人深渊的小岛上躺着呢，号码在桌上那张纸上。
!give_contact gabbro
```

### 4.9 SaveService

| 文件（`Application.persistentDataPath`） | 内容 | 何时清空 |
| --- | --- | --- |
| `loop.json` | `LoopState` | 每轮重置时 |
| `note.json` | `PersistentState` | 仅玩家在设置里“抹除一切”或 Terminal `reinstall` 时 |
| `settings.json` | 隐私模式、音量、窗口模式 | 不清空 |

【已定】项目约定：游戏内重装属于玩法，命令行重装对应游戏重置；`reinstall` 清空 `loop.json` 与 `note.json`。

---

## 5. 占位内容：《星际拓荒》映射表【占位】

> 目的只是让每个系统都有可测数据。作者写好故事后整包替换 `Data/Placeholder_OuterWilds/`。

### 5.1 设定映射

| 本作结构 | 《星际拓荒》占位 |
| --- | --- |
| 第七年的最后七天，第 7 天结束毁灭 | 太阳超新星爆发前的 22 分钟（这里拉长为 7 天） |
| 七年前 | Nomai 时代 |
| 现在 | Hearthian（炉心星人）时代 |
| NotE 不受轮回毁灭 | 飞船日志 + Nomai 石像的记忆传送 |
| 一个事件的多视角讲述 | “为什么时间在循环”这一个谜，从多个地点和时代拼出来 |
| 摆脱毁灭结局 | 取下高级跃迁核心、输入宇宙之眼坐标 |

### 5.2 角色（联系人）

| id | 名称 | 时代 | 联系方式来源（演示三种来源） |
| --- | --- | --- | --- |
| `slate` | Slate（营火旁的造船师） | 现在 | 开局主动发消息（陌生人消息） |
| `hornfels` | Hornfels（天文台馆长） | 现在 | Slate 视角中墙上的名片（场景中发现） |
| `gabbro` | Gabbro（巨人深渊，躺在吊床上） | 现在 | Hornfels 视角中桌上的纸条（场景中发现） |
| `statue` | Nomai 石像（物件视角） | 现在 | Gabbro 视角中与石像对视后获得 |
| `chert` | Chert（余烬双星营地的天文学家） | 现在 | Hornfels 视角中的观测记录 |
| `nomai_a` / `nomai_b` | 太阳站的两名 Nomai 研究者 | 七年前 | 太阳站投影石附带的署名 |
| `solanum` | Solanum（量子卫星第六地点） | 七年前 | **Meta**：游戏写到外部文件夹的 `solanum.contact`，玩家拖进收件箱 |

### 5.3 道具 = 时间点，与在场角色（视角矩阵）

| 道具 | 时间点 | 在场角色（= 可接通的视角） |
| --- | --- | --- |
| 棉花糖 | 现在 · 第 1 天 · 木炉星村庄 | `slate`、`hornfels` |
| Gabbro 的长笛 | 现在 · 第 3 天 · 巨人深渊小岛 | `gabbro`、`statue` |
| Chert 的鼓 | 现在 · 第 7 天 · 余烬双星营地 | `chert` |
| 投影石 | 七年前 · 太阳站点火测试日 | `nomai_a`、`nomai_b` |
| 量子碎片 | 七年前 · 量子卫星第六地点 | `solanum` |
| 高级跃迁核心 | 特殊 · 灰烬双星计划核心 | （无人在场，作为结局道具） |

“同一时间点不同视角”的演示：**巨人深渊小岛**——从 Gabbro 视角只看到石像突然睁眼盯着镜头；切到**石像视角**才看到，它盯着的是“镜头后面”的玩家（对应作者举过的“婴儿背后视角”结构，只作系统演示）。

### 5.4 世界文件（从底层修改世界）

| 路径 | 类型 | 来源线索 | 修改后 |
| --- | --- | --- | --- |
| `/world/timberhearth/launch.codes` | Editable | Hornfels 视角中念出的发射密码 | Slate 视角：飞船电梯亮灯（教程闭环：看 → 改 → 再看） |
| `/world/sunstation/ignite.log` | ReadOnly | — | 读到“点火失败”，获得 tag |
| `/world/vessel/nav.coords` | Editable | 量子卫星 / 轨道探测器视角中的坐标图形 | 设置 `eye_coords_set` |
| `/world/atp/core.lock` | Lock | 灰烬双星计划的解锁规则 | 取下核心：设置 `loop_stopped` |

### 5.5 NotE 能力解锁（占位触发）

| 能力 | 占位触发 | 演示用途 |
| --- | --- | --- |
| 记录 | 安装 NotE 即有 | 所有 tag |
| 携带 | 读到 Gabbro 关于“石像会把记忆送回去”的话 | 把“量子碎片”带过重置 |
| 救人 | 与 Solanum 对话结束 | **系统测试专用**：把携带物交给某视角角色，设置其 `fate`；具体规则以作者设计为准 |

### 5.6 占位结局
`nav.coords` 正确 **且** `core.lock` 已解除 → 播放结局演出 → 不再回到第 1 天。

### 5.7 开场（已定部分 + 占位台词）
1. 黑屏、绿色块光标闪烁，无任何提示【已定】；
2. 三下回车 → `(#`O′)喂，有人在吗？`【已定】；
3. 首次说话时显示 `fyy` 的字符画头像，随后几句不再重复（沿用作者第 7 条反馈）；
4. `fyy` 引导 `ls` / `install` 的台词【占位】。

---

## 6. UI 与美术设计概念

### 6.0 全局视觉语言

| 层 | 气质 | 依据 |
| --- | --- | --- |
| Terminal | 纯黑、等宽灰白字、亮绿提示符与块光标 | `art/terminal/` 规范 |
| Desktop | 灰绿底色、米白窗口、无描边图标；可用文字（第 24 轮撤销无文字约束） | `AGENTS.md` 界面约定 |
| 通话视角 | 无描边清透像素色块，侧视正投影 | `art/style/2d-world-style.md`（海岸 v03） |
| NotE | 桌面中唯一“像纸”的东西：手写、便利贴、纸张纹理 | 新增，见 §6.3 |
| 崩塌 | 像素粒子化、局部冻结、马赛克撕裂 | 新增，见 §7 |

**统一调色（建议，作者可改）**：Terminal 绿 `#00FF00` 作为“玩家/系统”的颜色贯穿全局（光标、可交互高亮、接通指示）；崩塌使用去饱和 + 冷白粒子；`NotE` 使用暖纸色，是全画面唯一的暖色块，让玩家在崩塌时一眼看出“只有它没碎”。

### 6.1 Terminal

```text
┌──────────────────────────────────────────────────────────────┐
│                                                              │
│  █                                                           │   ← 开场：只有光标
│                                                              │
└──────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────┐
│  ▄▀▀▄                                                        │
│  █▪▪█  (#`O′)喂，有人在吗？                                   │   ← fyy 第一次说话带字符画头像
│  ▀▄▄▀  ……能听见吗？                                           │
│                                                              │
│  [yafo777@terminal-ok ~]$ ls█                                 │
└──────────────────────────────────────────────────────────────┘
```

- 动效：逐字打印（Enter 加速）；`fyy` 的话左侧缩进 2 格以与系统输出区分（不加名字标签，头像只出现一次）。
- 崩塌期（第 6–7 天，【待定】具体从哪天开始）：随机字符掉落成像素点、偶发行错位、光标偶尔卡住半拍。
- 重置后快速开机：几行开机自检滚动后直接回到提示符（不重复三下回车，见 §3.3）。

### 6.2 Desktop

```text
┌────────────────────────────────────────────────────────────────────┐
│ ▣        ▣         ▣         ▣                         (灰绿底色)  │
│ Term     Net       NotE      Files     ← 图标下可带名称（是否加由美术决定）  │
│                                                                    │
│        ┌──────────────── 米白窗口 ────────────────┐                │
│        │                                          │                │
│        │                                          │                │
│        └──────────────────────────────────────────┘                │
│                                                                    │
├────────────────────────────────────────────────────────────────────┤
│ ▣ ▣ ▣                                                  D1  08:00   │ ← 任务栏：唯一常驻时间显示
└────────────────────────────────────────────────────────────────────┘
```

- **时间显示**：只放在任务栏右侧时钟（第几天 + 时刻），这是操作系统的自然元素，不另加 HUD。时钟格式【待定】。
- 模块安装：图标从任务栏“落下”到桌面，轻微弹跳；卸载时粒子化消失（与崩塌同一套 Shader，提前让玩家熟悉这种消失）。
- 窗口：打开时从图标位置缩放展开；拖动标题栏；聚焦窗口有极淡阴影。复用 v0.19 `DesktopWindow`。
- **Files / TextEditor**：用于“回到桌面找到对应信息修改”。【已定·第 24 轮】桌面无文字约束已撤销：Files 窗口显示文件名列表，TextEditor 显示并编辑文本（与 Terminal 同字体）。

### 6.3 NotE

```text
┌──────────────────────── NotE ─────────────────────────┐
│ ░░░ 纸张/软木纹理 ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ │
│   ┌────────┐        ┌────────┐                        │
│   │石像睁眼│───────▶│记忆会被│     ┌────────┐         │
│   │盯着镜头│        │送回去？│     │点火失败│         │
│   └────────┘        └────────┘     └────────┘         │
│        ╲                                ▲              │
│         ╲     ┌────────┐               │              │
│          ╲──▶ │ Gabbro │ ☎             │              │
│               └────────┘                              │
│                                                       │
│ ┌──────┐  ← 携带槽（解锁后出现）                       │
│ │ ◇    │                                              │
│ └──────┘                                              │
└───────────────────────────────────────────────────────┘
```

- 便利贴：手写体（需含中文字形的手写字体，【待定】选型）；联系方式便利贴带一个小电话图形。**【已定·第 24 轮】作者将在 NotE 中专门设计“区别所取得的道具和信息”的方式（含是否来自七年前）**；在作者设计前，占位实现为按来源时代切换两种便利贴颜色（现在 = 暖黄，七年前 = 淡青），颜色与区分规则全部做成配置。
- 新便利贴入场：从屏幕外“拍”在板上，轻微旋转 ±3°，带一声纸张音效。
- 连线：手绘感的线条，自动关联显示为虚线，玩家连的线为实线。
- **崩塌时**：所有窗口与图标粒子化，`NotE` 窗口完整保留、甚至纸张纹理更清晰——这是“不受轮回毁灭”的视觉宣言。
- 能力解锁的表现：携带槽像被“缝”上去一样从纸边长出来；救人能力解锁时，板面边缘出现一圈极淡的绿色（玩家颜色），不加文字说明。

### 6.4 InterNet 与通话

```text
┌──────────────────── InterNet ────────────────────────┐
│ ○ Slate      │  Slate                      [☎ ◇]   │ ← 右上：接通按钮 + 道具槽
│ ○ Hornfels   │ ─────────────────────────────────── │
│ ○ Gabbro     │      早啊，今天是发射日！            │
│              │  你也来营火边吗？                    │
│              │                                      │
│              │ ┌──────────────────────────────┐    │
│              │ │ 输入…                         │    │
└──────────────┴──────────────────────────────────────┘
```

- 风格：类 Telegram（作者 2026-12-05 已确认 InterNet 可显示文字）；气泡圆角，对方米白、玩家淡绿。
- **接通按钮的两个条件用图形表达**：电话图标旁一个空的菱形道具槽；拖入道具后槽被填满，若满足条件电话图标变绿。不满足时的三种反馈（无联系 / 无道具 / 不在场）都用图形动效：灰色抖动 / 槽空闪 / 拨号音响一下后断线（不在场）。
- **拨号与接通转场**：
  1. 拨号：脉冲环 + 低沉嘟声；
  2. 接通：雪花噪点 → 画面由模糊到清晰；
  3. **打到七年前时【已定·第 24 轮：不显示时间戳】**：通话界面不出现任何年份或日期。“接通才发现对方是七年前的人”完全由画面内容本身传达；另可保留轻微转场差异（噪点偏冷、边缘胶片抖动），作为可关闭的选项，默认关闭。道具与信息的时代区分交给 NotE（见 §6.3）。
- **通话窗口**：从 InterNet 中弹出，可最大化；画面四周是细边框（摄像头取景感），左上一个小红点表示正在通话。挂断按钮在画面底部中央，悬停才出现。

### 6.5 通话视角画面（2D 侧视 · 绣湖式点击）

```text
┌───────────────────────────── 通话画面（16:9） ──────────────────────────┐
│                                                                        │
│   ◁                     侧视场景（海岸 v03 风格）                     ▷ │ ← 边缘跳转热点
│                    ┌───┐                                               │
│                    │   │  ← 可交互物件（悬停时出现绿色像素描点）        │
│                    └───┘                                               │
│                                                                        │
│ ┌────────────────────────────────────────────────────────────────────┐ │
│ │ ▣ Hornfels：你可算来了，发射密码就在这儿。                          │ │ ← 对话框（底部）
│ └────────────────────────────────────────────────────────────────────┘ │
└────────────────────────────────────────────────────────────────────────┘
```

- 构图：严格侧视正投影、前中后景分层（`2d-world-style.md` 侧视附加提示词）。
- **画面中不出现视角主人的身体【已定·第 24 轮】**：画面即该角色所见，角色本人不出现（不再需要 `showOwnerSprite` 开关）。
- 光标：常态为小绿方块（玩家的“光标即自己”）；悬停可交互物件变为带角的选框；悬停跳转热点变为箭头；不可用时不变化（不加提示文字）。
- **道具文字面板**（观察 / 拾取时）：从画面右侧滑入的窄条米白纸片，上为道具像素图，下为 1–3 行说明文字；点击画面任意处收起。
- **七年前的画面**：同一画风，但整体色温偏冷、饱和度略低，天空颗粒更粗（建议，作者可改），让玩家一眼区分时代。
- 局部崩塌：任何物件都可挂 `CollapseTarget`，在剧情需要时“卡死”（停在当前帧、边缘出现方块撕裂）→ 粒子化消失。

### 6.6 美术资产清单（占位内容所需，按系统）

| 类别 | 资产 | 规格建议 |
| --- | --- | --- |
| Terminal | 字体（已存在）、`fyy` 字符画头像 | 等宽，6–8 行字符 |
| Desktop | 4 个模块图标、任务栏、窗口九宫格、壁纸纯色 | 无描边像素图标，32/64 px |
| InterNet | 头像（每个联系人 1 张）、气泡九宫格、电话与菱形槽图标 | 头像 64 px |
| NotE | 纸张/软木背景、便利贴 2 色九宫格、图钉、连线笔刷、携带槽 | 手写字体 1 款 |
| 视角 | 每个视角 2–4 张节点底图 + 可交互物件分层 + 状态层 | 16:9 底图；物件独立透明 PNG |
| 道具 | 每件道具 1 张像素图 | 64–128 px 透明背景 |
| FX | 崩塌 Shader、噪点转场、胶片抖动 | Shader Graph |
| 音频 | 拨号音、接通噪声、纸张音、崩塌低频、终端按键 | — |

> 生成规范：所有 2D 场景/物件提示词以 `art/style/2d-world-style.md` 为准，并附海岸 v03 参考图；分件生成需透明背景实际 alpha。

---

## 7. 崩塌表现（技术方案）

### 7.1 局部“卡死并消失”【已定的视觉现象】
1. **冻结**：物件动画停在当前帧，`SpriteRenderer` 颜色轻微去饱和；
2. **撕裂**：Shader 中按噪声图把物件切成方块网格，部分方块横向位移 1–3 像素（数字故障感）；
3. **粒子化**：按溶解阈值逐步剔除像素，被剔除位置生成向上漂的白色/冷色像素粒子（`ParticleSystem` 发射位置采样物件 Mesh）；
4. 局部范围由遮罩决定（例如只消失桌子和半台电脑）：`CollapseTarget` 支持一张**遮罩贴图**，白色区域才会崩塌。

### 7.2 Shader 参数（Shader Graph，Sprite Unlit）
| 参数 | 作用 |
| --- | --- |
| `_Collapse` (0–1) | 总进度 |
| `_Freeze` (0/1) | 冻结 |
| `_GlitchBlock` (px) | 撕裂方块大小 |
| `_MaskTex` | 局部崩塌遮罩 |
| `_NoiseTex` | 溶解噪声 |
| `_EdgeColor` | 溶解边缘颜色（冷白） |

UI 版本（桌面图标、窗口）使用同一 Shader 的 UI 变体。

### 7.3 全局崩塌（第 7 天结束）
`CollapseDirector` 按顺序驱动：视角画面 → 桌面图标 → 窗口 → 任务栏 → 只剩 `NotE` → 淡入纯黑 Terminal。总时长建议 6–10 秒（【待定】）。

---

## 8. 输入与交互规范

| 场合 | 输入 |
| --- | --- |
| Terminal | 键盘；↑/↓ 历史；Tab 补全文件名与命令；Enter 加速逐字；`Ctrl+C` 中断 |
| Desktop | 鼠标单击/双击/拖拽；右键无菜单（保持简洁）【待定】 |
| 通话视角 | 仅鼠标；左键交互；无键盘移动【已定】 |
| NotE | 拖拽便利贴、从一张拖到另一张连线、拖道具进携带槽 |
| 全局 | `Esc`：从全屏 Terminal 回桌面 / 关闭当前窗口；不做暂停菜单弹窗（设置放在 Terminal `settings` 与桌面设置应用中，【待定】） |

---

## 9. Meta 功能与安全边界

| 功能 | 实现 | 安全边界 |
| --- | --- | --- |
| 读取用户名 | `System.Environment.UserName`（只读） | `privacy` 开关：关闭后统一显示 `you` |
| 外部文件夹 | `文档\My Games\Terminal OK\outside\`（游戏写入）与 `...\inbox\`（玩家拖入） | 首次写入前在 Terminal 显示完整路径并 `[y/n]` 确认；只写这一个目录 |
| 收件箱轮询 | 每 1 秒扫描 `inbox\`，识别 `.contact` / `.item` 等约定扩展名的纯文本文件 | 只读、限制大小（≤4KB）、转义富文本与控制字符、绝不执行 |
| 打开目录 | `open outside` 调用资源管理器打开该目录 | 仅限上述目录 |

复用 v0.19 `StoryOutside.cs` 中已验证的写入确认、轮询与编码处理（UTF-8 / GBK）。

---

## 10. 占位数值（全部放进配置资产，方便作者改）

| 项 | 占位值 |
| --- | --- |
| 每轮天数 | 7【已定】 |
| 每次通话推进时间 | 由 `ViewDef.timeCostHours` 决定，占位统一 12 小时【待定】 |
| 磁盘总容量 | 32MB【暂定示意值】 |
| 模块体积 | Desktop 6MB / InterNet 2MB / NotE 2MB【待定】 |
| 携带槽数量 | 1【待定】 |
| 全局崩塌时长 | 8 秒【待定】 |

---

## 11. 需要作者决定的事项（实现方先按默认值做）

| # | 问题 | 默认实现 |
| --- | --- | --- |
| 1 | 时间如何推进（每次通话 / 特定事件 / 其他） | 每次挂断按 `timeCostHours` 推进 |
| 2 | ~~通话画面中是否出现视角主人的身体~~ | **【已定·第 24 轮】看不到** |
| 3 | ~~打到七年前时，是否用时间戳文字揭示时代~~ | **【已定·第 24 轮】不显示**；作者将在 NotE 中设计区分所得道具与信息 |
| 4 | ~~Files / TextEditor 内部是否显示文件名与文本~~ | **【已定·第 24 轮】桌面与视角无文字约束全部撤销**，正常显示 |
| 5 | NotE 推理是否判定对错、用什么形式 | 不判定，只记录与自动关联（星际拓荒式） |
| 6 | “救人”的具体规则 | 只提供钩子与测试用例 |
| 7 | 模块是否每轮重装 | 每轮重置（属于 LoopState） |
| 8 | 终端提示符是否用真实用户名 | 用真实用户名，隐私模式回退 |
| 9 | 崩塌预兆从第几天开始 | 第 6 天起逐步加强 |
| 10 | 结局条件与演出 | 占位：坐标 + 核心 |

---

## 12. 旧原型复用与弃用

| 旧组件（`Examples/Scripts`） | 处理 | 用途 |
| --- | --- | --- |
| `IslandTerminal` / `ExampleTerminal` | 参考重写 | 终端渲染、光标、逐字打印、历史命令 |
| `IslandShell` | 参考命令实现，改为 `IGameCommand` | `ls/cd/cat/df` 等 |
| `DesktopShell` / `DesktopWindow` / `WindowTitle` / `UIPop` | 直接复用或复制改名 | 桌面窗口与动效 |
| `Messenger` / `ChatLog` | 复用 UI，数据改为 `ChatThreadDef` | InterNet 聊天 |
| `WorldHost` / `CameraAnchor` | 复用 | 视角场景 Additive + RenderTexture |
| `StoryOutside` | 复用安全逻辑 | Meta 外部文件夹、用户名、隐私 |
| `DesktopFile` / `DesktopTrash` / `DrawerCabinet` | 视需要复用 | 常规桌面互动 |
| `HarnessApp` / `Workbench*` / `BenchCartridge` | 不迁移 | 第 10 轮作者暂定搁置 |
| `IslandStory*` / `DesktopStory` / `IslandWish` | 不迁移 | 旧剧情已废弃 |
| `CoastCat` / `BoyBody` / `GullBody` 等带移动的身体 | 不迁移 | 新版无自由走动 |

---

## 13. 实现里程碑（建议顺序，每步都可运行验证）

| 阶段 | 内容 | 验收标准 |
| --- | --- | --- |
| **M1 数据骨架** | ScriptableObject 定义、Condition/Effect、LoopState/PersistentState、SaveService | 编辑器内可创建全部资产；单元测试覆盖条件求值与存读档 |
| **M2 Terminal + 命令总线 + VFS** | 三下回车开场、`fyy` 字符画、`ls/cd/cat/edit/install/df` | 不进桌面也能完成“读文件—改世界文件—flag 改变” |
| **M3 Desktop + 模块** | 桌面外壳、图标入场、Files/TextEditor、任务栏时钟 | 同一操作在 Terminal 和 Desktop 两边结果一致（自动化测试对比） |
| **M4 InterNet + 通话** | 聊天、三种联系方式来源、CallResolver、拨号转场、ViewHost | 演示：无联系/无道具/不在场三种拒绝；成功接通并挂断 |
| **M5 视角运行时** | 节点跳转、交互热点、道具文字面板、对话框、StateLayer | 占位视角“木炉星村庄 × Hornfels”完整可玩 |
| **M6 NotE** | 便利贴、连线、跨轮保留、携带槽、救人钩子 | 重置后便利贴与联系方式仍在；携带道具可在新一轮接通 |
| **M7 七天循环与崩塌** | LoopManager、时间推进策略、局部/全局崩塌 Shader、重置 | 第 7 天结束自动崩塌回第 1 天，只剩 NotE |
| **M8 Meta** | 用户名、外部文件夹写入确认、收件箱轮询 | 拖入 `solanum.contact` 后联系人出现 |
| **M9 占位内容全通** | §5 全部占位内容 | 从开场一路玩到占位结局；内容校验器零报错 |

**内容校验器（Editor）必须做**：检查每个 `ItemDef.linkedTimePoint` 至少有一个 `ViewDef`；每个 `ViewDef.sceneName` 存在；每个 `GiveContact` 指向的角色有 `ChatThreadDef`；所有 `Condition` 引用不为空。作者替换故事后跑一遍即可发现遗漏。

---

## 14. 给作者：以后怎么把你的故事放进来

1. 先填“视角矩阵”：行 = 道具/时间点，列 = 角色，只在“当时在场”的格子里建 `ViewDef`；
2. 每个格子写：玩家在这里看到什么、能点什么、得到哪些便利贴/联系方式/道具；
3. 写需要“回到桌面修改”的世界文件与其线索；
4. 用剧本导入格式写对话；
5. 跑内容校验器；
6. 删除 `Placeholder_OuterWilds/`。
