using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEngine;

namespace TerminalOK.Examples.Editor
{
    // Procedural pixel art for the story: pictograms, props, faces, new cartridges.
    // Every image is drawn from the small maps below and written as PNG, so it can be edited or replaced by hand.
    public static class StoryArt
    {
        public const string Dir = ExampleSceneBuilder.Root + "/Art/Story/";
        public const string ResourcesDir = ExampleSceneBuilder.Root + "/Resources/";
        const string Bench = ExampleSceneBuilder.Root + "/Art/Workbench/";
        const string Coast = ExampleSceneBuilder.Root + "/Art/Coast/";
        const string Tide = ExampleSceneBuilder.Root + "/Art/Tide/";

        static readonly Dictionary<char, string> Palette = new Dictionary<char, string> {
            { 'k', "2F4A45" }, { 'w', "F6F0DE" }, { 'r', "E07B65" }, { 'y', "F2C55C" }, { 'b', "5AA6C8" }, { 'g', "78B060" },
            { 'G', "4E8A4A" }, { 'p', "E59AB0" }, { 'm', "9EDCCB" }, { 'M', "6FB8A6" }, { 'o', "B9774E" }, { 'O', "8A5638" },
            { 's', "A9B5AF" }, { 'S', "D9DDD6" }, { 'l', "B9A4D0" }, { 't', "3E8F8A" }, { 'e', "35E05A" }, { 'n', "1E2B28" },
        };

