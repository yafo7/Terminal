using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEditor.Events;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.UI;

namespace TerminalOK.Examples.Editor
{
    // Builds the story additions once: Wish_Body (five borrowed bodies) and the wordless desktop layer.
    // Existing objects are never regenerated; edit them in the Hierarchy afterwards.
    public static partial class ExampleSceneBuilder
    {
        public static readonly string[] StoryScenes = { "Wish_Terminal", "Story_Desktop", "Wish_Coast", "Wish_Body" };
        static Material ToneMaterial
        {
            get {
                string path = StoryArt.Dir + "UITone.mat";
                var m = AssetDatabase.LoadAssetAtPath<Material>(path);
                if (!m) { m = new Material(Shader.Find("TerminalOK/UI Tone")); AssetDatabase.CreateAsset(m, path); }
                return m;
            }
        }
        static Sprite S(string name) => StoryArt.Sprite(name);

        [MenuItem("Terminal OK/Story/Build Story Scenes")]
        public static void BuildStory()
        {
            if (!Application.isBatchMode && !EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo()) return;
            CreateIsland();
            ImportBench();
            ImportTide();
            StoryArt.Generate();
            string desktop = Scenes + "/Story_Desktop.unity";
            if (!File.Exists(desktop)) {
                EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
                DesktopScene();
                EditorSceneManager.SaveScene(SceneManager.GetActiveScene(), desktop);
            }
            string body = Scenes + "/Wish_Body.unity";
            if (!File.Exists(body)) {
                EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
                BodyScene();
                EditorSceneManager.SaveScene(SceneManager.GetActiveScene(), body);
            }
            var paths = StoryScenes.Select(n => Scenes + "/" + n + ".unity").ToArray();
            EditorBuildSettings.scenes = paths.Select(s => new EditorBuildSettingsScene(s, true))
                .Concat(EditorBuildSettings.scenes.Where(s => !paths.Contains(s.path))).ToArray();
            AssetDatabase.SaveAssets();
            Debug.Log("Terminal OK: story scenes ready.");
        }

        [MenuItem("Terminal OK/Story/Build Windows")]
        public static void BuildStoryPlayer()
        {
            BuildStory();
            PlayerSettings.productName = "Terminal OK";
            PlayerSettings.fullScreenMode = FullScreenMode.Windowed;
            PlayerSettings.defaultIsNativeResolution = false;
            PlayerSettings.defaultScreenWidth = 1280;
            PlayerSettings.defaultScreenHeight = 720;
            PlayerSettings.resizableWindow = true;
            var report = BuildPipeline.BuildPlayer(StoryScenes.Select(n => Scenes + "/" + n + ".unity").ToArray(),
                "Build/TerminalOK/TerminalOK.exe", BuildTarget.StandaloneWindows64, BuildOptions.None);
            if (report.summary.result != BuildResult.Succeeded) throw new System.InvalidOperationException("Story build: " + report.summary.result);
        }

