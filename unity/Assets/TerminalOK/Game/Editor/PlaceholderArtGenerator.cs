using System.IO;
using UnityEditor;
using UnityEngine;

namespace TerminalOK.Game.Editor
{
    // Generates outline-free pixel-cluster placeholder assets strictly adhering to art/style/2d-world-style.md (Coast v03).
    // Now era: turquoise/seafoam skies, pale sand sunlight, cool blue-green shadows, warm terracotta accents.
    // Seven-Years-Ago era: cooler desaturated slate-teal tones and coarser sky clusters to distinguish era visually.
    public static class PlaceholderArtGenerator
    {
        public const string ArtRoot = "Assets/TerminalOK/Game/Art/Placeholder_OuterWilds";

        static readonly Color32 SkyLight = new Color32(162, 214, 211, 255);
        static readonly Color32 SkyMid = new Color32(118, 184, 184, 255);
        static readonly Color32 SandLight = new Color32(239, 232, 206, 255);
        static readonly Color32 SandMid = new Color32(215, 204, 174, 255);
        static readonly Color32 GrassLight = new Color32(159, 189, 114, 255);
        static readonly Color32 ShadowCool = new Color32(66, 108, 112, 255);
        static readonly Color32 DeepCool = new Color32(41, 74, 80, 255);
        static readonly Color32 Terracotta = new Color32(198, 121, 90, 255);
        static readonly Color32 WarmGlow = new Color32(246, 204, 118, 255);
        static readonly Color32 PaperCream = new Color32(239, 230, 210, 255);
        static readonly Color32 PaperShade = new Color32(223, 210, 186, 255);
        static readonly Color32 CoolSky = new Color32(116, 146, 162, 255);
        static readonly Color32 CoolWall = new Color32(84, 108, 124, 255);
        static readonly Color32 CoolStone = new Color32(174, 194, 202, 255);
        static readonly Color32 NomaiGold = new Color32(216, 182, 112, 255);
        static readonly Color32 QuantumViolet = new Color32(142, 134, 176, 255);
        static readonly Color32 TermGreen = new Color32(46, 212, 112, 255);
        static readonly Color32 Transparent = new Color32(0, 0, 0, 0);

