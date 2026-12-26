# Room · v01 实际生图提示词

使用 imagegen 生成，保留各次请求的原始英文提示词与所用参考图。数字与材料参数为视觉描述，供审图和后续修改使用。返回[审图页](README.md)。

<a id="r01"></a>
## [R01 近景构图](R01_调查员房间_主视角.png)

按作者提供的家用电脑桌氛围和语雀最新版物件清单生成，未附编辑底图。看左侧屏幕的阅读面积。这个机位下抽屉下沿贴近画面底部。

```text
Create one original, exceptionally atmospheric, meticulously art-directed AAA game environment keyframe. Widescreen 16:9 edge to edge, single immersive image of a small closed study at night in the early 1980s. Physically believable crafted 3D cinematic realism, like a very fine, slightly stylized path-traced film still. The player sits right at a walnut desk. This is a fixed gameplay view with legible silhouettes, calm and intimate and a little ominous, no people. STRONG asymmetric composition. Straight-on across the front edge of the desk from a seated viewpoint, tilted down very slightly, 38mm lens, keep verticals straight. Fill the entire image with this workstation, crop the desk at its left and right ends. Top of the desk's front edge is 78 percent down the picture, so we clearly see ONE complete shallow drawer in its front apron at lower right, directly beneath the phone. No view of floor.
LEFT HALF dominant: a huge single deep-bodied late-1970s computer terminal with a rich warm brown walnut cabinet, chunky inset black rounded surround, slender pale brushed metal trim, and a narrow black vertical vent grille with two small tactile adjustment wheels on the right edge. Slightly turned toward viewer but nearly head-on. Its dark, VERY LARGE, gently curved 4:3 CRT glass occupies almost all the face and at least 38 percent of frame width, totally unobstructed for changing text. Soft very dark petrol phosphor and scanlines, only a tiny warm ivory rectangular blinking block cursor at the upper left. NO text on the screen. DIRECTLY ON TOP of the computer is a separate small wide low black 1980s electronic timer box with its own feet. It displays only the four distinct glowing vermilion seven-segment digits “07:00” on an inset dark smoked panel. Leave breathing space above.
CENTER in foreground one substantial wired wedge shape keyboard with aged ivory and charcoal sculpted keys and a single burnt-orange accent key. Behind it in the center-right gap, a beautiful old muted petrol-green enamel gooseneck task lamp on a circular weighted base, articulated curved ribbed neck and broad bell shade angled DOWN toward the keyboard and the desk by the phone. Light the scene WITH THE LAMP, tungsten light spills in a physically plausible soft-edged pool on desk, delicious honey and amber reflected highlights, a little warm bounce on the narrow vertically fluted wooden background wall. 
RIGHT third: one iconic substantial black Bakelite ROTARY desk telephone, facing us, specular worn highlights, distinct liftable horizontal curved receiver resting on two visible cradle prongs with air gap under handle, tightly coiled cord, fully visible round angled rotary dial with exactly ten finger holes over a cream dial ring, metal finger stop. Clear space above receiver. One small unprinted ivory business card, blank back facing up, laid flat a little askew to left of phone in the warm light, no other loose items. Below it in lower right the single closed wooden sliding drawer front, aged brass bail pull and small keyhole, slight perimeter shadow gap. Soft warm reflected light on its hardware so it reads distinctly. 
Atmosphere: dim low-key warm amber, deep shadowy brown corners, tiny hints of desaturated blue-green reflected light across the CRT glass and in the shadows. Fine surface wear on the lacquer and keys, soft contact shadows, cinematic highlight rolloff, faint film grain, subtle restrained halation, strong tonal hierarchy. Clear focus across all objects, minimal background, no clutter, no wall phone, no window, no radio, no other clocks, no letters, no titles, no watermark, no logos, no interface overlays, no borders or letterboxing. The timer digits 07:00 are the ONLY visible text.
```

<a id="r02"></a>
## [R02 抽屉拉开](R02_调查员房间_抽屉视野.png)

输入参考图为 [R01](R01_调查员房间_主视角.png)。看右下的木质内腔、文件夹和剩余空间。

