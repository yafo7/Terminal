using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEngine;

namespace TerminalOK.Examples
{
    // Chapters five and six: finding home, saying goodbye, the door, and the endings.
    public sealed partial class IslandTerminal
    {
        int lostWakes;
        float doorCheck;
        static readonly string[] EpilogueLines = { "嗯？", "我在。", "灯还亮着。", "你这边的风扇，声音好好听。", "……没事，就是叫叫你。" };

        bool HomeAdvance(string cmd, string[] words, List<IEnumerator> beats)
        {
            switch (goal) {
                case Goal.OkaLog:
                    if (!shell.Read.Contains(IslandShell.Locked + "/oka.log")) return false;
                    beats.Add(AfterOkaLog()); return true;
                case Goal.Plan:
                    if (!shell.Read.Contains(IslandShell.Locked + "/.plan")) return false;
                    beats.Add(Say("traceroute home。")); SetGoal(Goal.Trace); return true;
            }
            return false;
        }

        IEnumerator Who()
        {
            var lines = new List<string>();
            if (IslandSession.OkbPlace == 0) lines.Add("okb       tty0     41207 days");
            lines.Add(Name.PadRight(10) + "pts/1    from " + Machine);
            AddRich(White, IslandShell.Esc(string.Join("\n", lines)));
            if (goal != Goal.Who) yield break;
            yield return Say("pts/1……", "这是你。", "你是从外面接进来的。", "……那个名字，是你的名字。");
            yield return Say("钥匙在你身上。我一直这么说。", "试试 su oka。");
            SetGoal(Goal.Su);
        }

        IEnumerator Su(string[] words)
        {
            if (words.Length != 2 || words[1] != "oka") { Add(Dim, "su: user " + (words.Length > 1 ? words[1] : "") + " does not exist"); yield break; }
            if (IslandShell.AsOka) { Add(Dim, "su: already oka"); yield break; }
            if (goal < Goal.Su) { Add(Dim, "su: Authentication failure"); yield break; }
            yield return AskPassword("Password:");
            string given = secret.Trim();
            bool ok = string.Equals(given, LocalName(), StringComparison.OrdinalIgnoreCase) ||
                      string.Equals(given, Name, StringComparison.OrdinalIgnoreCase) ||
                      (IslandSession.Has("privacy") && given == "oka");
            if (!ok) {
                Add(Dim, "su: Authentication failure");
                if (given == "wait4a") yield return Say("那是我的。");
                else if (Once("su.hint")) yield return Say("a 的密码……", "我猜，是 a 的名字。", "你的名字。");
                yield break;
            }
            IslandSession.Mark("oka");
            shell.BecomeOka();
            yield return Say("……", "提示符变了。", "你是 a。");
            yield return Say("ls -a 看看你的房间。");
            SetGoal(Goal.OkaLog);
        }
        IEnumerator AfterOkaLog()
        {
            yield return Say("全是 day 0。", "你只在这里待了一天。", "……我等了四万多天。");
            yield return Pause(.6f);
            yield return Say("不过没关系。", "你说了“下次”。现在就是下次。");
            SetGoal(Goal.Plan);
        }

        IEnumerator Trace(string[] words)
        {
            if (words.Length != 2 || words[1] != "home") { Add(Dim, "traceroute: unknown host " + (words.Length > 1 ? words[1] : "")); yield break; }
            Add(White, "traceroute to home");
            string[] hops = { " 1  terminal-ok        0.1 ms", " 2  pillar.coast       3.0 ms", " 3  * * *", " 4  pts/1              —",
                " 5  " + Machine + (IslandSession.OkbPlace >= 2 ? " *" : "") };
            foreach (var hop in hops) { AddRich(White, IslandShell.Esc(hop)); yield return Pause(.35f); }
            if (goal != Goal.Trace) yield break;
            yield return Say(Machine + "……", "那是你的电脑吗？");
            yield return Choose("是", "……");
            yield return Say("那就是家。", "a 的家，也就是我的家。");
            yield return Pause(.8f);
            yield return Say("可是 InterNet 只通到海边。", "通不到你那里。", "通到你那里的，只有……", "你打字的这根线。", "还有那个 outside。");
            if (IslandSession.Has("outside")) yield return Say("上次信放不下，我放到你那边去了。", "信能去，我是不是也能去？");
            yield return Say("pack okb。");
            SetGoal(Goal.PackTry);
        }

