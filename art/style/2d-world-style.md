# Terminal OK · 2D 世界视觉提示词 v1

确认日期：2026-11-17。

作者确认原文：“好了 就是这个感觉，你把这个图的风格描述成提示词存在本地，让我们能指导后续的工作”。

本文件将已确认图片的视觉特征整理为后续工作的提示词。适用于 2D 世界、场景与相关素材，不自动用于 Terminal 和 Desktop。确认的是画面风格，不表示图中房屋、猫、灯塔、道具或具体布局均成为正式剧情与关卡要求。

## 首要视觉依据

[已确认主视觉：海岸 v03](../concepts/three-screens-v01/03-coast-side-v03.png)

![已确认海岸主视觉](../concepts/three-screens-v01/03-coast-side-v03.png)

后续生成时优先附上这张图片作为风格参考；文字用于强调特征，不能代替图片。若旧版提示词与已确认图片观感不同，以这张已确认图片为准。

- [原始画法参考](../../examples/下载%20(8).jpg)：无描边、色块构成形体、破碎的光影边界。
- [侧视角参考](../../examples/下载%20(5).jpg)：横向地面、小比例角色、分层远景与水面倒影。
- [v03 原始生成提示词与过程](../concepts/three-screens-v01/coast-v03.md)。

## 风格特征

1. **无描边。** 以相邻颜色、明暗和冷暖区分物体。深色用于阴影与物体自身颜色，不沿外轮廓勾一圈线。
2. **完整的大色块，破碎的小边缘。** 天空、海面、墙面保持整片安静的颜色；草叶、藤蔓、云边、光影交界与倒影出现断续、参差、散落的像素簇。破碎指视觉边界，不是把物体画成废墟。
3. **细节有疏有密。** 局部像素簇大小不一、方向不齐；碎细节集中在接缝和轮廓附近。大片区域保持简洁，避免均匀撒噪点或让每块表面都布满纹理。
4. **清透的海岸配色。** 青绿与浅蓝绿构成海天，奶油白和浅沙色表现日照，黄绿色植被点缀；阴影偏冷蓝绿。少量柔和陶土色用于暖色对照，不把这套色彩规定为每个物件都必须包含的颜色。
5. **概括的光影。** 用少量可读的明暗色面表达体积，植物投影和日照边界可以斑驳、断开。保持清爽，避免厚重写实材质和强烈立体倒角。
6. **灵动来自局部变化。** 通过零散叶尖、跳动亮斑、错落草丛和水平断续倒影表现空气与水的轻盈感。静态稿不代表已经制作动画。
7. **像素色块可辨识。** 采用阶梯状边缘和清楚的色簇，保留参考图的柔和观感。避免过度平滑、模糊、颗粒滤镜，以及密集细腻的写实像素插画。具体原生分辨率、图块尺寸、PPU 和色板数尚未定。

## 通用中文提示词

```text
为 Terminal OK 制作[具体场景或素材]，以附带的已确认海岸 v03 图片作为首要画风参考。主体内容为[用户确定的对象与环境]，只绘制所要求的内容。

无描边的清透像素色块画风。以相邻颜色和冷暖明暗区分形体，阴影使用冷蓝绿色，不用黑色或深色轮廓线包围物体。大色块完整、安静，小范围边缘破碎、松动、灵动。用不规则、大小错落的像素簇表现草叶、藤蔓、云边、日照斑点和断续倒影；亮色局部散入阴影，暗色局部穿进亮面。细节集中在轮廓和光影交界，内部保留充足的干净色面，避免均匀噪点。

参考图的青绿海天、奶油白和浅沙色阳光、黄绿色植被与冷蓝绿阴影，配少量柔和暖色。形体概括、轮廓清楚，局部斑驳且有呼吸感。像素阶梯与色簇清晰可辨，整体轻盈、宁静、有自然光。不要写实木纹、逐片描边的瓦片、复杂表面纹理或厚重立体渲染。不添加文字、标志、UI 或未要求的角色道具。

[接入下方适合当前任务的视角与交付规格。]
```

## 通用英文提示词

```text
Create [requested scene or asset] for Terminal OK. Use the attached approved coast v03 image as the primary visual style reference. Depict only [user-approved subjects and environment].

Outline-free, airy pixel-cluster artwork. Define forms through adjacent color masses, warm light and cool blue-green shadow planes, without black or dark contour strokes. Combine large calm intact color fields with locally broken, irregular, lively edges. Use varied asymmetrical pixel clusters for leaf tips, vines, cloud edges, dappled sunlight and interrupted reflections. Small light clusters spill into shadows and small shadow shapes interrupt lit planes. Concentrate detail at silhouettes and light boundaries; preserve generous quiet interiors. Broken edges mean organic visual texture, not damaged or ruined objects.

Follow the approved reference's fresh turquoise and seafoam atmosphere, creamy pale sand sunlight, yellow-green vegetation, cool blue-green shadows and restrained warm accents. Simplified readable forms, visible stepped edges and deliberate pixel clusters, gentle overall light and breathing room. Avoid realistic wood grain, individually outlined roof tiles, dense ornamental textures, uniform noise, blurry painterly surfaces, glossy 3D bevels and smooth geometric vector styling. No text, UI, logos, watermarks or unrequested characters and props.

[Append the camera and delivery specification appropriate to this asset.]
```

## 侧视场景附加提示词

```text
严格的 2D 平视侧面构图，参考侧视游戏的正投影表现。角色以侧面轮廓立在横向地面线上，地面和栈道沿屏幕左右展开，避免向纵深延伸的道路、宽阔可见的地面顶面、俯拍与等距透视。建筑立面正对镜头，依靠前中后景的叠放、颜色与细节差异表达距离。主体比例参考确认稿，角色小而可辨识，环境占主要画幅；有水面时，倒影用水平断续色块表现。横向 16:9 场景视觉稿。
```

```text
Strict flat side-on 2D game composition, orthographic side elevation. A small readable character in profile stands on a horizontal ground line. Ground and walkways extend left to right, not into the image. Avoid downward camera tilt, bird's-eye views, isometric views, broad visible floor surfaces and receding paths. Building elevations face the camera. Convey depth through overlapping foreground, midground and background layers, color separation and reduced distant detail. Environment dominates the frame, with a small clearly readable character as in the approved image. If water is present, use broken horizontal clusters for reflections. Wide 16:9 scene concept.
```

上述侧视约束只用于侧视画面。项目此前提出的俯视搜查方向继续保留；制作俯视图时需替换视角段，不能因为本文件而取消该方向。

## 分件生成时的补充

- 每次明确对象、朝向、尺寸及透明背景要求，沿用同一张已确认风格图。
- 独立角色或物件不要附带整片场景背景；透明背景需实际 alpha，不绘制棋盘格。
- 图块需另行明确拼接边和网格规格；不能把概念图默认当成可拼接 tileset。
- 需要动作帧时沿用同一角色比例、色块与光源，不因每帧独立生成而改变外形。
- 替换通用提示词中的方括号后再使用；不把示意对象或工程默认值记作用户已确认设计。

## 验收要点

- 缩小看，大形和主体仍然清楚；放大看，破碎细节局部集中且有疏密。
- 物件之间依靠颜色区分，没有统一的深色包边。
- 无描边没有退化成过分光滑、机械规整的矢量插画。
- 画面有大面积安静的区域，也有草叶、光影边缘与水面等局部活跃区域。
- 侧视场景没有重新变成斜俯视；俯视任务则使用其单独要求的视角。
- 对照已确认图片检查观感；所有新素材与新场景仍需实际验收。