```text
Use the supplied Room keyframe as the source. Generate ONE wide 16:9 image, an alternate composition of this EXACT SAME SET to check whether the player can see into the open drawer from a fixed desk camera. Reproduce the precise object designs, relative sizes, order, lighting, amber palette, dramatic shadows, photographic quality, wood wall, and tiny cursor in the input. Change two things. 1. Move the seated camera only slightly BACK and UP, looking down about 14 degrees so the front desk edge is around 65 percent down the image with generous room BELOW it, and retain a very large nearly frontal CRT on left for reading. The red "07:00" timer on top of it must stay clearly visible with breathing room. The keyboard is center, still fully on the desktop. Keep the little blank business card on the desktop, between phone and keyboard. Keep the single black rotary desk phone with its handset resting on the cradle. 2. Slide only the wooden shallow drawer beneath the phone straight open towards the player. This drawer comes out of the right front of the SAME desk, directly BELOW its solid tabletop, original thin frame and brass swinging grip with one keyhole. Clearly show the lit interior of its long open rectangular wooden box, with a single gently worn unmarked manila tabbed folder lying flat INSIDE it in the lower right. Let reflected amber light catch the edges of the folder and the bevels of the drawer. It must read as a deep drawer, entirely below desk level. Keep right hand side of the drawer visible. No added furniture, drawer on desktop, labels, overlays, change to the phone, key, extra papers, words, hands, chairs, humans or additional devices. Keep the screen totally blank with only the small lit block cursor as in the reference. The important goal is to see the whole scene AND the opened drawer interior at once, not a cut-in.
```

<a id="r03"></a>
## [R03 固定机位候选](R03_调查员房间_固定机位.png)

输入参考图为 [R02](R02_调查员房间_抽屉视野.png)。同 R02 的构图，抽屉合上。建议先看这一张。

```text
Edit the supplied wide 16:9 keyframe of a small study. ONLY change the lower right underneath the desktop. Slide the open drawer completely CLOSED. Its original walnut face, keyhole and hinged brass pull should now sit flush with the front apron just below the tabletop on the right, and the folder inside is now hidden. Leave dark shadow in the space below. No further changes. Keep the exact same camera, angle, crop, spacing, warm lamp light, illumination, patina, desktop and CRT size, blank business card position, rotary phone with its handset seated, keyboard and all other objects. Keep the luminous rectangular cursor on the otherwise blank CRT, and the separate timer displaying exactly "07:00" in four red LED digits above it. One edge to edge picture, no text additions, borders or people. The goal is the same fixed shot an instant before opening the drawer.
```

<a id="r04"></a>
## [R04 电脑终端](R04_电脑_CRT.png)

输入参考图为 [R01](R01_调查员房间_主视角.png)。弧面玻璃独立，预留完整的终端文字区和自上而下的刷新范围。

```text
Use the supplied image of this room as the exact visual design and material reference. Create a standalone production concept render for the 3D artist of ONLY the requested object from the photograph. Remove the rest of the scene. A single clean product portrait, landscape 3:2, centered and entire, no clipping, fill 80 percent, solid slightly graduated charcoal slate grey seamless studio background underfoot, soft realistic contact shadow, warm grazing key from upper right and cool neutral rim. Exquisitely realistic path-traced game asset with crisp physical seams, period materials, restrained age and wear exactly as in this room, tactile detailing, all surfaces in focus, no logos, no words, no extra props, no hands, no labels, no arrows, no diagram or frames. Only the walnut COMPUTER TERMINAL on the left as a freestanding complete machine. Remove the timer on top, the cable, keyboard and all other items. Large dark convex 4:3 tube display as an unobstructed independent inset of dark teal glass with fine phosphor scanlines, nearly black, a small ivory rectangular cursor near upper left and NO other text. Identical warm walnut case with gently rounded trapezoidal edges, deep hood made of dark plastic edged in a fine champagne trim, narrow right hand vertical grille above TWO vertically stacked small knurled adjuster wheels. Deep vented rear cabinet, down to its short black rubber feet. Front three-quarter view about 20 degrees off front, see the right side panel in perspective and the entire front, slightly above horizontal. Preserve an entire distinct dark display face for a later dynamic terminal material.
```

<a id="r05"></a>
## [R05 计时器](R05_计时器_clock.png)

输入参考图为 [R01](R01_调查员房间_主视角.png)。烟色面板独立，机壳与数字分开。图中 07:00 只表示数显外观。

