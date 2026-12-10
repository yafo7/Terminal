using System;
using System.Collections;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;

namespace TerminalOK.Examples
{
    // Chapters three and four: the island, the wish board, five bodies, and "大家一起".
    public sealed partial class IslandTerminal
    {
        static readonly string[] BodyNames = { "", "tv", "gull", "bell", "tree", "aiyan" };
        static readonly Dictionary<string, string> ContactNames = new Dictionary<string, string> {
            { "cat", "cat" }, { "grandma", "岑奶奶" }, { "xiaoman", "小满" }, { "zhou", "老周" }, { "tree", "老树" }, { "aiyan", "阿岩" }, { "dot", "·" },
        };
        static readonly Dictionary<string, string> ContactColors = new Dictionary<string, string> {
            { "grandma", "#D9B8C4" }, { "xiaoman", "#F2D08A" }, { "zhou", "#A9C7E8" }, { "tree", "#B5D38C" }, { "aiyan", "#E8C29A" }, { "dot", "#899792" },
        };
        const string Letter = "老周：\n\n我又住进来了。你别急。\n\n你总说夜里起雾，你一个人在钟底下怕。\n我教你个法子。以前你出海，我在岸上敲，\n短，长，短。\n意思是：我　在　这。\n你听见就往回走。\n\n现在换你敲给他们听。\n等我好了，我在岸上，你在船上，你再听我敲。\n\n芸";

        static bool Done(int n) => IslandSession.Has("wish" + n + ".done");
        static bool Acked(int n) => IslandSession.Has("wish" + n + ".ack");

        IEnumerator Resume(bool relaunch)
        {
            if (relaunch && IslandSession.OkbPlace >= 1 && (goal == Goal.Door || goal == Goal.Empty)) { yield return Ending(); yield break; }
            if (relaunch && goal == Goal.Sleep) { yield return WakeFromSleep(); yield break; }
            IEnumerator beat = null;
            switch (goal) {
                case Goal.DesktopFirst:
                    if (DesktopShell.Instance != null) beat = AfterDesktop();
                    break;
                case Goal.SeeCat:
                    if (IslandSession.Thanked) beat = AfterIsland();
                    else if (IslandSession.HeardWish && !IslandSession.Has("harness") && !IslandSession.Has("harness.hint")) beat = HarnessHint();
                    else if (relaunch && IslandSession.HeardWish) beat = Say("天晴的白天才能过……", "Harness 里有太阳，也有沙漏。");
                    break;
                case Goal.Board: beat = BoardReturn(); break;
                case Goal.LastWalk: if (IslandSession.Has("lastwalk.done")) beat = AfterLastWalk(); break;
                case Goal.Cards:
                    beat = WorkbenchSession.AnyInserted ? (relaunch ? Say("Harness 里还有规律开着呢。") : null) : CardsCollected();
                    break;
                case Goal.Farewell:
                    if (IslandSession.Has("desk.gone")) beat = BackToBareTerminal();
                    break;
                case Goal.Lost: history.Clear(); Add(Dim, "..."); lostWakes = 0; mode = Mode.Wake; yield break;
            }
            if (beat != null) { yield return beat; yield break; }
            if (relaunch && goal < Goal.Empty) {
                yield return Say("你回来了。");
                yield return CurrentHint();
            } else if (relaunch && goal == Goal.Epilogue) {
                yield return Say("你回来了。", Away() + "没见。");
            }
        }
        string Away()
        {
            var span = TimeSpan.FromTicks(Math.Max(0, DateTime.Now.Ticks - IslandSession.LastSeen));
            if (IslandSession.LastSeen == 0 || span.TotalMinutes < 1) return "一会儿";
            if (span.TotalHours < 1) return (int)span.TotalMinutes + " 分钟";
            if (span.TotalDays < 1) return (int)span.TotalHours + " 小时 " + span.Minutes + " 分";
            return (int)span.TotalDays + " 天";
        }