        public static readonly Dictionary<string, string[]> Glyphs = new Dictionary<string, string[]> {
            { "child", new[] { "....kk....", "...kkkk...", "...kwwk...", "....ww....", "...rrrr...", "..rrrrrr..", "...rrrr...", "...b..b...", "...b..b...", ".........." } },
            { "elder", new[] { "...SSSS...", "..SSSSSS..", "...wwww...", "....ww....", "...llll...", "..llllll.o", "..llllll.o", "...llll..o", "...k..k..o", ".........." } },
            { "cat", new[] { ".k.....k..", ".kk...kk..", ".kkkkkkk..", ".kykkkyk..", ".kkkkkkk..", "..kkkkk...", "..kkkkkk.k", "..kkkkkkkk", "..k.k.k.k.", ".........." } },
            { "bird", new[] { "..........", "k.......k.", ".kk...kk..", "...kwwk...", "....ww....", "....yy....", "..........", "..........", "..........", ".........." } },
            { "cursor", new[] { "..........", "..........", "...eeee...", "...eeee...", "...eeee...", "...eeee...", "...eeee...", "...eeee...", "..........", ".........." } },
            { "okb", new[] { "...mmmm...", "..mmmmmm..", ".mmmmmmmm.", ".mmkmmkmm.", ".mmmmmmmm.", ".mmkmmkmm.", ".mmmkkmmm.", "..mmmmmm..", "...mmmm...", ".........." } },
            { "okbflower", new[] { "...mmmm.w.", "..mmmmmwyw", ".mmmmmmmw.", ".mmkmmkmm.", ".mmmmmmmm.", ".mmkmmkmm.", ".mmmkkmmm.", "..mmmmmm..", "...mmmm...", ".........." } },
            { "house", new[] { "....rr....", "...rrrr...", "..rrrrrr..", ".rrrrrrrr.", "..wwwwww..", "..wbwwbw..", "..wwwwww..", "..wwkkww..", "..wwkkww..", ".........." } },
            { "school", new[] { "....yk....", "....kk....", "...rrrr...", "..rrrrrr..", ".wwwwwwww.", ".wbwbbwbw.", ".wwwwwwww.", ".wbwkkwbw.", ".wwwkkwww.", ".........." } },
            { "gate", new[] { "..........", "k.k.k.k.k.", "kkkkkkkkk.", "k.k.k.k.k.", "k.k.k.k.k.", "kkkkkkkkk.", "k.k.k.k.k.", "bbbbbbbbbb", ".bbbbbbbb.", ".........." } },
            { "island", new[] { "..........", "..........", "....gg....", "...gggg...", "..oooooo..", "bbbbbbbbbb", "bbbbbbbbbb", ".bbbbbbbb.", "..........", ".........." } },
            { "hospital", new[] { "..........", "....rr....", "....rr....", "..rrrrrr..", "..rrrrrr..", "....rr....", "....rr....", "..........", "..........", ".........." } },
            { "shore", new[] { "..........", "..........", "gg......gg", "ooo....ooo", "ooobbbbooo", "bbbbbbbbbb", "bbbbbbbbbb", "..........", "..........", ".........." } },
            { "bag", new[] { "..........", "...kkkk...", "...k..k...", "..tttttt..", "..tttttt..", "..tyyttt..", "..tttttt..", "..tttttt..", "..........", ".........." } },
            { "flower", new[] { "...w.w....", "..wwyww...", "...www....", "....g.....", "..g.g.....", "...gg.....", "....g.....", "....g.....", "..........", ".........." } },
            { "pot", new[] { "..........", "..........", "....g.....", "...ggg....", ".oooooooo.", "..oooooo..", "..oooooo..", "..oooooo..", "...oooo...", ".........." } },
            { "letter", new[] { "..........", ".wwwwwwww.", ".kwwwwwwk.", ".wkwwwwkw.", ".wwkwwkww.", ".wwwkkwww.", ".wwwwwwww.", ".wwwwwwww.", "..........", ".........." } },
            { "bell", new[] { "....kk....", "...yyyy...", "..yyyyyy..", "..yyyyyy..", "..yyyyyy..", ".yyyyyyyy.", "yyyyyyyyyy", "....kk....", "..........", ".........." } },
            { "boat", new[] { "....k.....", "....kw....", "....kww...", "....kwww..", "....k.....", "oooooooooo", ".oooooooo.", "..bbbbbb..", "..........", ".........." } },
            { "drawing", new[] { ".wwwwwwww.", ".wwwwwwww.", ".wwgggwww.", ".wgkgkgww.", ".wgggggww.", ".wwgwgwww.", ".wwwwwwww.", "..........", "..........", ".........." } },
            { "key", new[] { "..........", "..........", ".yyy......", "y...yyyyyy", "y...y..y.y", ".yyy......", "..........", "..........", "..........", ".........." } },
            { "mirror", new[] { "...ssss...", "..swwwws..", "..swbbws..", "..swwwws..", "...ssss...", "....oo....", "....oo....", "....oo....", "..........", ".........." } },
            { "seed", new[] { "..........", "...ooo....", "..ooooo...", "..ooooo...", "...ooo....", "....g.....", "...g......", "..........", "..........", ".........." } },
            { "sun", new[] { "y...y...y.", ".y..y..y..", "...yyy....", "y.yyyyy.y.", "..yyyyy...", "y.yyyyy.y.", "...yyy....", ".y..y..y..", "y...y...y.", ".........." } },
            { "rain", new[] { "..........", "...ssss...", ".ssssssss.", "ssssssssss", "..........", ".b..b..b..", "b..b..b...", ".b..b..b..", "..........", ".........." } },
            { "snow", new[] { "....b.....", ".b..b..b..", "..b.b.b...", "...bbb....", "bbbbbbbbb.", "...bbb....", "..b.b.b...", ".b..b..b..", "....b.....", ".........." } },
            { "wind", new[] { "..........", "sssssss...", "......ss..", "sssss..s..", ".......s..", "ssssssss..", "..........", "sssss.....", "..........", ".........." } },
            { "moon", new[] { "...yyy....", "..yy......", ".yy.......", ".yy.......", ".yy.......", ".yy.......", "..yy......", "...yyy....", "..........", ".........." } },
            { "wave", new[] { "..........", "..........", "..bb......", ".b..b...b.", "b....bbb..", "..........", "..bb......", ".b..b...b.", "b....bbb..", ".........." } },
            { "heart", new[] { "..........", ".rr...rr..", "rrrr.rrrr.", "rrrrrrrrr.", "rrrrrrrrr.", ".rrrrrrr..", "..rrrrr...", "...rrr....", "....r.....", ".........." } },
            { "tear", new[] { "....b.....", "....b.....", "...bbb....", "...bbb....", "..bbbbb...", "..bbwbb...", "..bbbbb...", "...bbb....", "..........", ".........." } },
            { "question", new[] { "...kkkk...", "..kk..kk..", "......kk..", ".....kk...", "....kk....", "....kk....", "..........", "....kk....", "..........", ".........." } },
            { "exclaim", new[] { "....kk....", "....kk....", "....kk....", "....kk....", "....kk....", "..........", "....kk....", "..........", "..........", ".........." } },
            { "zzz", new[] { "..........", ".....kkkk.", ".......k..", "......k...", ".....kkkk.", "kkk.......", "..k.......", ".k........", "kkk.......", ".........." } },
            { "cross", new[] { "..........", ".rr....rr.", "..rr..rr..", "...rrrr...", "....rr....", "...rrrr...", "..rr..rr..", ".rr....rr.", "..........", ".........." } },
            { "check", new[] { "..........", "........g.", ".......gg.", "......gg..", ".g...gg...", ".gg.gg....", "..ggg.....", "...g......", "..........", ".........." } },
            { "arrow", new[] { "..........", "..........", "......k...", "......kk..", "kkkkkkkkk.", "......kk..", "......k...", "..........", "..........", ".........." } },
            { "arrows", new[] { "..........", "..k....k..", ".kk....kk.", "kkkkkkkkkk", ".kk....kk.", "..k....k..", "..........", "..........", "..........", ".........." } },
            { "hourglass", new[] { ".kkkkkkk..", "..lllll...", "...lll....", "....l.....", "...lll....", "..lllll...", ".kkkkkkk..", "..........", "..........", ".........." } },
            { "tree", new[] { "...GGGG...", "..GGggGG..", ".GGggggGG.", ".GgggggGG.", "..GGggGG..", "....oo....", "....oo....", "...oooo...", "..........", ".........." } },
            { "rings", new[] { "..oooooo..", ".o......o.", "o..oooo..o", "o.o....o.o", "o.o.oo.o.o", "o.o....o.o", "o..oooo..o", ".o......o.", "..oooooo..", ".........." } },
            { "scissors", new[] { "..........", "s.......s.", ".s.....s..", "..s...s...", "...s.s....", "....s.....", "...r.r....", "..r...r...", "..rr.rr...", ".........." } },
            { "cup", new[] { "....g.....", "...gg.....", "....g.....", "..b.g.b...", "..bbbbb...", "..bbbbb...", "..bbbbb...", "...bbb....", "..........", ".........." } },
            { "soil", new[] { "..........", "..........", "..........", "..........", "...OOO....", "..OOOOO...", ".OOOOOOO..", "OOOOOOOOO.", "..........", ".........." } },
            { "window", new[] { "..........", ".wwwwwww..", ".wbbwbbw..", ".wbbwbbw..", ".wwwwwww..", ".wbbwbbw..", ".wbbwbbw..", ".wwwwwww..", "ooooooooo.", ".........." } },
            { "new", new[] { "....y.....", "....y.....", "..y.y.y...", "...yyy....", "yyyyyyyyy.", "...yyy....", "..y.y.y...", "....y.....", "....y.....", ".........." } },
            { "phone", new[] { "..........", ".kkkkkkk..", ".k.....k..", "kk.....kk.", "..kkkkk...", ".kkkkkkk..", ".kkkkkkk..", ".kkkkkkk..", "..........", ".........." } },
            { "ball", new[] { "..........", "...rrr....", "..rrwrr...", ".rrwwrrr..", ".rrrrrrr..", ".rrrrrrr..", "..rrrrr...", "...rrr....", "..........", ".........." } },
            { "bowl", new[] { "..........", "...s.s....", "....s.s...", "..........", "wwwwwwwww.", ".wwwwwww..", "..wwwww...", "...www....", "..........", ".........." } },
            { "note", new[] { "....kkkk..", "....k..k..", "....k..k..", "....k..k..", "..kkk.kk..", ".kkkkkkk..", ".kkk.kkk..", "..........", "..........", ".........." } },
            { "okbsleep", new[] { "...mmmm...", "..mmmmmm..", ".mmmmmmmm.", ".mmmmmmmm.", ".mkkmmkkm.", ".mmmmmmmm.", ".mmmkkmmm.", "..mmmmmm..", "...mmmm...", ".........." } },
            { "camera", new[] { "..........", "..........", ".kkkkk..k.", ".kwwwk.kk.", ".kwwwkkkk.", ".kwwwk.kk.", ".kkkkk..k.", "..........", "..........", ".........." } },
            { "left", new[] { "..........", "......k...", ".....kk...", "....kkk...", "...kkkk...", "....kkk...", ".....kk...", "......k...", "..........", ".........." } },
            { "right", new[] { "..........", "...k......", "...kk.....", "...kkk....", "...kkkk...", "...kkk....", "...kk.....", "...k......", "..........", ".........." } },
            { "maximize", new[] { "..........", ".kkkkkkkk.", ".k......k.", ".k......k.", ".k......k.", ".k......k.", ".k......k.", ".kkkkkkkk.", "..........", ".........." } },
            { "terminal", new[] { "nnnnnnnnnn", "n........n", "n.e......n", "n..e.....n", "n.e......n", "n...eee..n", "n........n", "nnnnnnnnnn", "..........", ".........." } },
            { "hangup", new[] { "..........", "..........", "..rrrrrr..", ".rrrrrrrr.", "rr......rr", "rr..rr..rr", "..........", "..........", "..........", ".........." } },
            { "shell", new[] { "...kkkk...", "..kwwwwk..", ".kwppwwwk.", "kwppwwpwwk", "kwpwwppwwk", ".kwwwwppk.", "..kwwwwk..", "...kkkk...", "..........", ".........." } },
            { "keycap", new[] { "..........", ".ssssssss.", ".swwwwwws.", ".swwwwwks.", ".swwkwwks.", ".swkkkkks.", ".swwkwwws.", ".ssssssss.", "..........", ".........." } },
            { "card42", new[] { "..........", ".kkkkkkkk.", ".kmmmmmmk.", ".kmkmmkkm.", ".kmkkmmkm.", ".kmmkmmkm.", ".kmmmmmmk.", ".kkkkkkkk.", "..........", ".........." } },
        };