```text
Use the supplied image of this room as the exact visual design and material reference. Create a standalone production concept render for the 3D artist of ONLY the requested object from the photograph. Remove the rest of the scene. A single clean product portrait, landscape 3:2, centered and entire, no clipping, fill 80 percent, solid slightly graduated charcoal slate grey seamless studio background underfoot, soft realistic contact shadow, warm grazing key from upper right and cool neutral rim. Exquisitely realistic path-traced game asset with crisp physical seams, period materials, restrained age and wear exactly as in this room, tactile detailing, all surfaces in focus, no logos, no words, no extra props, no hands, no labels, no arrows, no diagram or frames. Isolate ONLY the small tabletop electronic countdown timer box that sits on top of the CRT, not the computer. A long low dark charcoal 1980s rectangular casing, fine worn metal trim, narrow vertical end cheeks, two tiny front black cylindrical feet, dark smoked red transparent front pane recessed from its outer frame and lit vermilion seven segment LED digits inside showing EXACTLY "07:00" with colon, zero seven colon zero zero. Those digits are the only text. Distinct continuous front display plane for later dynamic replacement. Front three-quarter view 18 degrees showing the left side, slightly elevated to see its top and depth. No knobs, buttons, logos, dials, speaker, cables or other devices.
```

<a id="r06"></a>
## [R06 拨轮电话](R06_拨轮电话_phone.png)

输入参考图为 [R01](R01_调查员房间_主视角.png)。听筒和底座之间留空。十孔拨轮绕中心转动，金属挡指保持固定。

```text
Use the supplied image of this room as the exact visual design and material reference. Create a standalone production concept render for the 3D artist of ONLY the requested object from the photograph. Remove the rest of the scene. A single clean product portrait, landscape 3:2, centered and entire, no clipping, fill 80 percent, solid slightly graduated charcoal slate grey seamless studio background underfoot, soft realistic contact shadow, warm grazing key from upper right and cool neutral rim. Exquisitely realistic path-traced game asset with crisp physical seams, period materials, restrained age and wear exactly as in this room, tactile detailing, all surfaces in focus, no logos, no words, no extra props, no hands, no labels, no arrows, no diagram or frames. Only the black rotary desk telephone on the right. Full elevated view from just left of front so the dial is clearly round and readable. EXACT silhouette of this 1960s black Bakelite phone, flared trapezoidal base with rounded corners, a sloped front, two separate cradle hooks holding the shiny curved heavy single removable black handset with distinct earpiece seams, glints of amber light and visible air beneath handle. A black tightly coiled cord makes one relaxed U-shaped dip from the handset on left to the left side of base. The circular rotary plate is a distinct part with a narrow edge gap, aged warm ivory finger wheel with EXACTLY ten real dark finger holes in a circular arc, plain black center cap, separate stationary metal finger stop at lower right, no keypad. No numbers or text on the exposed surfaces, dial markings will be produced later. Ensure the handset is visibly separate, the wheel can turn, and the entire object including cable is inside frame.
```

<a id="r07"></a>
## [R07 台灯](R07_台灯_light.png)

输入参考图为 [R01](R01_调查员房间_主视角.png)。灯泡、罩口和底座分别可辨，亮度变化见 R12。

```text
Use the supplied image of this room as the exact visual design and material reference. Create a standalone production concept render for the 3D artist of ONLY the requested object from the photograph. Remove the rest of the scene. A single clean product portrait, landscape 3:2, centered and entire, no clipping, fill 80 percent, solid slightly graduated charcoal slate grey seamless studio background underfoot, soft realistic contact shadow, warm grazing key from upper right and cool neutral rim. Exquisitely realistic path-traced game asset with crisp physical seams, period materials, restrained age and wear exactly as in this room, tactile detailing, all surfaces in focus, no logos, no words, no extra props, no hands, no labels, no arrows, no diagram or frames. ONLY the vintage green gooseneck desk light at center right. Isolate the complete original lamp (base, flexible neck, head and lit bulb). Preserve the broad heavy circular domed green metal base with its single tiny brass toggle switch at front right, the continuous ribbed curved brass gooseneck, the dark desaturated forest green bell-shaped enamel shade tilted obliquely DOWN toward the right, a small cylinder at the shade crown, and warm, aged ivory enamel interior. The shade lip and warm white bulb must be clearly distinct so the luminous part can later change brightness. The lit bulb throws an actual soft-edged oval pool of amber light directly below its opening on the neutral studio ground to the right. No other props or detached parts. Full silhouette, generous margin above and below, square image.
```

<a id="r08"></a>
## [R08 键盘](R08_键盘_keyboard.png)

