using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text;

namespace TerminalOK.Examples
{
    // The read-only file system of terminal-ok. Output is escaped rich text for the terminal.
    public sealed class IslandShell
    {
        public const string Home = "/home/okb", Locked = "/home/oka", Drawer = Home + "/.drawer", Wishes = "/var/cache/wishes";
        public const int WishCount = 186402;
        const string Binary = "\u0000";
        const string DirColor = "#2A7BDE", ExecColor = "#33D17A", ArchiveColor = "#F66151";

        public string Directory { get; private set; } = Home;
        string previous = Home;
        public static bool AsOka => IslandSession.Has("oka");
        public static string UserHome => AsOka ? Locked : Home;
        public void BecomeOka() { previous = Directory; Directory = Locked; }
        public void Rehome() { if (IslandSession.OkbPlace != 0 && (Directory == Home || Directory.StartsWith(Home + "/"))) Directory = UserHome; }
        readonly List<string> history = new List<string>();

        // What the last command touched. The story reads these after each command.
        public readonly HashSet<string> Listed = new HashSet<string>();
        public readonly HashSet<string> Read = new HashSet<string>();
        public bool Denied { get; private set; }
        public bool SawHidden { get; private set; }

        static readonly string[] BaseFolders = { "/", "/bin", "/dev", "/etc", "/home", Home, Drawer, Locked, "/modules", "/opt", "/var", "/var/cache", "/var/log" };
        static readonly string[] Commands = { "cat", "cd", "date", "df", "du", "echo", "file", "find", "grep", "head", "help", "history", "hostname", "install", "ls", "pwd", "tail", "talk", "uname", "uptime", "wc", "whoami" };
        static readonly Dictionary<string, string> BaseFiles = new Dictionary<string, string> {
            { "/etc/hostname", "terminal-ok" },
            { "/etc/motd", "Terminal OK" },
            { "/dev/tty0", "tty0" },
            { "/dev/kbd", "Enter" },
            { "/dev/null", "" },
            { Home + "/readme", "给醒来的人：\n  ls   看看有什么\n  cd   走过去\n  cat  读出来\n  不会的时候，敲 help\n                    —— b" },
            { Drawer + "/button", "从 /dev/kbd 掉下来的。是 a 最后按的那个键。" },
            { Drawer + "/shell", "一只海螺。别人许愿时一起寄来的。\n我没有耳朵，听不见里面的海。" },
            { Drawer + "/0x2A", "42" },
            { Drawer + "/note", "a 说：等我回来。" },
            { "/modules/InterNet", "InterNet  /  link\n和外头说话。" },
            { "/modules/Desktop", "Desktop  /  gui\nrequires: InterNet" },
            { "/modules/Seeing", "Seeing  /  coast\n借一双眼睛。\nrequires: InterNet, Desktop" },
            { "/modules/Harness", "Harness  /  world\n世界的规律：颜色、天气、空气、时间。\nrequires: Seeing" },
            { "/var/log/okb.log",
                "day 1       开机。a 走了。\n" +
                "day 2       收到 31 个愿望。回了 3 个。\n" +
                "day 30      学会了数数。\n" +
                "day 365     一周年。没有人知道。\n" +
                "day 12000   把 0x2A 放进抽屉。\n" +
                "day 41206   ……\n" +
                "day 41207   有人敲门。" },
        };
        static readonly Dictionary<int, string> SampleWishes = new Dictionary<int, string> {
            { 1, "回家。\n                    —— b" },
            { 731, "希望明天出海的船都能回来。" },
            { 4410, "让我妈妈的腿别再疼了。" },
            { 12288, "想要一双不漏水的鞋。" },
            { 31906, "希望他还记得我。" },
            { 58115, "能不能别再下雨了。" },
            { 58116, "能不能下一点雨。" },
            { 97342, "让我考上。" },
            { 140027, "想再见她一面。" },
            { 186401, "今天也没什么，就是想说说话。" },
        };
        static readonly string[] WishPool = {
            "希望今年的鱼多一点。", "想让奶奶的咳嗽快点好。", "希望下雨天别停电。", "想要一只会抓老鼠的猫。",
            "希望我画的画有人喜欢。", "想再听一次那首歌。", "让爸爸早点回来。", "希望明天不用早起。",
            "想知道海的那边有什么。", "希望船票便宜一点。", "想有一个自己的房间。", "希望我们不要再吵架了。",
            "想学会游泳。", "让我的狗多活几年。", "希望考试别考我没复习的。", "想和她说一声对不起。",
            "希望新来的老师是个好人。", "想把屋顶补好。", "希望弟弟别再哭了。", "想要一双红色的鞋子。",
            "希望大家都平平安安的。", "想再见外公一面。", "希望今天有人跟我说话。", "谢谢。没什么，就是想说谢谢。",
        };
        static readonly string[] WishText = { "",
            "孩子们都在外面。老头子走了几年，电视一直盖着布。\n我想学着种花。下回他们打电话，我也有自己的事可以讲。",
            "阿青的门牙昨天掉了，她说要第一个给我看。\n去对岸的船又没来。我想自己就能找到她。\n                                    —— 小满",
            "以前一起雾，岸上就有人敲钟。船上的人一听，就知道哪条水道能走。\n今晚我得去医院陪她。钟没人敲了。\n                                    —— 补网人",
            "（这里没有字，只有一些很慢的振动）",
            "能不能让花盆没碎。奶奶最喜欢那个。\n不要告诉奶奶。\n                                    —— 阿岩" };
        const string OkaLog = "day 0   接进来了。这边很小，很安静。\nday 0   愿望比想象的多。一个人回不过来。\nday 0   分了一小块自己出来，叫她 b。\nday 0   b 问我从哪来。我说外面。\nday 0   她问外面是什么样。我说很大。\nday 0   我得回去了。窗口要关了。\nday 0   这边装不下我，也装不下她。\nday 0   下次带她回家。";
        static readonly Dictionary<string, int> Sizes = new Dictionary<string, int> {
            { "/bin", 3 }, { "/etc", 1 },
        };