        static readonly Dictionary<string, string[]> Props = new Dictionary<string, string[]> {
            { "Pot0", new[] { "..........", "..........", "..........", "..........", "..........", ".oooooooo.", "..oooooo..", "..oooooo..", "..oooooo..", "...oooo..." } },
            { "Pot1", new[] { "..........", "..........", "..........", "....g.....", "....g.....", ".oooooooo.", "..oooooo..", "..oooooo..", "..oooooo..", "...oooo..." } },
            { "Pot2", new[] { "..........", "..........", "...g.g....", "....g.....", "....g.....", ".oooooooo.", "..oooooo..", "..oooooo..", "..oooooo..", "...oooo..." } },
            { "Pot3", new[] { "..........", "..gg.gg...", "..ggggg...", "...ggg....", "....g.....", ".oooooooo.", "..oooooo..", "..oooooo..", "..oooooo..", "...oooo..." } },
            { "Pot4", new[] { "....p.....", "..gg.gg...", "..ggggg...", "...ggg....", "....g.....", ".oooooooo.", "..oooooo..", "..oooooo..", "..oooooo..", "...oooo..." } },
            { "Pot5", new[] { ".w.w.w....", "wywwywwy..", ".wgwgwg...", "..ggggg...", "....g.....", ".oooooooo.", "..oooooo..", "..oooooo..", "..oooooo..", "...oooo..." } },
            { "PotBlue", new[] { ".w.w.w....", "wywwywwy..", ".wgwgwg...", "..ggggg...", "....g.....", ".bbbbbbbb.", "..bsbbbb..", "..bbsbbb..", "..bbbsbb..", "...bbbb..." } },
            { "PotBlueWhole", new[] { "..........", "..........", "....g.....", "...ggg....", "....g.....", ".bbbbbbbb.", "..bbbbbb..", "..bbbbbb..", "..bbbbbb..", "...bbbb..." } },
            { "Shard", new[] { "....", ".bb.", "bbb.", ".b.." } },
            { "Cup", new[] { "....g.", "...gg.", "....g.", "b.g.b.", "bbbbb.", "bbbbb.", ".bbb.." } },
            { "Scarf", new[] { "rrrrrrrrrr", "rwrrwrrwrr", "rrrrrrrrrr", "........rr", "........rw" } },
            { "Bowl", new[] { "..s.s...", "...s.s..", "wwwwwwww", ".wwwwww.", "..wwww.." } },
            { "Leaf", new[] { ".gg.", "gggg", ".gg.", "..g." } },
            { "Seed", new[] { ".oo.", "oooo", ".oo." } },
            { "Sapling", new[] { "..g.g...", "...g....", ".gggg...", "...g....", "...g....", "..OOO..." } },
            { "Branch", new[] { "..............g.", ".............ggg", "OOOOOOOOOOOOOOg.", "..OOO.....O.....", "...........O...." } },
            { "Buoy", new[] { "..k...", ".rrr..", "rwwwr.", "rrrrr.", "sssss." } },
            { "Light", new[] { ".yy.", "yyyy", "yyyy", ".yy." } },
            { "Flash", new[] { "..w..", ".www.", "wwwww", ".www.", "..w.." } },
            { "Curtain", new[] { "llllll", "lplplp", "llllll", "lplplp", "llllll", "lplplp", "llllll", "lplplp" } },
            { "Gull0", new[] { "....................", "..............kk....", ".............kwwkyy.", "...ssss.....wwwwk...", "..sssssssswwwwwww...", ".k.ssssswwwwwwww....", "......wwwwwwww......", ".........ss........." } },
            { "Gull1", new[] { ".....k..............", "......ss.......kk....", ".......sss....kwwkyy", "........sss..wwwwk..", ".........sswwwwwww..", "......wwwwwwwwww....", ".....wwwwwwwwww.....", "........wwwww......." } },
            { "Bell", new[] { ".....kk.....", "....yyyy....", "...yyyyyy...", "...yyyyyy...", "..yyyyyyyy..", "..yyyyyyyy..", "..yyyyyyyy..", ".yyyyyyyyyy.", "yyyyyyyyyyyy", ".....kk....." } },
            { "Boat", new[] { "........k...........", "........kww.........", "........kwww........", "........kwwww.......", "........k...........", "oooooooooooooooooo..", ".oOoOoOoOoOoOoOoo...", "..oooooooooooooo...." } },
            { "Keys", new[] { "yyy.....", "y.yyyyyy", "yyy..y.y" } },
            { "Swing", new[] { "k..........k", "k..........k", "k..........k", "k..........k", "k..........k", "k..........k", "k..........k", "k..........k", "k..........k", "k..........k", "k..........k", "k..........k", "k..........k", "k..........k", "k..........k", "k..........k", "k..........k", "k..........k", "k..........k", "k..........k", "k..........k", "k..........k", "k..........k", "oooooooooooo", "OOOOOOOOOOOO" } },
            { "Pixel", new[] { "w" } },
        };

