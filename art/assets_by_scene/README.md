# Terminal OK · 按幕与场景整理的美术与 3D 资产目录

## 幕 0 · 三维桌面美术测试

[Lab 研究员房间 · Blender 工程与模型编号](幕0_场景11_Lab/README.md) · [13 无线电台](幕0_场景11_Lab/13.png) · [14 拓图工作台](幕0_场景11_Lab/14.png) · [15 图书墙](幕0_场景11_Lab/15.png)

[Room 调查员的家 · Blender 工程与改字说明](幕0_场景10_Room/README.md) · [01 正面](幕0_场景10_Room/01.png) · [12 向右 90°](幕0_场景10_Room/12.png)

[Room 调查员房间 · v01 概念图审阅](幕0_场景10_Room/概念图_v01/README.md) · [逐图提示词](幕0_场景10_Room/概念图_v01/prompts.md)

[Web 模型素材库](http://127.0.0.1:5197/library.html) · [单件编号和入库流程](00_公共_桌面建模/README.md#library)

[十张渲染总览](00_公共_桌面建模/overview.jpg) · [按图号打开 Blender 工程、GLB 与静帧](00_公共_桌面建模/README.md)

[11 蓝调画室](幕0_场景9_蓝调画室/11.png) · [Blender 工程](幕0_场景9_蓝调画室/11.blend) · [GLB](幕0_场景9_蓝调画室/11.glb) · [Web 试换画作](http://127.0.0.1:5197/#11)

## v0.67 固定场景与人物

[打开审图页](../../web/seven-art.html)查看本轮 10 张背景和 16 张透明人物。点图放大，左右方向键切换，Esc 返回。右上角可切换历史版本。

- 场景按幕存入对应目录的 `v067/`，透明人物在[公共立绘](00_公共_角色立绘_Portraits/v067/)。[本轮出图记录](v067-prompts.md)包含参考图、提示词与裁切位置。
- 游戏从 `web/public/tok/art/v067/` 加载本轮图片。两篇共用 `bar.png` 和 `office.png`，两处归档均保留一份。白天出租屋、巷道、看守所、特写和毁灭过场沿用上一版资产。
- 角色站位在 `web/src/tok/staging.ts` 中。点击区域在 `story-data.ts` 中，以 16∶9 背景或所属人物图的宽高为基准。重画牌或警徽时请核对其相对人物的位置。

## v0.66 审图入口

[打开 40 张旧图的审阅页](../../web/seven-art.html?v=066)。可在本地离线打开。共用镜头只列一次。

各幕场景下的 `v066/` 为上一轮使用的画面。版本内相同文件名对应同一张运行时图片，如需替换共享画面，请将修改同步到各个使用它的场景。

- [出图记录与参考图](v066-prompts.md)涵盖 35 张故事画面、1 张桌面壁纸和 4 张表情。新增立绘放在 [公共立绘](00_公共_角色立绘_Portraits/v066/)，其余新图在各自所在场景的 `v066/` 内。
- 游戏读取 `web/public/tok/art/seven/` 与 `web/public/tok/art/portraits/`。前者的交互点基于完整 16∶9 画面定位，重绘后需检查位置。开场三图、画作、旧立绘、道具缩略图与模型仍按下表查找。

本目录专门供作者直接浏览、挑选、重绘与替换素材。替换本目录中的素材后，告知助手同步回游戏运行时目录 `web/public/tok/` 即可。

## 目录结构与运行时路径对照

| 本地整理目录 | 包含内容 | 游戏运行时加载路径 |
| --- | --- | --- |
| `00_公共_角色立绘_Portraits/` | 11 张角色对话框右侧头像 | `web/public/tok/art/portraits/<文件名>` |
| `00_开篇_EyEball_视觉系统/` | 趴镜、正面挥手、正面电脑全景、`drawer01.png` 及其 3D 模型 | `web/public/tok/art/navi-*.png`、`art/scenes/drawer01.png`、`art/props/painting_drawer01.png`、`models/painting_drawer01.glb` |
| `00_世界毁灭过场_4阶段/` | 初步毁灭 / 进一步毁灭 / 开始崩塌 / 彻底毁灭 4 张过场图 | `web/public/tok/art/scenes/cg_destroy_1..4.png` |
| `Loop1_fyy篇/幕1_场景1_出租屋白天/` | 出租屋白天背景 | `web/public/tok/art/scenes/scene_fyy_room_day.png` |
| `Loop1_fyy篇/幕1_场景2_卫生间/` | 卫生间背景 | `web/public/tok/art/scenes/scene_fyy_bath.png` |
| `Loop1_fyy篇/幕2_场景1_城中村巷道白天/` | 城中村巷道白天长场景 | `web/public/tok/art/scenes/scene_alley_day.png` |
| `Loop1_fyy篇/幕3_场景1_咖啡厅白天/` | 咖啡厅白天 | `web/public/tok/art/scenes/scene_cafe_day.png` |
| `Loop1_fyy篇/幕3_场景2_酒馆联谊夜晚/` | 酒馆联谊夜晚 + Sakura 名片缩略图与 3D 模型 | `art/scenes/scene_bar_night.png`、`art/props/sakura_card.png`、`models/sakura_card.glb` |
| `Loop1_fyy篇/幕4_场景1_城中村巷道夜晚/` | 巷道夜晚案发 | `web/public/tok/art/scenes/scene_alley_night.png` |
| `Loop1_fyy篇/幕5_场景1_派出所问询室/` | 派出所问询室 | `web/public/tok/art/scenes/scene_police_room.png` |
| `Loop1_fyy篇/幕6_场景1_出租屋夜晚作画/` | 出租屋失控作画 | `web/public/tok/art/scenes/scene_fyy_room_mad.png` |
| `Loop1_fyy篇/幕7_场景1至3_疗养院/` | 疗养院 + Mako 玉坠缩略图与 3D 模型 | `art/scenes/scene_sanatorium_room.png`、`art/props/mako_jade.png`、`models/mako_jade.glb` |
| `Loop1_Sakura篇/幕1_场景1_酒馆联谊会场/` | 酒馆联谊夜晚 | `web/public/tok/art/scenes/scene_bar_night.png` |
| `Loop1_Sakura篇/幕1_场景2_城中村巷道夜晚/` | 巷道夜晚 | `web/public/tok/art/scenes/scene_alley_night.png` |
| `Loop1_Sakura篇/幕2_场景1_警察局问询室/` | 问询室 | `web/public/tok/art/scenes/scene_police_room.png` |
| `Loop1_Sakura篇/幕3_场景1_Sakura家中/` | Sakura 一室一厅套间 | `web/public/tok/art/scenes/scene_sakura_home.png` |
| `Loop1_Sakura篇/幕4_场景1_fyy的房门前/` | 绿铁外门与木门 + Gfish 警徽缩略图与 3D 模型 | `art/scenes/scene_fyy_door.png`、`art/props/gfish_badge.png`、`models/gfish_badge.glb` |
| `Loop1_Sakura篇/幕5_场景1_看守所/` | 看守所 | `web/public/tok/art/scenes/scene_detention.png` |
| `99_后续未写篇目_预留资产/` | GFish 篇及后续尚未写完剧本的预生成场景与 3D 模型 | 暂未接入游戏流程，待作者写完剧本后按需选用 |