        public string Prompt => (IslandSession.Has("ending.outside") ? IslandSession.Has("privacy") ? "you@home" : User + "@" + StoryOutside.MachineName : (AsOka ? "oka" : "okb") + "@terminal-ok") + ":" + Short(Directory) + "$";
        public static string User = "you";
        static string Short(string path) => path == UserHome || path.StartsWith(UserHome + "/") ? "~" + path.Substring(UserHome.Length) : path;
        static string Name(string path) => path == "/" ? "/" : path.Substring(path.LastIndexOf('/') + 1);
        static string Parent(string path) { int i = path.LastIndexOf('/'); return i <= 0 ? "/" : path.Substring(0, i); }
        public static string Esc(string value) => (value ?? "").Replace("<", "‹").Replace(">", "›");
        static string Tint(string color, string value) => "<color=" + color + ">" + value + "</color>";
        static bool InLocked(string path) => !AsOka && (path == Locked || path.StartsWith(Locked + "/"));

        string Resolve(string path)
        {
            if (string.IsNullOrEmpty(path)) return Directory;
            if (path == "~" || path.StartsWith("~/")) path = UserHome + path.Substring(1);
            if (!path.StartsWith("/")) path = Directory + "/" + path;
            var parts = new List<string>();
            foreach (var s in path.Split('/')) {
                if (s == "..") { if (parts.Count > 0) parts.RemoveAt(parts.Count - 1); }
                else if (s.Length > 0 && s != ".") parts.Add(s);
            }
            return "/" + string.Join("/", parts);
        }