        // Something happened in the world (or in Harness) that the story should answer.
        bool Pending()
        {
            switch (goal) {
                case Goal.SeeCat: return IslandSession.Thanked || (IslandSession.HeardWish && !IslandSession.Has("harness") && !IslandSession.Has("harness.hint"));
                case Goal.Board:
                    for (int n = 1; n <= 5; n++) if (Done(n) && !Acked(n)) return true;
                    return (IslandSession.Has("tree.soaked") && !IslandSession.Has("tree.slept") && !IslandSession.Has("sleep.asked")) ||
                        (Acked(1) && Acked(2) && Acked(3) && !IslandSession.Has("wish4.open")) ||
                        (Acked(4) && !IslandSession.Has("wish5.open")) || (Acked(5) && !IslandSession.Has("flood")) || HintDue();
                case Goal.LastWalk: return IslandSession.Has("lastwalk.done");
                case Goal.Cards: return !WorkbenchSession.AnyInserted;
            }
            return false;
        }
        // Okb notices what is happening in the Seeing window and says one helpful thing, once.
        bool HintDue()
        {
            switch (IslandSession.Body) {
                case "tv": return IslandSession.Has("tv.planted") && !Done(1) && !IslandSession.Has("hint.tv");
                case "gull": return IslandSession.Has("gull.at.window") && !IslandSession.Has("gull.reply") && !IslandSession.Has("hint.gull");
                case "bell": return IslandSession.Has("bell.letter") && !IslandSession.Has("bell.read") && !IslandSession.Has("hint.bell");
                case "aiyan": return IslandSession.Has("consent.aiyan") && !IslandSession.Has("boy.saw") && !IslandSession.Has("hint.boy");
            }
            return false;
        }
        IEnumerator HarnessHint()
        {
            IslandSession.Mark("harness.hint");
            yield return Say("天晴的白天才能过……", "现在是雨夜。", "要是能让天晴就好了。");
            yield return Say("/modules 里还有一个 Harness。", "install Harness。");
        }

        // ---------- Chapter three ----------
        IEnumerator AfterIsland()
        {
            voice.PlayOneShot(catTone);
            yield return CatSay("谢了", "他们说天上有人在帮忙", "我说是我");
            yield return Say("哈哈哈。");
            yield return CatSay("……其实还有好多人想找你们", "石柱的灯一直亮着 大家都看见了");
            IslandSession.Mark("board");
            for (int i = 1; i <= 3; i++) IslandSession.Mark("wish" + i + ".open");
            IslandSession.Give(Cartridge.Cold);
            Add(Dim, "[link] 3 new wishes  →  /var/wishes");
            DesktopShell.Instance?.Happy();
            yield return Say("我们可以……一个一个来。");
            yield return Say(Name + "，今天开心吗？");
            yield return Choose("开心", "还行");
            yield return Say("我很开心。", "41207 天里最开心。");
            yield return Say("桌面上多了一块愿望板。", "ls /var/wishes 读一张，再去 InterNet 里给许愿的人打视频。");
            SetGoal(Goal.Board);
        }

        // ---------- Chapter four ----------
        bool BoardAdvance(string cmd, string[] words, List<IEnumerator> beats)
        {
            if (goal != Goal.Board) return false;
            for (int n = 1; n <= 5; n++) {
                if (!shell.Read.Contains("/var/wishes/000" + n) || IslandSession.Has("wish" + n + ".read")) continue;
                IslandSession.Mark("wish" + n + ".read");
                beats.Add(WishIntro(n));
                IslandSession.Save();
                return true;
            }
            return false;
        }
        IEnumerator WishIntro(int n)
        {
            switch (n) {
                case 1:
                    IslandSession.AddContact("grandma");
                    yield return CatSay("盐风小院那个奶奶", "我刚把电视上的布扯下来了", "她吓一跳 然后笑了", "你们连那台电视");
                    yield return Say("奶奶在 InterNet 里了。", "回桌面给她打视频电话，或者直接 see tv。"); break;
                case 2:
                    IslandSession.Give(Cartridge.WindEast, Cartridge.WindWest);
                    IslandSession.AddContact("xiaoman");
                    yield return CatSay("码头那只小海鸥 叫白点", "天天在小满头上转");
                    yield return Say("Harness 里多了两道风。", "回桌面给小满打视频电话，或者 see gull。"); break;
                case 3:
                    IslandSession.Give(Cartridge.Moon);
                    IslandSession.AddContact("zhou");
                    yield return Say("钟……", "Harness 里多了月亮。", "回桌面给老周打视频电话，或者 see bell。"); break;
                case 4:
                    IslandSession.AddContact("tree");
                    yield return Say("石柱翻译不出来。");
                    yield return CatSay("岬角那棵老树", "这几天叶子全朝着石柱长", "树不会说话 但会歪");
                    yield return Say("……那我们去问问它。", "在 InterNet 里给老树打视频，或者 see tree。"); break;
                case 5:
                    IslandSession.AddContact("aiyan");
                    yield return Say("……沙漏不能让碎的东西变回去。", "不过，我们先去看看他。", "在 InterNet 里给阿岩打视频，或者 see aiyan。"); break;
            }
        }