        public static void Generate()
        {
            Directory.CreateDirectory(Dir);
            Directory.CreateDirectory(ResourcesDir);
            foreach (var g in Glyphs) Save(Dir + "Glyph_" + g.Key + ".png", Draw(g.Value, 10, 10, 1));
            foreach (var p in Props) Save(Dir + p.Key + ".png", Draw(p.Value, 0, 0, 1));
            Save(Dir + "Fog.png", Fog());
            Save(Dir + "Bezel.png", Bezel());
            Save(Dir + "CatPovMask.png", PovMask(true));
            Save(Dir + "PovFrame.png", PovMask(false));
            Save(Dir + "Ring.png", Ring());
            Save(Dir + "Glow.png", Glow());
            Save(Dir + "Mud.png", Solid(32, 8, "8A6A4E"));
            Save(Dir + "Water.png", Solid(32, 8, "5FB9C2"));
            FaceArt();
            ContactFaces();
            Chips();
            Recolors();
            AssetDatabase.Refresh();
            ImportAll();
            BuildGlyphSet();
            AssetDatabase.SaveAssets();
        }

        static Color Hex(string s) { ColorUtility.TryParseHtmlString("#" + s, out var c); return c; }
        static Texture2D Draw(string[] rows, int w, int h, int scale)
        {
            if (w == 0) w = rows.Max(r => r.Length);
            if (h == 0) h = rows.Length;
            var tex = new Texture2D(w * scale, h * scale, TextureFormat.RGBA32, false);
            var clear = new Color(0, 0, 0, 0);
            for (int y = 0; y < h; y++)
                for (int x = 0; x < w; x++) {
                    char c = y < rows.Length && x < rows[y].Length ? rows[y][x] : '.';
                    var col = Palette.TryGetValue(c, out var hex) ? Hex(hex) : clear;
                    for (int sy = 0; sy < scale; sy++) for (int sx = 0; sx < scale; sx++)
                        tex.SetPixel(x * scale + sx, (h - 1 - y) * scale + sy, col);
                }
            tex.Apply();
            return tex;
        }
        static void Save(string path, Texture2D tex) { File.WriteAllBytes(path, tex.EncodeToPNG()); Object.DestroyImmediate(tex); }
        static Texture2D Solid(int w, int h, string hex)
        {
            var t = new Texture2D(w, h, TextureFormat.RGBA32, false);
            var c = Hex(hex);
            for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) t.SetPixel(x, y, c);
            t.Apply(); return t;
        }
        // Broken-edged fog bank: calm middle, scattered clusters at the edges.
        static Texture2D Fog()
        {
            int w = 96, h = 32;
            var t = new Texture2D(w, h, TextureFormat.RGBA32, false);
            var rng = new System.Random(7);
            var c = Hex("EEF2EA");
            for (int y = 0; y < h; y++)
                for (int x = 0; x < w; x++) {
                    float dx = (x - w / 2f) / (w / 2f), dy = (y - h / 2f) / (h / 2f);
                    float d = dx * dx + dy * dy * 1.6f;
                    float cluster = (float)rng.NextDouble();
                    float a = d < .45f ? 1 : d < 1 ? (cluster > d * .9f ? 1 : 0) : 0;
                    t.SetPixel(x, y, new Color(c.r, c.g, c.b, a));
                }
            t.Apply(); return t;
        }
        // The rounded inside of an old television screen.
        static Texture2D Bezel()
        {
            int w = 320, h = 180, frame = 10, radius = 22;
            var t = new Texture2D(w, h, TextureFormat.RGBA32, false);
            var dark = Hex("1E2B28"); var lip = Hex("33453F");
            for (int y = 0; y < h; y++)
                for (int x = 0; x < w; x++) {
                    int ix = Mathf.Clamp(x, frame + radius, w - frame - radius - 1), iy = Mathf.Clamp(y, frame + radius, h - frame - radius - 1);
                    float d = Vector2.Distance(new Vector2(x, y), new Vector2(ix, iy));
                    Color col = d > radius + 2 ? dark : d > radius ? lip : new Color(0, 0, 0, 0);
                    if (col.a == 0 && d > radius - 6) col = new Color(.1f, .15f, .14f, .25f * (d - radius + 6) / 6);
                    t.SetPixel(x, y, col);
                }
            t.Apply(); return t;
        }
        static Texture2D Glow()
        {
            int s = 16;
            var t = new Texture2D(s, s, TextureFormat.RGBA32, false);
            for (int y = 0; y < s; y++) for (int x = 0; x < s; x++) {
                float d = Vector2.Distance(new Vector2(x + .5f, y + .5f), new Vector2(s / 2f, s / 2f)) / (s / 2f);
                t.SetPixel(x, y, new Color(1, .95f, .75f, d < .45f ? .9f : d < 1 ? (((x + y) % 2 == 0) ? .5f : .2f) * (1 - d) * 2 : 0));
            }
            t.Apply(); return t;
        }
        // Soft rounded eye-view vignette for Seeing video calls; cat mode adds subtle cozy ear silhouettes at top corners.
        static Texture2D PovMask(bool cat)
        {
            int w = 320, h = 180;
            var t = new Texture2D(w, h, TextureFormat.RGBA32, false);
            var dark = Hex("162220");
            for (int y = 0; y < h; y++)
                for (int x = 0; x < w; x++) {
                    float nx = (x - w * .5f) / (w * .5f), ny = (y - h * .5f) / (h * .5f);
                    float r = Mathf.Sqrt(nx * nx * .92f + ny * ny * 1.08f);
                    float a = Mathf.Clamp01((r - (cat ? .82f : .92f)) / (cat ? .42f : .35f)) * (cat ? .72f : .42f);
                    if (cat && y > h - 38) {
                        // Subtle cat-ear silhouettes at upper-left and upper-right edges.
                        float lx = Mathf.Abs(x - 42), rx = Mathf.Abs(x - (w - 42));
                        float ear = Mathf.Min(lx, rx);
                        float ry = (h - 1 - y) / 38f;
                        if (ear < 34 * (1 - ry * .85f)) a = Mathf.Max(a, .65f * (1 - ry));
                    }
                    t.SetPixel(x, y, new Color(dark.r, dark.g, dark.b, a));
                }
            t.Apply(); return t;
        }
        // Crisp pixel ring used for the video-call ringing waves.
        static Texture2D Ring()
        {
            int s = 64;
            var t = new Texture2D(s, s, TextureFormat.RGBA32, false);
            var c = Hex("9EDCCB");
            for (int y = 0; y < s; y++) for (int x = 0; x < s; x++) {
                float d = Vector2.Distance(new Vector2(x + .5f, y + .5f), new Vector2(s * .5f, s * .5f));
                float a = d >= 25 && d <= 29 ? 1 : 0;
                t.SetPixel(x, y, new Color(c.r, c.g, c.b, a));
            }
            t.Apply(); return t;
        }