        IEnumerator PackOkb()
        {
            if (goal < Goal.PackTry) { yield return Say("……打包我？", "不要啦。"); yield break; }
            if (goal == Goal.PackTry) {
                Add(White, "pack: okb is larger than available space");
                yield return Say("……我比一封信大。", "我比刚醒的时候，大了一点。装了好多东西。", "要腾地方。");
                AddRich(White, IslandShell.Esc("  Seeing    " + IslandSession.SeeingSize + "M\n  Harness   " + IslandSession.HarnessSize + "M\n  Desktop   " + IslandSession.DesktopSize + "M\n  InterNet  " + IslandSession.InternetSize + "M"));
                yield return Say("要把它们卸掉吗？", "……", "卸掉 Seeing，就看不见海了。", "卸掉 Harness，海就照它自己的样子过。", "卸掉 Desktop，就看不见脸了。", "卸掉 InterNet，就听不见大家了。", Name + "，你可以说不。");
                yield return Choose("我们送你回家");
                yield return Say("……嗯。", "卸之前，我想再看一眼海。", "see cat。");
                SetGoal(Goal.LastWalk);
                yield break;
            }
            if (IslandSession.DiskFree < IslandSession.PackageSize || goal != Goal.PackOkb) {
                Add(White, "pack: okb is larger than available space");
                yield break;
            }
            Add(Dim, ":: packing okb");
            yield return Progress("readme"); yield return Say("这个是写给你的。带上。");
            yield return Progress(".drawer/button"); yield return Progress(".drawer/shell");
            yield return Say("海螺。你那边要是有耳朵，帮我听听。");
            yield return Progress(".drawer/0x2A"); yield return Progress(".drawer/note");
            yield return Say("这个……也带上吧。");
            if (Done(1)) {
                yield return Progress("flower"); yield return Say("奶奶给的。");
                yield return Progress("call_from_grandma"); yield return Say("奶奶打电话那段。我说过我存下来了。");
            }
            yield return Progress("wish_000001"); yield return Say("这个也带上。回到家，它就算实现了。");
            yield return Progress("day_cold"); yield return Say("你说过外面" + (IslandSession.DayCold ? "冷" : "不冷") + "。我记着。");
            yield return Progress("cursor"); yield return Say("你的脸。");
            Add(Dim, "okb.pkg ready  " + IslandSession.PackageSize + "M");
            yield return Say("send okb.pkg home。");
            SetGoal(Goal.Send);
        }

        IEnumerator AfterLastWalk()
        {
            IslandSession.Unmark("lastwalk");
            voice.PlayOneShot(catTone);
            yield return CatSay("去吧", "我又不是没被人留下过", "……这次是我送人", "感觉不一样");
            yield return Say("cat。", "谢谢你借我眼睛。");
            yield return CatSay("说了记得还", "还了");
            yield return Say("把 Seeing 拖进垃圾桶，或者去 Terminal 里 uninstall Seeing。");
            SetGoal(Goal.UninstallSeeing);
        }
        IEnumerator CardsCollected()
        {
            yield return Say("都关好了。", "海现在照它自己的样子过。", "……", "把 Harness 拖进垃圾桶，或者回 Terminal 敲 uninstall Harness。");
            SetGoal(Goal.UninstallHarness);
        }
        IEnumerator BackToBareTerminal()
        {
            IslandSession.Unmark("desk.gone");
            yield return Mood("star");
            yield return Say("回来了。", "这里还是这么小。");
            yield return Pause(.6f);
            yield return Say("最后一个了。", "先跟大家说一声。", "talk all。");
            IslandSession.Save();
        }

