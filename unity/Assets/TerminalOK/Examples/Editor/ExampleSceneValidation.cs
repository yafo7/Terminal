using System;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.UI;

namespace TerminalOK.Examples.Editor
{
    // Explicitly launched validation only. Never runs during normal editing.
    [InitializeOnLoad]
    public static class ExampleSceneValidation
    {
        private const string Key = "TerminalOK.Examples.Validation";
        private static double next;
        static ExampleSceneValidation()
        {
            EditorApplication.update += Tick;
            next = EditorApplication.timeSinceStartup + 3;
        }

        public static void Run()
        {
            EditorSceneManager.OpenScene(ExampleSceneBuilder.Scenes + "/Example_Terminal.unity");
            SessionState.SetInt(Key, 1);
            EditorApplication.EnterPlaymode();
        }

        public static void FixOutputAndRun()
        {
            var scene = EditorSceneManager.OpenScene(ExampleSceneBuilder.Scenes + "/Example_Terminal.unity");
            GameObject.Find("Canvas/Console/Output").GetComponent<Text>().verticalOverflow = VerticalWrapMode.Overflow;
            EditorSceneManager.MarkSceneDirty(scene);
            EditorSceneManager.SaveScene(scene);
            Run();
        }

        private static void Require(bool condition, string message)
        {
            if (!condition) throw new Exception(message);
        }

        private static void Tick()
        {
            int step = SessionState.GetInt(Key, 0);
            if (step == 0 || !EditorApplication.isPlaying || EditorApplication.timeSinceStartup < next) return;
            next = EditorApplication.timeSinceStartup + 2;
            try
            {
                foreach (var root in SceneManager.GetActiveScene().GetRootGameObjects())
                    foreach (var t in root.GetComponentsInChildren<Transform>(true))
                        Require(GameObjectUtility.GetMonoBehavioursWithMissingScriptCount(t.gameObject) == 0, "Missing script: " + t.name);
                if (step == 1)
                {
                    var t=UnityEngine.Object.FindObjectOfType<ExampleTerminal>();
                    Require(t.input.isFocused && !t.editorCursor.activeSelf,"Terminal focus");
                    t.Submit("helloworld"); Require(t.output.text.EndsWith("hello"),"Command response");
                    t.Submit("ask"); t.Choose(1);
                    Require(t.output.text.Contains("> Stay in terminal"),"Answer selection");
                    Capture("terminal");
                    t.Confirm(); Require(t.inputRow.gameObject.activeSelf,"Input restored");
                    t.Submit("ask"); t.Confirm();
                }
                else if (step == 2)
                {
                    var b=Bench();
                    Require(!b.window.gameObject.activeSelf,"App starts closed");
                    Require(NoText(),"Desktop contains text");
                    Capture("desktop");
                    GameObject.Find("Canvas/Workbench/Dock shadow/Modules").GetComponent<Button>().onClick.Invoke();
                }
                else if (step == 3)
                {
                    var b=Bench();
                    Require(b.window.gameObject.activeInHierarchy && b.glass.alpha>.99f,"App did not open");
                    var rain=b.parts[(int)Cartridge.Rain];
                    var hits=new System.Collections.Generic.List<UnityEngine.EventSystems.RaycastResult>();
                    UnityEngine.EventSystems.EventSystem.current.RaycastAll(Pointer(b,rain.transform.position),hits);
                    Require(hits.Count>0 && hits[0].gameObject==rain.gameObject,"Rain card is not reachable by the pointer");
                    WorkbenchPointerProbe.Drag(Pointer(b,rain.transform.position).position,
                        Pointer(b,b.bays[1].position).position);
                    Require(WorkbenchSession.Wet,"EventSystem drag did not insert rain");
                    Drag(b,Cartridge.Sun,b.bays[1]); Require(!WorkbenchSession.Wet && WorkbenchSession.Has(Cartridge.Sun),"Weather replacement");
                    Drag(b,Cartridge.Rain,b.bays[1]);
                    Drag(b,Cartridge.Cold,b.bays[2]); Require(WorkbenchSession.Cold,"Cold insert");
                    Drag(b,Cartridge.Time,b.bays[3]);
                    Require(!WorkbenchSession.Travel(-1),"Unknown time available");
                    Drag(b,Cartridge.Prism,b.tray);Require(!WorkbenchSession.ColorOn,"Prism removal");
                }
                else if (step==4)
                {
                    var b=Bench();
                    Capture("assembly-frozen");
                    b.parts[(int)Cartridge.Prism].OnPointerClick(Pointer(b,b.parts[0].transform.position));
                    Require(WorkbenchSession.ColorOn,"Prism click");
                    Drag(b,Cartridge.Cold,b.tray);
                }
                else if (step==5)
                {
                    Capture("assembly");
                    var b=Bench(); b.Close(); b.Open();
                    GameObject.Find("Canvas/Workbench/Dock shadow/World").GetComponent<Button>().onClick.Invoke();
                }
                else if (step==6)
                {
                    var cat=UnityEngine.Object.FindObjectOfType<CoastCat>();
                    Require(cat && cat.panorama.sharedMaterial.shader.isSupported && NoText(),"World components");
                    Capture("world-rain");
                    var from=cat.transform.position;
                    float cy=cat.view.transform.position.y;
                    cat.Frame(0,true,false,1);
                    Require(cat.transform.position.y>from.y && cat.view.transform.position.y>cy,"Jump / look up");
                    float raised=cat.view.transform.position.y;
                    for(int i=0;i<Mathf.CeilToInt(1.3f/Time.deltaTime);i++) cat.Frame(0,false,false,-1);
                    Require(cat.view.transform.position.y<raised && Mathf.Abs(cat.transform.position.y-from.y)<.02f,"Look down / landing");
                    for(int i=0;i<12;i++) cat.Frame(1,i==0,false,1);
                    Require(cat.transform.position.x>from.x,"Cat walk");
                    cat.Frame(0,false,true,0);
                }
                else if (step==7)
                {
                    Require(WorkbenchSession.Count==2 && WorkbenchSession.Index==1,"Bookmarks");
                    var b=Bench(); b.Open(); b.Earlier();
                    Require(WorkbenchSession.Index==0 && Mathf.Abs(WorkbenchSession.Hour-10)<.01f,"Rewind");
                    b.Later(); Require(WorkbenchSession.Index==1,"Forward");
                    Drag(b,Cartridge.Cold,b.bays[2]);
                    GameObject.Find("Canvas/Workbench/Dock shadow/World").GetComponent<Button>().onClick.Invoke();
                }
                else if (step==8)
                {
                    Require(WorkbenchSession.Cold && WorkbenchSession.Wet,"Snow state did not survive scene change");
                    Capture("world-frozen");
                    SessionState.SetInt(Key,0);
                    Debug.Log("TERMINAL_OK_EXAMPLES_VALIDATION_PASS"); EditorApplication.Exit(0); return;
                }

                SessionState.SetInt(Key, step + 1);
            }
            catch (Exception e)
            {
                SessionState.SetInt(Key, 0);
                Debug.LogException(e);
                EditorApplication.Exit(1);
            }
        }