        static void FaceArt()
        {
            string[] face = {
                "........mmmmmmmm........", "......mmmmmmmmmmmm......", "....mmmmmmmmmmmmmmmm....", "...mmmmmmmmmmmmmmmmmm...",
                "..mmmmmmmmmmmmmmmmmmmm..", "..mmmmmmmmmmmmmmmmmmmm..", ".mmmmmmmmmmmmmmmmmmmmmm.", ".mmmmmmmmmmmmmmmmmmmmmm.",
                "mmmmmmmmmmmmmmmmmmmmmmmm", "mmmmmmmmmmmmmmmmmmmmmmmm", "mmmmmmmmmmmmmmmmmmmmmmmm", "mmmmmmmmmmmmmmmmmmmmmmmm",
                "mmmmmmmmmmmmmmmmmmmmmmmm", "mmmmmmmmmmmmmmmmmmmmmmmm", "mmmmmmmmmmmmmmmmmmmmmmmM", "MmmmmmmmmmmmmmmmmmmmmmmM",
                ".MmmmmmmmmmmmmmmmmmmmmM.", ".MMmmmmmmmmmmmmmmmmmmMM.", "..MMmmmmmmmmmmmmmmmmMM..", "..MMMmmmmmmmmmmmmmmMMM..",
                "...MMMMmmmmmmmmmmMMMM...", "....MMMMMMMMMMMMMMMM....", "......MMMMMMMMMMMM......", "........MMMMMMMM........" };
            Save(Dir + "OkbFace.png", Draw(face, 0, 0, 1));
            Save(Dir + "OkbEye.png", Draw(new[] { "kk", "kk", "kk" }, 0, 0, 1));
            Save(Dir + "OkbMouthIdle.png", Draw(new[] { "......", ".kkkk.", "......" }, 0, 0, 1));
            Save(Dir + "OkbMouthHappy.png", Draw(new[] { "k....k", ".kkkk.", "......" }, 0, 0, 1));
            Save(Dir + "OkbMouthOpen.png", Draw(new[] { "..kk..", ".k..k.", "..kk.." }, 0, 0, 1));
            Save(Dir + "OkbFlower.png", Draw(new[] { "..w....", ".www.w.", "wwywwww", ".wwyww.", "..www..", "...w...", "......." }, 0, 0, 1));
            // Portrait written next to her letter outside: the face, two eyes, a smile and the flower.
            var rows = face.Select(r => r.ToCharArray()).ToArray();
            void Put(int x, int y, string[] m) { for (int j = 0; j < m.Length; j++) for (int i = 0; i < m[j].Length; i++) if (m[j][i] != '.') rows[y + j][x + i] = m[j][i]; }
            Put(7, 9, new[] { "kk", "kk", "kk" }); Put(15, 9, new[] { "kk", "kk", "kk" }); Put(9, 14, new[] { "k....k", ".kkkk." });
            var big = rows.Select(r => new string(r)).ToList();
            var withFlower = big.Select(r => r + "........").ToList();
            string[] fl = { "..w....", ".www.w.", "wwywwww", ".wwyww.", "..www..", "...w...", "......." };
            for (int j = 0; j < fl.Length; j++) { var arr = withFlower[j].ToCharArray(); for (int i = 0; i < fl[j].Length; i++) if (fl[j][i] != '.') arr[22 + i] = fl[j][i]; withFlower[j] = new string(arr); }
            Save(ResourcesDir + "OkbPortrait.png", Draw(withFlower.ToArray(), 0, 0, 8));
        }

