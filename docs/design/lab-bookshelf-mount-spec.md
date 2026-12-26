# Terminal OK · `Lab` 书墙（`Bookshelf`）`computer` 电脑 `mount` 交互规范

> 适用范围：`Lab` 场景 15（书墙 `Bookshelf`）及书格特写视角切换  
> 版本依据：第 129 轮 · `v1.48`（2026-12-26 定案并确认对象名为现有 `computer`，**不改动 3D 模型**），严格保持「零 2D 终端 UI 浮层」的纯 3D 实景方案

---

## 一、核心原则（严格限定范围）

1. **绝不增加 2D 终端 UI 浮层**：书墙及书格内的所有终端交互，继续由 3D 实体 `computer` 的 CRT 屏幕承担。
2. **直接使用现有 `computer` 模型，无需改模**：对象名固定为 **`computer`**（就是书墙格子里现有的那台电脑，不要新建或替换手提电视模型）。
3. **`mount` 专属书墙 `computer`**：取消“手持 `key`”构想，**全作只有 `Lab` 书墙里的这台 `computer` 支持 `mount` 拿起**；`key` 仍按原有 `mv` / `run key` 流程执行。

---

## 二、进入 `Lab:/Bookshelf` 的镜头与同层级目录结构

当玩家在 `Lab` 输入 `cd Bookshelf`（或 `cd /Bookshelf`）进入书墙时：

1. **初始镜头直接落到「`computer` 所在的书格」特写**：确保玩家进来第一眼就能清晰阅读电脑 CRT 屏幕上的三段式文字。
2. **该层级的直接目录结构**（`Lab:/Bookshelf$` 中区文件索引，配合 [`crt-index-pagination-spec.md`](crt-index-pagination-spec.md) 分页显示）：
   - **`computer`**（书墙格内现有电脑）
   - **`note67`**（同层级的只读提示便笺，注意与 `Lab` 主桌 `M-067` 可写入便利贴 `note` 区分命名，不冲突）
   - 书墙的所有书格目录（`x01-y01`～`x07-yXX`）

### `note67` 教学提示内容
玩家在中区看到 `note67`，自然执行 `cat note67` 阅读，内容核心为：
> 使用 `mount` 将电脑拿起，便于翻阅资料。

---

## 三、`mount` 前后的交互状态与双侧停靠规则

### 1. 未执行 `mount`（未拿起 `computer`）
- 若玩家尚未 `mount` 就直接 `cd` 打开其他书格（如 `cd x02-y02`）：
  - 视角飘至对应书格查看；因为电脑仍留在原格未随身携带，需要切回电脑格输入指令，操作较为繁琐。
  - 此不便感本身即为有机引导，促使玩家阅读 `note67` 并学会使用 `mount`。

### 2. 执行 `mount`（拿起 `computer`）
- **触发指令**：`mount computer`（在 `Lab:/Bookshelf` 层级下建议同时兼容直接单敲 `mount`；放下支持 `umount computer` / `unmount computer` / `umount`）。
- **拿起反馈**：底栏切为 `<< WAIT >>`，播放 3D 现有 `computer` 被拎起进入镜头前景挂载位的动画；完成后恢复输入提示符。
- **打开任意书格时的镜头与 `computer` 停靠规则（核心）**：
  - 玩家 `cd` 打开某个书格时，**相机平滑飘移并放大聚焦至目标书格**，同时手里的 3D `computer` 随镜头跟进，确保 CRT 屏幕正面清晰可读、不遮挡目标书格交互物：
    - **目标书格列号为 `x01`～`x04`**：`computer` 停靠在镜头前景 **左侧**；
    - **目标书格列号为 `x05`～`x07`**：`computer` 停靠在镜头前景 **右侧**。
  - *(工程构图提示：相机聚焦目标书格时，微调焦点水平偏移，使目标书格居中偏右 [对应 `x01`–`x04` 左持电脑] 或居中偏左 [对应 `x05`–`x07` 右持电脑]，确保 3D 书格内容与手持 `computer` 屏幕两者均完整清晰、零重叠、不被近裁面裁切。)*

### 3. 离开 `Lab:/Bookshelf` 时的自动归位
- 当玩家执行 `cd ..`、`cd /` 或 `cd /Workbench` 离开书墙区域时，若 `computer` 处于 `mounted` 手持状态，**自动放回原书格并解除挂载**，避免带入主桌或工作台造成穿模。

---

## 四、目录与交互流示意

```text
1. Lab:/$ cd Bookshelf
   └─ 镜头切至书墙内 computer 所在格子特写（屏幕清晰可读）
   └─ 中区索引列出：computer、note67、x01-y01 ... x07-yXX（自动分页）

2. Lab:/Bookshelf$ cat note67
   └─ 浮空/显示提示：「使用 mount 将电脑拿起，便于翻阅资料。」

3. Lab:/Bookshelf$ mount computer   （兼容直接敲 mount）
   └─ 底栏 << WAIT >>，现有 computer 拎起进入手持挂载态

4. Lab:/Bookshelf$ cd x02-y02
   └─ x02 ∈ [x01..x04] → 镜头平滑飘向 x02-y02 并放大特写，computer 停靠镜头【左侧】
   └─ 玩家可直接在手持 computer 上继续 ls / cat / mv / cd 翻阅该格抽屉、蓝盒、钥匙与资料

5. Lab:/Bookshelf/x02-y02$ cd /Bookshelf/x06-y03   （或 cd .. 后 cd x06-y03）
   └─ x06 ∈ [x05..x07] → 镜头平滑飘向 x06-y03 并放大特写，computer 切至镜头【右侧】

6. Lab:/Bookshelf$ cd ..
   └─ 自动放回 computer 至原书格，视角退回 Lab 主桌
```