        static WorkbenchDesktop Bench() => UnityEngine.Object.FindObjectOfType<WorkbenchDesktop>();
        static bool NoText() => !SceneManager.GetActiveScene().GetRootGameObjects().SelectMany(
            root=>root.GetComponentsInChildren<UnityEngine.UI.Text>(true)).Any();
        static UnityEngine.EventSystems.PointerEventData Pointer(WorkbenchDesktop board,Vector3 world)
        {
            var events=UnityEngine.EventSystems.EventSystem.current;
            var data=new UnityEngine.EventSystems.PointerEventData(events);
            data.position=RectTransformUtility.WorldToScreenPoint(Camera.main,world);
            data.pressPosition=data.position;
            var raycaster=board.GetComponentInParent<UnityEngine.UI.GraphicRaycaster>();
            data.pointerPressRaycast=new UnityEngine.EventSystems.RaycastResult{module=raycaster};
            return data;
        }
        static void Drag(WorkbenchDesktop b,Cartridge id,RectTransform to)
        {
            var chip=b.parts[(int)id]; var p=Pointer(b,chip.transform.position);
            chip.OnBeginDrag(p);
            p.position=RectTransformUtility.WorldToScreenPoint(Camera.main,to.TransformPoint(to.rect.center));
            chip.OnDrag(p);chip.OnEndDrag(p);
        }

        private static void Capture(string name)
        {
            string directory = Path.GetFullPath("../docs/qa/screenshots/unity-workbench");
            Directory.CreateDirectory(directory);
            foreach (var size in new[] { new Vector2Int(1600, 900), new Vector2Int(1280, 1024) })
            {
                var camera = Camera.main;
                var target = new RenderTexture(size.x, size.y, 24, RenderTextureFormat.ARGB32);
                camera.targetTexture = target;
                camera.aspect = (float)size.x / size.y;
                var aspect = camera.GetComponent<ExampleAspectCamera>();
                if (aspect != null && aspect.enabled) aspect.Fit();
                var cat=UnityEngine.Object.FindObjectOfType<CoastCat>();
                if (cat) cat.FitCamera();
                Canvas.ForceUpdateCanvases();
                camera.Render();
                RenderTexture.active = target;
                var texture = new Texture2D(size.x, size.y, TextureFormat.RGB24, false);
                texture.ReadPixels(new Rect(0, 0, size.x, size.y), 0, 0);
                texture.Apply();
                File.WriteAllBytes(Path.Combine(directory, name + "-" + size.x + "x" + size.y + ".png"), texture.EncodeToPNG());
                camera.targetTexture = null;
                camera.ResetAspect();
                RenderTexture.active = null;
                target.Release();
                UnityEngine.Object.DestroyImmediate(texture);
                UnityEngine.Object.DestroyImmediate(target);
            }
        }
    }
}
