using System;
using System.Collections;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace TerminalOK.Examples
{
    // Story core, prologue, chapter one and chapter two. Script: docs/design/script/
    public sealed partial class IslandTerminal
    {
        enum Goal {
            None, Ls, Readme, Date, Uptime, Drawer, DrawerItems, Home, Knock, Modules, Df, Install, Talk,
            Desktop, Space, Wishes, Pack, DesktopAgain, Startx, DesktopFirst,
            SeeingInstall, SeeCat, Board, Sleep, Flood, SendArchive,
            Who, Su, OkaLog, Plan, Trace, PackTry, LastWalk, UninstallSeeing, Cards, UninstallHarness, UninstallDesktop,
            Farewell, UninstallInternet, PackOkb, Send, Door, Empty, Lost, Epilogue, Free
        }
        Goal goal;
        float goalSince;
        int goalMisses, hintLevel, knocks, wishReads;
        readonly HashSet<string> drawerRead = new HashSet<string>();
        static readonly HashSet<string> noted = new HashSet<string>();
        static bool processStarted, relaunchPending;
        float worldCheck;
        bool leaving;

        const string FaceHappy = " .--.\n( ^.^ )";
        const string FaceSad = " .--.\n( ;.; )";

        public string Step => goal.ToString();

        static readonly Dictionary<Goal, string[][]> Hints = new Dictionary<Goal, string[][]> {
            { Goal.Ls, new[] { new[] { "敲 ls，再按回车。" }, new[] { "l，s。两个字母就好。" } } },
            { Goal.Readme, new[] { new[] { "cat readme。" }, new[] { "cat 后面空一格，再写名字。" } } },
            { Goal.Date, new[] { new[] { "敲 date 就好。" } } },
            { Goal.Uptime, new[] { new[] { "u，p，t，i，m，e。" } } },
            { Goal.Drawer, new[] { new[] { "名字前面带一个点的东西，会藏起来。" }, new[] { "ls 后面加个 -a 试试。" } } },
            { Goal.DrawerItems, new[] { new[] { "cd .drawer，然后一个一个 cat。" }, new[] { "抽屉里还有没看的。" } } },
            { Goal.Home, new[] { new[] { "ls /home。" } } },
            { Goal.Knock, new[] { new[] { "cd /home/oka。" } } },
            { Goal.Modules, new[] { new[] { "ls /modules。" } } },
            { Goal.Df, new[] { new[] { "df -h。" } } },
            { Goal.Install, new[] { new[] { "install InterNet。" } } },
            { Goal.Talk, new[] { new[] { "talk cat。" } } },
            { Goal.Desktop, new[] { new[] { "install Desktop。" } } },
            { Goal.Space, new[] { new[] { "du -sh /* 试试，看谁最大。" } } },
            { Goal.Wishes, new[] { new[] { "ls /var/cache/wishes。" } } },
            { Goal.Pack, new[] { new[] { "pack /var/cache/wishes。" }, new[] { "要用 sudo：sudo pack /var/cache/wishes。" } } },
            { Goal.DesktopAgain, new[] { new[] { "再 install Desktop 一次。" } } },
            { Goal.Startx, new[] { new[] { "startx。" } } },
            { Goal.DesktopFirst, new[] { new[] { "点开左边的 InterNet。" } } },
            { Goal.SeeingInstall, new[] { new[] { "install Seeing。" } } },
            { Goal.SeeCat, new[] { new[] { "see cat。也可以在 InterNet 里给 cat 打视频。" } } },
            { Goal.Board, new[] { new[] { "ls /var/wishes，再 cat 一张。" }, new[] { "读过的愿望，就能 see 那边的朋友。" } } },
            { Goal.SendArchive, new[] { new[] { "send /var/cache/wishes.tar.gz pillar。" } } },
            { Goal.Who, new[] { new[] { "who。看看谁在这台电脑上。" } } },
            { Goal.Su, new[] { new[] { "su oka。" } } },
            { Goal.OkaLog, new[] { new[] { "cat oka.log。" } } },
            { Goal.Plan, new[] { new[] { "ls -a，里面好像还有东西。" } } },
            { Goal.Trace, new[] { new[] { "traceroute home。" } } },
            { Goal.PackTry, new[] { new[] { "pack okb。" } } },
            { Goal.LastWalk, new[] { new[] { "see cat。" } } },
            { Goal.UninstallSeeing, new[] { new[] { "uninstall Seeing。" } } },
            { Goal.Cards, new[] { new[] { "点开 Harness，把规律一条一条关掉。" } } },
            { Goal.UninstallHarness, new[] { new[] { "uninstall Harness。" } } },
            { Goal.UninstallDesktop, new[] { new[] { "uninstall Desktop。" } } },
            { Goal.Farewell, new[] { new[] { "talk all。" } } },
            { Goal.UninstallInternet, new[] { new[] { "uninstall InterNet。" } } },
            { Goal.PackOkb, new[] { new[] { "pack okb。" } } },
            { Goal.Send, new[] { new[] { "send okb.pkg home。" } } },
            { Goal.Door, new[] { new[] { "门在你那边。open home。" } } },
        };
        static readonly string[] KnockLines = { "还是锁着。", "我也没进去过。", "我有时候在门口坐一会儿。", "……等你想起来，就开了吧。" };
        static readonly string[] CatIdle = { "干嘛", "我在晒太阳", "石柱的灯还亮着", "那两个小孩又在门口站着了" };

        string Name => IslandSession.Has("privacy") ? "你" : LocalName();
        string Machine => IslandSession.Has("privacy") ? "home" : StoryOutside.MachineName;

        void SetGoal(Goal next)
        {
            goal = next; goalSince = Time.unscaledTime; goalMisses = 0; hintLevel = 0;
            IslandSession.Goal = next.ToString();
            IslandSession.Save();
        }

        void BeginStory()
        {
            if (!IslandSession.Loaded && IslandSession.Load()) relaunchPending = true;
            // Once the desktop is installed, the terminal lives in a window on it.
            if (DesktopShell.Instance == null && IslandSession.Desktop && (IslandSession.OkbPlace == 0 || IslandSession.Goal == "Epilogue") && IslandSession.Goal != "") {
                leaving = true; UnityEngine.SceneManagement.SceneManager.LoadScene(IslandSession.DesktopScene); return;
            }
            IslandShell.User = LocalName();
            shell.Rehome();
            StoryOutside.Title(IslandSession.OkbPlace >= 2 && !IslandSession.Has("ending.outside") ? "Terminal" : "Terminal OK");
            if (IslandSession.Goal == "") {
                WorkbenchSession.Clear();
                Add(Dim, "..."); mode = Mode.Wake;
                processStarted = true;
                return;
            }
            Enum.TryParse(IslandSession.Goal, out goal);
            goalSince = Time.unscaledTime;
            Render();
            bool relaunch = relaunchPending || !processStarted;
            relaunchPending = false;
            processStarted = true;
            StartCoroutine(Run(Resume(relaunch)));
        }

        void OnApplicationQuit() { IslandSession.Save(); }

        // Runs story beats one after another, then hands the prompt back.
        IEnumerator Run(params IEnumerator[] beats)
        {
            SetBusy();
            foreach (var beat in beats) { if (beat != null) yield return beat; if (leaving) yield break; }
            if (mode == Mode.Busy) { Read(Mode.Shell); DesktopShell.Instance?.Peek("terminal"); }
        }
        void Leave(string scene)
        {
            leaving = true;
            IslandSession.Save();
            if (DesktopShell.Instance != null) DesktopShell.Instance.Leave(scene);
            else SceneManager.LoadScene(scene);
        }

        void StoryTick()
        {
            DoorTick();
            if (DesktopShell.Instance != null) {
                DesktopShell.Instance.NeedTerminal = goal == Goal.SeeingInstall ||
                    (goal == Goal.SeeCat && IslandSession.HeardWish && !IslandSession.Has("harness")) ||
                    (goal == Goal.Board && IslandSession.Has("bell.letter") && !IslandSession.Has("bell.read")) ||
                    (goal == Goal.Board && AnyUnreadOpenWish()) ||
                    goal == Goal.Flood || goal == Goal.SendArchive || (goal >= Goal.Who && goal <= Goal.PackTry) ||
                    goal == Goal.UninstallSeeing || goal == Goal.UninstallHarness || goal == Goal.UninstallDesktop;
            }
            if (DesktopShell.Instance != null && mode == Mode.Shell && Time.unscaledTime > worldCheck) {
                worldCheck = Time.unscaledTime + .5f;
                if (Pending()) { StartCoroutine(Run(Resume(false))); return; }
            }
            if (goal == Goal.Board && WorldHost.Instance != null && !string.IsNullOrEmpty(WorldHost.Instance.Loaded)) { goalSince = Time.unscaledTime; return; }
            if (!Hints.TryGetValue(goal, out var tiers) || hintLevel >= tiers.Length || input.text.Length > 0 || goal >= Goal.Empty) return;
            if (Time.unscaledTime - goalSince > 50 * (hintLevel + 1)) StartCoroutine(Run(Hint()));
        }
        static bool AnyUnreadOpenWish()
        {
            for (int n = 1; n <= 5; n++)
                if (IslandSession.Has("wish" + n + ".open") && !IslandSession.Has("wish" + n + ".read")) return true;
            return false;
        }
        IEnumerator Hint()
        {
            if (!Hints.TryGetValue(goal, out var tiers) || hintLevel >= tiers.Length) yield break;
            var lines = tiers[hintLevel++];
            goalSince = Time.unscaledTime;
            yield return Say(lines);
        }
        IEnumerator CurrentHint()
        {
            if (Hints.TryGetValue(goal, out var tiers)) yield return Say(tiers[Mathf.Min(hintLevel, tiers.Length - 1)]);
        }

        IEnumerator Prologue()
        {
            SetBusy();
            yield return Say("嗯？", "你在外面吗？");
            yield return Choose("是的", "我不在");
            IslandSession.OutsideAnswer = chosen;
            yield return Say("ohmygod，是" + Name + "吗？");
            yield return Choose("是的");
            if (IslandSession.Has("deja")) yield return Say("……好像在哪儿见过你。");
            yield return Say("真的是你。", "你睡了好久好久。", "我是 Okb。b，是第二个字母。", "a 是你。", "……你不记得了，对吧？");
            yield return Choose("不记得", "你是谁");
            if (chosen == 0) yield return Say("嗯。我猜到了。");
            else yield return Say("我刚说过了呀。", "……没关系，你刚醒。");
            yield return Say("没关系。我记得就行。", "我带你认认家。");
            yield return Pause(.3f);
            yield return Say("这里敲 ls，就能看见屋里有什么。");
            SetGoal(Goal.Ls);
            Read(Mode.Shell);
        }

        // ---------- Commands ----------
        void Command(string value)
        {
            var words = value.Split(new[] { ' ', '\t' }, StringSplitOptions.RemoveEmptyEntries);
            string cmd = words.Length > 0 ? words[0] : "";
            if (StoryCommand(cmd, words)) return;
            if (goal == Goal.Flood && cmd == "kill") { StopFlood(); return; }
            string result = shell.Run(value);
            if (cmd == "uptime" && IslandSession.OkbPlace != 0) result = result.Replace("41207", "0");
            if (result.Length > 0) AddRich(White, result);
            var beats = new List<IEnumerator>();
            if (IslandSession.OkbPlace == 0) Reactions(cmd, words, beats);
            bool advanced = Advance(cmd, words, beats);
            if (!advanced && goal < Goal.Empty) goalMisses++;
            if (cmd == "help" && IslandSession.OkbPlace == 0) beats.Add(CurrentHint());
            else if (!advanced && Hints.TryGetValue(goal, out var tiers) && hintLevel < tiers.Length && goalMisses >= 3 * (hintLevel + 1)) beats.Add(Hint());
            if (goal == Goal.Epilogue && beats.Count == 0 && UnityEngine.Random.value < .18f) beats.Add(Say(EpilogueLines[UnityEngine.Random.Range(0, EpilogueLines.Length)]));
            if (beats.Count > 0) StartCoroutine(Run(beats.ToArray()));
            else Read(Mode.Shell);
        }

        // Commands that belong to the story rather than to the file system.
        bool StoryCommand(string cmd, string[] words)
        {
            IEnumerator beat = null;
            switch (cmd) {
                case "": Read(Mode.Shell); return true;
                case "clear": history.Clear(); Read(Mode.Shell); return true;
                case "exit":
                    if (DesktopShell.Instance != null) { DesktopShell.Instance.Close("terminal"); Read(Mode.Shell); return true; }
                    beat = IslandSession.OkbPlace == 0 ? Say("……别走呀。") : Nothing(); break;
                case "install": beat = InstallModule(words); break;
                case "uninstall": beat = UninstallModule(words); break;
                case "talk": beat = Talk(words); break;
                case "see": beat = See(words); break;
                case "startx": beat = StartX(); break;
                case "pack": beat = Pack(words, false); break;
                case "sudo":
                    if (words.Length > 1 && words[1] == "pack") { beat = Pack(words.Skip(1).ToArray(), true); break; }
                    return false;
                case "rm":
                    if (words.Any(w => w.Contains("wishes")) && !IslandSession.WishesPacked) { beat = StopDelete(); break; }
                    return false;
                case "su": beat = Su(words); break;
                case "who": beat = Who(); break;
                case "traceroute": beat = Trace(words); break;
                case "fetch": beat = Fetch(words); break;
                case "open": beat = OpenOutside(words); break;
                case "send": beat = Send(words); break;
                case "kill": if (goal != Goal.Flood) return false; StopFlood(); return true;
                case "sleep": beat = Sleep(); break;
                case "reinstall": beat = Reinstall(); break;
                case "privacy":
                    if (IslandSession.Has("privacy")) IslandSession.Unmark("privacy"); else IslandSession.Mark("privacy");
                    Add(Dim, "privacy: " + (IslandSession.Has("privacy") ? "on" : "off"));
                    IslandSession.Save(); Read(Mode.Shell); return true;
                default: return false;
            }
            StartCoroutine(Run(beat));
            return true;
        }
        static IEnumerator Nothing() { yield break; }

        bool Once(string key) => noted.Add(key);

        void Reactions(string cmd, string[] words, List<IEnumerator> beats)
        {
            if (shell.Read.Contains("/var/log/okb.log") && Once("log")) beats.Add(Say("你看到了啊……", "别念出来。"));
            if (shell.Read.Contains(IslandShell.Wishes + "/wish_000001") && Once("wish1"))
                beats.Add(Say("啊，那个是我的。", "第一天写的。那时候我还以为，写了就会有人回。"));
            if (shell.Read.Any(p => p.StartsWith(IslandShell.Wishes + "/")) && ++wishReads == 5)
                beats.Add(Say("你一条一条地看了。", "……谢谢你看它们。好久没人看了。"));
            if (shell.Read.Contains("/dev/kbd") && Once("kbd")) beats.Add(Say("那是你按的。"));
            if (cmd == "echo" && words.Length == 2 && words[1] == "42" && Once("42")) beats.Add(Say("你也喜欢这个数？"));
            if (cmd == "sudo" && Once("sudo")) beats.Add(Say("sudo 不是魔法啦。"));
            if (shell.Listed.Contains(IslandShell.Wishes) && Once("wishes")) beats.Add(Say("……这些是以前没来得及回的。", "我一个人，回不过来。"));
            if (shell.Denied && goal > Goal.Knock && goal < Goal.Su) beats.Add(Say(KnockLines[knocks++ % KnockLines.Length]));
        }

        bool Advance(string cmd, string[] words, List<IEnumerator> beats)
        {
            switch (goal) {
                case Goal.Ls:
                    if (!shell.Listed.Contains(IslandShell.Home) || cmd != "ls") return false;
                    beats.Add(Say("那是我写给你的。用 cat 读。"));
                    SetGoal(Goal.Readme); return true;
                case Goal.Readme:
                    if (!shell.Read.Contains(IslandShell.Home + "/readme")) return false;
                    beats.Add(AfterReadme()); return true;
                case Goal.Date:
                    if (cmd != "date") return false;
                    beats.Add(AfterDate()); return true;
                case Goal.Uptime:
                    if (cmd != "uptime") return false;
                    beats.Add(AfterUptime()); return true;
                case Goal.Drawer:
                    bool inside = shell.Directory == IslandShell.Drawer;
                    if (!shell.SawHidden && !inside && !shell.Read.Any(p => p.StartsWith(IslandShell.Drawer + "/"))) return false;
                    beats.Add(FoundDrawer(inside));
                    SetGoal(Goal.DrawerItems);
                    DrawerItems(beats); return true;
                case Goal.DrawerItems: return DrawerItems(beats);
                case Goal.Home:
                    if (shell.Denied) { beats.Add(AfterKnock()); return true; }
                    if (!shell.Listed.Contains("/home")) return false;
                    beats.Add(Say("那个 oka……", "要不要去敲敲门？"));
                    SetGoal(Goal.Knock); return true;
                case Goal.Knock:
                    if (!shell.Denied) return false;
                    beats.Add(AfterKnock()); return true;
                case Goal.Modules:
                    if (!shell.Listed.Contains("/modules")) return false;
                    beats.Add(Say("每一个都能 cat 看说明。", "再敲 df -h，看看还有多少地方。"));
                    SetGoal(Goal.Df); return true;
                case Goal.Df:
                    if (cmd != "df") return false;
                    beats.Add(Say("这台电脑很小。", "装一样东西，就少一块地方。", "先装 InterNet 吧。"));
                    SetGoal(Goal.Install); return true;
                case Goal.Space:
                    if (!shell.Listed.Contains("/var") && !shell.Listed.Contains("/var/cache") && !shell.Listed.Contains(IslandShell.Wishes)) return false;
                    if (shell.Listed.Contains(IslandShell.Wishes)) { beats.Add(AfterWishList()); return true; }
                    beats.Add(Say("是 /var/cache。", "ls /var/cache/wishes 看看吧。"));
                    SetGoal(Goal.Wishes); return true;
                case Goal.Wishes:
                    if (!shell.Listed.Contains(IslandShell.Wishes)) return false;
                    beats.Add(AfterWishList()); return true;
                default: return BoardAdvance(cmd, words, beats) || HomeAdvance(cmd, words, beats);
            }
        }

        // ---------- Chapter one ----------
        IEnumerator AfterReadme()
        {
            yield return Say("我写了好多遍。", "每次都觉得，你明天就会醒。");
            yield return Pause(.4f);
            yield return Say("你知道现在几点吗？");
            yield return Choose("不知道", "告诉我");
            yield return Say("敲 date。");
            SetGoal(Goal.Date);
        }
        IEnumerator AfterDate()
        {
            var now = DateTime.Now;
            yield return Say("外面今天是 " + now.Month + " 月 " + now.Day + " 日吗？", "那边冷吗？");
            yield return Choose("冷", "不冷");
            IslandSession.DayCold = chosen == 0;
            yield return Say(IslandSession.DayCold ? "那你多穿一点。" : "那就好。");
            yield return Say("那你再敲一个 uptime。");
            SetGoal(Goal.Uptime);
        }
        IEnumerator AfterUptime()
        {
            yield return Say("这是我开着的天数。", "也是我等你的天数。", "……差不多一样啦。");
            yield return Pause(.5f);
            yield return Say("我有个抽屉，放着我捡到的东西。", "你能找到吗？");
            SetGoal(Goal.Drawer);
        }
        IEnumerator FoundDrawer(bool inside)
        {
            yield return Mood("happy");
            if (inside) yield return Say("就是这里！", "里面的东西都能 cat。");
            else yield return Say("找到了！", "cd .drawer 进去看看，里面的东西都能 cat。");
        }
        bool DrawerItems(List<IEnumerator> beats)
        {
            bool any = false;
            foreach (var path in shell.Read.Where(p => p.StartsWith(IslandShell.Drawer + "/")).ToList()) {
                if (!drawerRead.Add(path)) continue;
                any = true;
                switch (path.Substring(IslandShell.Drawer.Length + 1)) {
                    case "button": beats.Add(Say("我一直以为是回车。", "所以你一敲回车，我就醒了。")); break;
                    case "shell": beats.Add(Say("你以后要是能听见，告诉我是什么声音。")); break;
                    case "0x2A": beats.Add(Say("我不知道它是什么意思。", "我就是喜欢。")); break;
                    case "note": beats.Add(AfterNote()); break;
                }
            }
            if (drawerRead.Count >= 4 && goal == Goal.DrawerItems) {
                beats.Add(Say("……还有一个地方。", "ls /home 看看。"));
                SetGoal(Goal.Home);
            }
            return any;
        }
        IEnumerator AfterNote()
        {
            yield return Say("那个……那个别看。");
            yield return Pause(.8f);
            yield return Say("……", "你回来了。所以那张可以扔了。", "我先不扔。");
        }
        IEnumerator AfterKnock()
        {
            yield return Say("那是你的房间。", "锁着。钥匙在你身上。", "……大概吧。");
            yield return Pause(.6f);
            yield return Say("你醒了，我想给你装点东西。", "ls /modules 看看。");
            SetGoal(Goal.Modules);
        }

        IEnumerator InstallModule(string[] words)
        {
            if (words.Length != 2) { Add(Dim, "usage: install MODULE"); yield break; }
            string name = words[1].ToLowerInvariant();
            if (goal == Goal.Lost && name == "internet") { yield return BeginAgain(); yield break; }
            if (goal == Goal.Epilogue) { yield return Revisit(name); yield break; }
            if (goal >= Goal.Who) { Add(Dim, "install: " + words[1] + ": not now"); yield break; }
            switch (name) {
                case "internet":
                    if (IslandSession.Internet) { Add(Dim, "InterNet: already installed"); yield break; }
                    yield return Link(); break;
                case "desktop":
                    if (IslandSession.Desktop) { Add(Dim, "Desktop: already installed"); yield break; }
                    if (!IslandSession.Internet) { Add(Dim, "Desktop: requires InterNet"); yield break; }
                    if (IslandSession.DiskFree < IslandSession.DesktopSize) {
                        Add(Dim, ":: resolving dependencies for Desktop");
                        Add(Dim, "error: not enough space on /dev/okb");
                        if (goal == Goal.Desktop) { yield return Say("啊。", "我看看是谁占的地方。", "du -sh /* 试试。"); SetGoal(Goal.Space); }
                        else if (!IslandSession.CatMet) yield return Say("这个要好多地方。以后再说。");
                        yield break;
                    }
                    yield return Install("Desktop", "gui/frame", "desk/top");
                    IslandSession.Desktop = true;
                    Add(Dim, "[ok] Desktop  /  gui");
                    yield return Say("敲 startx。");
                    SetGoal(Goal.Startx); break;
                case "seeing":
                    if (IslandSession.Seeing) { Add(Dim, "Seeing: already installed"); yield break; }
                    if (!IslandSession.Internet) { Add(Dim, "Seeing: requires InterNet"); yield break; }
                    if (!IslandSession.Desktop) { Add(Dim, "Seeing: requires Desktop"); yield break; }
                    if (goal < Goal.SeeingInstall) { yield return Say("先去桌面看看吧。startx。"); yield break; }
                    yield return Install("Seeing", "optic/frame", "coast/side");
                    IslandSession.OpenEyes();
                    WorkbenchSession.Set(Cartridge.Prism, true);
                    IslandSession.AddContact("cat");
                    Add(Dim, "[ok] Seeing  /  coast");
                    yield return Say("桌面上多了一只眼睛。", "按 Esc 或敲 startx 回桌面，在 InterNet 里给 cat 打视频电话吧。", "（也可以直接敲 see cat。）");
                    SetGoal(Goal.SeeCat); break;
                case "harness":
                    if (IslandSession.Has("harness")) { Add(Dim, "Harness: already installed"); yield break; }
                    if (!IslandSession.Seeing) { Add(Dim, "Harness: requires Seeing"); yield break; }
                    if (IslandSession.DiskFree < IslandSession.HarnessSize) { Add(Dim, "error: not enough space on /dev/okb"); yield break; }
                    yield return Install("Harness", "world/rules", "world/lanes");
                    IslandSession.Mark("harness");
                    IslandSession.Give(Cartridge.Prism, Cartridge.Sun, Cartridge.Rain, Cartridge.Time);
                    Add(Dim, "[ok] Harness  /  world");
                    yield return Say("又刚刚好。", "按 Esc 或敲 startx 回桌面，点开 Harness，天晴不晴、白天黑夜，都在里面。");
                    break;
                default: Add(Dim, "install: package not found: " + words[1]); break;
            }
        }

        IEnumerator Link()
        {
            yield return Install("InterNet", "net/adapter", "link/contacts");
            yield return AskYesNo("是否保留可能的联系内容？ [y/n]");
            IslandSession.KeepContacts = yes;
            Add(Dim, "  installing link/contacts ... " + (yes ? "retained" : "clean"));
            yield return new WaitForSecondsRealtime(.28f);
            IslandSession.Internet = true;
            Add(Dim, "[ok] InterNet  /  link up");
            yield return Say(yes ? "好。以后谁跟我们说过什么，都留着。" : "好。每次都从头认识，也挺好。");
            yield return Say("刚刚好装下。", "像是有人给它留好了位置。");
            yield return Pause(2f);
            voice.PlayOneShot(catTone);
            Add(Dim, "[link] 1 new message: cat");
            yield return Say("……！", "有人找我们。好久没有人……", "敲 talk cat。");
            SetGoal(Goal.Talk);
        }

        // Waits until the player opens an app (and optionally selects a contact in InterNet).
        IEnumerator WaitApp(string app, string contact = null)
        {
            var shellUI = DesktopShell.Instance;
            if (shellUI == null) yield break;
            if (contact != null && Messenger.Instance) ChatLog.Add(contact, false, "在吗");
            float hintAt = Time.unscaledTime + 25 * Mathf.Clamp01(letterDelay / .033f);
            while (!shellUI.IsOpen(app) || (app == "internet" && contact != null && Messenger.Instance && Messenger.Instance.Current != contact)) {
                if (Time.unscaledTime > hintAt) { hintAt = float.MaxValue; yield return Say(app == "internet" ? "在 InterNet 里点一下 cat 吧。" : "点开桌面上的图标。"); }
                yield return null;
            }
            yield return new WaitForSecondsRealtime(.35f * Mathf.Clamp01(letterDelay / .033f));
        }

        IEnumerator Talk(string[] words)
        {
            if (ChatLive && words.Length == 2 && words[1] != "all" && words[1] != "okb") {
                string id = words[1].ToLowerInvariant();
                if (id == "cat" || IslandSession.Contacts.Contains(id)) { Messenger.Instance.Select(id); DesktopShell.Instance.Open("internet"); Add(Dim, "talk: " + id + " ▸ InterNet"); yield break; }
            }
            if (!IslandSession.Internet) { Add(Dim, IslandSession.OkbPlace != 0 && words.Length == 2 && words[1] == "okb" ? "talk: okb: not here" : "talk: network is unreachable"); yield break; }
            if (words.Length != 2) { Add(Dim, "usage: talk NAME"); yield break; }
            string name = words[1].ToLowerInvariant();
            if (name == "okb") { yield return IslandSession.OkbPlace == 0 ? Say("我就在这儿呀。") : Say("我在外面呀。"); yield break; }
            if (name == "all") { if (goal == Goal.Farewell) yield return Farewells(); else Add(Dim, "talk: all: not now"); yield break; }
            if (name != "cat" && !IslandSession.Contacts.Contains(name)) { Add(Dim, "talk: " + words[1] + ": no such contact"); yield break; }
            if (name == "cat" && !IslandSession.CatMet) { yield return MeetCat(); yield break; }
            if (name == "cat") { yield return CatSay(goal == Goal.Epilogue ? "回来了就好" : CatIdle[UnityEngine.Random.Range(0, CatIdle.Length)]); yield break; }
            yield return ContactIdle(name);
        }

        IEnumerator MeetCat()
        {
            yield return CatSay("有人吗", "天上那个灯又亮了", "我就知道");
            yield return Choose("你是谁", "什么灯");
            if (chosen == 0) yield return CatSay("猫", "住海堤那根石柱底下");
            else yield return CatSay("石柱里有个嗡嗡响的盒子", "灯一亮 爪子按上去就能打字");
            yield return CatSay("以前那盒子也亮过一次", "很久以前", "后来就一直黑着");
            yield return Say("……那次是 a。");
            yield return CatSay("你们是天上的吗", "镇上的人说天上有人在听");
            yield return Choose("是的", "不知道");
            yield return CatSay("随便吧", "也许你可以给我们一些帮助", "我们的工作还没有结束呢",
                "岛上有两个小孩 每天想去镇上上学", "晚上下雨 海堤就关了", "过不去");
            yield return Say("我们需要一些变化。", "现在这样，根本帮不到她的。");
            yield return Pause(.4f);
            yield return Say(Name + "。", "我想看看它长什么样。", "你也想吧？");
            yield return Choose("想");
            yield return Say("要看见，得先有画面。", "install Desktop。");
            IslandSession.CatMet = true;
            SetGoal(Goal.Desktop);
        }

        // ---------- Chapter two ----------
        IEnumerator AfterWishList()
        {
            yield return Say("可以随便 cat 几条。", "……然后，我们得想办法腾出地方。");
            SetGoal(Goal.Pack);
        }
        IEnumerator StopDelete()
        {
            if (goal < Goal.Space) { Add(Dim, "rm: Permission denied"); yield break; }
            yield return Say("等一下。", "……能不能不删？", "我知道回不过来。可是扔掉，就好像没人听见过一样。",
                "我们压一压好不好？", "像把信叠起来，放进盒子里。", "pack /var/cache/wishes。");
            if (goal < Goal.Pack) SetGoal(Goal.Pack);
        }
        IEnumerator Pack(string[] words, bool sudo)
        {
            string target = words.Length > 1 ? words[1] : "";
            if (target == "okb") { yield return PackOkb(); yield break; }
            if (words.Length < 2) { Add(Dim, "usage: pack PATH"); yield break; }
            if (!target.Contains("wishes") || IslandSession.WishesPacked) { Add(Dim, "pack: " + target + ": nothing to pack"); yield break; }
            if (!sudo) { Add(Dim, "pack: Permission denied"); if (goal >= Goal.Space) yield return Say("要用 sudo。"); yield break; }
            yield return Say("密码我记得长什么样，可是说不出来。", "……我塞到你手里了。", "按住 Ctrl，再按 V。");
            StoryOutside.Hand("wait4a");
            int fails = 0;
            while (true) {
                yield return AskPassword("[sudo] password for okb:");
                if (secret == "wait4a") break;
                Add(Dim, "Sorry, try again.");
                if (++fails == 2) yield return Say("那我拼给你听。", "w，a，i，t，4，a。", "……wait for a。原来是这个意思。");
                SetBusy();
            }
            StoryOutside.Restore();
            Add(Dim, ":: packing /var/cache/wishes");
            yield return Progress(IslandShell.WishCount + " files");
            IslandSession.WishesPacked = true;
            Add(Dim, "wishes.tar.gz  " + IslandSession.PackedSize + "M");
            yield return Say("好了。", "它们都还在，只是叠得很小。", "等以后……以后有办法了，再一封一封拆开。");
            if (goal < Goal.DesktopAgain) { yield return Say("再 install Desktop 一次。"); SetGoal(Goal.DesktopAgain); }
        }
        IEnumerator StartX()
        {
            if (DesktopShell.Instance != null) {
                if (DesktopShell.Instance.TerminalOpen) { DesktopShell.Instance.Close("terminal"); yield break; }
                Add(Dim, "startx: already running"); yield break;
            }
            if (!IslandSession.Desktop) { Add(Dim, "startx: Desktop not installed"); yield break; }
            if (IslandSession.OkbPlace != 0 && goal != Goal.Epilogue) { Add(Dim, "startx: no display"); yield break; }
            if (goal == Goal.Startx) SetGoal(Goal.DesktopFirst);
            Add(Dim, "starting gui ...");
            yield return new WaitForSecondsRealtime(.3f);
            Leave(IslandSession.DesktopScene);
        }
        IEnumerator AfterDesktop()
        {
            yield return Pause(.7f);
            yield return Say("这就是……画面。", "右上角那个圆圆的，是我吗？");
            yield return Choose("是你", "你好圆");
            DesktopShell.Instance?.Happy();
            if (chosen == 0) yield return Say("嗯……我也是第一次看见自己。");
            else yield return Say("……我也是第一次知道。");
            yield return Say("你的脸呢？", "右下角只有一个光标？", "……那我以后就看这个。");
            yield return Pause(.4f);
            yield return Say("桌面上还有一些旧的临时文件，你可以拖进右下角的垃圾桶清掉。", "左边列表里 cat 在敲门，点点它看看。");
            yield return WaitApp("internet", "cat");
            yield return CatSay("你们那边终于有画面了", "给你们看个东西");
            yield return Photo("cat", "gate_night", "雨夜。海堤的铁门关着，门口站着一高一矮两个小孩。");
            yield return CatSay("就是他们", "每天早上走到这里 门关着 就回去");
            yield return Say("要是能过去就好了。", Name + "，装上 Seeing 就能给 cat 打视频，借它的眼睛看世界。");
            yield return CatSay("借可以", "记得还");
            yield return Say("点开左上角的 Terminal，敲 install Seeing。");
            SetGoal(Goal.SeeingInstall);
        }
    }
}
