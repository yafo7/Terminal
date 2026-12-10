using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEngine;

namespace TerminalOK.Examples
{
    public static class IslandSession
    {
        public static bool Internet, KeepContacts, Seeing, HeardWish, Crossed, Thanked;
        public static float WalkDistance;

        // Story state. Saved to disk; see docs/design/script/08-gameplay.md.
        public static int OutsideAnswer = -1;
        public static bool DayCold, CatMet, WishesPacked, Desktop;
        public static string Goal = "", Body = "cat";
        public static int Cards;                       // owned cartridges, bit per Cartridge
        public static int OkbPlace;                    // 0 terminal-ok, 1 at the door, 2 home outside
        public static long LeftAt, LastSeen;           // ticks of the last save, and of the save found at launch
        public static readonly HashSet<string> Flags = new HashSet<string>();
        public static readonly Dictionary<string, int> Counters = new Dictionary<string, int>();
        public static readonly List<string> Log = new List<string>();
        public static readonly List<string> Contacts = new List<string>();
        public static bool Loaded;

        public static bool Day => WorkbenchSession.Hour >= 6 && WorkbenchSession.Hour < 18;
        public static bool PassageOpen => HeardWish && Day && WorkbenchSession.Has(Cartridge.Sun);

        // Disk of terminal-ok, in megabytes.
        public const int DiskSize = 32, SystemSize = 4, OkbSize = 12, WishesSize = 14, PackedSize = 2,
            InternetSize = 2, DesktopSize = 6, SeeingSize = 4, HarnessSize = 2, PackageSize = 15;
        public static int DiskUsed => SystemSize + (OkbPlace == 0 ? OkbSize : 0) +
            (Has("wishes.sent") ? 0 : WishesPacked ? PackedSize : WishesSize) +
            (Internet ? InternetSize : 0) + (Desktop ? DesktopSize : 0) + (Seeing ? SeeingSize : 0) + (Has("harness") ? HarnessSize : 0);
        public static int DiskFree => Mathf.Max(0, DiskSize - DiskUsed);

        public static bool Has(string flag) => Flags.Contains(flag);
        public static void Mark(string flag) => Flags.Add(flag);
        public static void Unmark(string flag) => Flags.Remove(flag);
        public static int Count(string key) => Counters.TryGetValue(key, out int v) ? v : 0;
        public static void SetCount(string key, int value) => Counters[key] = value;
        public static bool Owns(Cartridge c) => (Cards & (1 << (int)c)) != 0;
        public static void Give(params Cartridge[] cards) { foreach (var c in cards) Cards |= 1 << (int)c; }
        public static void AddContact(string name) { if (!Contacts.Contains(name)) Contacts.Add(name); }

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)]
        static void Reset()
        {
            Internet = KeepContacts = Seeing = HeardWish = Crossed = Thanked = false; WalkDistance = 0;
            OutsideAnswer = -1; DayCold = CatMet = WishesPacked = Desktop = false;
            Goal = ""; Body = "cat"; Cards = 0; OkbPlace = 0; LeftAt = LastSeen = 0; Loaded = false;
            Flags.Clear(); Counters.Clear(); Log.Clear(); Contacts.Clear();
        }

        public static void OpenEyes()
        {
            if (Seeing) return;
            Seeing = true;
            WorkbenchSession.Set(Cartridge.Rain, true);
            WorkbenchSession.SetHour(21);
        }

        public static Font DialogueFont()
        {
            return Font.CreateDynamicFontFromOSFont(new[] { "Consolas", "Microsoft YaHei", "SimHei", "Noto Sans CJK SC", "Arial Unicode MS" }, 26);
        }

        public static string BodyScene => Body == "cat" ? "Wish_Coast" : "Wish_Body";
        public const string DesktopScene = "Story_Desktop";

        // ---------- Saving ----------
        [Serializable]
        class Data
        {
            public bool internet, keepContacts, seeing, heardWish, crossed, thanked, dayCold, catMet, packed, desktop;
            public float walk, hour, catX;
            public int outside, cards, okbPlace;
            public long leftAt;
            public string goal, body;
            public int[] bench;
            public List<string> flags, counterKeys, log, contacts, chats;
            public List<int> counterValues;
        }
        // Validation runs against a private folder so it never touches a real save.
        public static string TestDir => Environment.GetEnvironmentVariable("TERMINALOK_TEST");
        static string SavePath => Path.Combine(string.IsNullOrEmpty(TestDir) ? Application.persistentDataPath : TestDir, "terminal-ok-save.json");
        public static bool HasSave => File.Exists(SavePath);

        public static void Save()
        {
            var d = new Data {
                internet = Internet, keepContacts = KeepContacts, seeing = Seeing, heardWish = HeardWish, crossed = Crossed,
                thanked = Thanked, dayCold = DayCold, catMet = CatMet, packed = WishesPacked, desktop = Desktop,
                walk = WalkDistance, hour = WorkbenchSession.Hour, catX = WorkbenchSession.CatX,
                outside = OutsideAnswer, cards = Cards, okbPlace = OkbPlace, leftAt = LeftAt = DateTime.Now.Ticks, goal = Goal, body = Body,
                bench = WorkbenchSession.Export(), flags = Flags.ToList(), counterKeys = Counters.Keys.ToList(),
                counterValues = Counters.Values.ToList(), log = Log.Skip(Math.Max(0, Log.Count - 120)).ToList(), contacts = Contacts.ToList(), chats = ChatLog.Export(),
            };
            try { File.WriteAllText(SavePath, JsonUtility.ToJson(d)); } catch (Exception e) { Debug.LogWarning(e.Message); }
        }
        public static bool Load()
        {
            Loaded = true;
            if (!HasSave) return false;
            Data d;
            try { d = JsonUtility.FromJson<Data>(File.ReadAllText(SavePath)); } catch { return false; }
            if (d == null) return false;
            Internet = d.internet; KeepContacts = d.keepContacts; Seeing = d.seeing; HeardWish = d.heardWish; Crossed = d.crossed;
            Thanked = d.thanked; DayCold = d.dayCold; CatMet = d.catMet; WishesPacked = d.packed; Desktop = d.desktop;
            WalkDistance = d.walk; OutsideAnswer = d.outside; Cards = d.cards; OkbPlace = d.okbPlace; LeftAt = LastSeen = d.leftAt;
            Goal = d.goal ?? ""; Body = string.IsNullOrEmpty(d.body) ? "cat" : d.body;
            WorkbenchSession.Import(d.bench, d.hour, d.catX);
            Flags.Clear(); if (d.flags != null) foreach (var f in d.flags) Flags.Add(f);
            Counters.Clear(); if (d.counterKeys != null) for (int i = 0; i < d.counterKeys.Count && i < d.counterValues.Count; i++) Counters[d.counterKeys[i]] = d.counterValues[i];
            Log.Clear(); if (d.log != null) Log.AddRange(d.log);
            Contacts.Clear(); if (d.contacts != null) Contacts.AddRange(d.contacts);
            ChatLog.Import(d.chats);
            return true;
        }
        public static void Wipe()
        {
            try { if (HasSave) File.Delete(SavePath); } catch (Exception e) { Debug.LogWarning(e.Message); }
            Reset();
            WorkbenchSession.Clear();
            ChatLog.Clear();
            Loaded = true;
        }
        // For validation: forget the run in memory as if the process had restarted.
        public static void ForgetMemory() { Reset(); WorkbenchSession.Clear(); ChatLog.Clear(); }
    }
}