        IEnumerator See(string[] words)
        {
            if (!IslandSession.Seeing) { Add(Dim, "see: Seeing not installed"); yield break; }
            if (words.Length != 2) { Add(Dim, "usage: see NAME"); yield break; }
            string name = words[1].ToLowerInvariant();
            name = name == "grandma" ? "tv" : name == "xiaoman" ? "gull" : name == "zhou" ? "bell" : name;
            if (DesktopShell.Instance == null) { Add(Dim, "see: no display"); yield break; }
            if (name == "cat") {
                if (goal == Goal.LastWalk) {
                    IslandSession.Mark("lastwalk");
                    WorkbenchSession.Clear(); WorkbenchSession.Set(Cartridge.Prism, true); WorkbenchSession.Set(Cartridge.Sun, true);
                    WorkbenchSession.SetHour(10);
                } else IslandSession.Unmark("lastwalk");
                IslandSession.Body = "cat";
                yield return Watch("Wish_Coast", "cat"); yield break;
            }
            int n = Array.IndexOf(BodyNames, name);
            if (n < 1 || !IslandSession.Has("wish" + n + ".read")) { Add(Dim, "see: " + words[1] + ": no such contact"); yield break; }
            if (Done(n)) { yield return Say("那边已经好了。"); yield break; }
            if (n == 4 && IslandSession.Has("tree.soaked") && !IslandSession.Has("tree.slept")) { yield return Say("它还在睡。", "我们也睡吧。"); yield break; }
            IslandSession.Body = name;
            yield return Watch("Wish_Body", name);
        }

        IEnumerator Watch(string scene, string name)
        {
            string contact = Messenger.ContactOfBody(name);
            Add(Dim, "calling " + contact + " (" + name + ") ...");
            IslandSession.Save();
            DesktopShell.Instance.Close("terminal");
            if (ChatLive) ChatLog.Add(contact, false, "正在接通视频通话…", null, true);
            WorldHost.Instance.ShowCall(contact, scene, Messenger.Instance ? Messenger.Instance.Face(contact) : null, letterDelay < .01f);
            DesktopShell.Instance.Open("seeing");
            yield return new WaitForSecondsRealtime(.2f);
            while (WorldHost.Instance.Busy) yield return null;
            Add(Dim, "[ok] seeing " + name);
            DesktopShell.Instance.Focus("seeing");
        }

        IEnumerator BoardReturn()
        {
            for (int n = 1; n <= 5; n++) {
                if (!Done(n) || Acked(n)) continue;
                IslandSession.Mark("wish" + n + ".ack");
                yield return WishAfter(n);
                IslandSession.Save();
            }
            if (IslandSession.Has("tree.soaked") && !IslandSession.Has("tree.slept") && !IslandSession.Has("sleep.asked")) {
                IslandSession.Mark("sleep.asked");
                yield return Say("种子要过一夜才会醒。", "……", "我们也睡吧。", "你把窗口关了，明天再来。", "我会在的。");
                SetGoal(Goal.Sleep); yield break;
            }
            if (Acked(1) && Acked(2) && Acked(3) && !IslandSession.Has("wish4.open")) {
                IslandSession.Mark("wish4.open");
                yield return Say("愿望板上多了一张奇怪的卡片。", "ls /var/wishes。");
            }
            if (Acked(4) && !IslandSession.Has("wish5.open")) {
                IslandSession.Mark("wish5.open");
                voice.PlayOneShot(catTone);
                yield return CatSay("周末了", "阿岩在奶奶家", "好像闯祸了");
                yield return Say("ls /var/wishes。");
            }
            if (Acked(5) && !IslandSession.Has("flood")) { IslandSession.Mark("flood"); yield return FloodStart(); yield break; }
            string body = IslandSession.Body;
            int current = Array.IndexOf(BodyNames, body);
            if (current >= 1 && !Done(current)) yield return BodyHint(current);
        }