        public static void GenerateAllMissing(bool overwrite = false)
        {
            Directory.CreateDirectory(ArtRoot + "/Icons");
            Directory.CreateDirectory(ArtRoot + "/Portraits");
            Directory.CreateDirectory(ArtRoot + "/Items");
            Directory.CreateDirectory(ArtRoot + "/Views");
            Directory.CreateDirectory(ArtRoot + "/UI");

            // Desktop icons (outline-free 32x32)
            SaveIcon("icon_terminal", (px, w, h) => {
                FillRect(px, w, h, 3, 5, 26, 22, new Color32(26, 30, 28, 255));
                FillRect(px, w, h, 7, 16, 4, 2, TermGreen);
                FillRect(px, w, h, 9, 14, 4, 2, TermGreen);
                FillRect(px, w, h, 7, 12, 4, 2, TermGreen);
                FillRect(px, w, h, 14, 12, 6, 3, TermGreen);
            }, overwrite);

            SaveIcon("icon_internet", (px, w, h) => {
                FillCircle(px, w, h, 16, 16, 11, SkyMid);
                FillCircle(px, w, h, 14, 18, 7, SkyLight);
                FillRect(px, w, h, 9, 14, 14, 4, SandLight);
                FillRect(px, w, h, 14, 9, 4, 14, SandLight);
            }, overwrite);

            SaveIcon("icon_note", (px, w, h) => {
                FillRect(px, w, h, 5, 4, 22, 24, PaperCream);
                FillRect(px, w, h, 5, 4, 22, 5, PaperShade);
                FillRect(px, w, h, 9, 20, 14, 2, Terracotta);
                FillRect(px, w, h, 9, 15, 11, 2, ShadowCool);
                FillRect(px, w, h, 9, 10, 13, 2, ShadowCool);
                FillRect(px, w, h, 14, 24, 4, 4, Terracotta);
            }, overwrite);

            SaveIcon("icon_files", (px, w, h) => {
                FillRect(px, w, h, 4, 6, 24, 16, SandMid);
                FillRect(px, w, h, 4, 22, 11, 4, SandLight);
                FillRect(px, w, h, 6, 8, 20, 12, SandLight);
            }, overwrite);

            // UI assets: corkboard paper & half-collapse mask
            SaveSprite(ArtRoot + "/UI/note_paper.png", 128, 128, (px, w, h) => {
                FillRect(px, w, h, 0, 0, w, h, PaperCream);
                uint seed = 0x112233u;
                for (int y = 0; y < h; y++)
                for (int x = 0; x < w; x++)
                {
                    seed = seed * 1664525u + 1013904223u;
                    if ((seed & 31u) == 0u) px[y * w + x] = PaperShade;
                }
            }, overwrite, 32f);

            SaveSprite(ArtRoot + "/UI/half_collapse_mask.png", 64, 64, (px, w, h) => {
                // Left half intact (black), right half collapses (white) with stepped organic pixel boundary
                for (int y = 0; y < h; y++)
                for (int x = 0; x < w; x++)
                {
                    int edge = 32 + ((y * 7) % 5) - 2;
                    byte v = x >= edge ? (byte)255 : (byte)0;
                    px[y * w + x] = new Color32(v, v, v, 255);
                }
            }, overwrite, 32f);

            // 8 Character portraits (48x48 outline-free pixel clusters)
            SavePortrait("portrait_fyy", SkyLight, new Color32(92, 130, 138, 255), SandLight, Terracotta, overwrite);
            SavePortrait("portrait_slate", SandMid, Terracotta, SandLight, DeepCool, overwrite);
            SavePortrait("portrait_hornfels", SkyMid, ShadowCool, SandLight, WarmGlow, overwrite);
            SavePortrait("portrait_gabbro", SkyLight, GrassLight, SandMid, DeepCool, overwrite);
            SavePortrait("portrait_statue", CoolWall, CoolStone, CoolSky, TermGreen, overwrite);
            SavePortrait("portrait_chert", Terracotta, WarmGlow, SandLight, ShadowCool, overwrite);
            SavePortrait("portrait_nomai_a", CoolSky, CoolStone, NomaiGold, DeepCool, overwrite);
            SavePortrait("portrait_nomai_b", CoolWall, NomaiGold, CoolStone, DeepCool, overwrite);
            SavePortrait("portrait_solanum", QuantumViolet, CoolStone, NomaiGold, DeepCool, overwrite);

            // 6 Item sprites (48x48)
            SaveItem("item_marshmallow", (px, w, h) => {
                FillRect(px, w, h, 8, 8, 28, 4, Terracotta);
                FillRect(px, w, h, 24, 14, 14, 18, SandLight);
                FillRect(px, w, h, 24, 14, 14, 5, WarmGlow);
            }, overwrite);

            SaveItem("item_flute", (px, w, h) => {
                for (int i = 0; i < 32; i++) FillRect(px, w, h, 8 + i, 10 + i / 2, 4, 6, GrassLight);
                FillRect(px, w, h, 18, 17, 3, 3, DeepCool);
                FillRect(px, w, h, 25, 20, 3, 3, DeepCool);
                FillRect(px, w, h, 32, 24, 3, 3, DeepCool);
            }, overwrite);

            SaveItem("item_drum", (px, w, h) => {
                FillCircle(px, w, h, 24, 22, 14, Terracotta);
                FillCircle(px, w, h, 24, 24, 10, SandLight);
                FillRect(px, w, h, 14, 22, 20, 3, WarmGlow);
            }, overwrite);

            SaveItem("item_projection_stone", (px, w, h) => {
                FillRect(px, w, h, 14, 6, 20, 34, CoolStone);
                FillRect(px, w, h, 18, 12, 12, 22, CoolWall);
                FillRect(px, w, h, 21, 18, 6, 10, NomaiGold);
            }, overwrite);

            SaveItem("item_quantum_shard", (px, w, h) => {
                FillCircle(px, w, h, 24, 22, 13, QuantumViolet);
                FillCircle(px, w, h, 21, 26, 7, CoolStone);
                FillRect(px, w, h, 25, 16, 4, 12, DeepCool);
            }, overwrite);

            SaveItem("item_warp_core", (px, w, h) => {
                FillRect(px, w, h, 12, 10, 24, 28, NomaiGold);
                FillCircle(px, w, h, 24, 24, 9, DeepCool);
                FillCircle(px, w, h, 24, 24, 5, TermGreen);
            }, overwrite);

            // 16:9 side-on orthographic View backgrounds (320x180 pixel art, Coast v03 palette)
            SaveViewBg("bg_village_launchpad", SkyLight, SkyMid, GrassLight, SandMid, Terracotta, false, overwrite);
            SaveViewBg("bg_village_observatory", SandMid, ShadowCool, DeepCool, SandLight, WarmGlow, false, overwrite);
            SaveViewBg("bg_giantsdeep_island", SkyMid, DeepCool, GrassLight, ShadowCool, SkyLight, false, overwrite);
            SaveViewBg("bg_giantsdeep_statue_pov", DeepCool, ShadowCool, CoolStone, SkyMid, TermGreen, false, overwrite);
            SaveViewBg("bg_embertwin_camp", new Color32(220, 148, 102, 255), Terracotta, SandMid, DeepCool, WarmGlow, false, overwrite);
            SaveViewBg("bg_sunstation_console", CoolSky, CoolWall, DeepCool, CoolStone, NomaiGold, true, overwrite);
            SaveViewBg("bg_sunstation_window", new Color32(148, 114, 118, 255), CoolWall, DeepCool, CoolStone, NomaiGold, true, overwrite);
            SaveViewBg("bg_quantummoon_shrine", QuantumViolet, CoolSky, CoolStone, DeepCool, NomaiGold, true, overwrite);

            // Reusable side-view clickable props (transparent PNGs)
            SaveProp("prop_card", 32, 24, (px, w, h) => {
                FillRect(px, w, h, 2, 3, 28, 18, PaperCream);
                FillRect(px, w, h, 5, 13, 16, 3, Terracotta);
                FillRect(px, w, h, 5, 7, 20, 2, ShadowCool);
            }, overwrite);

            SaveProp("prop_elevator_off", 48, 84, (px, w, h) => {
                FillRect(px, w, h, 8, 0, 32, 80, ShadowCool);
                FillRect(px, w, h, 14, 6, 20, 68, DeepCool);
                FillRect(px, w, h, 20, 62, 8, 6, Terracotta);
            }, overwrite);

            SaveProp("prop_elevator_lit", 48, 84, (px, w, h) => {
                FillRect(px, w, h, 8, 0, 32, 80, SandMid);
                FillRect(px, w, h, 14, 6, 20, 68, SkyLight);
                FillRect(px, w, h, 18, 60, 12, 8, TermGreen);
            }, overwrite);

            SaveProp("prop_desk_pc", 72, 48, (px, w, h) => {
                FillRect(px, w, h, 4, 20, 64, 6, Terracotta);
                FillRect(px, w, h, 8, 0, 6, 20, ShadowCool);
                FillRect(px, w, h, 58, 0, 6, 20, ShadowCool);
                FillRect(px, w, h, 20, 26, 30, 20, SandLight);
                FillRect(px, w, h, 24, 30, 22, 12, DeepCool);
                FillRect(px, w, h, 27, 36, 10, 3, TermGreen);
            }, overwrite);

            SaveProp("prop_statue", 56, 76, (px, w, h) => {
                FillRect(px, w, h, 10, 0, 36, 68, CoolStone);
                FillRect(px, w, h, 16, 8, 24, 52, CoolWall);
                FillCircle(px, w, h, 21, 44, 4, TermGreen);
                FillCircle(px, w, h, 35, 44, 4, TermGreen);
                FillRect(px, w, h, 22, 24, 12, 4, NomaiGold);
            }, overwrite);

            SaveProp("prop_console", 64, 52, (px, w, h) => {
                FillRect(px, w, h, 6, 0, 52, 34, CoolWall);
                FillRect(px, w, h, 12, 18, 40, 12, DeepCool);
                FillRect(px, w, h, 16, 22, 14, 4, NomaiGold);
                FillRect(px, w, h, 34, 22, 12, 4, TermGreen);
            }, overwrite);

            SaveProp("prop_lens_eye", 80, 64, (px, w, h) => {
                FillCircle(px, w, h, 40, 32, 26, DeepCool);
                FillCircle(px, w, h, 40, 32, 18, ShadowCool);
                FillCircle(px, w, h, 40, 32, 8, TermGreen);
                FillRect(px, w, h, 38, 30, 4, 4, SandLight);
            }, overwrite);

            AssetDatabase.Refresh();
        }