        // ---------- Desktop ----------
        static void UpgradeDesktop()
        {
            var scene = EditorSceneManager.OpenScene(Scenes + "/Wish_Desktop.unity");
            var board = Object.FindObjectOfType<WorkbenchDesktop>();
            if (board.GetComponent<DesktopStory>()) return;
            var station = (RectTransform)board.transform;
            var story = board.gameObject.AddComponent<DesktopStory>();
            story.board = board;
            story.tone = ToneMaterial;
            story.glyphs = StoryArt.GlyphAsset;

            // Okb, top left. Her eyes follow your pointer.
            var okb = Rect("Okb", station, new Vector2(26, 20), new Vector2(72, 72));
            story.okb = okb;
            story.okbFace = Image("Face", okb, Vector2.zero, new Vector2(72, 72), Color.white); story.okbFace.sprite = S("OkbFace");
            story.okbFace.raycastTarget = true;
            story.eyeLeft = Image("Eye L", okb, new Vector2(21, 27), new Vector2(6, 9), Color.white); story.eyeLeft.sprite = S("OkbEye");
            story.eyeRight = Image("Eye R", okb, new Vector2(45, 27), new Vector2(6, 9), Color.white); story.eyeRight.sprite = S("OkbEye");
            foreach (var e in new[] { story.eyeLeft, story.eyeRight }) Middle(e.rectTransform);
            story.mouth = Image("Mouth", okb, new Vector2(27, 42), new Vector2(18, 9), Color.white); story.mouth.sprite = S("OkbMouthIdle");
            story.mouthIdle = S("OkbMouthIdle"); story.mouthHappy = S("OkbMouthHappy"); story.mouthOpen = S("OkbMouthOpen");
            story.flower = Image("Flower", okb, new Vector2(56, -8), new Vector2(21, 21), Color.white); story.flower.sprite = S("OkbFlower");

            // Your face: the cursor.
            var you = Block(station, "You", 1034, 548, 58, 58, "1E2B28");
            story.cursorBlock = Block(you.transform, "Cursor", 24, 15, 11, 28, "35E05A");

            // Friends.
            var friends = Rect("Friends", station, new Vector2(40, 106), new Vector2(44, 300));
            string[] faces = { "", "FaceGrandma", "FaceXiaoman", "FaceZhou", "FaceTree", "FaceAiyan", "FaceDot" };
            story.contactSlots = new Image[7]; story.contactFaces = new Sprite[7];
            for (int i = 0; i < 7; i++) {
                var bg = Block(friends, "Friend " + i, 0, i * 44, 40, 40, "E3DDC3");
                story.contactFaces[i] = i == 0 ? Plate("MarkCat") : S(faces[i]);
                var face = Image("Face", bg.transform, new Vector2(6, 6), new Vector2(28, 28), Color.white);
                face.sprite = story.contactFaces[i]; face.preserveAspect = true;
                story.contactSlots[i] = bg;
                bg.sprite = null;
                story.contactSlots[i] = face;
                face.transform.parent.gameObject.name = "Friend " + i;
            }

            // Keepsakes pinned to the wallpaper, one per wish.
            string[] keep = { "Glyph_drawing", "Pot5", "Glyph_drawing", "Keys", "Glyph_tree", "PotBlue" };
            float[][] at = { new[] { 150f, 318 }, new[] { 214f, 350 }, new[] { 868f, 318 }, new[] { 930f, 352 }, new[] { 994f, 314 }, new[] { 278f, 312 } };
            story.keepsakes = new Image[6];
            for (int i = 0; i < 6; i++) {
                var k = Image("Keepsake " + i, station, new Vector2(at[i][0], at[i][1]), new Vector2(34, 34), Color.white);
                k.sprite = S(keep[i]); k.preserveAspect = true; k.transform.SetSiblingIndex(0);
                story.keepsakes[i] = k;
            }

            // A fourth application: the wish board.
            var dock = (RectTransform)station.Find("Dock shadow");
            dock.sizeDelta = new Vector2(375, dock.sizeDelta.y);
            dock.anchoredPosition += Vector2.left * 45;
            foreach (var n in new[] { "Enamel", "Lip" }) { var r = (RectTransform)dock.Find(n); r.sizeDelta = new Vector2(375, r.sizeDelta.y); }
            var wishes = Block(dock, "Wishes", 8 + 3 * 91, 1, 85, 66, "DAD9BD");
            var inset = Block(wishes.transform, "Inset", 17, 7, 52, 49, "496C60");
            var mark = Image("Mark", inset.transform, new Vector2(7, 8), new Vector2(39, 32), Color.white); mark.sprite = S("MarkBoard"); mark.preserveAspect = true;
            var open = Button(wishes);
            story.boardButton = wishes.gameObject;

            var panel = Center(station, "Wish board", 600, 330, -10);
            story.boardPanel = panel;
            var cork = Block(panel, "Cork", 0, 0, 600, 330, "B99467");
            UnityEventTools.AddPersistentListener(open.onClick, story.ToggleBoard);
            UnityEventTools.AddPersistentListener(Button(cork).onClick, story.ToggleBoard);
            Block(panel, "Face", 8, 8, 584, 314, "D6B98C");
            story.cards = new GameObject[5]; story.cardGlyphs = new Image[15]; story.cardStamps = new Image[5];
            for (int n = 0; n < 5; n++) {
                float x = n < 3 ? 30 + n * 186 : 123 + (n - 3) * 186, y = n < 3 ? 30 : 176;
                var card = Block(panel, "Wish " + (n + 1), x, y, 168, 118, "F3EBD3");
                Block(card.transform, "Pin", 78, 6, 12, 12, "E07B65");
                for (int k = 0; k < 3; k++) {
                    var g = Image("Glyph " + k, card.transform, new Vector2(14 + k * 48, 36), new Vector2(42, 42), Color.white);
                    g.preserveAspect = true; story.cardGlyphs[n * 3 + k] = g;
                }
                story.cardStamps[n] = Image("Stamp", card.transform, new Vector2(124, 80), new Vector2(32, 32), Color.white);
                story.cards[n] = card.gameObject;
            }
            story.stampCheck = S("StampCheck"); story.stampHeart = S("StampHeart");
            panel.gameObject.SetActive(false);

            // New cartridges and a tray that fits eight.
            var tray = board.tray;
            var layer = (RectTransform)board.parts[0].transform.parent;
            var parts = new BenchCartridge[8];
            foreach (var p in board.parts) parts[(int)p.kind] = p;
            foreach (Cartridge id in System.Enum.GetValues(typeof(Cartridge))) {
                int i = (int)id;
                var nest = tray.Find(id + " nest") as RectTransform;
                if (!nest) {
                    nest = Block(tray, id + " nest", 0, 12, 96, 96, "C7CEB4").rectTransform;
                    Middle(Rect("Rest", nest, new Vector2(3, 0), new Vector2(90, 96)));
                }
                nest.anchoredPosition = new Vector2(13 + i * 103, -12);
                nest.sizeDelta = new Vector2(96, 96);
                var rest = (RectTransform)nest.Find("Rest");
                rest.sizeDelta = new Vector2(90, 96); rest.anchoredPosition = new Vector2(48, -48);
                if (!parts[i]) {
                    var image = Stamp(layer, id.ToString(), 0, 0, 121, 99, "Chip" + id);
                    Middle(image.rectTransform);
                    image.raycastTarget = true;
                    var piece = image.gameObject.AddComponent<BenchCartridge>(); piece.board = board; piece.kind = id; piece.home = rest;
                    parts[i] = piece;
                }
                parts[i].transform.localScale = Vector3.one * .74f;
                parts[i].home = rest;
            }
            board.parts = parts;
            var air = board.bays[2].parent.Find("Engraving");
            if (air) air.GetComponent<Image>().sprite = Plate("MarkAir");
            story.bayCovers = new Image[4];
            for (int i = 0; i < 4; i++) {
                var cover = Image("Locked", board.bays[i].parent, Vector2.zero, Vector2.zero, Hex("8FA393"));
                Stretch(cover.rectTransform, 6, 6, 6, 6);
                story.bayCovers[i] = cover;
            }
            var world = dock.Find("World");
            story.worldButton = world.GetComponent<Button>();
            story.worldLink = world.GetComponent<ExampleSceneLink>();
            EditorSceneManager.MarkSceneDirty(scene);
            EditorSceneManager.SaveScene(scene);
        }