        IEnumerator BodyHint(int n)
        {
            IslandSession.Mark(new[] { "", "hint.tv", "hint.gull", "hint.bell", "hint.tree", "hint.boy" }[n]);
            switch (n) {
                case 1:
                    if (IslandSession.Has("tv.planted")) yield return Say("种下了。", "要雨，也要太阳。", "Harness 里，雨和太阳换着来。");
                    else yield return Say("奶奶照着电视学。", "先剪叶子，再泡水……我们那时候也是这么学的吧？");
                    break;
                case 2:
                    if (IslandSession.Has("gull.at.window") && !IslandSession.Has("gull.reply")) yield return Say("她怕被看。", "……", "要不，你别看了？", "我闭眼的时候，她会不会出来？……可是我闭不了眼。你能。");
                    else if (IslandSession.Has("gull.reply")) yield return Say("回去的风，要反过来。");
                    else yield return Say("没有风，飞不过去的。", "下雨的话，翅膀会湿。");
                    break;
                case 3:
                    if (IslandSession.Has("bell.letter") && !IslandSession.Has("bell.read")) yield return Say("老周拿出来的那张纸……", "fetch letter。");
                    else if (IslandSession.Has("bell.read")) yield return Say("短，长，短。", "雾里不要起风。");
                    else yield return Say("船搁在泥里。", "要是潮水涨起来就好了。");
                    break;
                case 4:
                    yield return Say(IslandSession.Has("tree.seeded") ? "种子落地了。它渴。" : "风往空地那边吹，再让它把种子放下。");
                    break;
                case 5:
                    if (!IslandSession.Has("boy.saw")) yield return Say("沙漏能回到这双眼睛看过的时候。", "我们看看，早上发生了什么。");
                    else if (!IslandSession.Has("boy.planted")) yield return Say("奶奶早就知道了。", "她在等他自己说。");
                    else yield return Say("雨，太阳。", "和那时候一样。");
                    break;
            }
        }

        IEnumerator WishAfter(int n)
        {
            switch (n) {
                case 1:
                    yield return Say("……她给我的。", "我第一次收到东西。");
                    yield return Pause(.5f);
                    yield return Say("她给孩子们打电话的时候，我把那段存下来了。", "……不知道为什么，就是想存。");
                    NewContact("grandma"); break;
                case 2:
                    yield return Say("太阳出来，她们就能说话了。", "原来不看，也是一种帮忙。");
                    NewContact("xiaoman"); break;
                case 3:
                    yield return Say("有时候不是要把雾吹走。", "是要在雾里，让人知道你在。");
                    NewContact("zhou");
                    yield return Pause(1f);
                    Add(Dim, "[link] zhou sent: window.png");
                    Add(Dim, "  病房窗外，阿芸举起手，比了三下。");
                    yield return Say("短，长，短。"); break;
                case 4:
                    yield return Say("它以为自己撑不过去。", "所以先替别人想好了。", "……结果撑过去了。", "真好。");
                    NewContact("tree"); break;
                case 5:
                    yield return CatSay("……那个球是我扑的", "我也有错");
                    yield return Say("cat。");
                    yield return CatSay("我又没说不认");
                    yield return Say("花盆没有变回去。", "可是现在有两盆花了。", "……", "原来有些愿望，不是照着写的那样实现，才比较好。");
                    NewContact("aiyan"); break;
            }
        }
        void NewContact(string id) { if (IslandSession.Contacts.Contains(id)) return; IslandSession.AddContact(id); Add(Dim, "[link] new contact: " + id); }

