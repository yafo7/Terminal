# Terminal Seven · v0.66 出图记录

2026-12-22 使用内置 image_gen 生成，首要画风为[海岸 v03](../concepts/three-screens-v01/03-coast-side-v03.png)。保留原画的色块边缘和空间层次，按场景控制光源、色温和亮度。角色造型以项目内已有立绘为准。

## 文件说明

- 游戏实际使用 35 张故事画面、1 张桌面壁纸和 4 张新表情。按幕归档的同名 PNG 见各场景下的 `v066/`。对话立绘归入 `00_公共_角色立绘_Portraits/v066/`。
- 下列为生成时使用的英文原始指令。拼版文件名按左上、右上、左下、右下排列，使用 FFmpeg 无缩放切分。两张单图为 room 和 sky。初版拼图中的 cafe 与 badge 已分别由第 11 组画架、警徽连续性修订稿取代。第 11 组的参考图 1、3 分别为初版 cafe、badge。
- 运行时路径为 `web/public/tok/art/seven/` 和 `web/public/tok/art/portraits/`。原有三张 EyEball、drawer01 画作、其余立绘和道具模型沿用原文件。
- 正文以 [Terminal Seven](https://www.yuque.com/fyy777/bkge5e/ssqk5mur5ohbhltq) 为准。提示词仅用于制作画面，不能据此增写剧情或变更玩法。

## 1. room

room.png

参考图按传入顺序排列

- art/concepts/three-screens-v01/03-coast-side-v03.png
- web/public/tok/art/scenes/scene_fyy_room_day.png

```text
Use case: style-transfer. Produce ONE 16:9 full-bleed finished pixel art game background. Image 1 is the approved brushwork reference ONLY (no coast in this scene); image 2 is the current room, redesign its lighting, furnishing and humble architecture while preserving its layout. This is a dim cheap cramped old urban village rental of a struggling female art student. Daytime but thin grey cyan daylight reaches a messy unmade bed from a left window with curtains pulled apart showing ONLY a concrete wall very close outside. No sunshine. The visual hero is a horizontal amber glowing bar lamp above an orderly desk at 32% width (clear water glass on left, PC with dark monitor, drawing tablet to the right). A wooden easel with a canvas sits at 53%. Open worn wardrobe at 67% with visibly hanging clothes. Two distinct doors on right: lit doorway into a cool tiny tiled washroom at 81% and a closed dark front door with brass latch at 93%. Deep desaturated indigo teal shade, restrained mint window glints, warm honey pool of lamplight on the desk that breaks into square pixel clusters, lived-in, soulful. No vines or fancy decor. Fixed straight-on side view, ground horizontal at about 83%, no perspective distortion. Large quiet grouped flat color planes and sparse broken edges, stairstep pixel silhouettes, no contour strokes, avoid dithering, avoid realism, no noise, no black crush. Zero text, people, watermarks or interface.
```

## 2. sky

sky.png

参考图按传入顺序排列

- art/concepts/three-screens-v01/03-coast-side-v03.png

```text
Use case: illustration-story. One single 16:9 full-bleed very pale airy powder sky blue pixel art desktop wallpaper of clouds and sky ONLY for the old desktop computer of a narrative game. Use the reference for the quiet color planes and organic pixel cloud edges. Exceptionally restrained and iconic; almost all of the canvas is clear very pale robin egg blue sky. Drifting from the bottom right across the lower quarter, one beautiful billowing sunlit cumulus cloud mass, with intricate broken pixel silhouettes, ivory-white highlights and soft pale periwinkle, muted cyan and pale cornflower blue flat stepped shade clusters. A handful of loose white glints along the edges. Leave vast clean sky above and the left third plain pale blue for UI. No landscape, no objects, no water, no buildings, no people, no lines, no lettering, no UI, no frames, no noise.
```

## 3. home

bath.png · wash.png · ready.png · paint.png

参考图按传入顺序排列

- art/concepts/three-screens-v01/03-coast-side-v03.png
- web/public/tok/art/portraits/fyy_normal.png
- 本轮 room 原图

```text
Use case: illustration-story. ONE finished widescreen 16:9 pixel art game asset atlas. EXACT 2x2 grid, four distinct 16:9 panels touching at center, equal quadrants, no borders, margins or gutters. All quadrants are independent cinematic 2D full-bleed horizontal shots. Paint with beautiful luminous limited color pixel clusters, large untouched planes of color and calm broken edges as in the FIRST reference but vary mood with the scene. No outlines, NO smooth anime lineart, no gradients, no grain, no text or UI anywhere. Set in an ordinary Chinese city, not by the sea. Stage faces in the upper two thirds of each frame. Characters are original adults, respect costume identity and features from the individual reference portraits. Reference 2 is fyy, dark navy bob, little black cat ears, cream sweater. Reference 3 is the existing set; match this student's cheap rental closely.
TOP LEFT: Environment only, NO PEOPLE. Straight-on side view inside that tiny dark teal cheap tiled bathroom. On left a rectangular dull mirror (at x=26%) over a wall-mounted white sink, lights on; center a toiletries shelf above toilet; shower head, hose and tap on right at x=80%. No plants, no window.
TOP RIGHT: cinematic closer shot inside this bathroom. Fyy in cream sweater with a mint headband holding back her bangs leans over the sink splashing water on her face, droplets and fresh teal light.
BOTTOM LEFT: cinematic half shot, fyy dressed in cream sweater and teal shoulder bag by the wardrobe in that dim room ready to leave, amber reflections from bar lamp, eyes open, sleepy and wistful.
BOTTOM RIGHT: same room as reference 3 but now late at night. fyy is painting at her easel, hunched and dishevelled, lamp casts a single island of amber on her back, dozens of paintings and crumpled paper on floor, scribbled drawings fluttering across walls, shades of indigo.
```

## 4. inserts

wake.png · mirror.png · fall.png · reverse.png

参考图按传入顺序排列

- art/concepts/three-screens-v01/03-coast-side-v03.png
- web/public/tok/art/portraits/fyy_normal.png
- web/public/tok/art/portraits/sakura.png
- 本轮 room 原图
- 本轮 home 原图

```text
Use case: illustration-story. ONE finished widescreen 16:9 pixel art game asset atlas. EXACT 2x2 grid, four distinct 16:9 panels touching at center, equal quadrants, no borders, margins or gutters. All quadrants are independent cinematic 2D full-bleed horizontal shots. Paint with beautiful luminous limited color pixel clusters, large untouched planes of color and calm broken edges as in the FIRST reference but vary mood with the scene. No outlines, NO smooth anime lineart, no gradients, no grain, no text or UI anywhere. Set in an ordinary Chinese city, not by the sea. Stage faces in the upper two thirds of each frame. Characters are original adults, respect costume identity and features from the individual reference portraits. Image 2 fyy, an adult art student with dark navy short hair, little black cat ears and cream sweater. Image 3 her male friend Sakura, teal hooded jacket purple hair with small pink blossom. Image 4 the rental apartment, Image 5 bathroom and costume design.
TOP LEFT: morning in that same dark, cramped bedroom, the character fyy in her loose cream sweater awakes abruptly terrified, sitting bolt upright in ruffled white sheets, wide open eyes. Amber desk lamp far right behind, cold blue shade.
TOP RIGHT: A mirror closeup in that same dark teal-blue bathroom, still and quiet. Fyy looking tired directly at us in the wall mirror, cream sweater, no headband. Dim cool fluorescent light.
BOTTOM LEFT: at night on a Chinese city tenement rooftop, low angled view looking UP, a tiny dark silhouette of an adult construction worker in orange vest falling from the edge of scaffolding against a deep indigo night sky, yellow hardhat falling separately. No injury. Electric wires, edges of apartment roofs. Strong composition.
BOTTOM RIGHT: at the warm-lit singles mixer in a bar. Over-the-shoulder view across a round cafe table from the point of view of Sakura (back of purple hair on left, identifiable pink blossom and teal collar). He holds out a pale business card to fyy (navy cat ears and cream sweater) facing him with a shy expression. Warm amber rim lighting, deep blue window, festoon lights and crowd behind.
```

## 5. cafe

cafe.png · invite.png · cards.png · meeting.png

参考图按传入顺序排列

- art/concepts/three-screens-v01/03-coast-side-v03.png
- web/public/tok/art/portraits/fyy_normal.png
- web/public/tok/art/portraits/mako.png
- web/public/tok/art/portraits/sakura.png
- web/public/tok/art/portraits/ms_tian.png

```text
Use case: illustration-story. ONE final high resolution widescreen game sprite atlas, 16:9 canvas DIVIDED INTO A STRICT TWO BY TWO GRID, four equally sized edge-to-edge 16:9 pixel-art stills, seams exactly halfway horizontally and vertically, no gaps, no frames, no margins. Painted for a narrative pixel art game. In each quadrant use a full width cinematic composition with faces in the upper two thirds, establishing environment in background, bottom 24% unobtrusive. No typography, captions, speech, borders, numbers, letters, interface, watermarks. First reference shows the exact outline-free, airy stepped pixel brushwork and sparse dappled clusters to use. Do NOT repeat its location. Avoid smooth anime lineart, heavy outlines or 3D effects. Characters in reference portraits are original adult game characters; match expressions to scene, retain their colors, ethnicity, features, ears, hairstyle and clothes faithfully. Use restrained light, beautiful large shapes and emotional staging, varying palettes by time. Image 2 fyy (a female art student, navy bob and little navy cat ears, cream sweater), image 3 Mako (her female friend with warm brown skin and brown hair, rust fedora, coral jacket and tiny green pendant), image 4 Sakura (young man in teal hoodie, violet hair with a tiny pink blossom by his ear), image 5 elegant Ms Tian (lady with an up-do, pearl earring and ivory blazer).
TOP LEFT: warm sunny late morning in a cafe. Side view of fyy, Mako and Ms Tian sitting around a round table by a tall sunny window, four chairs, appreciating a painting. Small cups, glints of gold, soft green-blue street beyond the glass.
TOP RIGHT: SAME place, later: just Mako and fyy alone across the small round table, Mako cheerfully leaning in talking to her, fyy unsure; low grazing apricot afternoon sunlight.
BOTTOM LEFT: SAME place at night, crowded warm university singles party, teal window, amber hanging lamps, out of focus chatter; main characters Mako and fyy, Mako offering a fan of face down cards with patterned backs.
BOTTOM RIGHT: night. Warm table lamp, fyy on the LEFT facing right, introduced to Sakura on RIGHT facing left at the same round table. Handing over a pale business card. Rich cobalt shadows. Background mingling patrons.
```

## 6. alley

street.png · alone.png · static.png · together.png

参考图按传入顺序排列

- art/concepts/three-screens-v01/03-coast-side-v03.png
- web/public/tok/art/portraits/fyy_normal.png
- web/public/tok/art/portraits/sakura.png

```text
Use case: illustration-story. ONE finished widescreen 16:9 pixel art game asset atlas. EXACT 2x2 grid, four distinct 16:9 panels touching at center, equal quadrants, no borders, margins or gutters. All quadrants are independent cinematic 2D full-bleed horizontal shots. Paint with beautiful luminous limited color pixel clusters, large untouched planes of color and calm broken edges as in the FIRST reference but vary mood with the scene. No outlines, NO smooth anime lineart, no gradients, no grain, no text or UI anywhere. Set in an ordinary Chinese city, not by the sea. Stage faces in the upper two thirds of each frame. Characters are original adults, respect costume identity and features from the individual reference portraits. Image 2 fyy, female student with navy bob and small cat ears, cream sweater and teal shoulder bag. Image 3 Sakura, male with indigo hair and little pink blossom by ear, teal hoodie. An urban village of densely layered apartment facades, electrical wires and bamboo scaffolding. Side-scrolling orthographic flat side elevation, street goes LEFT TO RIGHT.
TOP LEFT: narrow crowded daytime alley. Small fyy striding briskly to right past busy delivery cyclists, passersby, construction workers. A few brilliant yellow shafts of sunlight hit the ground, the rest of the lower street is dark turquoise in overcast shade.
TOP RIGHT: same alley but still, deserted midnight. Amber glimmer of a single street lamp, tense contrast of deep navy shadows. fyy alone in profile walks right in center, looking up.
BOTTOM LEFT: from ground level, exact same alley at night. CLOSE INSERT SHOT of an adult construction worker's motionless hand and sleeve on ground, hint of a work boot further away, edges of hand and boot evaporating into scattered tiny flickering WHITE SQUARE DIGITAL PIXELS like an interrupted visual signal, crisp geometric cuts. Non-graphic, no injuries or gore. A yellow hardhat on its side.
BOTTOM RIGHT: wide shot. Same alley at night, fyy and Sakura walk together to the right under one amber street lamp, worried, with dark scaffolding behind. No other people.
```

## 7. police

police.png · apartment.png · arrest.png · cell.png

参考图按传入顺序排列

- art/concepts/three-screens-v01/03-coast-side-v03.png
- web/public/tok/art/portraits/sakura.png
- web/public/tok/art/portraits/gfish.png

```text
Use case: illustration-story. ONE finished widescreen 16:9 pixel art game asset atlas. EXACT 2x2 grid, four distinct 16:9 panels touching at center, equal quadrants, no borders, margins or gutters. All quadrants are independent cinematic 2D full-bleed horizontal shots. Paint with beautiful luminous limited color pixel clusters, large untouched planes of color and calm broken edges as in the FIRST reference but vary mood with the scene. No outlines, NO smooth anime lineart, no gradients, no grain, no text or UI anywhere. Set in an ordinary Chinese city, not by the sea. Stage faces in the upper two thirds of each frame. Characters are original adults, respect costume identity and features from the individual reference portraits. Image 2 Sakura (young man, indigo hair with tiny pink blossom on the side, teal jacket), image 3 GFish (male fish police officer, blue skin, navy uniform, yellow eyes and fin ears, gold shield on chest).
TOP LEFT: From the witness's seat, a bright clinical teal and white police questioning room, two seated policemen facing camera across desk, open notebook in front of each, a recording camera on tripod at one side. GFish is taking notes, other officer human. Stiff calm fluorescent daylight.
TOP RIGHT: A close side view of Sakura in his one-bedroom apartment at his PC, extremely surprised and gesturing with both hands in protest. Silver overcast afternoon light. Overcast city outside of wide window.
BOTTOM LEFT: In profile in a worn tenement hallway, Sakura restrained by GFish holding his arm, in front of a rusty green iron security door slightly ajar with a pale yellow wood door behind, eye contact, clear gold star shield on GFish's chest right of center. Dramatic angle. Deep petrol green in the shadows, single harsh amber light.
BOTTOM RIGHT: empty bleak dark navy teal holding cell, Sakura sitting ALONE on a wooden bench against the wall, dejected with his chin resting on hand, streaks of milky light through high barred window falling on him and the floor. Broad quiet cool shadows. Tiny squares of white digital static around a corner of the window.
```

## 8. ward

bed.png · jade.png · window.png · blank.png

参考图按传入顺序排列

- art/concepts/three-screens-v01/03-coast-side-v03.png
- web/public/tok/art/portraits/fyy_normal.png
- web/public/tok/art/portraits/mako.png

```text
Use case: illustration-story. ONE finished widescreen 16:9 pixel art game asset atlas. EXACT 2x2 grid, four distinct 16:9 panels touching at center, equal quadrants, no borders, margins or gutters. All quadrants are independent cinematic 2D full-bleed horizontal shots. Paint with beautiful luminous limited color pixel clusters, large untouched planes of color and calm broken edges as in the FIRST reference but vary mood with the scene. No outlines, NO smooth anime lineart, no gradients, no grain, no text or UI anywhere. Set in an ordinary Chinese city, not by the sea. Stage faces in the upper two thirds of each frame. Characters are original adults, respect costume identity and features from the individual reference portraits. Image 2 fyy (adult female artist with tousled dark navy bob and two tiny dark cat ears, cream sweater), image 3 Mako (her friend, brown skin, chestnut hair, rust hat and coral jacket with a small pale green jade pendant). They are in a quiet sanatorium room. Long strips of cool light, airy translucent pale silver-blue greens. A broad window overlooking a single leafy tree on the right, white iron hospital bed left. A mood of great tenderness, fragility and quiet sadness.
TOP LEFT: wide side view of Mako sitting at the bedside looking tearfully at fyy who lies in bed fully dressed, face turned towards the sunlit tree in the window. Shadows over bed, a few trembling spots of light.
TOP RIGHT: intimate, very close view of a small translucent pale celadon jade ring pendant on a red cord held gently by Mako's warm brown fingers in front of fyy's cream sweater. Soft luminous green bokeh, diagonal light and shade.
BOTTOM LEFT: late afternoon. Warm amber light touches the edges. fyy in cream sweater and jade necklace, sits painting at her wooden easel by the window on the right, Mako sits watching her from left. Both in profile, the canvas turned away from us.
BOTTOM RIGHT: reverse intimate close view looking over Mako’s rust hat in lower left, past fyy’s dark cat ears at a big artist easel holding an entirely BLANK WHITE CANVAS, centered slightly to right. A few white pixels flaking into the bleached daylight of the window. Absolutely nothing printed or painted on the canvas. No text anywhere in all four.
```

## 9. details

sale.png · knock.png · call.png · badge.png

参考图按传入顺序排列

- art/concepts/three-screens-v01/03-coast-side-v03.png
- web/public/tok/art/portraits/fyy_normal.png
- web/public/tok/art/portraits/sakura.png
- web/public/tok/art/portraits/gfish.png
- 本轮 police 原图

```text
Use case: illustration-story. ONE finished widescreen 16:9 pixel art game asset atlas. EXACT 2x2 grid, four distinct 16:9 panels touching at center, equal quadrants, no borders, margins or gutters. All quadrants are independent cinematic 2D full-bleed horizontal shots. Paint with beautiful luminous limited color pixel clusters, large untouched planes of color and calm broken edges as in the FIRST reference but vary mood with the scene. No outlines, NO smooth anime lineart, no gradients, no grain, no text or UI anywhere. Set in an ordinary Chinese city, not by the sea. Stage faces in the upper two thirds of each frame. Characters are original adults, respect costume identity and features from the individual reference portraits. Film inserts from the same story. Image 2 is female fyy (dark cat ears and navy bob, cream knit sweater). Image 3 is Sakura (male, teal hoodie, tousled indigo hair with pink blossom). Image 4 is the police officer Gfish in navy, blue skin, fin ears. Image 5 is color key of locations.
TOP LEFT: close crop on a cafe table in morning sun, an elegant woman's hand in ivory blazer cuff hands a small neat stack of rose colored banknotes across to an artist in cream sweater who is giving her a canvas painting, its wooden back faces us. Cups and glass, dappled green light, no faces and no writing anywhere.
TOP RIGHT: Sakura has just arrived at a shabby dim apartment block corridor; close view from behind showing his teal sleeve and hand knocking, fist raised on a rusty green security gate with a pale yellow wood door visible behind; he is on left. Amber light overhead, quiet petrol green shade.
BOTTOM LEFT: Inside the dark apartment, dishevelled and frightened fyy in 3/4 view hunched on her bed holding a smartphone to her ear, closing her eyes tightly; crumpled sketches in background. A strip of amber light and deep cool shadows.
BOTTOM RIGHT: dynamic low angle action closeup; in this same dark apartment corridor, Sakura in teal hoodie pinned face down to the ground by a navy police officer restraining him from behind. Focus on Sakura's outstretched hand in foreground gripping a small detached GOLD POLICE BADGE with a star. Small amber light from overhead on that metal. No blood.
```

## 10. city

campus.png · traffic.png · collapse.png · white.png

参考图按传入顺序排列

- art/concepts/three-screens-v01/03-coast-side-v03.png

```text
Use case: illustration-story. ONE finished widescreen 16:9 pixel art game asset atlas. EXACT 2x2 grid, four distinct 16:9 panels touching at center, equal quadrants, no borders, margins or gutters. All quadrants are independent cinematic 2D full-bleed horizontal shots. Paint with beautiful luminous limited color pixel clusters, large untouched planes of color and calm broken edges as in the FIRST reference but vary mood with the scene. No outlines, NO smooth anime lineart, no gradients, no grain, no text or UI anywhere. Set in an ordinary Chinese city, not by the sea. Stage faces in the upper two thirds of each frame. Characters are original adults, respect costume identity and features from the individual reference portraits. Wide environments. Meditative progressive collapse of a modern city as parts of the picture vanish into sharp-edged white digital signal noise like snowflakes. A change from ordinary to absolutely uncanny, no explosions, fire or violence. Sky gets darker then bleaches to white, NOT a sunny tropical postcard.
TOP LEFT: long slate-blue afternoon shadows on a green lawn in front of two university teaching buildings, stone university monument (no letters visible) in the center, an upper corner of it is beginning to disintegrate into a tiny patch of digital horizontal white pixels. Bands of low pale sunlight on stone.
TOP RIGHT: twilight view of a modern urban concrete overpass, central section erased into a ribbon of interference. Traffic jam both on and underneath the bridge, halted cars, brake lights, tiny silhouettes of people hesitating. Hazy copper sunset and dusty mauve blue city beyond.
BOTTOM LEFT: stormy ink blue night panoramic view of dark skyscrapers with city lights, very empty streets. Disturbing large MISSING middle floors cleanly erased across the buildings, floating geometry, irregular horizontal edges crackling with white digital pixel noise.
BOTTOM RIGHT: same city barely recognizable at the very end of destruction, lost in a vast wave of WHITE television noise. Pale teal ghost of the skyline visible through rough granular white squares fading to total white.
```

## 11. continuity

cafe.png · badge.png · fallen.png · bar.png

参考图按传入顺序排列

- web/public/tok/art/seven/cafe.png
- web/public/tok/art/scenes/drawer01.png
- web/public/tok/art/seven/badge.png
- web/public/tok/art/seven/alone.png
- web/public/tok/art/seven/reverse.png

```text
Produce one 16:9 wide pixel art GAME SPRITE ATLAS, exactly TWO BY TWO adjoining rectangles, equal width, equal height, straight 50% horizontal and vertical cuts. No padding no gutters or separators. Each panel is its own complete widescreen game frame. NO captions, letters, text, watermarks. Use the provided original in-game scenes as precise models, same original characters and hands, pixel art with visible squared pixels and carefully grouped crisp clusters, no outlines. Repaint as little as possible. Top left use image 1 exactly, the three at the cafe, but replace the tiny landscape on the table easel with an exact thumbnail of image 2 (the view down past the two hands, high terracotta town, library tower and white video static). No sea. Top right duplicate image 3 (man in teal hoodie held down by blue fish policeman) keep single detached gold badge ON THE GROUND by his hand as shown, REMOVE badge from blue coat. Have plain dark navy cloth on officer chest, NO second badge. Bottom left continuation of image 4, same dark night street same navy-haired cat eared girl. She stands frozen in shock at left third, looks down and to her right at a motionless adult construction worker lying on his side on pavement under lamplight across the lower right half of image in an orange safety vest and dark blue pants. Yellow hard hat lying nearby. Non-graphic, NO blood, no open wounds. Quiet and quite dark. Bottom right uses image 5 but earlier at the bar, before introductions have been made. A wider establishing view INTO the festive bar at night from BEHIND the same flower-haired boy in teal hoodie on far left, turned away from camera, empty hands in pockets. He looks towards a warmly lit round wooden table with a small amber desk lamp centered in frame. The cat eared girl waits alone on right of the table, shy and pensive. No card exchange yet. Crowd silhouettes in deep blue shadows, hanging amber lights like in image 5. Keep all four frames clearly distinct.
```

## 12. expressions

navi_angry.png · mako_crying.png · sakura_shocked.png · fyy_distant.png

参考图按传入顺序排列

- web/public/tok/art/portraits/navi_normal.png
- web/public/tok/art/portraits/mako.png
- web/public/tok/art/portraits/sakura.png
- web/public/tok/art/portraits/fyy_normal.png

```text
One square sprite sheet 2x2 of four PIXEL ART game headshots, all with identical flat solid dark midnight navy blue background #11263a covering the entire square. No borders, grid lines, gaps, typography, effects or props. Imagine four equal squares, aligned perfectly in a two by two square grid with cuts at exact 50%. Draw one of the provided characters per square in order. Preserve the original portraits EXACTLY as much as possible. Keep the exact pixel clusters of hair, clothes, identity, skin tone, size and camera angle. Only edit their FACIAL EXPRESSIONS. Deliberate visible square chunky pixel art with limited palettes like each sample, not polished anime. Each sprite occupies 90% of its own cell width, from just below top edge (entire head visible) to the bottom edge at chest. ALL four gaze slightly LEFT like their references. Top left: Reference 1 tiny teal fairy Navi with daisy in hair. Irritated & indignant with furrowed angry eyebrows, mouth open as if protesting. Top right: Reference 2 tan skin, brown hat, rust red cardigan Mako. Now crying very quietly with wet tears on her cheeks and worried sad brows and a trembling little frown, no smile. Bottom left: Reference 3 young man with pink sakura flower and teal jacket. Startled, golden eyes wide open, mouth open in astonishment. Bottom right: Reference 4 same pale exhausted young woman in white sweater with dark navy soft tousled hair, triangular cat ears. Staring blankly, numb, emotionally distant and dazed, a shadow over her eyes. No speech bubbles no symbols.
```