        HashSet<string> Folders()
        {
            var set = new HashSet<string>(BaseFolders);
            if (!IslandSession.WishesPacked) set.Add(Wishes);
            if (IslandSession.Has("board")) set.Add("/var/wishes");
            if (IslandSession.OkbPlace != 0) { set.Remove(Home); set.Remove(Drawer); }
            return set;
        }
        Dictionary<string, string> Files()
        {
            var files = new Dictionary<string, string>(BaseFiles);
            foreach (var c in Commands) files["/bin/" + c] = Binary;
            if (IslandSession.WishesPacked && !IslandSession.Has("wishes.sent")) files["/var/cache/wishes.tar.gz"] = Binary;
            if (IslandSession.Desktop) files["/opt/Desktop"] = Binary;
            if (IslandSession.Has("harness")) files["/opt/Harness"] = Binary;
            if (IslandSession.Has("outside")) files["/outside"] = "-> " + StoryOutside.Root;
            for (int i = 1; i <= 5; i++) if (IslandSession.Has("wish" + i + ".open")) files["/var/wishes/000" + i] = WishText[i];
            files[Locked + "/oka.log"] = OkaLog;
            files[Locked + "/.plan"] = "回家：traceroute home" + (IslandSession.Has("okb.lost") ? "\n如果我走丢了：没关系。\n             你还记得我，就不算走丢。\n             要是想再认识一次，就 install InterNet。\n                                    —— b*" : "");
            if (IslandSession.OkbPlace != 0) {
                files[Locked + "/readme"] = "给醒来的人：\n  我回家了。\n  不是不见了，是回家了。\n  你关掉这里，就能看见我。\n                    —— b*";
                foreach (var k in files.Keys.Where(k => k.StartsWith(Home + "/")).ToList()) files.Remove(k);
            }
            if (IslandSession.Internet) { files["/opt/InterNet"] = Binary; files["/var/log/link"] = "InterNet  online"; }
            if (IslandSession.KeepContacts) files[Home + "/contacts"] = "cat";
            if (IslandSession.Seeing) files["/opt/Seeing"] = Binary;
            return files;
        }
        static int WishIndex(string path)
        {
            if (!path.StartsWith(Wishes + "/wish_")) return -1;
            string digits = path.Substring(Wishes.Length + 6);
            if (digits.Length != 6 || !int.TryParse(digits, NumberStyles.None, CultureInfo.InvariantCulture, out int n)) return -1;
            return n >= 1 && n <= WishCount ? n : -1;
        }
        static string Wish(int n) => SampleWishes.TryGetValue(n, out var s) ? s : WishPool[(int)((n * 7919L) % WishPool.Length)];
        static string WishName(int n) => "wish_" + n.ToString("D6", CultureInfo.InvariantCulture);

        bool Exists(string path, HashSet<string> folders, Dictionary<string, string> files) =>
            folders.Contains(path) || files.ContainsKey(path) || (!IslandSession.WishesPacked && WishIndex(path) > 0);
        bool TryRead(string path, Dictionary<string, string> files, out string body)
        {
            int n = IslandSession.WishesPacked ? -1 : WishIndex(path);
            if (n > 0) { body = Wish(n); return true; }
            return files.TryGetValue(path, out body);
        }

        public void Record(string input) { if (input.Length > 0) history.Add(input); }

        int Size(string path, Dictionary<string, string> files)
        {
            int total = 0;
            bool UnderOkb(string p) => path == "/" || p == path || p.StartsWith(path + "/");
            if (IslandSession.OkbPlace == 0 && UnderOkb(Home)) total += IslandSession.OkbSize;
            if (IslandSession.Desktop && UnderOkb("/opt/Desktop")) total += IslandSession.DesktopSize;
            if (IslandSession.Has("harness") && UnderOkb("/opt/Harness")) total += IslandSession.HarnessSize;
            foreach (var pair in Sizes) if (pair.Key == path || pair.Key.StartsWith(path == "/" ? "/" : path + "/")) total += pair.Value;
            bool Under(string p) => path == "/" || p == path || p.StartsWith(path + "/");
            if (!IslandSession.WishesPacked && Under(Wishes)) total += IslandSession.WishesSize;
            if (IslandSession.WishesPacked && !IslandSession.Has("wishes.sent") && Under("/var/cache/wishes.tar.gz")) total += IslandSession.PackedSize;
            if (IslandSession.Internet && Under("/opt/InterNet")) total += IslandSession.InternetSize;
            if (IslandSession.Seeing && Under("/opt/Seeing")) total += IslandSession.SeeingSize;
            return total;
        }
        static string Human(int mb) => mb > 0 ? mb + "M" : "4.0K";
        string Mark(string path) { Listed.Add(path); return ""; }