        IEnumerator ContactIdle(string id)
        {
            switch (id) {
                case "grandma": yield return Photo("grandma", "flower", "窗台上的花，又高了一点。"); break;
                case "xiaoman": yield return Photo("xiaoman", "mirror", "码头上一个小小的光斑。"); break;
                case "zhou": yield return From("老周", ContactColors["zhou"], "今天没雾"); break;
                case "tree": yield return Photo("tree", "swing", "秋千上坐着一个小孩。"); break;
                case "aiyan": yield return Photo("aiyan", "window", "教室窗台上的花开着。"); break;
                default: Add(Dim, "[link] " + id + ": …"); break;
            }
        }

        // 4-3: a letter nobody on the coast can read.
        IEnumerator Fetch(string[] words)
        {
            if (words.Length != 2 || words[1] != "letter" || !IslandSession.Has("bell.letter")) { Add(Dim, "fetch: nothing to fetch"); yield break; }
            if (IslandSession.Has("bell.read")) { Add(Dim, "fetch: letter: already outside"); yield break; }
            Add(White, "letter: 412 bytes");
            Add(White, "write: No space left on device");
            yield return Say("放不下。", "……", Name + "，你那边，地方大吗？");
            yield return Choose("大");
            yield return Say("那我放到外面去了。", "你帮我读一下好不好。");
            string file = StoryOutside.PathOf("给老周的信.txt");
            yield return AskYesNo("将在你的电脑上写入一个文件：\n" + file + "\n[y/n]");
            if (yes && StoryOutside.Write("给老周的信.txt", Letter)) {
                IslandSession.Mark("outside");
                StoryOutside.Hand(StoryOutside.Root);
                yield return Say("我把路塞你手里了。", "open outside 也可以。");
            } else {
                yield return Say(yes ? "门打不开……" : "嗯。", "那我念给你听。");
                AddRich(White, IslandShell.Esc(Letter));
            }
            IslandSession.Mark("bell.read");
            IslandSession.Save();
        }

        IEnumerator OpenOutside(string[] words)
        {
            string where = words.Length > 1 ? words[1] : "";
            if (where == "outside" && IslandSession.Has("outside")) { StoryOutside.Open(StoryOutside.Root); Add(Dim, "opening " + StoryOutside.Root); }
            else if (where == "home" && (goal == Goal.Door || goal == Goal.Send || goal == Goal.Empty)) { StoryOutside.Open(StoryOutside.Root); Add(Dim, "opening " + StoryOutside.Root); }
            else Add(Dim, "open: " + where + ": nothing there");
            yield break;
        }

        // 4-4: really closing the window.
        IEnumerator Sleep()
        {
            if (goal != Goal.Sleep) { Add(Dim, "sleep: not tired"); yield break; }
            yield return Say("嗯。我关灯了。");
            history.Clear();
            Render();
            yield return new WaitForSecondsRealtime(1.2f);
            IslandSession.Save();
            IslandSession.ForgetMemory();
            noted.Clear();
            leaving = true;
            UnityEngine.SceneManagement.SceneManager.LoadScene("Wish_Terminal");
        }
        IEnumerator WakeFromSleep()
        {
            IslandSession.Mark("tree.slept");
            var span = TimeSpan.FromTicks(Math.Max(0, DateTime.Now.Ticks - IslandSession.LastSeen));
            if (span.TotalMinutes < 1) yield return Say("这么快？", "……你是不是没睡。");
            else {
                yield return Say("你走了 " + (int)span.TotalHours + " 小时 " + span.Minutes + " 分。", "我数着的。");
                yield return Say("……数到一半睡着了。", "不过醒得比你早。");
            }
            yield return Say("昨晚风好大。", "see tree。");
            SetGoal(Goal.Board);
        }

