using System;
using System.Collections.Generic;

namespace TerminalOK.Game.Core
{
    public sealed class GameContext
    {
        public GameDatabase Database { get; }
        public LoopState Loop { get; private set; }
        public PersistentState Persistent { get; private set; }
        public SettingsData Settings { get; set; }
        public VirtualFileSystem Vfs { get; }
        public CallResolver CallResolver { get; }
        public CommandBus Bus { get; }
        public IDayAdvancePolicy DayAdvancePolicy { get; set; }
        public IRescueRule RescueRule { get; set; }
        public IDeductionRule DeductionRule { get; set; }
        public IGameHost Host { get; set; }

        public ViewDef ActiveView { get; set; }
        public bool EndingTriggered { get; set; }

        public event Action<TagDef> TagAdded;
        public event Action<CharacterDef> ContactAdded;
        public event Action<ItemDef> ItemAdded;
        public event Action<string> WorldChanged;
        public event Action<NoteCap> NoteCapUnlocked;
        public event Action<ModuleDef, bool> ModuleChanged;
        public event Action<int, int> TimeChanged;
        public event Action<string> CarryChanged;
        public event Action LoopReset;
        public event Action NoteChanged;

        public GameContext(GameDatabase database, LoopState loop = null, PersistentState persistent = null, SettingsData settings = null)
        {
            Database = database;
            Loop = loop ?? new LoopState();
            Persistent = persistent ?? new PersistentState();
            Settings = settings ?? new SettingsData();
            Vfs = new VirtualFileSystem(this);
            CallResolver = new CallResolver(database);
            Bus = new CommandBus(this);
            DayAdvancePolicy = new StoryBeatPolicy();
            RescueRule = new DefaultRescueRule();
            DeductionRule = new OuterWildsLogRule();

            if (database != null && database.loopConfig != null && loop == null)
            {
                Loop.Day = database.loopConfig.startDay;
                Loop.Hour = database.loopConfig.startHour;
            }
        }

        public string EffectiveUserName
        {
            get
            {
                if (Settings != null && Settings.privacyMode) return "you";
                if (Database != null && Database.loopConfig != null && !Database.loopConfig.useRealUsernameInPrompt) return "you";
                string raw = Host != null ? Host.PlayerUserName : null;
                return string.IsNullOrWhiteSpace(raw) ? "you" : raw;
            }
        }

        public string HomeDir => "/home/" + EffectiveUserName;

        public int DiskCapacityKB => Database != null && Database.loopConfig != null ? Database.loopConfig.diskCapacityKB : 32768;
        public int SystemBaseKB => Database != null && Database.loopConfig != null ? Database.loopConfig.systemBaseKB : 4096;

        public int DiskUsedKB
        {
            get
            {
                int total = SystemBaseKB;
                if (Database != null)
                {
                    for (int i = 0; i < Database.modules.Count; i++)
                    {
                        var m = Database.modules[i];
                        if (m != null && Loop.Modules.IsInstalled(m.id))
                            total += m.sizeKB;
                    }
                }
                return total;
            }
        }

        public int DiskFreeKB => Math.Max(0, DiskCapacityKB - DiskUsedKB);

        public int DaysPerLoop => Database != null && Database.loopConfig != null ? Math.Max(1, Database.loopConfig.daysPerLoop) : 7;

        public int CarrySlotCount => Database != null && Database.loopConfig != null ? Math.Max(1, Database.loopConfig.carrySlotCount) : 1;

        public bool OwnsItem(string itemId) =>
            !string.IsNullOrEmpty(itemId) && (Loop.Inventory.Has(itemId) || Persistent.Note.IsCarried(itemId));

        public List<ItemDef> GetAllOwnedItems()
        {
            var result = new List<ItemDef>();
            if (Database == null) return result;
            for (int i = 0; i < Database.items.Count; i++)
            {
                var item = Database.items[i];
                if (item != null && OwnsItem(item.id))
                    result.Add(item);
            }
            return result;
        }