        // ---------- Wish_Body ----------
        static GlyphBubble Bubble(Transform parent)
        {
            var root = new GameObject("Bubble").transform; root.SetParent(parent, false);
            var b = root.gameObject.AddComponent<GlyphBubble>();
            b.glyphs = StoryArt.GlyphAsset;
            b.back = new GameObject("Back", typeof(SpriteRenderer)).GetComponent<SpriteRenderer>();
            b.back.transform.SetParent(root, false); b.back.sprite = TideSprite("CutBubble"); b.back.sortingOrder = 60;
            b.slots = new SpriteRenderer[3];
            for (int i = 0; i < 3; i++) {
                var s = new GameObject("Glyph " + i, typeof(SpriteRenderer)).GetComponent<SpriteRenderer>();
                s.transform.SetParent(root, false); s.sortingOrder = 61; b.slots[i] = s;
            }
            return b;
        }
        static SpriteRenderer Backdrop(Transform parent, string art, float x, float deckUV)
        {
            var go = new GameObject(art, typeof(SpriteRenderer));
            go.transform.SetParent(parent, false);
            var r = go.GetComponent<SpriteRenderer>();
            r.sprite = TideSprite(art); r.sharedMaterial = CoastMaterial; r.sortingOrder = 0;
            var size = r.sprite.bounds.size;
            go.transform.localScale = new Vector3(16 / size.x, 9 / size.y, 1);
            go.transform.position = new Vector3(x, -2.9f + 4.5f - 9 * deckUV, 0);
            var d = go.AddComponent<CoastDisplay>(); d.scenery = r; d.cleanPanorama = true;
            return r;
        }
        static SpriteRenderer Prop(string name, Transform parent, Sprite sprite, float x, float y, float height, int order, bool lit = true, bool bottom = true)
        {
            var root = new GameObject(name).transform; root.SetParent(parent, false);
            root.position = new Vector3(x, y, 0);
            var r = new GameObject("Art", typeof(SpriteRenderer)).GetComponent<SpriteRenderer>();
            r.transform.SetParent(root, false); r.sprite = sprite; r.sortingOrder = order;
            float scale = height / sprite.bounds.size.y;
            r.transform.localScale = Vector3.one * scale;
            if (bottom) r.transform.localPosition = Vector3.up * height * .5f;
            if (lit) { r.sharedMaterial = CoastMaterial; var d = r.gameObject.AddComponent<CoastDisplay>(); d.scenery = r; d.landscape = false; }
            return r;
        }
        static SpriteRenderer Rect2D(string name, Transform parent, float x, float y, float w, float h, string color, int order)
        {
            var r = new GameObject(name, typeof(SpriteRenderer)).GetComponent<SpriteRenderer>();
            r.transform.SetParent(parent, false); r.sprite = S("Pixel"); r.color = Hex(color); r.sortingOrder = order;
            float unit = r.sprite.bounds.size.x;
            r.transform.position = new Vector3(x, y, 0); r.transform.localScale = new Vector3(w / unit, h / unit, 1);
            return r;
        }
        static Transform rigRoot;
        static SpriteRenderer OnCamera(Camera cam, string name, Sprite sprite, Vector2 at, float height, int order)
        {
            var r = new GameObject(name, typeof(SpriteRenderer)).GetComponent<SpriteRenderer>();
            r.transform.SetParent(rigRoot, false); r.sprite = sprite; r.sortingOrder = order;
            r.transform.localScale = Vector3.one * (height / sprite.bounds.size.y);
            var anchor = r.gameObject.AddComponent<CameraAnchor>(); anchor.view = cam; anchor.offset = new Vector3(at.x, at.y, 10);
            return r;
        }
        static T Rig<T>(Transform root, string name, string id, int wish, Camera cam, AudioSource audio) where T : StoryBody
        {
            var go = new GameObject(name); go.transform.SetParent(root, false);
            rigRoot = go.transform;
            var body = go.AddComponent<T>(); body.id = id; body.wish = wish; body.view = cam; body.sound = audio;
            body.bubble = Bubble(go.transform);
            return body;
        }

