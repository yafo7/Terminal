# Room · 调查员的家

[电脑桌](http://127.0.0.1:5197/#01)　·　[右转 90° 看档案柜](http://127.0.0.1:5197/#02)　·　[Blender 工程](Room.blend)　·　[整间房 GLB](Room.glb)

| 正面 · 01 | 右侧 · 02（渲染文件仍用 12） |
| --- | --- |
| [![电脑桌](01.png)](01.png) | [![档案柜](12.png)](12.png) |
| [![Sakura 名片](card.png)](card.png) | [![相框](photos.png)](photos.png) |

## 机位与道具

- `cb3-2` 的[长梁黄铜挂锁 M-104](http://127.0.0.1:5208/library.html#M-104) 是[独立模型](Padlock.blend)。Web 在抽屉上挂载它，正面锁芯和锁梁各有独立转轴。[开锁动画](../../../web/desk3d/archive-lock.ts) 使用原有 M-078 钥匙。[查看演示](../../../docs/qa/screenshots/cb3-2-unlock-2026-12-27.mp4)
- 两台相机共用视点和 36.5625 mm 焦距，垂直移轴均为零。`Desk camera` 沿 +Y 看桌面，`Archive camera` 沿 +X 看柜体。选中相机按 Ctrl + 小键盘 0 切换。桌面继承[原工程](../幕0_场景1_3D桌面/Desk.blend)。右侧复用[录音室](../幕0_场景6_录音室/08.blend)的墙、地面和墙条，墙上不挂画。房间以两个机位及其间的[转角](turn.png)为可视范围。
- [M-073 木质高脚凳](http://127.0.0.1:5197/library.html#M-073) · [GLB](../../../web/desk3d/public/library/M-073.glb)。[archive.py](archive.py) 复用 M-037 的胡桃木凳面，采用四条外撇长腿，去掉了腿间的黄铜脚踏环。凳面直径 49.2 cm，高约 86.1 cm。凳子中心距档案柜机位 2.90 m，沿镜头轴线摆放。M-024 终端保持 54% 缩放，底座居中贴合凳面。屏幕宽度约占画面宽度的 15.1%，机身两侧与内排抽屉之间留有空隙。画室原凳、素材库原件和其他机位不变。
- [M-009 电子钟收音机](http://127.0.0.1:5197/library.html#M-009) 的 `Radio LED` 是单独一块 UV 面。[clock.py](clock.py) 将字形与 07:00 校样打包进材质，默认秒数在物体属性 `seconds`。Blender 静帧显示校样，Web 通过 `surface=countdown` 绑定实时时间，不从光照图读取数字。
- [M-071 花体名片](http://127.0.0.1:5197/library.html#M-071) · [GLB](../../../web/desk3d/public/library/M-071.glb)。纸面 `Printed vellum` 使用 UV 印刷、厚度与轻微翘边。参照[作者提供的名片样图](../../../examples/A%20calling%20card%20renaissance%20is%20nigh.jpg)。只在纸面上印姓名和编号。
- [M-049 横版](http://127.0.0.1:5197/library.html#M-049) 使用 [snow.jpg](snow.jpg)，[M-050 竖版](http://127.0.0.1:5197/library.html#M-050) 使用 [flowers.jpg](flowers.jpg)。图像文件均按原始字节复制，通过 UV 居中取景。离线 CRT 贴图 [terminal.png](terminal.png) 取自现有 Web 终端的初始画面，浏览器使用动态终端。
- [M-072 金属柜](http://127.0.0.1:5197/library.html#M-072) · [GLB](../../../web/desk3d/public/library/M-072.glb)。`Room.blend` 与 `Room.glb` 保留四个 `Cabinet` 父节点及其下的独立抽屉，Blender 中沿抽屉局部负 Y 移动。单件库用于看模型。柜面纸签保留空白，研究员和画家各自在哪一侧待作者指定。Web 中的 `ls` 按四列五行列出柜格，进入柜格时相应抽屉沿滑轨拉出。
- [旧版概念图](概念图_v01/README.md) 留作对照。此次新增素材以作者提供的图片为准。

## 改字

Web 在 01 右下角点击带 T 的名片图标。在校样里填入文字和本机字体名称，点击「应用到预览」。变更仅保存在当前浏览器，支持恢复默认。默认字面来自嵌入模型的印刷纹理，校样用本机字体排版。

要修改源文件，在 Windows 打开此目录内的 Room.blend，选中 `Sakura calling card`。在物体自定义属性里修改 `name`、`number`、`script`（花体）、`figures`（数字字体）。在脚本工作区打开内嵌文本 `Card Typography.py` 并运行，用本地 PowerShell 和系统字体更新 [card.json](card.json) 与 [impression.png](impression.png)，再保存工程。替换字体须已安装。实测可用 Edwardian Script ITC、Kunstler Script、Baskerville Old Face。无需更改网格。移动工程时让 [print-card.ps1](print-card.ps1) 与工程同目录。

## 重新发布

仓库根目录下依次运行。以下命令读取保存后的 Room.blend，更新导出模型、静帧、Web 光照与单件。仅在需要从原始电脑桌重新生成场景时运行 [model.py](model.py)，该操作会重建 Room.blend，先备份手工调整。

```powershell
$b='E:/SteamLibrary/steamapps/common/Blender/blender.exe'
$r='art/assets_by_scene/幕0_场景10_Room'
$h='art/assets_by_scene/00_公共_桌面建模'
& $b --background --factory-startup --python-exit-code 1 --python "$r/export.py"
& $b --background --factory-startup --python-exit-code 1 --python "$r/render.py" -- 01 12 card photos turn
& $b --background --factory-startup --python-exit-code 1 --python "$h/web_lighting.py" -- 01 12
& $b --background --factory-startup --python-exit-code 1 --python "$h/library.py" -- M-009 M-049 M-050 M-071 M-072 M-073
```

单独重建挂锁时，沿用上面的 `$b` 和 `$h`，执行以下命令。[padlock.py](padlock.py) 会重新生成 Padlock.blend、GLB 和缩略图，保留 Room.blend 和房间烘焙结果。手工编辑过挂锁时请先备份。

```powershell
& $b --background --factory-startup --python-exit-code 1 --python "$h/library.py" -- M-104
```

在 web 目录运行 `npm run library` 可启动本地服务。已运行时可直接使用页首链接。