        public void SeedNewLoopDefaults()
        {
            Loop.CurrentDir = HomeDir;
            if (Database == null) return;
            for (int i = 0; i < Database.startingItems.Count; i++)
            {
                var item = Database.startingItems[i];
                if (item != null) Loop.Inventory.Add(item.id);
            }
            for (int i = 0; i < Database.startingContacts.Count; i++)
            {
                var ch = Database.startingContacts[i];
                if (ch != null)
                {
                    Persistent.Note.AddContact(ch.id);
                    var tag = Database.FindContactTag(ch.id);
                    if (tag != null) Persistent.Note.AddTag(tag.id);
                }
            }
        }

        public void AdvanceTime(int hours)
        {
            if (hours <= 0 || EndingTriggered) return;
            int totalHours = Loop.Hour + hours;
            int addDays = totalHours / 24;
            Loop.Hour = totalHours % 24;
            Loop.Day += addDays;
            TimeChanged?.Invoke(Loop.Day, Loop.Hour);
            if (Loop.Day > DaysPerLoop)
            {
                Loop.Day = DaysPerLoop;
                Loop.Hour = 23;
                Host?.TriggerGlobalCollapse();
            }
        }

        public void ResetLoopForNewCycle()
        {
            int nextIndex = Loop.LoopIndex + 1;
            bool keepModules = Database != null && Database.loopConfig != null && !Database.loopConfig.resetModulesEachLoop;
            var prevModules = keepModules ? new List<string>(Loop.Modules.Installed) : null;

            Loop = new LoopState
            {
                LoopIndex = nextIndex,
                Day = Database != null && Database.loopConfig != null ? Database.loopConfig.startDay : 1,
                Hour = Database != null && Database.loopConfig != null ? Database.loopConfig.startHour : 8,
                CurrentDir = HomeDir
            };
            if (prevModules != null)
                foreach (var m in prevModules) Loop.Modules.Install(m);

            ActiveView = null;
            EndingTriggered = false;
            SeedNewLoopDefaults();
            LoopReset?.Invoke();
            TimeChanged?.Invoke(Loop.Day, Loop.Hour);
        }

        public void WipeAllForReinstall()
        {
            Persistent.Note.ClearAll();
            Persistent.Meta.OpeningSeen = false;
            Persistent.Meta.ConsumedInboxFiles.Clear();
            Persistent.Meta.WrittenOutsideFiles.Clear();
            Loop = new LoopState
            {
                LoopIndex = 1,
                Day = Database != null && Database.loopConfig != null ? Database.loopConfig.startDay : 1,
                Hour = Database != null && Database.loopConfig != null ? Database.loopConfig.startHour : 8,
                CurrentDir = HomeDir
            };
            ActiveView = null;
            EndingTriggered = false;
            SeedNewLoopDefaults();
            NoteChanged?.Invoke();
            LoopReset?.Invoke();
            TimeChanged?.Invoke(Loop.Day, Loop.Hour);
        }

        public void CheckEndingCondition()
        {
            if (EndingTriggered || Database == null || Database.loopConfig == null || Database.loopConfig.endingCondition == null)
                return;
            if (Database.loopConfig.endingCondition.Evaluate(this))
            {
                EndingTriggered = true;
                Host?.TriggerEnding();
            }
        }

        public void NotifyTagAdded(TagDef tag) { TagAdded?.Invoke(tag); NoteChanged?.Invoke(); }
        public void NotifyContactAdded(CharacterDef who) { ContactAdded?.Invoke(who); NoteChanged?.Invoke(); }
        public void NotifyItemAdded(ItemDef item) { ItemAdded?.Invoke(item); }
        public void NotifyWorldChanged(string key) { WorldChanged?.Invoke(key); }
        public void NotifyNoteCapUnlocked(NoteCap cap) { NoteCapUnlocked?.Invoke(cap); NoteChanged?.Invoke(); }
        public void NotifyModuleChanged(ModuleDef mod, bool installed) { ModuleChanged?.Invoke(mod, installed); }
        public void NotifyCarryChanged(string itemId) { CarryChanged?.Invoke(itemId); NoteChanged?.Invoke(); }
        public void NotifyNoteChanged() { NoteChanged?.Invoke(); }
    }
}