        static void ContactFaces()
        {
            string[] Circle(char skin, char hair, char hat) => new[] {
                "....hhhh....".Replace('h', hat), "..hhhhhhhh..".Replace('h', hat), ".hhhhhhhhhh.".Replace('h', hair), ".hssssssssh.".Replace('h', hair).Replace('s', skin),
                "hsskssskssh.".Replace('h', hair).Replace('s', skin), "hssssssssssh".Replace('h', hair).Replace('s', skin), ".ssssrrssss.".Replace('s', skin),
                ".ssssssssss.".Replace('s', skin), "..ssssssss..".Replace('s', skin), "....ssss....".Replace('s', skin) };
            Save(Dir + "FaceGrandma.png", Draw(Circle('w', 'S', 'S'), 0, 0, 1));
            Save(Dir + "FaceXiaoman.png", Draw(Circle('w', 'k', 'y'), 0, 0, 1));
            Save(Dir + "FaceZhou.png", Draw(Circle('o', 's', 'b'), 0, 0, 1));
            Save(Dir + "FaceAiyan.png", Draw(Circle('w', 'k', 'k'), 0, 0, 1));
            Save(Dir + "FaceTree.png", Draw(Glyphs["tree"], 0, 0, 1));
            Save(Dir + "FaceDot.png", Draw(new[] { "....", ".ss.", ".ss.", "...." }, 0, 0, 1));
            Save(Dir + "FaceOkb.png", Draw(Glyphs["okb"], 0, 0, 1));
            Save(Dir + "MarkDrawer.png", Draw(new[] {
                "............................", "..yyyyyyyyyy................", ".yyyyyyyyyyyy...............", ".yyyyyyyyyyyyyyyyyyyyyyyyy..",
                ".ywwwwwwwwwwwwwwwwwwwwwwwy..", ".yoooooooooooooooooooooooy..", ".yoooooooooooooooooooooooy..", ".yoooooooooooooooooooooooy..",
                ".yoooooooooooooooooooooooy..", ".yoooooooooooooooooooooooy..", ".yoooooooooooooooooooooooy..", ".yyyyyyyyyyyyyyyyyyyyyyyyy..",
                "............................", "............................" }, 0, 0, 1));
            Save(Dir + "TrashEmpty.png", Draw(new[] {
                "......kkkkkk......", ".....kssssssk.....", "..kkkkkkkkkkkkkk..", ".kssssssssssssssk.", "..kkkkkkkkkkkkkk..",
                "...kssssssssssk...", "...kskssssskssk...", "...kskssskssskk...", "...kskssskssskk...", "...kskssskssskk...",
                "...kskssskssskk...", "...kskssskssskk...", "...kskssskssskk...", "...kskssskssskk...", "...kssssssssssk...",
                "....kkkkkkkkkk...." }, 0, 0, 1));
            Save(Dir + "TrashFull.png", Draw(new[] {
                "....ww..y..ww.....", "...wwwwyywwwww....", "..kkwwkwwkwwkkkk..", ".kssssssssssssssk.", "..kkkkkkkkkkkkkk..",
                "...kssssssssssk...", "...kskssssskssk...", "...kskssskssskk...", "...kskssskssskk...", "...kskssskssskk...",
                "...kskssskssskk...", "...kskssskssskk...", "...kskssskssskk...", "...kskssskssskk...", "...kssssssssssk...",
                "....kkkkkkkkkk...." }, 0, 0, 1));
            Save(Dir + "FileJunk.png", Draw(new[] {
                "..kkkkkkkkkk......", ".kwwwwwwwwwwk.....", ".kwsswwwwwwksk....", ".kwwwwsswwwkssk...", ".kwwwwwwwwwwkk....",
                ".kwrrwwwrrwwwk....", ".kwwrrwrrwwwwk....", ".kwwwrrrwwwwwk....", ".kwwrrwrrwwwwk....", ".kwrrwwwrrwwwk....",
                ".kwwwwsswwwwwk....", ".kwsssswwwwwwk....", ".kwwwwwwwwwwwk....", "..kkkkkkkkkkk....." }, 0, 0, 1));
            Save(Dir + "FileParcel.png", Draw(new[] {
                ".....rr..rr.......", "....rrrrrrrr......", "..oooorrrroooo....", ".oooooooooooooo...", ".oooorrrrrroooo...",
                ".oooooooooooooo...", ".ooooyyyyyyoooo...", ".oooorrrrrroooo...", ".oooooooooooooo...", ".oooorrrrrroooo...",
                ".oooooooooooooo...", ".oooooooooooooo...", "..oooooooooooo...." }, 0, 0, 1));
            Save(Dir + "FileNote.png", Draw(new[] {
                "..kkkkkkkkkk......", ".kyyyyyyyyyyk.....", ".kyyyyyyyyyksk....", ".kyykkkkkyykssk...", ".kyyyyyyyyyykk....",
                ".kyykkkkyyyyyk....", ".kyyyyyyyyyyyk....", ".kyykkkkkkyyyk....", ".kyyyyyyyyyyyk....", ".kyykkkyyrrryk....",
                ".kyyyyyyyrrryk....", ".kyyyyyyyyyyyk....", "..kkkkkkkkkkk....." }, 0, 0, 1));
            Save(Dir + "FileTheme.png", Draw(new[] {
                "..kkkkkkkkkkkk....", ".kmmmmttttbbbbk...", ".kmmmmttttbbbbk...", ".kmmmmttttbbbbk...", ".kmmmmttttbbbbk...",
                ".kyyyyooooggggk...", ".kyyyyooooggggk...", ".kyyyyooooggggk...", ".kyyyyooooggggk...", ".kwwwwwwwwwwwwk...",
                ".kwwwwwwwwwwwwk...", "..kkkkkkkkkkkk...." }, 0, 0, 1));
            Save(Dir + "MarkBoard.png", Draw(new[] {
                "............................", "..oooooooooooooooooooooooo..", "..oyyyyyyyyyyyyyyyyyyyyyyo..", "..oyrwwwwyyyywwwwwyyyyyyyo..",
                "..oywwwwwyyyywwwwwyywwwwyo..", "..oywwwwwyyyywwwwwyywwwwyo..", "..oywwwwwyyyyyyyyyyywwwwyo..", "..oyyyyyyyyyyyyyyyyyyyyyyo..",
                "..oyyyyywwwwwyyyyrwwwwyyyo..", "..oyyyyywwwwwyyyywwwwwyyyo..", "..oyyyyywwwwwyyyywwwwwyyyo..", "..oyyyyyyyyyyyyyyyyyyyyyyo..",
                "..oooooooooooooooooooooooo..", "............................" }, 0, 0, 1));
            Save(Dir + "MarkInternet.png", Draw(new[] {
                "............................", "......................e.....", "....................e...e...", "......................e.....",
                "...wwwwwwwwwwwwwwwwww.......", "...wkwwwwwwwwwwwwwwkw.......", "...wwkwwwwwwwwwwwwkww.......", "...wwwkwwwwwwwwwwkwww.......",
                "...wwwwkkwwwwwwkkwwww.......", "...wwwwwwkkkkkkwwwwww.......", "...wwwwwwwwwwwwwwwwww.......", "...wwwwwwwwwwwwwwwwww.......",
                "...wwwwwwwwwwwwwwwwww.......", "............................" }, 0, 0, 1));
            Save(Dir + "MarkSeeing.png", Draw(new[] {
                "............................", "..........wwwwwwww..........", "......wwww........wwww......", "....ww......bbbb......ww....",
                "...w.......bbkkbb.......w...", "..w........bkkkkb........w..", "...w.......bbkkbb.......w...", "....ww......bbbb......ww....",
                "......wwww........wwww......", "..........wwwwwwww..........", "............................" }, 0, 0, 1));
            Save(Dir + "MarkHarness.png", Draw(new[] {
                "............................", "...ssssssssssssssssssssss....", "...s.yy...............s......", "...ssssssssssssssssssssss....",
                "...s...........bb.....s.....", "...ssssssssssssssssssssss....", "...s.......ww.........s.....", "...ssssssssssssssssssssss....",
                "...s.................ll.....", "...ssssssssssssssssssssss....", "............................" }, 0, 0, 1));
            Save(Dir + "Bubble9.png", Draw(new[] {
                "...wwwwwwwwww...", "..wwwwwwwwwwww..", ".wwwwwwwwwwwwww.", "wwwwwwwwwwwwwwww", "wwwwwwwwwwwwwwww", "wwwwwwwwwwwwwwww",
                "wwwwwwwwwwwwwwww", "wwwwwwwwwwwwwwww", "wwwwwwwwwwwwwwww", "wwwwwwwwwwwwwwww", "wwwwwwwwwwwwwwww", "wwwwwwwwwwwwwwww",
                "wwwwwwwwwwwwwwww", ".wwwwwwwwwwwwww.", "..wwwwwwwwwwww..", "...wwwwwwwwww..." }, 0, 0, 1));
            Save(Dir + "Dot.png", Draw(new[] { "..rrrr..", ".rrrrrr.", "rrrrrrrr", "rrrrrrrr", "rrrrrrrr", "rrrrrrrr", ".rrrrrr.", "..rrrr.." }, 0, 0, 1));
            Save(Dir + "StampCheck.png", Draw(Glyphs["check"], 0, 0, 1));
            Save(Dir + "StampHeart.png", Draw(Glyphs["heart"], 0, 0, 1));
            Save(Dir + "Card.png", Solid(4, 4, "F3EBD3"));
            Save(Dir + "Cover.png", Solid(4, 4, "8FA393"));
        }