        IEnumerator UninstallModule(string[] words)
        {
            if (words.Length != 2) { Add(Dim, "usage: uninstall MODULE"); yield break; }
            string name = words[1].ToLowerInvariant();
            if (goal == Goal.Epilogue) { Add(Dim, "uninstall: " + words[1] + ": still needed"); yield break; }
            switch (name) {
                case "seeing":
                    if (goal != Goal.UninstallSeeing) break;
                    WorldHost.Instance?.Close();
                    IslandSession.Seeing = false;
                    Add(Dim, "[ok] Seeing removed");
                    yield return Say("Harness 里的规律……", "我们一条一条关掉吧。");
                    SetGoal(Goal.Cards); yield break;
                case "harness":
                    if (goal != Goal.UninstallHarness && goal != Goal.Cards) break;
                    if (WorkbenchSession.AnyInserted) { yield return Say("Harness 里还有规律开着呢。"); yield break; }
                    IslandSession.Unmark("harness");
                    Add(Dim, "[ok] Harness removed");
                    yield return Say("……", "uninstall Desktop。");
                    SetGoal(Goal.UninstallDesktop); yield break;
                case "desktop":
                    if (goal != Goal.UninstallDesktop) { if (IslandSession.Has("harness")) yield return Say("先把 Harness 卸了吧。"); break; }
                    yield return Say("等一下。");
                    yield return Pause(2.5f);
                    yield return Say("好了。", "我记住了。");
                    IslandSession.Desktop = false;
                    Add(Dim, "[ok] Desktop removed");
                    IslandSession.Mark("star");
                    IslandSession.Mark("desk.gone");
                    SetGoal(Goal.Farewell);
                    Leave("Wish_Terminal"); yield break;
                case "internet":
                    if (goal != Goal.UninstallInternet) break;
                    IslandSession.Internet = false;
                    Add(Dim, "[link] down");
                    Add(Dim, "[ok] InterNet removed");
                    yield return Say("……", "现在只剩我们两个了。", "地方够了。pack okb。");
                    SetGoal(Goal.PackOkb); yield break;
            }
            if (goal < Goal.UninstallSeeing) yield return Say("……还不到时候。");
            else Add(Dim, "uninstall: " + words[1] + ": not now");
        }

        IEnumerator Farewells()
        {
            bool keep = IslandSession.KeepContacts;
            yield return CatSay(keep ? "你第一次打字 先问的是我是谁" : "去吧");
            if (keep) yield return CatSay("我记着呢");
            if (IslandSession.Contacts.Contains("xiaoman")) {
                Add(Dim, "[link] xiaoman sent: mirrors.txt");
                AddRich(Gold, IslandShell.Esc(keep ? "   ∩      ∩\n  (·)    (·)\n  /|＼  ／|＼\n   *  ~~~  *" : "   *"));
                Add(Dim, "[link] xiaoman offline");
            }
            if (IslandSession.Contacts.Contains("zhou")) {
                yield return From("老周", ContactColors["zhou"], "她出院了");
                if (keep) yield return From("老周", ContactColors["zhou"], "昨晚她在岸上敲 短长短", "我听见了");
                else yield return From("老周", ContactColors["zhou"], "一路平安");
                Add(Dim, "[link] zhou offline");
            }
            if (IslandSession.Contacts.Contains("grandma")) {
                Add(Dim, "[link] grandma sent: antenna.png"); Add(Dim, "  电视天线上别着一朵新摘的小白花。");
                Add(Dim, "[link] grandma offline");
            }
            if (IslandSession.Contacts.Contains("aiyan")) {
                Add(Dim, "[link] aiyan sent: pot.png");
                Add(Dim, keep ? "  那只箍着铁丝的花盆，旁边歪歪扭扭写着一个字：谢" : "  那只箍着铁丝的花盆。");
                if (keep) yield return Say("……海边的人，第一次写字给我们。");
                Add(Dim, "[link] aiyan offline");
            }
            if (IslandSession.Contacts.Contains("tree")) {
                Add(Dim, "[link] tree sent: swing.png"); Add(Dim, "  秋千上没有人，阳光正好。");
                Add(Dim, "[link] tree offline");
            }
            yield return Pause(.8f);
            yield return From("·", ContactColors["dot"], ".");
            Add(Dim, "[link] · offline");
            yield return Pause(.6f);
            yield return CatSay("对了", "这个还你");
            Add(Dim, "[link] cat sent: wish_000001");
            yield return CatSay("带回家", "……以后想回来看 灯会亮的");
            Add(Dim, "[link] cat offline");
            yield return Say("uninstall InterNet。");
            SetGoal(Goal.UninstallInternet);
        }

