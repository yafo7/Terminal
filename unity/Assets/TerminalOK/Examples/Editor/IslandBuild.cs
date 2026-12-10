using System;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.UI;

namespace TerminalOK.Examples.Editor
{
    public static partial class ExampleSceneBuilder
    {
        public static readonly string[] WishScenes = { "Wish_Terminal", "Wish_Desktop", "Wish_Coast" };

        [MenuItem("Terminal OK/Island Wish/Create Missing Scenes")]
        public static void CreateIsland()
        {
            if(!Application.isBatchMode && !EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo()) return;
            font=AssetDatabase.LoadAssetAtPath<Font>(Root+"/Art/Fonts/AdwaitaMono-Regular.ttf");
            string[] templates = {"Example_Terminal","Example_Desktop","Example_World2D"};
            Action[] changes = { WishTerminal, WishDesktop, WishCoast };
            for(int i=0;i<3;i++) {
                string dest=Scenes+"/"+WishScenes[i]+".unity";
                if(File.Exists(dest)) continue;
                var scene=EditorSceneManager.OpenScene(Scenes+"/"+templates[i]+".unity");
                changes[i]();
                if(!EditorSceneManager.SaveScene(scene,dest)) throw new IOException(dest);
            }
            var paths=WishScenes.Select(n=>Scenes+"/"+n+".unity").ToArray();
            EditorBuildSettings.scenes=paths.Select(s=>new EditorBuildSettingsScene(s,true))
                .Concat(EditorBuildSettings.scenes.Where(s=>!paths.Contains(s.path))).ToArray();
        }
        [MenuItem("Terminal OK/Island Wish/Build Windows")]
        public static void BuildIsland()
        {
            CreateIsland();
            var dest="Build/IslandWish/TerminalOK.exe";
            var report=BuildPipeline.BuildPlayer(WishScenes.Select(n=>Scenes+"/"+n+".unity").ToArray(),dest,BuildTarget.StandaloneWindows64,BuildOptions.None);
            if(report.summary.result!=BuildResult.Succeeded) throw new InvalidOperationException("Island build: "+report.summary.result);
        }
        static void WishTerminal()
        {
            var old=UnityEngine.Object.FindObjectOfType<ExampleTerminal>();
            var term=old.gameObject.AddComponent<IslandTerminal>();
            term.output=old.output; term.output.text="..."; term.output.verticalOverflow=VerticalWrapMode.Overflow; term.output.supportRichText=true;
            term.prompt=old.prompt; term.prompt.text="okb@terminal-ok:~$"; term.input=old.input;
            term.row=old.inputRow; term.area=old.textArea;
            old.editorCursor.SetActive(false); term.row.gameObject.SetActive(false);
            term.voice=old.gameObject.AddComponent<AudioSource>(); term.voice.playOnAwake=false;
            UnityEngine.Object.DestroyImmediate(old.desktop);
            UnityEngine.Object.DestroyImmediate(old);
        }
        static void Remove(Transform t,string name)
        {
            var item=t.Find(name); if(item) UnityEngine.Object.DestroyImmediate(item.gameObject);
        }
        static Transform SetPiece(string name,Transform parent,Sprite sprite,float x,float floor,float height,int order)
        {
            var root=new GameObject(name).transform; root.SetParent(parent,false);
            root.position=new Vector3(x,floor,0);
            var actor=new GameObject("Artwork",typeof(SpriteRenderer)).GetComponent<SpriteRenderer>();
            actor.transform.SetParent(root,false); actor.sprite=sprite; actor.sortingOrder=order;
            float scale=height/sprite.bounds.size.y; actor.transform.localScale=Vector3.one*scale;
            actor.transform.localPosition=Vector3.up*height*.5f;
            actor.sharedMaterial=CoastMaterial;
            var tint=actor.gameObject.AddComponent<CoastDisplay>(); tint.scenery=actor; tint.landscape=false;
            return root;
        }
    }
}
