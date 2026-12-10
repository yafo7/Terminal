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
    // Plays the whole story in Play Mode, from three Enter presses to the epilogue.
    // Tokens: plain text = terminal input; "!" / "!n" = choose; "?" expect text; "@" expect story step; "&" expect flag;
    // "#" screenshot; "%..." scene, desktop, body and meta actions (see Do()).
    [InitializeOnLoad]
    public static class StoryValidation
    {
        const string Key = "TerminalOK.Story.Route";
        static double entered, next;
        static int cursor, sub;
        static string missing = "";
        static readonly string[] Script = {
            // Prologue and chapter one
            "#s01-wake", "!", "!", "!", "@Ls", "ls", "cat readme", "!1", "date", "!", "uptime", "ls -a", "cd .drawer",
            "cat button", "cat shell", "cat 0x2A", "cat note", "@Home", "ls /home", "cd /home/oka", "@Modules", "cd ~",
            "ls /modules", "df -h", "?32M", "@Install", "install InterNet", "x", "?y / n", "y", "@Talk", "talk cat", "!", "!", "#s02-cat", "!", "@Desktop",
            // Chapter two: the desktop and InterNet
            "install Desktop", "?not enough space", "@Space", "du -sh /*", "@Wishes", "ls /var/cache/wishes", "@Pack",
            "cat /var/cache/wishes/wish_000731", "rm -r /var/cache/wishes", "?压一压", "pack /var/cache/wishes", "?Permission denied",
            "sudo pack /var/cache/wishes", "nope", "wait4a", "?wishes.tar.gz", "@DesktopAgain", "install Desktop", "@Startx", "startx",
            "%scene:Story_Desktop", "%wait:2", "#s03-desktop", "!", "%wait:1",
            "%open:internet", "%chat:cat", "%settle", "#s04-internet", "@SeeingInstall",
            "%trash:junk1", "&trash.junk1", "%trash:parcel", "%emptytrash", "%open:drawer", "#s03b-desktop-play", "%close:drawer",
            // Chapter three: return to full-screen black Terminal, then Video Call into Cat's POV and Harness
            "%open:terminal", "#s04b-terminal-back", "install Seeing", "@SeeCat", "startx",
            "%open:internet", "%chat:cat", "%call", "%world:Wish_Coast", "%coast:wish", "%settle", "?Harness",
            "%open:terminal", "install Harness", "exit",
            "%open:harness", "%rule:Sun", "%rule:Time", "%harness:earlier", "%wait:1", "#s05-harness", "%coast:town", "%settle", "!", "@Board",
            // 4-1 television
            "ls /var/wishes", "cat /var/wishes/0001", "see tv", "%world:Wish_Body", "%body:agree", "#s06-tv", "%body:play0", "%idle",
            "%body:play5", "%idle", "%body:play1", "%idle", "%body:play2", "%idle", "%body:play3", "%idle", "&tv.planted",
            "%rule:Rain", "%rule:Sun", "%rule:Cold", "%rule:Cold", "%rule:Rain", "%rule:Sun", "%rule:Rain", "%rule:Sun", "%rule:Rain", "%rule:Sun",
            "%wait:4", "#s07-tv-bloom", "&wish1.done", "%settle", "@Board",
            // 4-2 gull
            "cat /var/wishes/0002", "%open:internet", "%chat:xiaoman", "%call", "%world:Wish_Body", "%body:agree", "%wait:5", "#s08-gull",
            "%body:window", "&gull.at.window", "%body:away", "&gull.reply", "%rule:WindWest", "%body:takeoff", "%body:home",
            "%wait:3", "#s09-mirrors", "&wish2.done", "%settle",
            // 4-3 bell
            "cat /var/wishes/0003", "see bell", "%world:Wish_Body", "%body:agree", "%rule:Moon", "&bell.letter", "%settle", "#s10-bell",
            "fetch letter", "!", "y", "&bell.read", "&file:给老周的信.txt", "%rule:WindWest", "%body:ring", "%wait:4", "#s11-lights",
            "&wish3.done", "%settle", "?奇怪的卡片",
            // 4-4 tree and a real night
            "cat /var/wishes/0004", "see tree", "%world:Wish_Body", "%body:agree", "%rule:WindEast", "%rule:Sun", "%body:drop", "&tree.seeded",
            "#s12-tree", "%rule:Rain", "&tree.soaked", "%settle", "@Sleep", "%relaunch", "%scene:Story_Desktop", "%settle", "@Board", "see tree",
            "%world:Wish_Body", "%wait:2", "#s13-swing", "&wish4.done", "%settle",
            // 4-5 the broken pot
            "cat /var/wishes/0005", "see aiyan", "%world:Wish_Body", "%body:agree", "%body:shards", "%rule:Time", "%wait:1", "#s14-morning",
            "%body:look", "&boy.saw", "%rule:Time", "%wait:1", "%body:grandma", "%idle", "&boy.told", "%body:station", "%idle", "%body:station", "%idle",
            "%body:station", "%idle", "%body:station", "%idle", "&boy.planted", "%rule:Rain", "%rule:Sun", "%rule:Rain", "%rule:Sun",
            "%wait:3", "#s15-two-pots", "&wish5.done", "%settle",
            // 4-6 everyone helps
            "@Flood", "%wait:1", "kill", "@SendArchive", "%open:internet", "#s16-friends", "send /var/cache/wishes.tar.gz pillar", "@Who",
            // Chapter five
            "who", "@Su", "su oka", "%password", "@OkaLog", "cat oka.log", "@Plan", "cat .plan", "@Trace", "traceroute home", "!",
            "@PackTry", "pack okb", "!", "@LastWalk", "see cat", "%world:Wish_Coast", "%wait:1", "#s17-last-walk", "%coast:pillar",
            "&lastwalk.done", "%settle", "@UninstallSeeing", "%trashapp:seeing", "@Cards", "uninstall Harness", "?规律开着", "%open:harness", "%clearrules",
            "%settle", "@UninstallHarness", "#s18-rules-off", "uninstall Harness", "@UninstallDesktop", "uninstall Desktop",
            "%scene:Wish_Terminal", "%settle", "@Farewell", "talk all", "@UninstallInternet", "#s19-farewell", "uninstall InterNet", "@PackOkb", "pack okb",
            "@Send", "send okb.pkg home", "y", "@Door", "&dir:门外/okb", "%move:home", "%door", "@Empty", "uptime", "?up 0 days",
            // Ending and epilogue
            "%reply:谢谢你等我回家", "%relaunch", "%scene:Wish_Terminal", "?谢谢你等我回家", "!", "!", "@Epilogue", "#s20-ending",
            "install InterNet", "?回来了", "install Desktop", "startx", "%scene:Story_Desktop", "%settle", "install Seeing", "install Harness",
            "see cat", "%world:Wish_Coast", "#s21-home-again",
        };

        static StoryValidation() { EditorApplication.update += Tick; }

        public static void BuildAndRun() { ExampleSceneBuilder.BuildStory(); Run(); }
        public static void Run()
        {
            string dir = Path.GetFullPath("Temp/StoryValidation");
            if (Directory.Exists(dir)) Directory.Delete(dir, true);
            Directory.CreateDirectory(dir);
            Environment.SetEnvironmentVariable("TERMINALOK_TEST", dir);
            EditorSceneManager.OpenScene(ExampleSceneBuilder.Scenes + "/Wish_Terminal.unity");
            SessionState.SetInt(Key, 1);
            EditorApplication.EnterPlaymode();
        }
        static void Require(bool ok, string label) { if (!ok) throw new Exception(label); }

        static void Tick()
        {
            int step = SessionState.GetInt(Key, 0);
            if (step == 0 || !EditorApplication.isPlaying || EditorApplication.timeSinceStartup < next) return;
            double now = EditorApplication.timeSinceStartup;
            next = now + .1;
            if (entered == 0) entered = now;
            try {
                Require(now - entered < 60, "Story timed out at " + (cursor < Script.Length ? Script[cursor] : "end") + " (#" + cursor + ") " + missing);
                var term = UnityEngine.Object.FindObjectOfType<IslandTerminal>();
                if (step == 1) {
                    if (!term || !term.output.text.Contains("...")) return;
                    term.letterDelay = .002f; cursor = 0; sub = 0;
                    term.Wake(); term.Wake(); term.Wake();
                    SessionState.SetInt(Key, 2); entered = now; return;
                }
                if (cursor >= Script.Length) {
                    SessionState.SetInt(Key, 0);
                    Debug.Log("STORY_ROUTE_PASS");
                    EditorApplication.Exit(0); return;
                }
                if (term) term.letterDelay = .002f;
                string token = Script[cursor];
                bool done;
                if (token.StartsWith("%")) done = Do(token.Substring(1), term);
                else if (token.StartsWith("#")) { if (term && term.Working) return; Shot(token.Substring(1)); done = true; }
                else if (token.StartsWith("&")) done = Expect(token.Substring(1));
                else {
                    if (!term || term.Working) return;
                    if (token.StartsWith("?")) { Require(term.output.text.Contains(token.Substring(1)), "Expected text " + token + "\n" + Tail(term)); done = true; }
                    else if (token.StartsWith("@")) { Require(term.Step == token.Substring(1), "Expected step " + token + " but was " + term.Step + "\n" + Tail(term)); done = true; }
                    else if (token.StartsWith("!")) { if (!term.AwaitingChoice) return; term.Pick(token.Length > 1 ? int.Parse(token.Substring(1)) : 0); done = true; }
                    else { if (!term.AwaitingInput) return; term.Submit(token); done = true; }
                }
                if (!done) return;
                Debug.Log("Story / " + token);
                cursor++; sub = 0; missing = ""; entered = now;
            } catch (Exception ex) { SessionState.SetInt(Key, 0); Debug.LogException(ex); EditorApplication.Exit(1); }
        }
        static string Tail(IslandTerminal t) { var s = t.output.text; return s.Length > 600 ? s.Substring(s.Length - 600) : s; }

        static bool Expect(string what)
        {
            // Waits until true; the route timeout reports what never happened.
            missing = what;
            if (what.StartsWith("file:")) return File.Exists(StoryOutside.PathOf(what.Substring(5)));
            if (what.StartsWith("dir:")) return Directory.Exists(StoryOutside.PathOf(what.Substring(4)));
            return IslandSession.Has(what);
        }

        static string Active => SceneManager.GetActiveScene().name;
        static bool Do(string action, IslandTerminal term)
        {
            string[] a = action.Split(new[] { ':' }, 2);
            string verb = a[0], arg = a.Length > 1 ? a[1] : "";
            var director = UnityEngine.Object.FindObjectOfType<BodyDirector>();
            var wish = UnityEngine.Object.FindObjectOfType<IslandWish>();
            var shell = DesktopShell.Instance;
            switch (verb) {
                case "scene": return Active == arg && Time.timeSinceLevelLoad > .6f;
                case "wait": return sub++ >= float.Parse(arg) * 10;
                case "settle": return term && !term.Working && sub++ >= 14;
                case "open":
                    Require(shell, "Desktop expected");
                    if (!shell.IsOpen(arg)) { shell.Open(arg); return false; }
                    return sub++ > 4;
                case "close":
                    Require(shell, "Desktop expected");
                    if (sub == 0) shell.Close(arg);
                    return sub++ > 2;
                case "trash":
                    var file = UnityEngine.Object.FindObjectsOfType<DesktopFile>(true).FirstOrDefault(f => f.id == arg);
                    Require(file, "Desktop file expected: " + arg);
                    if (sub == 0) file.DropInTrash();
                    return sub++ > 3;
                case "emptytrash":
                    Require(DesktopTrash.Instance, "Trash expected");
                    DesktopTrash.Instance.Empty();
                    Require(IslandSession.Count("trash.bin") == 0, "Trash not emptied");
                    return true;
                case "trashapp":
                    if (!term || term.Working) return false;
                    Require(DesktopTrash.Instance, "Trash expected");
                    Require(DesktopTrash.Instance.AcceptApp(arg), "Trash did not accept app: " + arg);
                    return true;
                case "chat": Messenger.Instance.Select(arg); return true;
                case "call": if (!term || term.Working) return false; Messenger.Instance.Call(); return true;
                case "rule":
                    var harness = UnityEngine.Object.FindObjectOfType<HarnessApp>();
                    Require(harness, "Harness expected");
                    var kind = (Cartridge)Enum.Parse(typeof(Cartridge), arg);
                    missing = "rule " + arg;
                    if (!IslandSession.Owns(kind) || !IslandSession.Has("harness") || (term && term.Working)) return false;
                    harness.Toggle(kind); return true;
                case "harness":
                    var h = UnityEngine.Object.FindObjectOfType<HarnessApp>();
                    if (arg == "earlier") h.Earlier(); else h.Later(); return true;
                case "clearrules": WorkbenchSession.Clear(); return true;
                case "world":
                    var host = WorldHost.Instance;
                    return host && host.Loaded == arg && !host.Busy && sub++ > 6;
                case "body": Require(director && director.Current, "Body expected"); director.Current.Test(arg); return true;
                case "idle":
                    var body = director ? director.Current : null;
                    if (body is TvBody tv) return !tv.Busy;
                    if (body is BoyBody boy) return !boy.Busy;
                    return true;
                case "coast": return Coast(arg, wish);
                case "relaunch":
                    IslandSession.Save();
                    IslandSession.ForgetMemory();
                    SceneManager.LoadScene("Wish_Terminal");
                    return true;
                case "password":
                    if (!term || !term.AwaitingInput) return false;
                    term.Submit(IslandTerminal.UserNameForTests); return true;
                case "move":
                    Directory.CreateDirectory(StoryOutside.Home);
                    Directory.Move(StoryOutside.OkbAtDoor, StoryOutside.OkbAtHome); return true;
                case "door":
                    if (!term || term.Working) return false;
                    term.CheckDoorNow(); return true;
                case "reply":
                    File.WriteAllText(Path.Combine(StoryOutside.OkbAtHome, "回信.txt"), arg + "\r\n", new System.Text.UTF8Encoding(true)); return true;
            }
            throw new Exception("Unknown action " + action);
        }

        static void Walk(CoastCat cat, float x)
        {
            float dt = Mathf.Max(Time.deltaTime, .00001f);
            int limit = Mathf.CeilToInt(60f / (dt * cat.stride)) + 8;
            for (int i = 0; i < limit && Mathf.Abs(x - cat.transform.position.x) > .03f; i++) {
                float before = cat.transform.position.x;
                cat.Frame(Mathf.Clamp((x - before) / (dt * cat.stride), -1, 1), false, false, 0);
                if (Mathf.Abs(cat.transform.position.x - before) < .000001f) break;
            }
        }
        static bool Coast(string what, IslandWish w)
        {
            if (!w || sub++ < 5) return false;
            switch (what) {
                case "wish":
                    Walk(w.cat, w.sister.position.x - .3f); w.Interact(); w.Interact(); w.Interact(); w.Interact();
                    Require(IslandSession.HeardWish, "Wish not heard"); return true;
                case "pillar":
                    Walk(w.cat, w.pillar.position.x); w.Interact(); return true;
                case "town":
                    if (sub < 100) { Require(IslandSession.PassageOpen, "Passage closed"); Walk(w.cat, w.town.position.x - .35f); Time.timeScale = 5; sub = 100; return false; }
                    if (!IslandSession.Crossed) return false;
                    Time.timeScale = 1;
                    w.Interact(); w.Interact(); w.Interact();
                    Require(IslandSession.Thanked, "Not thanked"); return true;
            }
            throw new Exception("Unknown coast action " + what);
        }

        static void Shot(string name)
        {
            string dir = Path.GetFullPath("../docs/qa/screenshots/story");
            Directory.CreateDirectory(dir);
            var cam = Camera.main;
            if (!cam) return;
            var previous = cam.targetTexture;
            var active = RenderTexture.active;
            int sw = 1280, sh = 720;
            var rt = RenderTexture.GetTemporary(sw, sh, 24, RenderTextureFormat.ARGB32);
            var tex = new Texture2D(sw, sh, TextureFormat.RGB24, false);
            try {
                cam.targetTexture = rt;
                var cat = UnityEngine.Object.FindObjectOfType<CoastCat>();
                if (cat) cat.FitCamera();
                Canvas.ForceUpdateCanvases();
                var term = UnityEngine.Object.FindObjectOfType<IslandTerminal>();
                if (term) term.RefreshLayout();
                if (Messenger.Instance) Messenger.Instance.RefreshLayout();
                Canvas.ForceUpdateCanvases();
                cam.Render(); RenderTexture.active = rt;
                tex.ReadPixels(new Rect(0, 0, sw, sh), 0, 0); tex.Apply();
                File.WriteAllBytes(Path.Combine(dir, name + ".png"), tex.EncodeToPNG());
            } finally {
                cam.targetTexture = previous; cam.ResetAspect(); RenderTexture.active = active;
                RenderTexture.ReleaseTemporary(rt); UnityEngine.Object.DestroyImmediate(tex);
            }
        }
    }
}
