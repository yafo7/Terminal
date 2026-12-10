using System;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.Events;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.SceneManagement;
using UnityEngine.Tilemaps;
using UnityEngine.UI;

namespace TerminalOK.Examples.Editor
{
    public static partial class ExampleSceneBuilder
    {
        public const string Root = "Assets/TerminalOK/Examples";
        public const string Scenes = Root + "/Scenes";
        private static readonly string[] Names = { "Example_Terminal", "Example_Desktop", "Example_World2D" };
        private static Font font;
        private static readonly Color Ink = Hex("20251F");
        private static readonly Color Paper = Hex("E0DBCA");
        private static readonly Color Sage = Hex("A2AF98");

        [MenuItem("Terminal OK/Examples/Create Missing Scenes")]
        public static void CreateMissing()
        {
            if (!Application.isBatchMode && !EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo()) return;
            Directory.CreateDirectory(Scenes);
            AssetDatabase.Refresh();
            font = AssetDatabase.LoadAssetAtPath<Font>(Root + "/Art/Fonts/AdwaitaMono-Regular.ttf");
            if (font == null) throw new InvalidOperationException("Missing Adwaita Mono font.");
            PrepareArt();
            ImportBench();
            Action[] builders = { Terminal, Desktop, World };
            for (int i = 0; i < Names.Length; i++)
            {
                string path = Scenes + "/" + Names[i] + ".unity";
                if (File.Exists(path)) continue; // Existing user-authored scenes are never regenerated.
                EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
                builders[i]();
                EditorSceneManager.SaveScene(SceneManager.GetActiveScene(), path);
            }
            var existing = EditorBuildSettings.scenes.ToList();
            foreach (string name in Names)
            {
                string path = Scenes + "/" + name + ".unity";
                if (!existing.Any(s => s.path == path)) existing.Add(new EditorBuildSettingsScene(path, true));
            }
            EditorBuildSettings.scenes = existing.ToArray();
            AssetDatabase.SaveAssets();
            EditorSceneManager.OpenScene(Scenes + "/Example_Terminal.unity");
            Debug.Log("Terminal OK: three editable example scenes ready.");
        }

        [MenuItem("Terminal OK/Examples/Open Terminal")]
        public static void OpenTerminal() { Open(0); }
        [MenuItem("Terminal OK/Examples/Open Desktop")]
        public static void OpenDesktop() { Open(1); }
        [MenuItem("Terminal OK/Examples/Open World 2D")]
        public static void OpenWorld() { Open(2); }
        private static void Open(int index)
        {
            if (EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo())
                EditorSceneManager.OpenScene(Scenes + "/" + Names[index] + ".unity");
        }

        private static Color Hex(string s)
        {
            ColorUtility.TryParseHtmlString("#" + s, out Color c);
            return c;
        }

        private static Camera Camera(Color background)
        {
            var go = new GameObject("Main Camera", typeof(Camera), typeof(AudioListener));
            go.tag = "MainCamera";
            go.transform.position = new Vector3(0, 0, -10);
            var camera = go.GetComponent<Camera>();
            camera.orthographic = true;
            camera.orthographicSize = 4.5f;
            camera.clearFlags = CameraClearFlags.SolidColor;
            camera.backgroundColor = background;
            camera.nearClipPlane = .1f;
            camera.farClipPlane = 100;
            camera.allowHDR = false;
            camera.allowMSAA = false;
            return camera;
        }

        private static RectTransform Canvas(Camera camera)
        {
            var go = new GameObject("Canvas", typeof(RectTransform), typeof(Canvas), typeof(CanvasScaler), typeof(GraphicRaycaster));
            var canvas = go.GetComponent<Canvas>();
            canvas.renderMode = RenderMode.ScreenSpaceCamera;
            canvas.worldCamera = camera;
            canvas.planeDistance = 1;
            canvas.pixelPerfect = true;
            var scaler = go.GetComponent<CanvasScaler>();
            scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
            scaler.referenceResolution = new Vector2(1600, 900);
            scaler.screenMatchMode = CanvasScaler.ScreenMatchMode.MatchWidthOrHeight;
            scaler.matchWidthOrHeight = .5f;
            new GameObject("EventSystem", typeof(EventSystem), typeof(StandaloneInputModule));
            return go.GetComponent<RectTransform>();
        }

        private static RectTransform Rect(string name, Transform parent, Vector2 position, Vector2 size)
        {
            var go = new GameObject(name, typeof(RectTransform));
            var rt = go.GetComponent<RectTransform>();
            rt.SetParent(parent, false);
            rt.anchorMin = rt.anchorMax = new Vector2(0, 1);
            rt.pivot = new Vector2(0, 1);
            rt.anchoredPosition = new Vector2(position.x, -position.y);
            rt.sizeDelta = size;
            return rt;
        }

        private static void Stretch(RectTransform rt, float left = 0, float top = 0, float right = 0, float bottom = 0)
        {
            rt.anchorMin = Vector2.zero;
            rt.anchorMax = Vector2.one;
            rt.offsetMin = new Vector2(left, bottom);
            rt.offsetMax = new Vector2(-right, -top);
        }