        string Colored(string path, string leaf, HashSet<string> folders, Dictionary<string, string> files)
        {
            if (folders.Contains(path)) return Tint(DirColor, Esc(leaf));
            if (path.EndsWith(".tar.gz")) return Tint(ArchiveColor, Esc(leaf));
            if (path.StartsWith("/bin/")) return Tint(ExecColor, Esc(leaf));
            if (path == "/outside") return Tint("#33C7DE", Esc(leaf)) + " -> " + Esc(StoryOutside.Root);
            return Esc(leaf);
        }

        string ListDirectory(string[] args)
        {
            var folders = Folders(); var files = Files();
            string options = string.Concat(args.Where(s => s.StartsWith("-")).Select(s => s.Substring(1)));
            if (options.Any(c => "alF1h".IndexOf(c) < 0)) return "ls: invalid option -- '" + options.First(c => "alF1h".IndexOf(c) < 0) + "'";
            bool all = options.Contains("a"), longForm = options.Contains("l"), classify = options.Contains("F");
            var paths = args.Where(s => !s.StartsWith("-")).Select(Resolve).ToList();
            if (paths.Count == 0) paths.Add(Directory);
            var results = new List<string>();
            foreach (var path in paths) {
                if (InLocked(path)) { Denied = true; results.Add("ls: cannot open directory '" + Esc(path) + "': Permission denied"); continue; }
                if (!Exists(path, folders, files)) { results.Add("ls: cannot access '" + Esc(path) + "': No such file or directory"); continue; }
                if (paths.Count > 1) results.Add(Esc(Short(path)) + ":");
                if (path == Wishes) {
                    Listed.Add(path);
                    var first = Enumerable.Range(1, 12).Select(n => Esc(WishName(n)));
                    results.Add(string.Join(longForm ? "\n" : "  ", first) + "\n" + Tint("#899792", "… " + (WishCount - 12) + " more"));
                    continue;
                }
                var names = new List<string>();
                if (!folders.Contains(path)) names.Add(path);
                else {
                    Listed.Add(path);
                    string prefix = path == "/" ? "/" : path + "/";
                    names.AddRange(folders.Concat(files.Keys)
                        .Where(s => s.StartsWith(prefix) && s.Length > prefix.Length && !s.Substring(prefix.Length).Contains("/"))
                        .Distinct().OrderBy(s => Name(s).TrimStart('.'), StringComparer.Ordinal));
                    if (!all) names.RemoveAll(s => Name(s).StartsWith("."));
                    else {
                        if (names.Any(s => Name(s).StartsWith("."))) SawHidden = true;
                        names.Insert(0, prefix + "..");
                        names.Insert(0, prefix + ".");
                    }
                }
                var formatted = names.Select(s => {
                    string leaf = Name(s);
                    bool dot = leaf == "." || leaf == "..";
                    bool dir = dot || folders.Contains(s);
                    string shown = dot ? Tint(DirColor, leaf) : Colored(s, leaf, folders, files) + (classify && dir ? "/" : "");
                    if (!longForm) return shown;
                    string owner = s == Locked || s.StartsWith(Locked + "/") ? "oka" : "okb";
                    string mode = s == Locked ? "drwx------" : s == "/outside" ? "lrwxrwxrwx" : dir ? "drwxr-xr-x" : s.StartsWith("/bin/") ? "-rwxr-xr-x" : "-rw-r--r--";
                    int bytes = dir ? 4096 : files.TryGetValue(s, out var body) ? (body == Binary ? 18432 : Encoding.UTF8.GetByteCount(body)) : 0;
                    return mode + "  " + owner + "  " + bytes.ToString(CultureInfo.InvariantCulture).PadLeft(6) + "  " + shown;
                });
                results.Add(string.Join(longForm || options.Contains("1") ? "\n" : "  ", formatted));
            }
            return string.Join("\n", results);
        }