        static void SaveIcon(string name, System.Action<Color32[], int, int> draw, bool overwrite) =>
            SaveSprite($"{ArtRoot}/Icons/{name}.png", 32, 32, draw, overwrite, 32f);

        static void SaveItem(string name, System.Action<Color32[], int, int> draw, bool overwrite) =>
            SaveSprite($"{ArtRoot}/Items/{name}.png", 48, 48, draw, overwrite, 48f);

        static void SaveProp(string name, int w, int h, System.Action<Color32[], int, int> draw, bool overwrite) =>
            SaveSprite($"{ArtRoot}/Views/{name}.png", w, h, draw, overwrite, 16f);

        static void SavePortrait(string name, Color32 bg, Color32 body, Color32 face, Color32 accent, bool overwrite)
        {
            SaveSprite($"{ArtRoot}/Portraits/{name}.png", 48, 48, (px, w, h) => {
                FillRect(px, w, h, 0, 0, w, h, bg);
                FillRect(px, w, h, 10, 0, 28, 16, body);
                FillCircle(px, w, h, 24, 28, 12, face);
                FillRect(px, w, h, 18, 28, 3, 4, DeepCool);
                FillRect(px, w, h, 27, 28, 3, 4, DeepCool);
                FillRect(px, w, h, 14, 36, 20, 5, accent);
            }, overwrite, 48f);
        }