        private static Image Image(string name, Transform parent, Vector2 pos, Vector2 size, Color color)
        {
            var rt = Rect(name, parent, pos, size);
            var image = rt.gameObject.AddComponent<Image>();
            image.color = color;
            image.raycastTarget = false;
            return image;
        }

        private static Text Text(string name, Transform parent, Vector2 pos, Vector2 size, string content, int fontSize, Color color)
        {
            var rt = Rect(name, parent, pos, size);
            var text = rt.gameObject.AddComponent<Text>();
            text.font = font;
            text.text = content;
            text.fontSize = fontSize;
            text.color = color;
            text.supportRichText = false;
            text.raycastTarget = false;
            text.horizontalOverflow = HorizontalWrapMode.Wrap;
            text.verticalOverflow = VerticalWrapMode.Truncate;
            return text;
        }

        private static Button Button(Image image)
        {
            image.raycastTarget = true;
            var button = image.gameObject.AddComponent<Button>();
            button.targetGraphic = image;
            var colors = button.colors;
            colors.highlightedColor = new Color(.9f, .95f, .9f, 1);
            colors.pressedColor = new Color(.7f, .8f, .7f, 1);
            colors.selectedColor = Color.white;
            button.colors = colors;
            button.navigation = new Navigation { mode = Navigation.Mode.None };
            return button;
        }

        private static void Link(Button button, string sceneName)
        {
            var link = button.gameObject.AddComponent<ExampleSceneLink>();
            link.sceneName = sceneName;
            UnityEventTools.AddPersistentListener(button.onClick, link.Open);
        }

        private static void Terminal()
        {
            var canvas = Canvas(Camera(Color.black));
            var area = Rect("Console", canvas, Vector2.zero, Vector2.zero);
            Stretch(area, 24, 24, 24, 24);
            var output = Text("Output", area, Vector2.zero, new Vector2(1552, 80), "Terminal OK\n\nokb: hello.", 26, Hex("EEEEEC"));
            output.verticalOverflow = VerticalWrapMode.Overflow;
            output.rectTransform.anchorMax = new Vector2(1, 1);
            output.rectTransform.sizeDelta = new Vector2(0, 96);
            var row = Rect("CommandLine", area, new Vector2(0, 118), new Vector2(0, 40));
            row.anchorMax = new Vector2(1, 1);
            var prefix = Text("Prompt", row, Vector2.zero, new Vector2(278, 40), "user@terminal:~$", 26, Color.green);
            var inputBg = Image("CommandInput", row, new Vector2(276, 0), new Vector2(0, 40), Color.black);
            inputBg.rectTransform.anchorMax = new Vector2(1, 1);
            inputBg.rectTransform.sizeDelta = new Vector2(-276, 40);
            inputBg.raycastTarget = true;
            var inputText = Text("Text", inputBg.transform, Vector2.zero, Vector2.zero, "", 26, Hex("EEEEEC"));
            Stretch(inputText.rectTransform, 2, 0, 2, 0);
            var input = inputBg.gameObject.AddComponent<InputField>();
            input.textComponent = inputText;
            input.targetGraphic = inputBg;
            input.lineType = InputField.LineType.SingleLine;
            input.characterLimit = 160;
            input.customCaretColor = true;
            input.caretColor = Color.green;
            input.caretWidth = 13;
            input.caretBlinkRate = 1.8f;
            input.selectionColor = new Color(0, .5f, 0, .6f);
            var previewCursor = Image("EditorCursorPreview", inputBg.transform, new Vector2(2, 3), new Vector2(14, 29), Color.green);
            var runtime = area.gameObject.AddComponent<ExampleTerminal>();
            runtime.output = output;
            runtime.prompt = prefix;
            runtime.input = input;
            runtime.inputRow = row;
            runtime.textArea = area;
            runtime.editorCursor = previewCursor.gameObject;
            runtime.desktop = area.gameObject.AddComponent<ExampleSceneLink>();
            runtime.desktop.sceneName = "Example_Desktop";
        }

        private static void Desktop() => InstallDesktop(Canvas(Camera(Sage)));

        private static void World()
        {
            var camera = Camera(Hex("64C9CF"));
            camera.gameObject.AddComponent<ExampleAspectCamera>();
            var artwork = new GameObject("VisualReference");
            var coast = new GameObject("Coast_Approved_v03", typeof(SpriteRenderer));
            coast.transform.SetParent(artwork.transform, false);
            var renderer = coast.GetComponent<SpriteRenderer>();
            renderer.sprite = AssetDatabase.LoadAssetAtPath<Sprite>(Root + "/Art/Coast/coast-approved-v03.png");
            renderer.sortingOrder = -100;
            renderer.sharedMaterial = AssetDatabase.LoadAssetAtPath<Material>(Root + "/Art/Coast/CoastUnlit.mat");
            var grid = new GameObject("WorldGrid", typeof(Grid));
            foreach (var pair in new[] { ("Ground", 0), ("Decoration", 10), ("Foreground", 30) })
            {
                var map = new GameObject(pair.Item1, typeof(Tilemap), typeof(TilemapRenderer));
                map.transform.SetParent(grid.transform, false);
                map.GetComponent<TilemapRenderer>().sortingOrder = pair.Item2;
            }
            InstallWorld(camera, renderer, new GameObject("Actors").transform);
            new GameObject("Interactables");
            new GameObject("SceneEntrances");
        }