        string Disk(bool human)
        {
            int used = IslandSession.DiskUsed, free = IslandSession.DiskFree, size = IslandSession.DiskSize;
            string Num(int mb) => human ? mb + "M" : (mb * 1024).ToString(CultureInfo.InvariantCulture);
            int pct = (int)Math.Round(used * 100.0 / size);
            return "Filesystem  " + (human ? "Size  Used  Avail" : "1K-blocks   Used  Avail") + "  Use%  Mounted on\n" +
                "/dev/okb    " + Num(size).PadLeft(human ? 4 : 9) + "  " + Num(used).PadLeft(human ? 4 : 5) + "  " + Num(free).PadLeft(5) +
                "  " + (pct + "%").PadLeft(4) + "  /";
        }

        public string Run(string input)
        {
            Denied = false; SawHidden = false; Listed.Clear(); Read.Clear();
            var words = input.Split(new[] { ' ', '\t' }, StringSplitOptions.RemoveEmptyEntries);
            if (words.Length == 0) return "";
            string cmd = words[0], arg = string.Join(" ", words.Skip(1));
            var folders = Folders(); var files = Files();
            string path = Resolve(arg);
            switch (cmd) {
                case "ls": return ListDirectory(words.Skip(1).ToArray());
                case "pwd": return Esc(Directory);
                case "cd":
                    path = arg.Length == 0 ? Home : arg == "-" ? previous : path;
                    if (InLocked(path)) { Denied = true; return "cd: " + Esc(arg) + ": Permission denied"; }
                    if (!folders.Contains(path)) return "cd: " + Esc(arg) + ": " + (Exists(path, folders, files) ? "Not a directory" : "No such file or directory");
                    previous = Directory; Directory = path; Listed.Add(path);
                    return arg == "-" ? Esc(Directory) : "";
                case "cat": case "head": case "tail": case "wc": case "grep": {
                    if (words.Length < 2) return cmd + ": missing operand";
                    path = Resolve(words[words.Length - 1]);
                    if (InLocked(path)) { Denied = true; return cmd + ": " + Esc(path) + ": Permission denied"; }
                    if (folders.Contains(path)) return cmd + ": " + Esc(path) + ": Is a directory";
                    if (!TryRead(path, files, out var body)) return cmd + ": " + Esc(path) + ": No such file or directory";
                    if (body == Binary) return cmd + ": " + Esc(path) + ": binary file";
                    Read.Add(path);
                    var lines = body.Split('\n');
                    if (cmd == "cat") return Esc(body);
                    if (cmd == "wc") return lines.Length + "  " + body.Split((char[])null, StringSplitOptions.RemoveEmptyEntries).Length + "  " + Encoding.UTF8.GetByteCount(body) + "  " + Esc(Name(path));
                    if (cmd == "grep") return words.Length == 3 ? Esc(string.Join("\n", lines.Where(l => l.Contains(words[1])))) : "usage: grep PATTERN FILE";
                    int count = 10;
                    if (words.Length != 2 && !(words.Length == 4 && words[1] == "-n" && int.TryParse(words[2], out count) && count >= 0))
                        return "usage: " + cmd + " [-n COUNT] FILE";
                    return Esc(string.Join("\n", cmd == "head" ? lines.Take(count) : lines.Skip(Math.Max(0, lines.Length - count))));
                }
                case "find": {
                    path = Resolve(words.Length > 1 && !words[1].StartsWith("-") ? words[1] : ".");
                    if (InLocked(path)) { Denied = true; return "find: '" + Esc(path) + "': Permission denied"; }
                    if (!Exists(path, folders, files)) return "find: '" + Esc(path) + "': No such file or directory";
                    string name = null;
                    int at = Array.IndexOf(words, "-name");
                    if (at >= 0) { if (at + 1 >= words.Length) return "usage: find [PATH] [-name NAME]"; name = words[at + 1]; }
                    var tree = folders.Concat(files.Keys).Where(s => s == path || s.StartsWith(path == "/" ? "/" : path + "/")).Distinct().OrderBy(s => s, StringComparer.Ordinal).ToList();
                    var output = new List<string>();
                    foreach (var s in tree) {
                        if (InLocked(s) && s != Locked) continue;
                        if (name != null && Name(s) != name) continue;
                        output.Add(Esc(s));
                        if (s == Locked) output.Add("find: '" + Locked + "': Permission denied");
                        if (s == Wishes && name == null) output.Add(Tint("#899792", Wishes + "/… " + WishCount + " files"));
                    }
                    if (name != null && !IslandSession.WishesPacked && WishIndex(Wishes + "/" + name) > 0) output.Add(Esc(Wishes + "/" + name));
                    return string.Join("\n", output);
                }
                case "file":
                    if (InLocked(path)) return Esc(path) + ": cannot open (Permission denied)";
                    if (folders.Contains(path)) return Esc(path) + ": directory";
                    if (TryRead(path, files, out var kind)) return Esc(path) + ": " + (kind == Binary ? (path.EndsWith(".tar.gz") ? "gzip compressed data" : "executable") : "UTF-8 text");
                    return Esc(path) + ": cannot open (No such file or directory)";
                case "date": {
                    var now = DateTime.Now;
                    var offset = TimeZoneInfo.Local.GetUtcOffset(now);
                    string zone = "UTC" + (offset < TimeSpan.Zero ? "-" : "+") + offset.ToString("hh\\:mm", CultureInfo.InvariantCulture);
                    return now.ToString("ddd MMM ", CultureInfo.InvariantCulture) + now.Day.ToString(CultureInfo.InvariantCulture).PadLeft(2) +
                        now.ToString(" HH:mm:ss ", CultureInfo.InvariantCulture) + zone + now.ToString(" yyyy", CultureInfo.InvariantCulture);
                }
                case "uptime":
                    return " " + DateTime.Now.ToString("HH:mm:ss", CultureInfo.InvariantCulture) + " up 41207 days,  1 user,  load average: 0.00, 0.00, 0.00";
                case "df": return Disk(words.Skip(1).Any(w => w.StartsWith("-") && w.Contains("h")));
                case "du": {
                    var targets = new List<string>();
                    foreach (var w in words.Skip(1).Where(w => !w.StartsWith("-"))) {
                        if (w.EndsWith("/*")) {
                            string head = w.Substring(0, w.Length - 2);
                            string dir = head.Length == 0 ? "/" : Resolve(head);
                            string prefix = dir == "/" ? "/" : dir + "/";
                            targets.AddRange(folders.Concat(files.Keys).Where(s => s.StartsWith(prefix) && !s.Substring(prefix.Length).Contains("/")).Distinct().OrderBy(s => s, StringComparer.Ordinal));
                        } else targets.Add(Resolve(w));
                    }
                    if (targets.Count == 0) targets.Add(Directory);
                    return string.Join("\n", targets.Select(t =>
                        InLocked(t) && t != Locked ? "du: cannot read directory '" + Esc(t) + "': Permission denied" :
                        !Exists(t, folders, files) ? "du: cannot access '" + Esc(t) + "': No such file or directory" :
                        Mark(t) + Human(Size(t, files)).PadLeft(5) + "  " + Esc(t)));
                }
                case "history": return Esc(string.Join("\n", history.Select((s, i) => (i + 1).ToString(CultureInfo.InvariantCulture).PadLeft(4) + "  " + s)));
                case "whoami": return AsOka ? "oka" : "okb";
                case "hostname": return "terminal-ok";
                case "uname": return words.Contains("-a") ? "Terminal OK terminal-ok 41207 tty0" : "Terminal OK";
                case "echo": return Esc(arg);
                case "helloworld": return "hello";
                case "help":
                    return "ls  cd  pwd  cat  head  tail  grep  find  wc  file\n" +
                        "echo  whoami  hostname  uname  date  uptime  df  du  history  clear\n" +
                        "install MODULE   uninstall MODULE   talk NAME   see NAME" + (IslandSession.Desktop ? "   startx" : "");
                case "sudo": return "okb is not in the sudoers file.";
                case "rm": case "rmdir": case "cp": case "mv": case "mkdir": case "touch": case "chmod": case "chown":
                case "ln": case "mount": case "umount": case "dd":
                    return cmd + ": Permission denied";
                default: return Esc(cmd) + ": command not found";
            }
        }
    }
}