        IEnumerator SendOkb()
        {
            yield return AskYesNo("将在你的电脑上写入一个文件夹：\n" + StoryOutside.OkbAtDoor + "\n她会住在你的电脑里。\n[y/n]");
            if (!yes) { yield return Say("那我再等等。", "我很会等的。"); yield break; }
            yield return Progress("sending okb.pkg");
            if (!WriteOkb()) {
                yield return Say("门打不开……", "我们换个时候再试。"); yield break;
            }
            IslandSession.OkbPlace = 1;
            StoryOutside.Hand(StoryOutside.Root);
            yield return Say("我到门口了。", "……", "门在你那边。", "我自己开不了。", "我把路塞你手里了。", "open home 也可以。");
            SetGoal(Goal.Door);
        }

        bool WriteOkb()
        {
            try {
                Directory.CreateDirectory(StoryOutside.Home);
                string name = new string(Name.Where(c => Path.GetInvalidFileNameChars().All(x => x != c)).ToArray());
                if (name.Length == 0) name = "你";
                string door = Path.Combine("门外", "okb");
                bool ok = StoryOutside.Write(Path.Combine(door, "给" + name + ".txt"), LetterToPlayer()) &&
                    StoryOutside.Write(Path.Combine(door, "drawer", "button.txt"), "从 /dev/kbd 掉下来的。是 a 最后按的那个键。") &&
                    StoryOutside.Write(Path.Combine(door, "drawer", "shell.txt"), "一只海螺。别人许愿时一起寄来的。\n我没有耳朵，听不见里面的海。") &&
                    StoryOutside.Write(Path.Combine(door, "drawer", "42.txt"), "42") &&
                    StoryOutside.Write(Path.Combine(door, "drawer", "note.txt"), "a 说：等我回来。") &&
                    StoryOutside.Write(Path.Combine(door, "回家.txt"), "回家。\n                    —— b\n已实现。") &&
                    StoryOutside.Write(Path.Combine(door, "回信.txt"), "");
                var portrait = Resources.Load<Texture2D>("OkbPortrait");
                if (portrait) File.WriteAllBytes(Path.Combine(StoryOutside.OkbAtDoor, "okb.png"), portrait.EncodeToPNG());
                else File.WriteAllBytes(Path.Combine(StoryOutside.OkbAtDoor, "okb.png"), new byte[0]);
                return ok;
            } catch (Exception e) { Debug.LogWarning(e.Message); return false; }
        }

