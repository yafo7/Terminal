# 海岸主视觉 v02 · 无描边方向

用户反馈：我觉得2d不是我想要的，你可以看看我的参考图 我更多想要的是这种无描边的感觉

参考：../../../examples/下载 (8).jpg。使用内置 image_gen 编辑工具，第一版海岸为构图目标，用户图片为画法参考。

调整：保留侧视海岸及猫形态候选；以明暗色块区分形体，去除深色描边，减少材质碎细节，加强大面积亮色与冷色阴影。图片仍有少量渐变和柔化，属于待确认概念稿，尚非规范化像素素材。

![海岸 v02](03-coast-side-v02.png)

## 完整提示词

```text
Use case: style-transfer. Image 1 is the EDIT TARGET: Terminal OK seaside side-scrolling game concept with little cat, coastal house on left, horizontal pier across lower third and open sea. Image 2 is STYLE REFERENCE ONLY: outline-free graphic pixel artwork with large flat color areas and decisive light/shadow planes. Redraw image 1 radically in the rendering language of image 2. Preserve image 1's SIDE-ON orthographic gameplay camera, scene layout, small cat, house/pier/sea subjects, widescreen aspect and peaceful atmosphere. Do NOT adopt reference 2's overhead camera, fountain, columns, people or watermark. Most important change: eliminate ALL ink-like outlines and dark contour strokes, including on architecture, tiles, rocks and cat. Define forms ONLY by adjacent flat color masses and angular light/shadow planes. Greatly simplify the first image: no intricate woodgrain, no individually inked roof tiles, no dense painterly realistic water, no realistic fur. Broad unified sunlit cream planes, pale golden lime-green shore grass, cool blue-teal shadow planes and fresh cyan/turquoise ocean. Limited cohesive palette. Strong hard-edged midday sunshine like reference 2, large readable flat shadows, delicate sparse pixel clustering on foliage edges, discrete blocky highlights on water. Clearly visible pixel steps and clean restrained shape language. Objects should have few large color planes, not hundreds of details. Use reference 2's elegant outline-free pixel aesthetic throughout. Cat is a small dark blue-gray flat silhouette with one lighter plane, no black perimeter line. Clouds simple pale flat clusters, distant shore only a few shapes. Sophisticated polished indie game visual, flat graphic pixel art rather than detailed painted illustration. No smooth gradients, no bloom, no film grain, no vector curves, no text, no UI, no labels, no watermark. This should feel visibly much simpler and more graphic than image 1.
```