输入参考图为 [R01](R01_调查员房间_主视角.png)。米白和炭色键帽，橙色强调键。键面暂时无字。

```text
Use the supplied image of this room as the exact visual design and material reference. Create a standalone production concept render for the 3D artist of ONLY the requested object from the photograph. Remove the rest of the scene. A single clean product portrait, landscape 3:2, centered and entire, no clipping, fill 80 percent, solid slightly graduated charcoal slate grey seamless studio background underfoot, soft realistic contact shadow, warm grazing key from upper right and cool neutral rim. Exquisitely realistic path-traced game asset with crisp physical seams, period materials, restrained age and wear exactly as in this room, tactile detailing, all surfaces in focus, no logos, no words, no extra props, no hands, no labels, no arrows, no diagram or frames. ONLY the single vintage cabled wedge-shaped KEYBOARD in the center foreground. Three-quarter view from slightly to the left and elevated 31 degrees to see both the full key layout and the thickness of its case. Preserve exactly the design language, proportions and sculpted keycaps of the input. Brown-black thick sloped Bakelite shell with worn front bevels, staggered ivory sculpted alphanumeric caps, dark charcoal modifiers, ivory space bar, ONE burnt-orange accent key near the right and two slim columns of keys at the right edge. Realistic seams and clear key gaps. A single short black cable emerges from the rear and ends neatly behind. Blank keycaps without markings. No mouse or accessories.
```

<a id="r09"></a>
## [R09 写字桌与抽屉](R09_写字桌与抽屉_drawer.png)

输入参考图为 [R02](R02_调查员房间_抽屉视野.png)。右侧一个抽屉沿桌体前后滑动，保留锁孔、拉手和空腔。图中桌腿和围板为外形提案。

```text
Use the supplied image of this room as the exact visual design and material reference. Create a standalone production concept render for the 3D artist of ONLY the requested object from the photograph. Remove the rest of the scene. A single clean product portrait, landscape 3:2, centered and entire, no clipping, fill 80 percent, solid slightly graduated charcoal slate grey seamless studio background underfoot, soft realistic contact shadow, warm grazing key from upper right and cool neutral rim. Exquisitely realistic path-traced game asset with crisp physical seams, period materials, restrained age and wear exactly as in this room, tactile detailing, all surfaces in focus, no logos, no words, no extra props, no hands, no labels, no arrows, no diagram or frames. The subject is the WALNUT WRITING DESK itself with the right-side drawer slid out to about two thirds of its travel, EMPTY and clearly lit inside. Remove all the electronics, lamp, cables, papers, folder, business card and wall. Preserve the warm dark walnut finish, wide rectangular polished solid desktop with soft roundover at the front, softened lacquered edges, right drawer, its one small keyhole and one warm brass hanging bail pull on two rosettes in front. The single shallow wooden drawer is underneath the top on the user's right, its side rails and a real interior cavity visible, the matte drawer box has a flat walnut bottom. The rest of the front below the bare top is a simple walnut apron and knee space. Believable period joinery and four simple straight wooden legs around a generous unobstructed knee space. No additional drawers, extra panels on top or cabinets. Show the whole desk, all the way to the feet. Front-right three-quarter view at about 25 degrees elevation to see into the drawer.
```

<a id="r10"></a>
## [R10 文件夹](R10_文件夹_folder.png)

输入参考图为 [R02](R02_调查员房间_抽屉视野.png)。有索引耳的牛皮纸夹，封面、内页和背板有层次。资料文字留待作者提供。

```text
Use the supplied image of this room as the exact visual design and material reference. Create a standalone production concept render for the 3D artist of ONLY the requested object from the photograph. Remove the rest of the scene. A single clean product portrait, landscape 3:2, centered and entire, no clipping, fill 80 percent, solid slightly graduated charcoal slate grey seamless studio background underfoot, soft realistic contact shadow, warm grazing key from upper right and cool neutral rim. Exquisitely realistic path-traced game asset with crisp physical seams, period materials, restrained age and wear exactly as in this room, tactile detailing, all surfaces in focus, no logos, no words, no extra props, no hands, no labels, no arrows, no diagram or frames. ONLY the single closed, thin, horizontal ochre manila file folder from inside the drawer, viewed from a slightly elevated almost overhead three-quarter angle. Exactly one simple tab-shaped extension of its back cover toward the right of the far long edge, die-cut rounded corners, fine paper fibres, used but intact with subtly compressed edges, lightly creased ordinary buff heavy card. Include the barely visible edges of a few blank, unprinted papers inside it. Clean closed cover with plain broad unprinted surface for future materials. No identifying marks, strings, stamps, bindings, clips, inserts, card, drawer, desk, or writing.
```