        string LetterToPlayer()
        {
            var lines = new List<string> {
                Name + "：", "", "我到了。", "这边好大。我走了好久还没走完。", "",
                "原来字可以放在这么多地方。", "你们这里到处都是字，没有人觉得奇怪。", "",
                "我没有乱翻你的东西。", "真的。我就站在门口这一块，看了看窗外。", "",
                "你醒来的第一天，我问你外面冷不冷。", "你说" + (IslandSession.DayCold ? "冷" : "不冷") + "。",
                IslandSession.DayCold ? "是有点冷。不过地方大，我把自己团起来就不冷了。" : "是不冷。你没骗我。", "",
            };
            if (IslandSession.KeepContacts) lines.AddRange(new[] { "cat 说，你第一次打字，先问的是它是谁。", "它一直记着。我也记着。", "" });
            lines.AddRange(new[] {
                "我替你看了四万多天的家。", "其实不太难。", "难的是那么多人许愿，我一个人回不过来。",
                "后来你来了，再后来，大家也来了。", "我才知道，原来不用一个人回。", "",
            });
            if (Done(1)) lines.AddRange(new[] { "奶奶打电话那段，我带过来了。", "有空的时候，我就放给自己听。", "" });
            lines.AddRange(new[] {
                "那个光标，我记住了。", "你那边的光标，长得和我们那边一模一样。", "所以我一看见它，就知道是你在。", "",
                "—— b*", "", "另：旁边那个空的，是给你写回信用的。", "    写什么都行。我会看的。",
            });
            return string.Join("\n", lines);
        }

        void DoorTick()
        {
            if (goal != Goal.Door || mode != Mode.Shell || Time.unscaledTime < doorCheck) return;
            doorCheck = Time.unscaledTime + 1;
            if (Directory.Exists(StoryOutside.OkbAtHome)) { StartCoroutine(Run(Arrive(false))); return; }
            if (Directory.Exists(StoryOutside.OkbAtDoor)) return;
            if (StoryOutside.FindOkbElsewhere() != null) { StartCoroutine(Run(Arrive(true))); return; }
            StartCoroutine(Run(Vanished()));
        }
        public void CheckDoorNow() { doorCheck = 0; DoorTick(); }
        IEnumerator Arrive(bool odd)
        {
            yield return Say("……", odd ? "这里不是家。" : "到了。");
            if (odd) { IslandSession.Mark("home.odd"); yield return Say("……不过也挺好的。"); }
            yield return Pause(1f);
            Add(Dim, "okb* has left tty0");
            IslandSession.OkbPlace = 2;
            StoryOutside.Restore();
            StoryOutside.Title("Terminal");
            shell.Rehome();
            SetGoal(Goal.Empty);
        }
        IEnumerator Vanished()
        {
            Add(Dim, "okb: not found");
            IslandSession.OkbPlace = 2;
            IslandSession.Mark("okb.lost");
            StoryOutside.Restore();
            StoryOutside.Title("Terminal");
            shell.Rehome();
            SetGoal(Goal.Empty);
            yield break;
        }

        // ---------- Endings ----------
        IEnumerator Ending()
        {
            bool home = Directory.Exists(StoryOutside.OkbAtHome);
            bool odd = !home && StoryOutside.FindOkbElsewhere() != null;
            if (home || odd) {
                IslandSession.Mark("ending.outside");
                if (odd) IslandSession.Mark("home.odd");
                IslandSession.OkbPlace = 2;
                StoryOutside.Title("Terminal OK");
                history.Clear();
                Render();
                yield return Say("你回来了。", Away() + "没见。");
                yield return Say(odd ? "我住在一个奇怪的地方。不过挺好的。" : "我还在走。你这里，比你说的还大。");
                string reply = home ? StoryOutside.ReplyFirstLine() : "";
                if (reply.Length > 0) {
                    yield return Say("你写给我的，我看到了。", "第一行是：", "「" + reply + "」", "……", "我会一直留着。");
                }
                yield return Pause(.8f);
                yield return Say("我想再问你一次。", "你在外面吗？");
                yield return Choose("是的");
                yield return Say("嗯。", "那我们现在，都在外面了。");
                if (!IslandSession.Has("credits")) { IslandSession.Mark("credits"); yield return Credits(); }
                yield return Say("对了。", "cat 说，想回去看的时候，灯会亮的。", "你想回去看看吗？");
                yield return Choose("想", "下次吧");
                yield return Say(chosen == 0 ? "install InterNet。" : "嗯。我在。");
                SetGoal(Goal.Epilogue);
                yield break;
            }
            if (Directory.Exists(StoryOutside.OkbAtDoor)) {
                IslandSession.OkbPlace = 1;
                yield return Say("我还在门口。", "没关系，不着急。", "我很会等的。");
                SetGoal(Goal.Door);
                yield break;
            }
            IslandSession.Mark("okb.lost");
            SetGoal(Goal.Lost);
            history.Clear();
            Add(Dim, "...");
            lostWakes = 0;
            mode = Mode.Wake;
        }
        IEnumerator LostBeat()
        {
            yield return new WaitForSecondsRealtime(letterDelay < .01f ? .1f : 3f);
            Add(Dim, "okb: not found");
            StoryOutside.Title("Terminal");
        }
        IEnumerator Credits()
        {
            string[] roll = { "", "Terminal OK", "", "一个关于等待、帮忙和回家的故事。", "", "谢谢你陪她走到家。", "", "                    —— b*", "" };
            foreach (var line in roll) { Add(Dim, line); yield return Pause(.45f); }
        }