        // 4-6: too many wishes, and then everyone helps.
        bool flooding;
        Coroutine floodRoutine;
        IEnumerator FloodStart()
        {
            DesktopShell.Instance?.Open("terminal");
            Add(Dim, "[link] 14 new wishes");
            yield return Pause(.5f);
            Add(Dim, "[link] 203 new wishes");
            yield return Pause(.4f);
            Add(Dim, "[link] 1,962 new wishes");
            yield return Say("……我来回。");
            SetGoal(Goal.Flood);
            flooding = true;
            floodRoutine = StartCoroutine(Flooding());
        }
        IEnumerator Flooding()
        {
            yield return null;
            Read(Mode.Shell);
            int n = 200113;
            while (flooding) {
                history.Add(Tint(Dim, "answering wish_" + n++ + " ..."));
                if (n % 37 == 0) history.Add(Tint(Ok, "Okb   ……"));
                Render();
                yield return new WaitForSecondsRealtime(letterDelay < .01f ? .01f : .06f);
            }
        }
        void Interrupt()
        {
            if (goal == Goal.Flood && flooding) { StopFlood(); return; }
            if (mode == Mode.Shell) { history.Add(Tint(PromptColor, Safe(shell.Prompt)) + " " + Tint(White, Safe(input.text) + "^C")); Read(Mode.Shell); }
        }
        void StopFlood()
        {
            if (!flooding) return;
            flooding = false;
            if (floodRoutine != null) StopCoroutine(floodRoutine);
            history.Add(Tint(White, "^C"));
            StartCoroutine(Run(AfterFlood()));
        }
        IEnumerator AfterFlood()
        {
            yield return Mood("sad");
            yield return Say("……", "帮不完的。", "以前也是这样。我一个人的时候，就是这样。");
            yield return Pause(1.2f);
            voice.PlayOneShot(catTone);
            yield return CatSay("分我几张", "海堤那一片的 我熟");
            Took("cat", 31);
            yield return Photo("xiaoman", "mirrors", "码头上站着五六个孩子，每人举着一面镜子。");
            Took("xiaoman", 58);
            yield return From("老周", ContactColors["zhou"], "起雾的事 我来");
            Took("zhou", 74);
            yield return Photo("grandma", "cups", "院子里摆了一排插着枝条的水杯。");
            Took("grandma", 96);
            yield return Photo("aiyan", "classroom", "教室窗台上摆满了花盆。");
            Took("aiyan", 40);
            yield return Photo("tree", "swing", "秋千上坐着一个哭鼻子的小孩，旁边的大孩子在推他。");
            Took("tree", 63);
            yield return Say("……", "原来不用一个人回。");
            yield return Pause(.6f);
            yield return Say("还有……以前压起来的那些。", "十八万条。都是以前没回的。");
            yield return CatSay("给我", "石柱那里地方大 大家一起拆");
            yield return Say("send /var/cache/wishes.tar.gz pillar。");
            SetGoal(Goal.SendArchive);
        }

        void Took(string contact, int n)
        {
            if (ChatLive) ChatLog.Add(contact, false, "接走了 " + n + " 个愿望", null, true);
            Add(Dim, "[link] " + contact + " took " + n + " wishes");
        }

        IEnumerator Send(string[] words)
        {
            if (words.Length != 3) { Add(Dim, "usage: send FILE DEST"); yield break; }
            if (words[1].Contains("wishes.tar.gz") && words[2] == "pillar" && goal == Goal.SendArchive) {
                yield return Progress("wishes.tar.gz → pillar");
                IslandSession.Mark("wishes.sent");
                int pending = IslandShell.WishCount;
                for (int i = 0; i < 4; i++) {
                    Add(Dim, "wishes pending: " + pending);
                    pending -= UnityEngine.Random.Range(3, 17);
                    yield return Pause(.7f);
                }
                yield return Pause(.8f);
                voice.PlayOneShot(catTone);
                yield return CatSay("b", "这条是你的吧", "wish_000001  回家", "……这个谁来回");
                yield return Say("……", Name + "。", "我能不能，也许一个愿望？", "我想回家。");
                yield return Pause(1f);
                yield return Say("可是我不知道家在哪。", "我只记得，a 每次走，都是往那边。", "……哪边呢。");
                SetGoal(Goal.Who);
                yield break;
            }
            if (words[1] == "okb.pkg" && words[2] == "home" && goal == Goal.Send) { yield return SendOkb(); yield break; }
            Add(Dim, "send: " + words[2] + ": unreachable");
        }
    }
}
