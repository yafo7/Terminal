# Studio · 雨天画室

[网页 06](http://127.0.0.1:5197/#06) · [Blender 工程](16.blend) · [场景 GLB](16.glb) · [Cycles 渲染](16.png) · [浏览器截图](web-preview.png) · [作者参考](../../../docs/design/history/studio-rain-2026-12-25.md)

`atelier.py` 通过 Blender MCP 在空文档中运行。`window.py` 构建窗墙、云海和四片帘布，`furniture.py` 构建画架、画夹、画凳和长桌，`equipment.py` 构建桌面设备。项目共用几何函数和木纹贴图。主工程已打包贴图，脚本重新生成会覆盖该目录的 `16.blend`。

`Canvas artwork` 是宽 72 cm、高 108 cm 的独立 UV 面。默认蓝灰画面来自 Blender 程序材质。木板四周各留 8.4 cm，四条纸胶带各有独立网格，替换画作时保留。画册 `Sketchbook` 的原始纸芯为 73.6 × 109.4 cm。`equipment.py` 将场景中的画册缩放至原模型的 64%，放在电脑左侧，向显示器倾斜约 4°。键盘、鼠标、长收音机、显示屏均保留独立几何。素材库单件为 M-092 至 M-103，单件预览取第一帧。

`LCD active area` 是带有 `studio_lcd` 标记的 4∶3 平面。Blender 静帧与单件预览使用游戏内终端首屏 `lcd.png`，Web 使用实时终端纹理。点击屏幕或按 Enter 进入输入，Esc 释放焦点。镜头保持原位。

三脚画架使用深色橡木和桦木胶合板，包含前腿孔位、后撑、滑动托板和金属紧固件。`window.py` 中的 `Easel wash` 从左前上方照向画板上半部，使用 35° 柔边光锥。默认画面的光影由 Cycles 渲染。网页换画时，`stage.ts` 根据 `rig.json` 的射灯参数在新画面上近似还原局部暖光。

`Sketchbook` 使用 `wax_color.png` 与 `wax_normal.png`，左右封面由书脊转轴连接，`Removable fastening` 是独立松紧绳组。`Pocket notebook` 使用 `hide_color.png` 与 `hide_normal.png`，包含皮面、毛边纸、夹页、蜡封、吊牌和皮绳。

`interaction.py` 给原模型添加画纸、日记内页、旋钮及指针的局部转轴，`atelier.py` 重建时自动调用。导出 M-092 和 `16.glb` 时，后台 Blender 会将现有画面材质烘焙为内嵌贴图。场景的相机和照明保持原样。

| 单件 | 素材库预览 |
| --- | --- |
| M-092 | 单独取下、悬浮查看及放回画作。选择本地图片后在原画布上逐渐显现。 |
| M-096 | 松开绳扣、展开、取出和放回画纸。默认使用项目内的海岸旧画，可放入本地图片。 |
| M-097、M-098 | 液晶屏单次刷新和键盘原文反馈。 |
| M-101 | 调频旋钮带动指针，刻度条亮起，调频噪声随滑杆变化。 |
| M-102 | 翻开封面，按日期翻页，整本竖起悬浮阅读。导出时从 `docs/example/Studio/diary` 生成 `library/diary.json`，保留日期，跳过未写的正文占位。 |
| M-103 | 东侧外帘与里帘沿用场景的 12 秒风动轨道，可播放和暂停。 |

素材库更换的图片只用于当前单件预览，复位或退出即恢复。木凳、画笔与陶罐、长桌、鼠标和落地窗保留普通模型查看。

`bindings.py` 生成书脊、封面、夹页和绑绳。[画册侧面](portfolio-profile.png) 左侧为硬脊，右侧为开口。M-096 原尺寸两端厚 60 mm 和 30 mm，画室中约为 38 mm 和 19 mm，不含凸起的皮扣和绳。两片封面各自倾斜，前封面的倾角保存在开合转轴下一级。`library.py` 导出单件时恢复原尺寸。

`surfaces.py` 在独立的后台 Blender 进程中烘焙浅木、蜡纸、皮面和纸页的颜色与法线贴图。重新烘焙时可传入 `-- --paper` 单独更新日记纸张。四种纸色共用一张图集，书页的 UV 对应各自的磨损边缘。重烘焙之后需重新生成 `16.blend` 并导出场景和相应单件。

Blender 以 24 fps 播放第 1 至 289 帧，首尾同一姿态。GLB 导出四条形态键轨道，Web 对四片布料独立播放。`room.webp` 保留帘后的景物与室内光照，`velvet.webp` 和 `voile.webp` 分别保留外帘和里帘的褶皱明暗。

Blender 里三层 `Fine rain` 通过重复雨幕下落，海面材质按时间偏移。Web 的 `atelier-weather.ts` 在窗外按 `rain_layer` 驱动独立雨丝，`studio_sea` 使用无前景遮挡的 `water.webp` 计算波纹。系统开启减少动态效果时，窗帘、雨与海停在初始状态。

在仓库根目录用独立后台进程发布已保存的工程。`--mesh` 仅导出模型，`--maps` 仅渲染，`--lining` 仅更新里帘。单独更新模型库请运行公共目录的 `library.py` 并传入需要更新的 M 编号。

```powershell
& 'E:/SteamLibrary/steamapps/common/Blender/blender.exe' --background --factory-startup --python-exit-code 1 --python 'art/assets_by_scene/幕0_场景12_Studio/publish.py'
```