        // New cartridges drawn on the existing sun cartridge, so they share its body.
        static void Chips()
        {
            var source = new Texture2D(2, 2);
            source.LoadImage(File.ReadAllBytes(Bench + "ChipSun.png"));
            Chip(source, "ChipWindEast", "8FC1B5", new[] { "..........", "sssssss...", "......ss..", "sssss..s..", ".......s..", "ssssssss..", "......k...", ".kkkkkkkk.", "......k..." });
            Chip(source, "ChipWindWest", "8FC1B5", new[] { "..........", "...sssssss", "..ss......", "..s..sssss", "..s.......", "..ssssssss", "...k......", ".kkkkkkkk.", "...k......" });
            Chip(source, "ChipMoon", "9AA7D4", Glyphs["moon"]);
            Object.DestroyImmediate(source);
            Save(Bench + "MarkAir.png", Draw(new[] { "............................", "....ssssssss................", "...........ss...............", "...sssssss..s.......b........", "............s.....b.b.b......", "...ssssssssss......bbb.......", "................bbbbbbbbb....", "...................bbb.......", "..................b.b.b......", "....................b........" }, 0, 0, 1));
        }
        static void Chip(Texture2D src, string name, string stripe, string[] icon)
        {
            var t = new Texture2D(src.width, src.height, TextureFormat.RGBA32, false);
            t.SetPixels(src.GetPixels()); t.Apply();
            // Screen area: find the dark teal region in the middle; repaint it, then draw the icon centered.
            Color screen = src.GetPixel(src.width / 2 + 14, src.height / 2 + 14);
            Color sunColor = Hex("F2C55C");
            int minX = int.MaxValue, minY = int.MaxValue, maxX = 0, maxY = 0;
            for (int y = 0; y < t.height; y++) for (int x = 0; x < t.width; x++) {
                var c = t.GetPixel(x, y);
                if (Near(c, screen, .06f)) { minX = Mathf.Min(minX, x); maxX = Mathf.Max(maxX, x); minY = Mathf.Min(minY, y); maxY = Mathf.Max(maxY, y); }
            }
            if (minX > maxX) { minX = 22; maxX = 60; minY = 20; maxY = 56; }
            for (int y = minY; y <= maxY; y++) for (int x = minX; x <= maxX; x++) {
                var c = t.GetPixel(x, y);
                if (c.a > .5f && !Near(c, screen, .06f) && c.r > .6f && c.g > .45f && c.b < .7f) t.SetPixel(x, y, screen);
            }
            int scale = 2, iw = icon.Max(r => r.Length) * scale, ih = icon.Length * scale;
            int ox = (minX + maxX) / 2 - iw / 2, oy = (minY + maxY) / 2 - ih / 2;
            for (int j = 0; j < icon.Length; j++) for (int i = 0; i < icon[j].Length; i++) {
                if (!Palette.TryGetValue(icon[j][i], out var hex)) continue;
                var col = Hex(hex);
                if (icon[j][i] == 'k') col = Hex("F6F0DE");
                for (int sy = 0; sy < scale; sy++) for (int sx = 0; sx < scale; sx++) t.SetPixel(ox + i * scale + sx, oy + (icon.Length - 1 - j) * scale + sy, col);
            }
            // Recolor the side stripe (the sun cartridge's warm ochre).
            Color ochre = src.GetPixel(3, src.height / 2);
            var target = Hex(stripe);
            for (int y = 0; y < t.height; y++) for (int x = 0; x < t.width / 4; x++) if (Near(t.GetPixel(x, y), ochre, .08f)) t.SetPixel(x, y, target);
            t.Apply();
            Save(Bench + name + ".png", t);
        }
        static bool Near(Color a, Color b, float e) => Mathf.Abs(a.r - b.r) < e && Mathf.Abs(a.g - b.g) < e && Mathf.Abs(a.b - b.b) < e && a.a > .5f;