        static void BodyScene()
        {
            var cam = Camera(Hex("6FC6CC"));
            cam.orthographicSize = 3.4f;
            var root = new GameObject("Bodies");
            var director = root.AddComponent<BodyDirector>();
            var audio = root.AddComponent<AudioSource>(); audio.playOnAwake = false;
            const float deck = -2.9f;

            // 4-1 the television in grandma's yard.
            var tv = Rig<TvBody>(root.transform, "TV · grandma", "tv", 1, cam, audio);
            var t = tv.transform;
            Backdrop(t, "Island", 0, .180f);
            tv.cameraSize = 2.6f; tv.cameraAt = new Vector2(-3.5f, -.75f);
            var grandma = SetPiece("Grandma", t, S("Grandma"), -3.6f, deck, 1.2f, 16);
            tv.grandma = grandma; tv.subject = grandma;
            tv.homeX = -3.6f; tv.sillX = -4.7f; tv.tvX = -2.4f;
            tv.pot = Prop("Pot", t, S("Pot0"), -4.7f, -1.66f, .34f, 14);
            tv.potStages = new[] { S("Pot0"), S("Pot1"), S("Pot2"), S("Pot3"), S("Pot4"), S("Pot5") };
            tv.cup = Prop("Cup", t, S("Cup"), -4.35f, -1.66f, .26f, 14);
            tv.scarf = Prop("Scarf", t, S("Scarf"), -4.72f, -1.58f, .14f, 15);
            tv.bowl = Prop("Soup", t, S("Bowl"), -1.6f, deck, .14f, 17);
            tv.leaf = Prop("Snipped leaf", t, S("Leaf"), -2.4f, -2f, .1f, 18, true, false);
            OnCamera(cam, "TV bezel", S("Bezel"), Vector2.zero, 5.2f, 90);
            var inset = OnCamera(cam, "Channel frame", S("Pixel"), new Vector2(3.55f, -1.7f), .95f, 91);
            inset.color = Hex("1E2B28"); inset.transform.localScale = new Vector3(1.25f / inset.sprite.bounds.size.x, .95f / inset.sprite.bounds.size.y, 1);
            tv.channelGlyph = OnCamera(cam, "Channel", S("Glyph_scissors"), new Vector2(3.55f, -1.7f), .7f, 92);
            tv.channels = new[] { S("Glyph_scissors"), S("Glyph_cup"), S("Glyph_soil"), S("Glyph_window"), S("Glyph_note"), S("Glyph_bowl") };
            tv.tvFlower = OnCamera(cam, "Flower on the antenna", S("OkbFlower"), new Vector2(3.9f, 2.25f), .45f, 93);

            // 4-2 the gull over the strait.
            var gull = Rig<GullBody>(root.transform, "Gull · Xiaoman", "gull", 2, cam, audio);
            var g = gull.transform;
            Backdrop(g, "Island", -16, .180f); Backdrop(g, "Causeway", 0, .192f); Backdrop(g, "Town", 16, .170f);
            gull.cameraSize = 3.4f; gull.cameraAt = new Vector2(-16, .5f);
            gull.xiaoman = SetPiece("Xiaoman", g, S("Xiaoman"), -19.6f, deck, 1.1f, 16);
            gull.startX = -18.6f; gull.sillX = 16.9f; gull.sillY = -1.72f; gull.sea = -2.55f; gull.sky = 3.3f;
            gull.buoy = Prop("Buoy", g, S("Buoy"), 0, -2.8f, .35f, 14).transform.parent;
            gull.curtain = Prop("Curtain", g, S("Curtain"), 16.9f, -1.7f, .55f, 12).transform.parent;
            gull.aqing = SetPiece("Aqing", g, S("Aqing"), 17.05f, -1.75f, .6f, 13);
            gull.sillDrawing = Prop("Drawing on the sill", g, S("Glyph_drawing"), 16.55f, -1.74f, .22f, 15);
            var bird = Prop("Gull", g, S("Gull0"), -18.6f, -2.1f, .42f, 30, true, false);
            gull.gull = bird; gull.wings = new[] { S("Gull0"), S("Gull1") };
            gull.carried = Prop("Carried", bird.transform, S("Glyph_drawing"), 0, 0, .2f, 31, true, false);
            gull.carried.transform.parent.localPosition = new Vector3(.12f, -.14f, 0);
            gull.drawingLeft = gull.drawingRight = gull.drawingWhole = S("Glyph_drawing");
            gull.flashHere = Prop("Mirror here", g, S("Flash"), -19.3f, -1.75f, .3f, 40, false, false);
            gull.flashThere = Prop("Mirror there", g, S("Flash"), 16.9f, -1.1f, .3f, 40, false, false);
            gull.subject = bird.transform;
            gull.hintFace = OnCamera(cam, "Close your eyes", S("Glyph_okbsleep"), new Vector2(-5.3f, 2.7f), .6f, 95);

            // 4-3 the fog bell.
            var bell = Rig<BellBody>(root.transform, "Bell · Zhou", "bell", 3, cam, audio);
            var b = bell.transform;
            Backdrop(b, "Causeway", 0, .192f);
            bell.cameraSize = 3.6f; bell.cameraAt = new Vector2(0, 0);
            Rect2D("Post L", b, -6.05f, -2.05f, .1f, 1.7f, "6E5644", 12); Rect2D("Post R", b, -4.95f, -2.05f, .1f, 1.7f, "6E5644", 12);
            Rect2D("Beam", b, -5.5f, -1.2f, 1.3f, .1f, "6E5644", 12);
            var bellPivot = new GameObject("Bell").transform; bellPivot.SetParent(b, false); bellPivot.position = new Vector3(-5.5f, -1.25f, 0);
            var bellArt = Prop("Bell art", bellPivot, S("Bell"), -5.5f, -1.8f, .55f, 13);
            bell.bell = bellPivot; bell.subject = bellPivot;
            bell.zhou = SetPiece("Zhou", b, S("Zhou"), -4.3f, deck, 1.25f, 16);
            bell.mud = Rect2D("Mud", b, -1.5f, -3.45f, 7f, .35f, "8A6A4E", 8);
            bell.water = Rect2D("Tide", b, 0, -3.9f, 22f, .9f, "5FB9C2", 9);
            bell.water.color = new Color(bell.water.color.r, bell.water.color.g, bell.water.color.b, .9f);
            bell.waterLow = -3.95f; bell.waterHigh = -3.45f;
            bell.boat = Prop("Boat", b, S("Boat"), -2.2f, -3.35f, .55f, 10).transform.parent;
            bell.boatLow = -3.42f; bell.boatHigh = -3.12f;
            bell.letter = Prop("Letter", b, S("Glyph_letter"), -4.9f, deck, .22f, 17);
            bell.keys = Prop("Keys", b, S("Keys"), -5.2f, -2.15f, .12f, 17);
            bell.fogs = new SpriteRenderer[5];
            for (int i = 0; i < 5; i++) {
                var f = Prop("Fog " + i, b, S("Fog"), -9 + i * 4.5f, -2.3f + (i % 3) * 1.1f, 1.6f + (i % 2) * .6f, 40, false, false);
                f.color = new Color(1, 1, 1, .7f); bell.fogs[i] = f;
            }
            bell.lights = new Transform[3];
            for (int i = 0; i < 3; i++) bell.lights[i] = Prop("Lamp " + i, b, S("Glow"), 6.2f + i * .9f, -2.55f + i * .08f, .35f, 35, false, false).transform.parent;
            bell.hintFace = OnCamera(cam, "Terminal", S("Glyph_terminal"), new Vector2(-5.3f, 2.9f), .6f, 95);

            // 4-4 the old tree on the cape.
            var tree = Rig<TreeBody>(root.transform, "Tree", "tree", 4, cam, audio);
            var tr = tree.transform;
            Backdrop(tr, "Town", 0, .170f);
            tree.cameraSize = 3.6f; tree.cameraAt = new Vector2(0, .2f);
            var crown = new GameObject("Crown").transform; crown.SetParent(tr, false); crown.position = new Vector3(-1.8f, .45f, 0);
            for (int i = 0; i < 7; i++) Prop("Leaves " + i, crown, S("Leaf"), -1.8f + Mathf.Cos(i * .9f) * 1.1f, .45f + Mathf.Sin(i * 1.3f) * .6f, .22f, 20, true, false);
            tree.crown = crown; tree.subject = crown;
            tree.seeds = new SpriteRenderer[6];
            for (int i = 0; i < 6; i++) tree.seeds[i] = Prop("Seed " + i, tr, S("Seed"), -1.8f, .4f, .1f, 41, true, false);
            tree.clearing = Prop("Clearing", tr, S("Glow"), 5.8f, -2.85f, .5f, 9, false, false);
            tree.sapling = Prop("Sapling", tr, S("Sapling"), 5.8f, -2.9f, .4f, 15);
            tree.branch = Prop("Broken branch", tr, S("Branch"), -3.4f, -2.92f, .28f, 15);
            var swing = new GameObject("Swing").transform; swing.SetParent(tr, false); swing.position = new Vector3(-.9f, -.9f, 0);
            Prop("Ropes", swing, S("Swing"), -.9f, -2.5f, 1.6f, 16);
            SetPiece("Kid on the swing", swing, TideSprite("Sister"), -.9f, -2.62f, .7f, 17);
            tree.swing = swing;
            tree.soak = Prop("Soaked", tr, S("Glow"), 5.8f, -2.7f, .3f, 42, false, false);
            tree.ground = -2.88f; tree.clearMin = 4.4f; tree.clearMax = 7.2f;

            // 4-5 阿岩 in grandma's yard.
            var boy = Rig<BoyBody>(root.transform, "Aiyan", "aiyan", 5, cam, audio);
            var y = boy.transform;
            Backdrop(y, "Island", 0, .180f);
            boy.cameraSize = 2f; boy.cameraAt = new Vector2(-3f, -1.65f);
            boy.boy = SetPiece("Aiyan", y, TideSprite("Brother"), -2.5f, deck, .96f, 18);
            boy.boyArt = boy.boy.GetComponentInChildren<SpriteRenderer>();
            boy.subject = boy.boy;
            boy.grandma = SetPiece("Grandma at the door", y, S("Grandma"), -6.75f, deck, 1.2f, 16);
            boy.grandmaWindow = Prop("Grandma at the window", y, S("FaceGrandma"), -4.7f, -.8f, .32f, 13).transform.parent;
            boy.pot = Prop("Blue pot", y, S("PotBlueWhole"), -4.7f, -1.66f, .34f, 14);
            boy.oldPot = Prop("Mended pot", y, S("PotBlue"), -4.95f, -1.66f, .34f, 14);
            boy.newPot = Prop("New pot", y, S("Pot1"), -4.45f, -1.66f, .34f, 14);
            boy.growth = new[] { S("Pot1"), S("Pot2"), S("Pot3"), S("Pot5") };
            boy.shards = new SpriteRenderer[3];
            for (int i = 0; i < 3; i++) boy.shards[i] = Prop("Shard " + i, y, S("Shard"), -6.2f + i * .15f, deck, .1f, 17);
            string[] st = { "Glyph_scissors", "Glyph_cup", "Glyph_soil", "Glyph_window" };
            float[] sx = { -6.0f, -5.3f, -3.9f, -4.7f };
            boy.stations = new SpriteRenderer[4];
            for (int i = 0; i < 4; i++) boy.stations[i] = Prop("Station " + i, y, S(st[i]), sx[i], i == 3 ? -2.25f : deck, .3f, 19);
            boy.ball = Prop("Ball", y, S("Glyph_ball"), -3.7f, -2.7f, .2f, 20, true, false).transform.parent;
            var kitten = Prop("Cat", y, Plate("Kitten0"), -3.3f, deck, .3f, 17);
            boy.cat = kitten.transform.parent;
            boy.warm = OnCamera(cam, "Morning light", S("Pixel"), Vector2.zero, 20, 94);
            boy.warm.color = new Color(1, .82f, .55f, .16f);
            boy.ground = deck; boy.sillX = -4.7f; boy.sillY = -1.66f;

            director.bodies = new StoryBody[] { tv, gull, bell, tree, boy };
            foreach (var body in director.bodies) body.gameObject.SetActive(body.id == "tv");
        }
    }

}