        private static void PrepareArt()
        {
            Directory.CreateDirectory(Root + "/Art/Icons");
            string[] ids = { "terminal", "folder", "cat", "gui", "network", "world", "view" };
            foreach (string id in ids)
            {
                string path = Root + "/Art/Icons/" + id + ".png";
                if (!File.Exists(path)) File.WriteAllBytes(path, Icon(id).EncodeToPNG());
            }
            AssetDatabase.Refresh();
            foreach (string id in ids) ImportSprite(Root + "/Art/Icons/" + id + ".png", 24);
            string coast = Root + "/Art/Coast/coast-approved-v03.png";
            var texture = AssetDatabase.LoadAssetAtPath<Texture2D>(coast);
            ImportSprite(coast, texture.height / 9f);
            string matPath = Root + "/Art/Coast/CoastUnlit.mat";
            if (!File.Exists(matPath))
            {
                var shader = Shader.Find("Universal Render Pipeline/2D/Sprite-Unlit-Default");
                if (shader == null) throw new InvalidOperationException("URP 2D unlit shader unavailable.");
                AssetDatabase.CreateAsset(new Material(shader), matPath);
            }
        }

        private static void ImportSprite(string path, float ppu)
        {
            var importer = (TextureImporter)AssetImporter.GetAtPath(path);
            importer.textureType = TextureImporterType.Sprite;
            importer.spriteImportMode = SpriteImportMode.Single;
            importer.spritePixelsPerUnit = ppu;
            importer.filterMode = FilterMode.Point;
            importer.mipmapEnabled = false;
            importer.alphaIsTransparency = true;
            importer.textureCompression = TextureImporterCompression.Uncompressed;
            importer.maxTextureSize = 2048;
            importer.SaveAndReimport();
        }

        // Small code-native placeholder icons, separate replaceable sprite assets.
        private static Texture2D Icon(string id)
        {
            var t = new Texture2D(24, 24, TextureFormat.RGBA32, false);
            t.SetPixels(Enumerable.Repeat(Color.clear, 24 * 24).ToArray());
            Action<int, int> dot = (x, y) => { if (x >= 0 && x < 24 && y >= 0 && y < 24) t.SetPixel(x, 23 - y, Color.white); };
            Action<int, int, int, int> box = (x, y, w, h) => { for (int a = x; a < x + w; a++) for (int b = y; b < y + h; b++) dot(a, b); };
            Action<int, int, int, int> frame = (x, y, w, h) => { box(x, y, w, 1); box(x, y + h - 1, w, 1); box(x, y, 1, h); box(x + w - 1, y, 1, h); };
            if (id == "terminal" || id == "gui")
            {
                frame(2, 3, 20, 18); box(2, 7, 20, 1); box(4, 5, 2, 1); box(8, 5, 2, 1);
                if (id == "terminal") { dot(6, 11); dot(7, 12); dot(8, 13); dot(7, 14); dot(6, 15); box(12, 16, 6, 1); }
                else { frame(5, 10, 5, 8); box(13, 11, 6, 1); box(13, 14, 6, 1); box(13, 17, 4, 1); }
            }
            else if (id == "folder") { frame(2, 7, 20, 14); box(3, 4, 7, 1); box(2, 5, 1, 3); box(10, 5, 1, 2); box(3, 10, 18, 1); }
            else if (id == "network") { frame(9, 2, 6, 6); box(11, 8, 1, 5); box(4, 12, 16, 1); box(4, 12, 1, 4); box(11, 12, 1, 4); box(19, 12, 1, 4); frame(1, 16, 6, 6); frame(9, 16, 6, 6); frame(17, 16, 6, 6); }
            else if (id == "world")
            {
                for (int y = 2; y < 22; y++) for (int x = 2; x < 22; x++) { float r = Vector2.Distance(new Vector2(x, y), new Vector2(11.5f, 11.5f)); if (r > 9 && r < 10.3f) dot(x, y); }
                box(11, 2, 1, 20); box(3, 8, 18, 1); box(3, 15, 18, 1); box(6, 4, 1, 16); box(17, 4, 1, 16);
            }
            else if (id == "view")
            {
                for (int x = 1; x < 23; x++) { int y = 5 + Mathf.Abs(x - 12) / 2; dot(x, y); dot(x, 23 - y); }
                box(9, 9, 6, 6);
            }
            else
            {
                frame(5, 8, 14, 11); box(5, 3, 1, 6); box(6, 4, 1, 4); box(7, 5, 1, 3); box(18, 3, 1, 6); box(17, 4, 1, 4); box(16, 5, 1, 3); box(8, 11, 2, 2); box(14, 11, 2, 2); dot(11, 15); dot(12, 16); box(2, 14, 3, 1); box(19, 14, 3, 1);
            }
            t.Apply();
            return t;
        }
    }
}