        static void SaveViewBg(string name, Color32 skyTop, Color32 skyLow, Color32 mid, Color32 ground, Color32 accent, bool coolSevenYears, bool overwrite)
        {
            SaveSprite($"{ArtRoot}/Views/{name}.png", 320, 180, (px, w, h) => {
                // Calm intact sky bands
                for (int y = 0; y < h; y++)
                {
                    Color32 rowCol = y > 118 ? skyTop : (y > 68 ? skyLow : ground);
                    for (int x = 0; x < w; x++) px[y * w + x] = rowCol;
                }
                // Broken organic cloud/distant clusters along horizon (Coast v03 broken edges)
                uint seed = (uint)name.GetHashCode() + 17u;
                int clusterSize = coolSevenYears ? 6 : 3;
                for (int i = 0; i < 42; i++)
                {
                    seed = seed * 1664525u + 1013904223u;
                    int cx = (int)(seed % (uint)(w - 24)) + 8;
                    seed = seed * 1664525u + 1013904223u;
                    int cy = 114 + (int)(seed % 46u);
                    FillRect(px, w, h, cx, cy, clusterSize * 4, clusterSize, coolSevenYears ? CoolStone : SandLight);
                }
                // Distant flat-elevation silhouettes (strict orthographic side-on)
                FillRect(px, w, h, 22, 68, 56, 46, mid);
                FillRect(px, w, h, 30, 90, 16, 12, accent);
                FillRect(px, w, h, 218, 68, 72, 58, mid);
                FillRect(px, w, h, 240, 88, 24, 18, accent);
                // Horizontal ground plane & shadow band
                FillRect(px, w, h, 0, 0, w, 68, ground);
                FillRect(px, w, h, 0, 58, w, 10, coolSevenYears ? CoolWall : ShadowCool);
                // Stepped organic grass/stone clusters at ground boundary
                for (int x = 0; x < w; x += 6)
                {
                    seed = seed * 1664525u + 1013904223u;
                    int tall = 2 + (int)(seed % 6u);
                    FillRect(px, w, h, x, 68, 4, tall, mid);
                }
            }, overwrite, 20f);
        }

        static void SaveSprite(string assetPath, int w, int h, System.Action<Color32[], int, int> draw, bool overwrite, float ppu)
        {
            if (!overwrite && File.Exists(assetPath)) return;
            var px = new Color32[w * h];
            for (int i = 0; i < px.Length; i++) px[i] = Transparent;
            draw(px, w, h);

            var tex = new Texture2D(w, h, TextureFormat.RGBA32, false);
            tex.SetPixels32(px);
            tex.Apply();
            File.WriteAllBytes(assetPath, tex.EncodeToPNG());
            Object.DestroyImmediate(tex);

            AssetDatabase.ImportAsset(assetPath, ImportAssetOptions.ForceUpdate);
            var importer = AssetImporter.GetAtPath(assetPath) as TextureImporter;
            if (importer != null)
            {
                importer.textureType = TextureImporterType.Sprite;
                importer.spritePixelsPerUnit = ppu;
                importer.filterMode = FilterMode.Point;
                importer.textureCompression = TextureImporterCompression.Uncompressed;
                importer.mipmapEnabled = false;
                importer.SaveAndReimport();
            }
        }

        static void FillRect(Color32[] px, int w, int h, int x0, int y0, int rw, int rh, Color32 col)
        {
            int x1 = Mathf.Min(w, x0 + rw), y1 = Mathf.Min(h, y0 + rh);
            for (int y = Mathf.Max(0, y0); y < y1; y++)
            for (int x = Mathf.Max(0, x0); x < x1; x++)
                px[y * w + x] = col;
        }

        static void FillCircle(Color32[] px, int w, int h, int cx, int cy, int r, Color32 col)
        {
            int r2 = r * r;
            for (int y = Mathf.Max(0, cy - r); y <= Mathf.Min(h - 1, cy + r); y++)
            for (int x = Mathf.Max(0, cx - r); x <= Mathf.Min(w - 1, cx + r); x++)
            {
                int dx = x - cx, dy = y - cy;
                if (dx * dx + dy * dy <= r2) px[y * w + x] = col;
            }
        }
    }
}
