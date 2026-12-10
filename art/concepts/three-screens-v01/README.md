# 三个界面主视觉 · v01 · 2026-11-17

状态：供用户确认的视觉探索稿，尚未定稿；图中的标签、布局、角色外形不自动成为玩法或叙事决定。生成方式：内置 image_gen 工具，工具没有暴露可核实的模型版本，不能确认其名称为 image2.5。

## 用户本轮澄清与请求原文

很正常 游戏内的重装是玩法，命令行的重装才是对于游戏的重置。
不过我认为我们现在的重点是先设计这三个画面的主视觉。（terminal 桌面 2d画面）
这样吧 你把三个画面先都用文字来画一下，然后用image2.5 画出来，让我来确认

## 文字构图

- Terminal：纯黑全屏，左上少量白色等宽文字、绿色提示符与块状光标，大面积留白，无外壳和装饰面板。文字仅用于排版示意，不确定剧情台词与身份揭示时点。
- Desktop：灰绿复古桌面、米白窗口、像素图标、短标签，模组窗口作为布局示意。图中分类图标不代表已确定的模块清单或操作规则。
- 2D：侧视海岸、天空海面、海边房屋与木栈道，小比例猫形态 Okb；青绿与沙色暖光，无常驻 HUD。猫形态仍为候选；俯视方向保留，本轮只出侧视主视觉。

## 检查备注

三张图已目视检查。终端满足简洁方向；桌面存在轻微材质和渐变，未来 UI 实现时需决定是否保留；海岸稿细节偏像素插画，并非直接可用的图块集。光标闪烁与海面动画未在静态图中实现。

## 图片与生成提示词

### 01-terminal

![01-terminal](01-terminal.png)

```text
Use case: ui-mockup. Generate ONE landscape 16:9 full-screen actual game screenshot visual target for indie narrative game Terminal OK. It is a minimalist Linux command line, Xshell-style. Entire background exactly solid pure black. Small crisp readable white monospaced text, green prompt and rectangular green cursor, flush upper left with modest 24px margin. Exact sparse lines: 'Terminal OK', blank line, 'okb: hello.', blank line, 'oka@terminal:~$'. Last prompt bright green with green block cursor immediately after it. All text occupies only top left 20 percent of screen, remaining screen empty black. Font looks like clean Adwaita Mono/DejaVu Sans Mono, appropriate terminal sizing, not oversized title. No computer bezel, no room, no illustration, no gradient, no scanlines, no CRT distortion, no sidebar, no dashboard, no marketing, no explanatory labels. Native flat screen capture. This is a deliberate minimal visual prototype, not poster.
```

### 02-desktop

![02-desktop](02-desktop.png)

```text
Use case: ui-mockup. Generate ONE landscape 16:9 actual full-screen desktop interface visual concept for indie narrative game Terminal OK. Flat retro pixel desktop inspired by early graphical computer desktops: restrained sea-green solid desktop background, warm pale gray window surfaces, near-black 1-2 pixel outlines, crisp pixel monospaced font, limited muted sage/cream/charcoal palette. Design meticulously aligned and spacious with few elements. Thin menu strip along top reading 'Terminal OK' on left. At left edge three neatly spaced small pixel icons with exact short labels 'Terminal', 'Modules', 'Okb'. One medium-sized main open window placed slightly right of center titled 'Modules', simple pixel close button, visible substantial desktop negative space around window. Window contains a sparse orderly arrangement of 4 simple pixel module icons with exact short labels 'GUI', 'Network', 'World', 'View', and a plain compact button 'Install' at bottom right; no descriptions, no resource stats, no invented capacities or puzzle. Clear subtle selected appearance around GUI icon. A tiny monochrome cat face on the Okb desktop icon. Flat square corners, clear pixel edging, understated affordances, no modern cards, no glassmorphism, no rounded dashboard, no computer hardware or photographic environment, no extra terminal window, no decorative prose, no watermark. Polished coherent usable in-game UI mockup not promotional poster. UI only.
```

### 03-coast-side

![03-coast-side](03-coast-side.png)

```text
Use case: stylized-concept. Generate ONE landscape widescreen 16:9 in-game screenshot visual target for Terminal OK, atmospheric handcrafted 2D SIDE VIEW pixel art seaside narrative adventure. Absolutely side-on orthographic composition, horizon horizontal, walkable ground across lower third, not isometric not top-down. Quiet expansive pale turquoise sky with a few layered cream pixel clouds, luminous muted teal sea extending into hazy distant coastline, understated reflection and wave pixel clusters. A modest coastal timber house near left edge and a weathered wooden pier reaching toward middle, simple shoreline rocks and sparse coastal grasses at foreground edges. A small charming dark charcoal cat with small warm amber eyes, Okb's provisional visual body, standing on the walkable pier slightly left of center facing right, natural cat silhouette no robot details. Cat around 5 percent image height, scenery the main focus. Rich intentional composition, generous breathable sea and sky at right, layered depth, delicate late afternoon warm light on wooden edges, quiet companionship atmosphere without a story event. Restrained colors: seafoam turquoise, desaturated teal, warm sand/cream, muted plum shadows, tiny amber accents. Crisp consistent pixel clusters, controlled detail with readable large shapes, no smooth vector look, no painterly brushstrokes, no plastic 3D render, no heavy outlines around scenery. Practical modular platform edge and readable character silhouette. NO text, no labels, no logos, no HUD, no dialogue, no computer, no robots, no extra characters, no collectibles, no quest props. Finished game-screen composition rather than splash art.
```

