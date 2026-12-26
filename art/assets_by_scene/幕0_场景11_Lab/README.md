# Lab · 研究员房间

[Lab.blend](Lab.blend) · [场景库](http://127.0.0.1:5197/library.html#scenes) · [作者要求](../../../docs/design/history/v1.06-original-2026-12-24.md) · [13、14 参考图](../../../docs/design/history/v1.06-lab-bench-2026-12-24.md) · [大拓图板与录像带盒](../../../docs/design/history/v1.06-lab-lightbox-2026-12-24.md) · [正面竖版修订](../../../docs/design/history/v1.06-lab-portrait-2026-12-24.md)

| Web 机位 | Cycles 静帧 | 场景模型 |
| --- | --- | --- |
| [03 无线电台](http://127.0.0.1:5197/#03) | [13.png](13.png) | [13.glb](13.glb) |
| [04 工作台](http://127.0.0.1:5197/#04) | [14.png](14.png) | 与 03 共用 |
| [05 图书墙](http://127.0.0.1:5197/#05) | [15.png](15.png) | [15.glb](15.glb) |

以下说明与脚本继续使用 Blender 内部编号 13、14、15。

三个机位在同一间房里。13、14 共用 M-025 电脑、M-013 键盘和 M-026 麦克风。13 的数字收发机是 M-007，墙面保留时刻表、天线与右侧壁挂电话 M-008。[做旧便签](memo.py)使用独立纸纹和卷角，保留可写表面。待机屏幕保留 07 参考机位的临时内容。14 不设拨号电话和桌下抽屉。15 从主桌视点朝右看，书墙端面与正墙垂直。

13、14 共用的 M-013 键盘沿用 07 的位置、朝向和比例。[bench.py](bench.py) 只调整键盘线的走向，让它绕过电脑底座。

13 收发机上方的[两张钉照](13-photos.png)分别使用[上图](13-photo-upper.jpg)和[下图](13-photo-lower.jpg)。[bench.py](bench.py) 按相纸高度分配原图，用 UV 居中取景。两张原图均打包在 Lab.blend 中，07 保留原照。

`lab_photo` 的 `fade` 控制褪色程度。印刷面按原图分辨率烘焙颜色，去掉了模糊处理。调整后重建 Lab 再导出，Blender 和 Web 共用同一份印刷材质。图钉和相纸白边不受影响。

## 新道具

| 编号 | Blender 根对象 | 用途 |
| --- | --- | --- |
| [M-074 发光拓图板](http://127.0.0.1:5197/library.html#M-074) | `Tracing board` | 靠近桌沿，正对 CAM 14。左边两枚黑夹随 `Tilt` 绕局部 X 轴转动。默认显示赭红吊车图 |
| [M-075 CD 光盘机](http://127.0.0.1:5197/library.html#M-075) | `Compact disc player` | 出仓托盘包含固定的圆形盘槽 `Optical well`、带六枚卡齿的主轴 `Optical spindle` 和可取出的 `Removable CD`。单件出仓后自动慢转，取盘时先停转再抬升。背板经 `DVD to computer` 单线接 M-025 左侧插座 |
| [M-088 黑色唱机架](http://127.0.0.1:5197/library.html#M-088) | `Audio A-frame` | 四个竖格、倾斜前腿、底部托板。架体与设备一起后移，中心与 CAM 14 对齐 |
| [M-089 黑胶唱片机](http://127.0.0.1:5197/library.html#M-089) | `Direct drive turntable` | 顶层开放式黑漆唱机。`Removable vinyl` 贴合 10 毫米薄圆台，随 `Platter` 旋转。`Pickup arm` 下的悬臂和针尖接触唱片纹路区 |
| [M-090 银色唱盘控制器](http://127.0.0.1:5197/library.html#M-090) | `Turntable motor controller` | 薄银色拉丝面板，四枚长方键、七枚圆键与 `motor_led` 指示灯。控制 M-089 唱盘 |
| [M-091 黑胶唱片与 CD 盒](http://127.0.0.1:5197/library.html#M-091) | `Record sleeves and discs` | 共 10 件。从左到右依次放 3 张黑胶、2 张黑胶、3 个 CD 盒、2 张黑胶 |
| [M-076 单层档案柜](http://127.0.0.1:5197/library.html#M-076) | `Exchange cabinet` | 已移出 14，保留[独立源文件](M-076.blend) |
| [M-077 叠放的文件夹](http://127.0.0.1:5197/library.html#M-077) | `Survey folders` | 已移出 14，保留[独立源文件](M-077.blend) |
| [M-078 黄铜钥匙](http://127.0.0.1:5197/library.html#M-078) | `Exchange key` | 15 的蓝色档案盒内，置于文件上。[钥匙](small_key.py)为独立对象 |
| [M-084 黑色金属书立](http://127.0.0.1:5197/library.html#M-084) | `Steel bookends` | 已移出 14，保留[独立源文件](M-084.blend) |
| [M-085 蓝色档案盒](http://127.0.0.1:5197/library.html#M-085) | `Blue archive binder` | 15 书墙 X02 Y02 的五本档案上方，盒脊无标签，金属圆孔朝左 |
| [M-086 牛皮纸文件夹](http://127.0.0.1:5197/library.html#M-086) | `Stacked kraft files` | X02 Y02 的 M-083 柜壳上，五本平放。与蓝盒均在 [archive.py](archive.py) 中建模 |
| [M-087 档案录像带盒](http://127.0.0.1:5197/library.html#M-087) | `VHS archive cases` | 已随书立移出 14，保留[独立源文件](M-087.blend) |
| [M-079 整墙书架](http://127.0.0.1:5197/library.html#M-079) | `Book wall` | [当前版](../../../docs/design/history/v1.08-wall-bookmarks-2026-12-24.md)采用 7 列 8 层，1,336 本书各自带 column 和 row，直立或平放。悬挂书签仅保留 X03 Y06 和 X06 Y02 两枚 |
| [M-024 符号终端](http://127.0.0.1:5197/library.html#M-024) | `M-024 / Catalogue CRT` | X04 Y01 直接引用 06.blend 的原件，按顶层净高等比缩至约 36.87%，居中放置，两侧各空约 11.6 厘米。机壳正面宽高比 1.246∶1，玻璃 1.269∶1。原符号贴图使用 TEXCOORD_0，完整屏面坐标保留在 TEXCOORD_1 |
| [M-080 图书检索终端](http://127.0.0.1:5197/library.html#M-080) | `Shelf terminal` | [旧终端独立源文件](M-080.blend)，已从机位 15 移出 |
| [M-081 褶罩台灯](http://127.0.0.1:5197/library.html#M-081) | `Pleated lamp` | X02 Y02 格内右侧，左侧为 M-083，整格无书 |
| [M-082 铜座玻璃灯](http://127.0.0.1:5197/library.html#M-082) | `Student lamp` | X07 Y03 格内，左侧摆书，灯后留空 |
| [M-083 单层金属档案抽屉](http://127.0.0.1:5197/library.html#M-083) | `Filing drawer unit` | 15 书墙 X02 Y02 左侧，等比缩放至 0.44，右侧为 M-081。[源文件](M-083.blend) · [GLB](M-083.glb) · [拉开校样](M-083.png) · [作者参考](M-083-reference.png) |

## 工作台预览

[作者原文和参考图](../../../docs/design/history/lab-audio-2026-12-25.md) · [唱机架建模](audio_rack.py) · [播放与显示](../../../web/desk3d/lab-audio.ts)

14 点银色控制器面板可启停顶层唱盘。预览转速为每分钟 33⅓ 转，可在 `Platter` 的 `rpm` 属性修改。模型库中可单独预览抬针、换盘和落针。上方唱机没有另接外露电源线。

点底层 DVD 面板选择本地音频播放，再点暂停或继续。拖入音频可替换当前曲目。`cd_remaining` 读取音频总时长减当前播放位置，空载与播完显示 `00:00`，暂停保留余时。音频只在当前页面使用，刷新后清空。播放与唱盘启停相互独立。

13、14 的主屏 `lab_crt` 和前层便利贴 `lab_note` 共用同一份显示内容和输入记录。点屏幕或按 Enter 进入命令行，输入 `echo 00713 > note` 并回车即可写入。再次写入会覆盖，`echo > note` 清空。按 Esc 退出输入，方向键切换机位。便利贴保存在当前标签页的 sessionStorage 中。

14 的 `tracing` 是 3∶4 可换纸面，铺满发光区。纸面宽高、灯板和左侧夹具的位置在 [bench.py](bench.py) 中联动。[原始图纸](../../../examples/LE%20CONTAINER_%20dav_.jpg)保留原线条和字形，[试色图](M-074-ochre-proof.png)仅供调色参考。[透光材质](lightbox.py)中的 `Red ochre / spot ink` 决定红墨颜色，纸张透光率从中心向纸边递减，`Opaline margin` 控制灯板亮度。独立模型和场景 GLB 共用烘焙的发光贴图。修改节点后可用 `build_lab.py -- save` 从脚本重建并烘焙，注意先备份手工编辑。

点击「更换图纸」或拖入 PNG、JPG、WebP 可在原夹具内等比预览图片。换图沿用背光，保留所选图片自身颜色。切换机位保留预览，刷新还原吊车图。频谱 `lab_radio` 和书墙检索屏 `catalogue` 仍为静态展示。

[档案移位原文](../../../docs/design/history/v1.26-lab-archive-2026-12-25.md) · [上版工作台](14-v1.06.png) · [X02 Y02 近景](15-X02-Y02.png) · [蓝盒开盖校样](M-085-open.png)

柜顶到上层板净高约 90.9 毫米，叠放后余约 5.4 毫米。蓝盒在书墙上保持闭合。在 Blender 中将蓝盒移出格子，绕 `Binder lid` 的局部 X 轴旋转即可检查 `Binder contents` 下的钥匙和四份空白文件。场景 GLB 保留层级，网页尚未绑定开盒或取物动作。

书墙取景对照有[第一版](15-v1.png)、[第二版](15-v2.png)、[错层白光版](15-v3.png)、[贯通近景版](15-v4.png)、[第二版构图修订](15-v5.png)、[灯位与开放文件格](15-v6.png)、[金属抽屉版](15-v7.png)、[M-024 原屏版](15-v8.png)、[顶层降高版](15-v9.png)、[柜灯并排版](15-v10.png)、[精简书签版](15-v11.png)和[柜顶档案版](15.png)。在 [shelves.py](shelves.py) 中，`spacing` 控制列距，`zdiv` 控制层板高度，`lamp_bays` 和 `drawer_bay` 控制灯具和柜体摆位、书本留空。各格独立排书。`top_clear` 控制顶格净高，现为 31.2 厘米。竖排书上方不再叠书，X04 Y01 单独放置 30.6 厘米高的终端。

[M-083](build_drawer.py) 复用 02 档案柜第三层的面板、标签框和金属拉手。柜壳和外轨固定，`Sliding drawer` 下挂抽屉盒、面板、标签框、拉手和内轨。在 Blender 中沿父级局部负 Y 轴移动 0 至 0.36 个局部单位，独立模型行程约 20.9 厘米，书墙实例行程约 15.8 厘米。Web 场景与独立 GLB 都保留该层级，暂未绑定点击动作。

## 从已编辑的工程更新

在仓库根目录用 PowerShell 运行。使用后台 Blender，保留当前编辑窗口。只更新贴图或灯光时仍要重新输出对应静帧。

```powershell
$b = 'E:/SteamLibrary/steamapps/common/Blender/blender.exe'
$l = 'art/assets_by_scene/幕0_场景11_Lab'
$common = 'art/assets_by_scene/00_公共_桌面建模'
& $b --background --factory-startup --python-exit-code 1 --python "$l/render.py" -- 13 14 15
& $b --background --factory-startup --python-exit-code 1 --python "$l/archive_proof.py"
& $b --background --factory-startup --python-exit-code 1 --python "$l/export.py" -- 13 15
& $b --background --factory-startup --python-exit-code 1 --python "$common/web_lighting.py" -- 13 14 15
& $b --background --factory-startup --python-exit-code 1 --python "$common/library.py" -- M-074 M-075 M-076 M-077 M-078 M-079 M-080 M-081 M-082 M-083 M-084 M-085 M-086 M-087 M-088 M-089 M-090 M-091
```

[build_lab.py](build_lab.py) 调用 [bench.py](bench.py) 和 [shelves.py](shelves.py) 生成初稿。独立运行带 `-- 13 14 15` 会把小样写入临时目录。参数 `-- save` 会重建并覆盖 Lab.blend，手工编辑后请使用上面的更新命令保留修改。

单独重建 M-083 时，在同一 PowerShell 环境运行 `& $b --background --factory-startup --python-exit-code 1 --python "$l/build_drawer.py" -- --proof`。该命令重写抽屉源文件、GLB 和拉开校样。书墙中的抽屉为追加副本，手工编辑后可在 Lab.blend 中单独替换该集合。