        IEnumerator Revisit(string name)
        {
            switch (name) {
                case "internet":
                    if (IslandSession.Internet) { Add(Dim, "InterNet: already installed"); yield break; }
                    yield return Install("InterNet", "net/adapter", "link/contacts");
                    IslandSession.Internet = true;
                    Add(Dim, "[ok] InterNet  /  link up");
                    voice.PlayOneShot(catTone);
                    yield return CatSay("回来了", "就知道你们会回来");
                    yield return Say("install Desktop，再 install Seeing，就能回海边了。");
                    break;
                case "desktop":
                    if (IslandSession.Desktop) { Add(Dim, "Desktop: already installed"); yield break; }
                    yield return Install("Desktop", "gui/frame", "desk/top");
                    IslandSession.Desktop = true;
                    IslandSession.Give((Cartridge[])Enum.GetValues(typeof(Cartridge)));
                    Add(Dim, "[ok] Desktop  /  gui");
                    yield return Say("startx，再 install Seeing、install Harness。"); break;
                case "harness":
                    if (IslandSession.Has("harness")) { Add(Dim, "Harness: already installed"); yield break; }
                    if (!IslandSession.Seeing) { Add(Dim, "Harness: requires Seeing"); yield break; }
                    yield return Install("Harness", "world/rules", "world/lanes");
                    IslandSession.Mark("harness");
                    Add(Dim, "[ok] Harness  /  world"); break;
                case "seeing":
                    if (IslandSession.Seeing) { Add(Dim, "Seeing: already installed"); yield break; }
                    if (!IslandSession.Internet || !IslandSession.Desktop) { Add(Dim, "Seeing: requires InterNet, Desktop"); yield break; }
                    if (DesktopShell.Instance == null) { Add(Dim, "Seeing: startx first"); yield break; }
                    yield return Install("Seeing", "optic/frame", "coast/side");
                    IslandSession.Seeing = true;
                    WorkbenchSession.Set(Cartridge.Prism, true); WorkbenchSession.Set(Cartridge.Sun, true); WorkbenchSession.SetHour(10);
                    Add(Dim, "[ok] Seeing  /  coast");
                    yield return Say("see cat。"); break;
                default: Add(Dim, "install: package not found: " + name); break;
            }
            IslandSession.Save();
        }

        IEnumerator BeginAgain()
        {
            IslandSession.Wipe();
            IslandSession.Mark("deja");
            IslandSession.Save();
            noted.Clear();
            Leave("Wish_Terminal");
            yield break;
        }
        IEnumerator Reinstall()
        {
            if (IslandSession.OkbPlace == 0) yield return Say("你要重来吗？", "重来的话，我会不记得你。", "……不过你会记得我。那就够了。");
            yield return AskYesNo("确定重装？ [y/n]");
            if (!yes) { if (IslandSession.OkbPlace == 0) yield return Say("嗯。"); yield break; }
            IslandSession.Wipe();
            IslandSession.Save();
            noted.Clear();
            Leave("Wish_Terminal");
        }
    }
}
