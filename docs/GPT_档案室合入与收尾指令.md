# Terminal OK · 给 GPT 的档案室（fileroom）合入与收尾指令

Gemini 已完整读取作者在语雀（2026-12-28 02:14）最新撰写的档案室原稿，并按作者的 4×5 时代×层级架构与文风补全了全部 20 个档案柜，独立交付在以下路径：

- **纯档案室交付目录**：`docs/fileroom_delivery/`（第一层直接为 `cb1-1/` 至 `cb4-5/` 共 20 个目录，合计 **118 份** UTF-8 纯 `.txt`：含 **45 份作者语雀最新原稿** + **73 份按风格补全正文**，已全部通过防截断、防泄密与去 AI 味复检）
- **同结构压缩包**：`docs/fileroom_delivery.zip`
- **Lab 最后一个空文件补稿**：`docs/fileroom_delivery_extras/lab_log_01.txt`
- **逐格清点与透明记录报告**：`docs/fileroom_delivery_report.md`

请按以下步骤完成合入与验收：

---

## 一、合入 `docs/example/Room/fileroom/`（20 个档案柜）

1. **先保留迁移作者既有 4 篇小说手稿（切勿覆盖或丢失）**：
   - 将原位于 `docs/example/Room/fileroom/cb2-1/` 的 `02.txt`（《世界没有这个功能》）、`03.txt`（《点外卖的时候，我总是很烦躁》）、`05.txt`（《黑猫》）、`08.txt`（《抓捕高考》）**整篇移动到 `docs/example/Room/fileroom/cb2-5/`**（第 2 列「前代文明」第 5 行「原始档案 raw」，完全契合作者 `cb1-1/readme.txt` 的分类口诀）。
2. **清理已被替代的旧占位/旧草稿文件**：
   - 删除所有柜中旧的 `_空柜_待作者决定是否放资料.txt`；
   - 删除旧空占位 `docs/example/Room/fileroom/cb1-1/history_01.txt`；
   - 删除与作者语雀新版时间线冲突的旧 `docs/example/Room/fileroom/cb1-2/note21.txt`（已被作者新写的 `cb1-2/note020501.txt`～`note061225.txt` 取代）；
   - 删除旧 `docs/example/Room/fileroom/cb3-2/diary/1220.txt` 与 `1225.txt`（已替换为 6 篇按作者要求做模糊/残页处理的画家日记 `040508.txt`、`060327.txt`、`061220.txt`、`061223.txt`、`061225.txt`、`061231.txt`，完整保留 `FM 97.5`、DavidT、广播与 `draw ur dream`）。
3. **合并复制全部 118 份新档案文件**：
   - 将 `docs/fileroom_delivery/` 下的全部目录与 `.txt` 合并复制到 `docs/example/Room/fileroom/`；
   - 保持 `docs/fileroom_delivery/` 原备份目录不动。
4. **严格保留原有交互与结构文件（禁止删除或破坏）**：
   - `Room/fileroom/_ls.txt`、`Room/fileroom/_视角说明.meta.txt`、`Room/_rules.json`；
   - `cb2-2/` 严格保持空柜（与 `Lab:/bookshelf/x02-y02/cb2-2` 跨时空联通，仅保留既有说明文件如需要）；
   - `cb3-2/lock.obj`、`_上锁说明.meta.txt`；
   - `cb4-1/sketchbook/` 及其与画室的跨时间镜像同步机制；
   - `Room` 桌面、`Studio` 及 `Lab` 其余非相关文件保持不动。

---

## 二、顺手补齐 Lab 最后一个空白文件

1. 将 `docs/fileroom_delivery_extras/lab_log_01.txt` 覆盖复制到 `docs/example/Lab/bookshelf/x02-y02/folder1/lab_log_01.txt`（该文自然衔接了 Phrolova 把钥匙丢进 `cb2-2` 后，未来研究员在 `x02-y02/cb2-2` 捡到旧铜钥匙并收进蓝盒 `box/` 的因果闭环）。
2. 可顺手检查 `docs/example/Lab/bookshelf/x02-y02/box/cabinet_link_note.txt`，去掉下方残留的 `【待作者填写：步 5 线索文档】` 尾注，保留正文三行即可。

---

## 三、同步更新受文件名变更影响的测试与清单

以下测试原断言依赖旧占位文件名，合入后请一并同步：

1. `web/tests/terminal-commands.test.ts`：原引用 `cb1-2/note21.txt` 补全测试，改为对应新 `cb1-2/note*.txt` 文件（如 `note020501.txt`）；
2. `web/tests/studio-interactions.test.ts`：原引用 `cb3-2/diary/1220.txt`、`1225.txt`，改为同步后的 `061220.txt`、`061223.txt`、`061231.txt`；
3. `web/tests/topbar-cat.test.ts`：原用空柜 `cb1-3`、`cb1-4` 测试小猫 `STILL EMPTY`，改为用严格为空的 `cb2-2`（或空测试目录）；
4. `web/tests/scene-command-bus.test.ts`：`cb4-2/20c_broadcast.txt` 已保留原文件名且含 `FM 97.5`，无需改名；
5. 如有衍生文案工作台或索引文件，请一并刷新。

---

## 四、作者语雀 `cb4-1` 新提出的两项交互扩展（确认后另行排期实现，不阻塞本次文本合入）

作者在语雀 `cb4-1` 处新增了以下程序/美术构想，请一并评估并向作者确认排期：

1. **画册初始数量与多画二维码彩蛋**：作者希望 `sketchbook` 初始只有 `tree.png` 和 `forest.png`（2 幅，当前 `puzzleConfig.ts` 的 `portfolio` 含 `road.png` 共 3 幅）；且除 `hometown.png` 藏主线物理地址坐标 `07-03-4` 外，其余画作在拓图板灯光下也可扫出二维码，指向书墙里的世界观直引小说（例如 `01-02-1`《桌子前面的人》、`05-01-1`《七分钟重叠》、`06-01-1`《因果的倒流》，全表见 `docs/bookshelf_special_index.md` 第一节）。
2. **整本画册直传 Lab**：支持 `mv sketchbook cb2-2` 直接把画册传到 Lab，并在 Lab 拓图板左侧补做画册倚靠模型与过渡动画。
3. **证件图片槽位**：`cb1-3/case013306.txt` 目前为纯文字版考古社证件，后续如作者补充 `case013306.png` 证件图可直接替换。

---

## 五、验收发布

在 `web/` 目录下执行：

```bash
npm run acceptance:publish
```

确认类型检查、全部单元测试、资源检查与构建均通过，并汇报档案室 20 柜合入总数、主线通关自测结果及验收链接。
