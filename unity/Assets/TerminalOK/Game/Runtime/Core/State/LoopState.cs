using System;
using System.Collections.Generic;

namespace TerminalOK.Game.Core
{
    public sealed class FlagSet
    {
        public readonly Dictionary<string, bool> Map = new Dictionary<string, bool>(StringComparer.OrdinalIgnoreCase);

        public bool Get(string key) => !string.IsNullOrEmpty(key) && Map.TryGetValue(key, out bool v) && v;
        public void Set(string key, bool value)
        {
            if (string.IsNullOrEmpty(key)) return;
            Map[key] = value;
        }
        public void Clear() => Map.Clear();
    }

    public sealed class Inventory
    {
        public readonly List<string> Items = new List<string>();

        public bool Has(string itemId) => !string.IsNullOrEmpty(itemId) && Items.Contains(itemId);
        public bool Add(string itemId)
        {
            if (string.IsNullOrEmpty(itemId) || Items.Contains(itemId)) return false;
            Items.Add(itemId);
            return true;
        }
        public bool Remove(string itemId) => !string.IsNullOrEmpty(itemId) && Items.Remove(itemId);
        public void Clear() => Items.Clear();
    }

    public sealed class ModuleSet
    {
        public readonly List<string> Installed = new List<string>();

        public bool IsInstalled(string moduleId)
        {
            if (string.IsNullOrEmpty(moduleId)) return false;
            for (int i = 0; i < Installed.Count; i++)
                if (string.Equals(Installed[i], moduleId, StringComparison.OrdinalIgnoreCase))
                    return true;
            return false;
        }

        public bool Install(string moduleId)
        {
            if (string.IsNullOrEmpty(moduleId) || IsInstalled(moduleId)) return false;
            Installed.Add(moduleId);
            return true;
        }

        public bool Uninstall(string moduleId)
        {
            for (int i = 0; i < Installed.Count; i++)
            {
                if (string.Equals(Installed[i], moduleId, StringComparison.OrdinalIgnoreCase))
                {
                    Installed.RemoveAt(i);
                    return true;
                }
            }
            return false;
        }

        public void Clear() => Installed.Clear();
    }

    public sealed class VfsOverlay
    {
        public readonly Dictionary<string, string> Edits = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);

        public bool TryGet(string normalizedPath, out string content) => Edits.TryGetValue(normalizedPath, out content);
        public void Set(string normalizedPath, string content) => Edits[normalizedPath] = content ?? "";
        public void Clear() => Edits.Clear();
    }

    public sealed class ChatRecord
    {
        public string Id;
        public bool FromPlayer;
        public string Text;
    }

    public sealed class ChatProgress
    {
        public readonly Dictionary<string, List<ChatRecord>> Threads = new Dictionary<string, List<ChatRecord>>(StringComparer.OrdinalIgnoreCase);
        public readonly HashSet<string> DeliveredIds = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        public readonly HashSet<string> UnreadContacts = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        public List<ChatRecord> GetThread(string charId)
        {
            if (!Threads.TryGetValue(charId, out var list))
            {
                list = new List<ChatRecord>();
                Threads[charId] = list;
            }
            return list;
        }

        public bool Append(string charId, string msgId, bool fromPlayer, string text)
        {
            if (!string.IsNullOrEmpty(msgId) && !DeliveredIds.Add(charId + "::" + msgId))
                return false;
            GetThread(charId).Add(new ChatRecord { Id = msgId ?? "", FromPlayer = fromPlayer, Text = text ?? "" });
            if (!fromPlayer) UnreadContacts.Add(charId);
            return true;
        }

        public void MarkRead(string charId) => UnreadContacts.Remove(charId);
        public void Clear() { Threads.Clear(); DeliveredIds.Clear(); UnreadContacts.Clear(); }
    }

    public sealed class LoopState
    {
        public int LoopIndex = 1;
        public int Day = 1;
        public int Hour = 8;
        public string CurrentDir = "/home/you";
        public readonly FlagSet Flags = new FlagSet();
        public readonly Inventory Inventory = new Inventory();
        public readonly ModuleSet Modules = new ModuleSet();
        public readonly VfsOverlay FileEdits = new VfsOverlay();
        public readonly ChatProgress Chats = new ChatProgress();
        public readonly Dictionary<string, CharacterFate> Fates = new Dictionary<string, CharacterFate>(StringComparer.OrdinalIgnoreCase);
        public readonly HashSet<string> ReadWorldFiles = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        public readonly HashSet<string> ValidatedWorldFiles = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        public CharacterFate GetFate(string charId) =>
            !string.IsNullOrEmpty(charId) && Fates.TryGetValue(charId, out var f) ? f : CharacterFate.Normal;

        public void SetFate(string charId, CharacterFate fate)
        {
            if (!string.IsNullOrEmpty(charId)) Fates[charId] = fate;
        }
    }
}
