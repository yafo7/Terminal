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
    // Run explicitly in graphics-enabled batch Play Mode.
    [InitializeOnLoad]
    public static class IslandValidation
    {
        const string Key="TerminalOK.Island.Route";
        static double entered, next;
        static int cursor;
        // Prologue and chapter one, then the coast. "!n" picks a choice, "?" expects text, "@" expects a story step, "#" takes a screenshot.
        static readonly string[] Script = {
            "#terminal", "!", "!", "!", "@Ls",
            "ls", "@Readme", "cat readme", "!1", "@Date", "date", "!", "@Uptime", "uptime", "@Drawer",
            "ls", "ls -a", "@DrawerItems", "cd .drawer", "cat button", "cat shell", "cat 0x2A", "cat note", "@Home",
            "ls /home", "@Knock", "cd /home/oka", "@Modules", "cd /home/oka", "cd ~",
            "cat /var/cache/wishes/wish_000001", "ls /modules", "@Df", "df -h", "?32M", "@Install",
            "cp readme /tmp", "?Permission denied",
            "install Seeing", "?requires InterNet", "install InterNet", "x", "?y / n", "y", "@Talk",
            "cat contacts", "?cat", "talk cat", "!", "!", "#chat", "!", "@Seeing",
            "install Seeing", "?wishes.tar.gz", "du -sh /var/*", "#story-bridge", "install Seeing",
        };
        static IslandValidation() { EditorApplication.update+=Tick; }
        public static void Run()
        {
            EditorSceneManager.OpenScene(ExampleSceneBuilder.Scenes+"/Wish_Terminal.unity");
            SessionState.SetInt(Key,1);
            EditorApplication.EnterPlaymode();
        }
        static void Require(bool ok,string label) { if(!ok) throw new Exception(label); }
        static void Walk(CoastCat cat,float x)
        {
            float dt=Mathf.Max(Time.deltaTime,.00001f);
            int limit=Mathf.CeilToInt(52f/(dt*cat.stride))+8;
            for (int i=0; i<limit && Mathf.Abs(x-cat.transform.position.x)>.03f; i++) {
                float before=cat.transform.position.x;
                cat.Frame(Mathf.Clamp((x-before)/(dt*cat.stride),-1,1),false,false,0);
                if (Mathf.Abs(cat.transform.position.x-before)<.000001f) break;
            }
        }
        static void Drag(WorkbenchDesktop board,Cartridge id,RectTransform to)
        {
            var piece=board.parts[(int)id];
            WorkbenchPointerProbe.Drag(RectTransformUtility.WorldToScreenPoint(Camera.main,piece.transform.position),
                RectTransformUtility.WorldToScreenPoint(Camera.main,to.TransformPoint(to.rect.center)));
        }
        static void Dock(WorkbenchDesktop board,string item)
        {
            board.transform.Find("Dock shadow/"+item).GetComponent<Button>().onClick.Invoke();
        }
        static void Wordless()
        {
            var roots=SceneManager.GetActiveScene().GetRootGameObjects();
            Require(!roots.SelectMany(o=>o.GetComponentsInChildren<Text>(true)).Any(),"Visible scene contains a text component");
            foreach(var t in roots.SelectMany(o=>o.GetComponentsInChildren<Transform>(true)))
                Require(GameObjectUtility.GetMonoBehavioursWithMissingScriptCount(t.gameObject)==0,"Missing script on "+t.name);
        }
        static void Tick()
        {
            int step=SessionState.GetInt(Key,0);
            if(step==0 || !EditorApplication.isPlaying || EditorApplication.timeSinceStartup<next) return;
            double now=EditorApplication.timeSinceStartup;
            next=now+.10;
            if(entered==0) entered=now;
            try {
                Require(now-entered<45,"Route timed out at "+step);
                var term=UnityEngine.Object.FindObjectOfType<IslandTerminal>();
                var w=UnityEngine.Object.FindObjectOfType<IslandWish>();
                var b=UnityEngine.Object.FindObjectOfType<WorkbenchDesktop>();
                switch(step) {
                    case 1:
                        if(!term || !term.output.text.Contains("...")) return;
                        term.letterDelay=.002f; cursor=0;
                        term.Wake();term.Wake();term.Wake(); break;
                    case 2:
                        if(cursor>=Script.Length) { SessionState.SetInt(Key,7); entered=now; return; }
                        if(!term || term.Working) return;
                        string token=Script[cursor];
                        if(token.StartsWith("?")) Require(term.output.text.Contains(token.Substring(1)),"Expected text "+token);
                        else if(token.StartsWith("@")) Require(term.Step==token.Substring(1),"Expected step "+token+" but was "+term.Step);
                        else if(token.StartsWith("#")) Shot(token.Substring(1));
                        else if(token.StartsWith("!")) { if(!term.AwaitingChoice) return; term.Pick(token.Length>1?int.Parse(token.Substring(1)):0); }
                        else { if(!term.AwaitingInput) return; term.Submit(token); }
                        Debug.Log("Island story / "+token);
                        cursor++; entered=now; return;
                    case 7:
                        if(!w || !WorkbenchSession.Visited) return;
                        Wordless();
                        Require(w.lines.Length==6 && w.lines.All(a=>a && a.length>.2f) && w.pictures.All(x=>x),"Missing voice or picture");
                        Require(!IslandSession.Day && WorkbenchSession.Wet && w.rooms.Length==3,"Rainy coastal arrival");
                        Shot("island-night"); Walk(w.cat,w.sister.position.x-.3f); w.Interact();
                        Require(w.Paused && w.voice.clip==w.lines[0],"Wish voice");
                        w.Interact(); w.Interact(); w.Interact();
                        Require(IslandSession.HeardWish,"Wish recorded");
                        float origin=w.cat.transform.position.y;
                        w.cat.Frame(0,true,false,1);
                        Require(w.cat.transform.position.y>origin,"Jump");
                        Walk(w.cat,0); Require(w.cat.panorama==w.rooms[1],"Island to causeway");
                        Walk(w.cat,-12);Require(w.cat.panorama==w.rooms[0],"Return across edge");
                        Walk(w.cat,10);Require(w.cat.transform.position.x<w.gate.position.x,"Night closure");
                        Walk(w.cat,w.pillar.position.x);w.Interact();break;
                    case 8:
                        if(!b) return;
                        if(!b.window.gameObject.activeSelf) {
                            Wordless(); Shot("desktop"); Dock(b,"Modules"); return;
                        }
                        if(b.glass.alpha<.98f) return;
                        Wordless(); Require(!b.previewCat && !UnityEngine.Object.FindObjectOfType<CoastDisplay>(),"Live world preview in the workbench");
                        Require(!b.past.interactable && !b.future.interactable,"Hourglass gate");
                        Require(b.parts.All(part=>part.GetComponent<Image>().sprite.name=="Chip"+part.kind),"Original cartridge artwork");
                        Shot("assembly");
                        Drag(b,Cartridge.Prism,b.tray);Require(!WorkbenchSession.ColorOn,"Remove prism");
                        Drag(b,Cartridge.Cold,b.bays[2]);Require(WorkbenchSession.Cold && WorkbenchSession.Wet,"Snow/ice");
                        b.Close(); Dock(b,"World");break;
                    case 9:
                        if(!w || !w.cat.panorama || w.cat.panorama!=w.rooms[1]) return;
                        Require(Mathf.Abs(w.cat.transform.position.x-w.pillar.position.x)<.15f,"Return to pillar");
                        Shot("causeway-frozen");w.Interact();break;
                    case 10:
                        if(!b) return;
                        if(!b.window.gameObject.activeSelf) { Dock(b,"Modules"); return; }
                        if(b.glass.alpha<.98f) return;
                        Drag(b,Cartridge.Prism,b.bays[0]);Drag(b,Cartridge.Cold,b.parts[(int)Cartridge.Cold].home);
                        Drag(b,Cartridge.Sun,b.bays[1]);Drag(b,Cartridge.Time,b.bays[3]);
                        Require(WorkbenchSession.ColorOn && !WorkbenchSession.Cold && WorkbenchSession.Has(Cartridge.Sun) && b.past.interactable && !IslandSession.PassageOpen,"Sun at night: prism="+WorkbenchSession.ColorOn+" cold="+WorkbenchSession.Cold+" weather="+WorkbenchSession.Weather+" clock="+WorkbenchSession.Clock+" day="+IslandSession.Day);
                        b.past.onClick.Invoke(); Require(IslandSession.PassageOpen && b.future.interactable,"Day and sun");
                        b.future.onClick.Invoke();Require(!IslandSession.PassageOpen,"Night selection");b.past.onClick.Invoke();break;
                    case 11:
                        Shot("assembly-fitted");Dock(b,"Terminal");break;
                    case 15:
                        if(!term || !term.row.gameObject.activeSelf) return;
                        term.Submit("exit"); break;
                    case 16:
                        if(!b || b.window.gameObject.activeSelf) return;
                        Dock(b,"World");break;
                    case 12:
                        if(!w || w.cat.panorama!=w.rooms[1]) return;
                        Require(!w.gate.gameObject.activeSelf,"Passage still closed");Shot("causeway-day");
                        Walk(w.cat,w.town.position.x-.35f); Require(w.cat.panorama==w.rooms[2],"Town crossing");
                        Time.timeScale=5;break;
                    case 13:
                        if(!IslandSession.Crossed) return;
                        Time.timeScale=1; w.Interact(); Require(w.Paused && w.voice.clip==w.lines[3],"Arrival exchange");break;
                    case 14:
                        Shot("town");w.Interact();w.Interact();
                        Require(IslandSession.Thanked && !w.Paused,"Wish completion");
                        SessionState.SetInt(Key,0);Debug.Log("ISLAND_WISH_ROUTE_PASS");EditorApplication.Exit(0);return;
                }
                Debug.Log("Island route / "+step);
                SessionState.SetInt(Key,step==11 ? 15 : step==16 ? 12 : step+1); entered=now;
                if(step==10) next=now+.6;
            } catch(Exception ex) { SessionState.SetInt(Key,0); Debug.LogException(ex);EditorApplication.Exit(1); }
        }
        static void Shot(string name)
        {
            string dir=Path.GetFullPath("../docs/qa/screenshots/island-wish");
            Directory.CreateDirectory(dir);
            var cam=Camera.main;
            var previous=cam.targetTexture;
            var active=RenderTexture.active;
            var rt=RenderTexture.GetTemporary(1280,720,24,RenderTextureFormat.ARGB32);
            var tex=new Texture2D(1280,720,TextureFormat.RGB24,false);
            try {
                cam.targetTexture=rt;cam.aspect=16f/9;
                var cat=UnityEngine.Object.FindObjectOfType<CoastCat>();
                if(cat) cat.FitCamera();
                Canvas.ForceUpdateCanvases();
                cam.Render(); RenderTexture.active=rt;
                tex.ReadPixels(new Rect(0,0,1280,720),0,0);tex.Apply();
                File.WriteAllBytes(Path.Combine(dir,name+".png"),tex.EncodeToPNG());
            } finally {
                cam.targetTexture=previous;cam.ResetAspect();RenderTexture.active=active;
                RenderTexture.ReleaseTemporary(rt);UnityEngine.Object.DestroyImmediate(tex);
            }
        }
    }
}