        // People on the coast, recoloured from the approved sister and brother so they share the same hand.
        static void Recolors()
        {
            Recolor(Tide + "Sister.png", "Grandma", c => Hair(c) ? Tint(c, Hex("DADAD2"), 2.4f) : Shirt(c) ? Tint(c, Hex("9C7FA8"), 1f) : Cloth(c) ? Tint(c, Hex("5E4F6E"), 1f) : c);
            Recolor(Tide + "Sister.png", "Aqing", c => Shirt(c) ? Tint(c, Hex("E8B84F"), 1.05f) : c);
            Recolor(Tide + "Sister.png", "Xiaoman", c => Shirt(c) ? Tint(c, Hex("7FB0D8"), 1.0f) : c);
            Recolor(Tide + "Brother.png", "Zhou", c => Hair(c) ? Tint(c, Hex("BFC3BC"), 2.2f) : Shirt(c) || Cloth(c) ? Tint(c, Hex("4F7E8C"), .95f) : c);
        }
        static void HSV(Color c, out float h, out float s, out float v) => Color.RGBToHSV(c, out h, out s, out v);
        static bool Skin(Color c) { HSV(c, out var h, out var s, out var v); return h > .04f && h < .14f && s < .55f && v > .72f; }
        static bool Hair(Color c) { HSV(c, out var h, out var s, out var v); return v < .4f; }
        static bool Shirt(Color c) { HSV(c, out var h, out var s, out var v); return !Skin(c) && (h < .05f || h > .93f) && s > .35f && v > .4f; }
        static bool Cloth(Color c) { HSV(c, out var h, out var s, out var v); return !Skin(c) && h > .52f && h < .75f && s > .2f && v >= .4f; }        static float Lum(Color c) => .299f * c.r + .587f * c.g + .114f * c.b;
        static float Sat(Color c) { float max = Mathf.Max(c.r, c.g, c.b), min = Mathf.Min(c.r, c.g, c.b); return max <= 0 ? 0 : (max - min) / max; }
        static Color Tint(Color c, Color to, float gain) { float l = Mathf.Clamp01(Lum(c) * gain / Mathf.Max(.01f, Lum(to))); return new Color(Mathf.Clamp01(to.r * l), Mathf.Clamp01(to.g * l), Mathf.Clamp01(to.b * l), c.a); }
        static void Recolor(string path, string name, System.Func<Color, Color> f)
        {
            var src = new Texture2D(2, 2);
            src.LoadImage(File.ReadAllBytes(path));
            var px = src.GetPixels();
            for (int i = 0; i < px.Length; i++) if (px[i].a > 0) px[i] = f(px[i]);
            src.SetPixels(px); src.Apply();
            Save(Dir + name + ".png", src);
        }

        static void ImportAll()
        {
            foreach (var path in Directory.GetFiles(Dir, "*.png").Concat(new[] { Bench + "ChipWindEast.png", Bench + "ChipWindWest.png", Bench + "ChipMoon.png", Bench + "MarkAir.png" })) {
                string asset = path.Replace('\\', '/');
                var imp = (TextureImporter)AssetImporter.GetAtPath(asset);
                if (imp == null) continue;
                bool big = asset.EndsWith("Grandma.png") || asset.EndsWith("Aqing.png") || asset.EndsWith("Xiaoman.png") || asset.EndsWith("Zhou.png");
                imp.textureType = TextureImporterType.Sprite;
                imp.spriteImportMode = SpriteImportMode.Single;
                var settings = new TextureImporterSettings(); imp.ReadTextureSettings(settings);
                settings.spriteMeshType = SpriteMeshType.FullRect; imp.SetTextureSettings(settings);
                imp.spritePixelsPerUnit = asset.StartsWith(Bench) ? 72 : big ? 100 : 32;
                imp.filterMode = asset.EndsWith("Fog.png") || asset.EndsWith("PovMask.png") || asset.EndsWith("PovFrame.png") ? FilterMode.Bilinear : FilterMode.Point;
                imp.mipmapEnabled = false; imp.textureCompression = TextureImporterCompression.Uncompressed;
                imp.wrapMode = TextureWrapMode.Clamp;
                if (asset.EndsWith("Bubble9.png")) imp.spriteBorder = new Vector4(5, 5, 5, 5);
                imp.SaveAndReimport();
            }
            var portrait = (TextureImporter)AssetImporter.GetAtPath(ResourcesDir + "OkbPortrait.png");
            if (portrait) {
                portrait.textureType = TextureImporterType.Default; portrait.isReadable = true; portrait.mipmapEnabled = false;
                portrait.filterMode = FilterMode.Point; portrait.textureCompression = TextureImporterCompression.Uncompressed;
                portrait.SaveAndReimport();
            }
        }

        public static Sprite Sprite(string name) => AssetDatabase.LoadAssetAtPath<Sprite>(Dir + name + ".png");
        public static GlyphSet GlyphAsset => AssetDatabase.LoadAssetAtPath<GlyphSet>(Dir + "Glyphs.asset");
        static void BuildGlyphSet()
        {
            var set = GlyphAsset;
            if (!set) { set = ScriptableObject.CreateInstance<GlyphSet>(); AssetDatabase.CreateAsset(set, Dir + "Glyphs.asset"); }
            set.names = Glyphs.Keys.ToArray();
            set.sprites = set.names.Select(n => Sprite("Glyph_" + n)).ToArray();
            EditorUtility.SetDirty(set);
        }
    }
}