<a id="r11"></a>
## [R11 名片背面](R11_名片_business-card.png)

输入参考图为 [R03](R03_调查员房间_固定机位.png)。电话旁独立摆放，卡面不填姓名或号码。位置和纸色待审。

```text
Use the supplied image of this room as the exact visual design and material reference. Create a standalone production concept render for the 3D artist of ONLY the requested object from the photograph. Remove the rest of the scene. A single clean product portrait, landscape 3:2, centered and entire, no clipping, fill 80 percent, solid slightly graduated charcoal slate grey seamless studio background underfoot, soft realistic contact shadow, warm grazing key from upper right and cool neutral rim. Exquisitely realistic path-traced game asset with crisp physical seams, period materials, restrained age and wear exactly as in this room, tactile detailing, all surfaces in focus, no logos, no words, no extra props, no hands, no labels, no arrows, no diagram or frames. Isolate and enlarge in macro ONLY the one unprinted ivory paper business card lying next to the phone in the reference. 90 x 54 mm with straight-cut square corners and convincingly thin cream cotton paper thickness 0.4mm. A single card, its blank rear face up, lying flat and tilted clockwise around 12 degrees on the dark studio floor. Close oblique view from 54 degrees above the ground. Restrained tactile tooth of the paper, subtle visible microfibers in the warm raking light. Keep the entire face absolutely clear for later application of the author's own artwork. NO graphic, border, imprint, number, line or lettering. No other sheets, absolutely no holder or stand.
```

<a id="r12"></a>
## [R12 台灯调暗](R12_调查员房间_暗灯.png)

输入参考图为 [R03](R03_调查员房间_固定机位.png)。对照 R03，看台灯光斑、电话轮廓与抽屉拉手。

```text
Edit this exact single 16:9 game environment image. Change ONLY the lighting state. The same old gooseneck lamp has been dimmed to about 8% of its current bulb output. Show a tiny low amber filament glow in its bulb and a much dimmer, softer pool of light on the ivory card. Deep, quiet and tense nighttime still, low-key. A faint petrol-green glow from the CRT now grazes the near edge of the keyboard and makes the left silhouette legible. Narrow specular highlights pick out the curved black receiver, metallic dial stop and the brass drawer pull in shadow. Preserve the hue of the walnut, the dim neutral dark fluted wall, the warm-cool contrast and camera exposure so the display and digits stand out and nothing is lost in total black. STRICTLY SAME shot, lens, framing, geometry, angle, desk, single business card, telephone with handset resting on cradle, lamp silhouette, fully closed drawer, keyboard and relative object placement. Do not add any light fixture or anything else. The timer should still glow with exactly "07:00" and the CRT should still be blank with only its small ivory block cursor in the upper left. No change to timer, no people, no writing, no bright overlays.
```

<a id="r13"></a>
## [R13 听筒提起](R13_电话_听筒提起.png)

输入参考图为 [R06](R06_拨轮电话_phone.png)。看提起后的听筒和叉簧间隙，以及卷线两端的连接。仅供结构观察。

```text
Edit the provided product shot of the black rotary phone, maintaining its precise vintage design. Make a faithful mechanical motion study in ONE still image without typography or diagrams. The one and only curved black Bakelite handset has been raised vertically approximately one handset thickness CLEAR ABOVE the two cradle hooks, held horizontally, floating with no visible hand. A complete band of empty background space must visibly separate the lifted handset silhouette from both now-empty prongs. The coiled receiver cord is still connected between left earpiece and left side of telephone base, now extended with gravity in a graceful continuous loop. Whole phone and whole receiver visible. Show the empty cradle and the small hook switch under it. Preserve the same casing wear, exact shape of receiver and base, the same cream rotary finger plate with EXACTLY TEN finger holes and a dark center cap, fixed metal finger stop, studio background and amber and cool lighting. The finger dial remains seated on its circular axis. Camera pulls back just enough for the lifted handset to fit and maintain breathing room above it. No duplicates, no second receiver, no detached cord, no disassembly of the base, no human figures, no marks or added text, no phone number.
```
