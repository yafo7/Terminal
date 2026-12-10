# 海岸主视觉 v03 · 平视侧面与破碎边缘

**2026-11-17 后续确认：**作者认可本图的风格，并要求保存可复用提示词。[当前风格说明与提示词](../../style/2d-world-style.md)。下文保留生成时的原始记录。

用户要求：可以 你再画一版，同时注意一下，应该是侧视角2d，像这个的角度

参考：下载 (5).jpg 用于侧视构图；下载 (8).jpg 用于无描边与破碎色块。保留海岸场景与猫形态候选；本版为待确认视觉稿。

使用内置 image_gen 编辑工具，原图保留。目视检查：横向地面与小比例侧面角色、房屋立面更接近侧视；增加碎叶、斑驳光影与断续倒影。仍有轻微柔化与渐变，未视作可直接导入的像素图块。

![海岸 v03](03-coast-side-v03.png)

## 完整生成提示词

```text
Use case: style-transfer. Redraw the first image into a new visual iteration of the Terminal OK seaside 2D game. Image 1 supplies the seaside setting, little dark cat, coastal cottage, wooden walkway and turquoise palette ONLY. Image 2 supplies the outline-free pixel art rendering with fragmented lively edges and light/shadow interpenetration ONLY, never its overhead viewpoint or fountain. Image 3 is the AUTHORITATIVE CAMERA AND SPATIAL COMPOSITION reference: true flat side-view 2D platform/adventure game, small character in profile on a thin horizontal walkable strip near 75% image height, broad background scenery above, shallow mirrored water band below. Rebuild camera and geometry to match image 3 precisely: zero downward camera tilt, NO bird's-eye, NO isometric, NO three-quarter buildings, NO broad top surfaces on ground or deck, NO receding walkway, NO perspective converging edges. Flat straight-on building facade in side-scroller elevation at left, nearly edge-on horizontal timber walkway, flat silhouettes at different background depths. Cat a small crisp readable profile around 4% screen height standing on walkway. Preserve seaside nature, not reference 3's fantasy ruins or red forest. Warm pale sand-colored modest seaside cottage occupies left quarter, vegetation edging the cottage; open water and pale distant coastal silhouettes across right two-thirds; sky layered flat shapes. Very important STYLE: clear visible pixel clusters and limited flat colors, no outlines on any subjects. Large calm color masses with purposeful BROKEN lively silhouettes: irregular leaf tips, little isolated light clusters spilling into shadow, dark foliage interrupting light, sparse scattered tiny grass pixels, broken horizontal reflected shapes on water, varied asymmetrical clusters. Details concentrated at material boundaries, lots of calm untouched interiors; no uniform noise. Organic irregular pixel contour, not smooth vector geometry, not blurry painting, not high-frequency ornate texture. Ocean uses quiet flat teal fields and sparse stepped white/cream streaks; below walking line broken upside-down reflections of cottage and supports. Fresh yellow-green vegetation, seafoam turquoise sky, teal sea, creamy pale sunlight, muted blue green shadows. Pixelated sun patches and irregular sparse plants give a sense of breeze. No gradients, no film grain, no blur, no outlines, no shiny 3D bevels, no generic geometric vector art, no UI, no captions or watermarks, no new story characters or gameplay items. Wide 16:9 professional in-game visual target. The camera correction is mandatory, use reference 3's flat side elevation.
```

