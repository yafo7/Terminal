using System;
using System.Collections.Generic;
using UnityEngine;

namespace TerminalOK.Game.Core
{
    public static class SaveDataCodec
    {
        [Serializable]
        struct BoolPair { public string k; public bool v; }

        [Serializable]
        struct StringPair { public string k; public string v; }

        [Serializable]
        struct IntPair { public string k; public int v; }

        [Serializable]
        struct ChatDto { public string contact; public string id; public bool fromPlayer; public string text; }

        [Serializable]
        struct LayoutPair { public string id; public float x; public float y; }

        [Serializable]
        sealed class LoopDto
        {
            public int loopIndex = 1;
            public int day = 1;
            public int hour = 8;
            public string currentDir = "/home/you";
            public List<BoolPair> flags = new List<BoolPair>();
            public List<string> inventory = new List<string>();
            public List<string> modules = new List<string>();
            public List<StringPair> fileEdits = new List<StringPair>();
            public List<ChatDto> chats = new List<ChatDto>();
            public List<string> delivered = new List<string>();
            public List<string> unread = new List<string>();
            public List<IntPair> fates = new List<IntPair>();
            public List<string> readWorldFiles = new List<string>();
            public List<string> validatedWorldFiles = new List<string>();
        }

        [Serializable]
        sealed class PersistentDto
        {
            public List<string> tags = new List<string>();
            public List<string> contacts = new List<string>();
            public List<string> carried = new List<string>();
            public List<int> caps = new List<int>();
            public List<LayoutPair> layout = new List<LayoutPair>();
            public List<TagLink> links = new List<TagLink>();
            public bool openingSeen;
            public bool skipOpening = true;
            public List<string> consumedInbox = new List<string>();
            public List<string> writtenOutside = new List<string>();
        }

        public static string SerializeLoop(LoopState state)
        {
            var dto = new LoopDto
            {
                loopIndex = state.LoopIndex,
                day = state.Day,
                hour = state.Hour,
                currentDir = state.CurrentDir,
                inventory = new List<string>(state.Inventory.Items),
                modules = new List<string>(state.Modules.Installed),
                delivered = new List<string>(state.Chats.DeliveredIds),
                unread = new List<string>(state.Chats.UnreadContacts),
                readWorldFiles = new List<string>(state.ReadWorldFiles),
                validatedWorldFiles = new List<string>(state.ValidatedWorldFiles)
            };
            foreach (var kv in state.Flags.Map) dto.flags.Add(new BoolPair { k = kv.Key, v = kv.Value });
            foreach (var kv in state.FileEdits.Edits) dto.fileEdits.Add(new StringPair { k = kv.Key, v = kv.Value });
            foreach (var kv in state.Fates) dto.fates.Add(new IntPair { k = kv.Key, v = (int)kv.Value });
            foreach (var kv in state.Chats.Threads)
                foreach (var msg in kv.Value)
                    dto.chats.Add(new ChatDto { contact = kv.Key, id = msg.Id, fromPlayer = msg.FromPlayer, text = msg.Text });
            return JsonUtility.ToJson(dto, true);
        }

        public static LoopState DeserializeLoop(string json)
        {
            if (string.IsNullOrWhiteSpace(json)) return null;
            var dto = JsonUtility.FromJson<LoopDto>(json);
            if (dto == null) return null;
            var state = new LoopState
            {
                LoopIndex = Math.Max(1, dto.loopIndex),
                Day = Math.Max(1, dto.day),
                Hour = Mathf.Clamp(dto.hour, 0, 23),
                CurrentDir = string.IsNullOrEmpty(dto.currentDir) ? "/home/you" : dto.currentDir
            };
            if (dto.flags != null) foreach (var p in dto.flags) state.Flags.Set(p.k, p.v);
            if (dto.inventory != null) foreach (var id in dto.inventory) state.Inventory.Add(id);
            if (dto.modules != null) foreach (var id in dto.modules) state.Modules.Install(id);
            if (dto.fileEdits != null) foreach (var p in dto.fileEdits) state.FileEdits.Set(p.k, p.v);
            if (dto.fates != null) foreach (var p in dto.fates) state.SetFate(p.k, (CharacterFate)p.v);
            if (dto.chats != null)
            {
                foreach (var m in dto.chats)
                    state.Chats.GetThread(m.contact).Add(new ChatRecord { Id = m.id, FromPlayer = m.fromPlayer, Text = m.text });
            }
            if (dto.delivered != null) foreach (var d in dto.delivered) state.Chats.DeliveredIds.Add(d);
            if (dto.unread != null) foreach (var u in dto.unread) state.Chats.UnreadContacts.Add(u);
            if (dto.readWorldFiles != null) foreach (var r in dto.readWorldFiles) state.ReadWorldFiles.Add(r);
            if (dto.validatedWorldFiles != null) foreach (var v in dto.validatedWorldFiles) state.ValidatedWorldFiles.Add(v);
            return state;
        }

        public static string SerializePersistent(PersistentState state)
        {
            var dto = new PersistentDto
            {
                tags = new List<string>(state.Note.Tags),
                contacts = new List<string>(state.Note.Contacts),
                carried = new List<string>(state.Note.CarriedItems),
                links = new List<TagLink>(state.Note.Links),
                openingSeen = state.Meta.OpeningSeen,
                skipOpening = state.Meta.SkipOpening,
                consumedInbox = new List<string>(state.Meta.ConsumedInboxFiles),
                writtenOutside = new List<string>(state.Meta.WrittenOutsideFiles)
            };
            foreach (var cap in state.Note.Caps) dto.caps.Add((int)cap);
            foreach (var kv in state.Note.Layout) dto.layout.Add(new LayoutPair { id = kv.Key, x = kv.Value.x, y = kv.Value.y });
            return JsonUtility.ToJson(dto, true);
        }

        public static PersistentState DeserializePersistent(string json)
        {
            if (string.IsNullOrWhiteSpace(json)) return null;
            var dto = JsonUtility.FromJson<PersistentDto>(json);
            if (dto == null) return null;
            var state = new PersistentState();
            state.Note.Caps.Clear();
            if (dto.caps != null && dto.caps.Count > 0)
                foreach (var c in dto.caps) state.Note.Caps.Add((NoteCap)c);
            else
                state.Note.Caps.Add(NoteCap.Record);
            if (dto.tags != null) foreach (var t in dto.tags) state.Note.AddTag(t);
            if (dto.contacts != null) foreach (var c in dto.contacts) state.Note.AddContact(c);
            if (dto.carried != null) foreach (var i in dto.carried) state.Note.CarriedItems.Add(i);
            if (dto.layout != null) foreach (var l in dto.layout) state.Note.SetPosition(l.id, new Vector2(l.x, l.y));
            if (dto.links != null) foreach (var l in dto.links) state.Note.AddLink(l.a, l.b);
            state.Meta.OpeningSeen = dto.openingSeen;
            state.Meta.SkipOpening = dto.skipOpening;
            if (dto.consumedInbox != null) foreach (var f in dto.consumedInbox) state.Meta.ConsumedInboxFiles.Add(f);
            if (dto.writtenOutside != null) foreach (var f in dto.writtenOutside) state.Meta.WrittenOutsideFiles.Add(f);
            return state;
        }

        public static string SerializeSettings(SettingsData s) => JsonUtility.ToJson(s ?? new SettingsData(), true);
        public static SettingsData DeserializeSettings(string json) =>
            string.IsNullOrWhiteSpace(json) ? new SettingsData() : (JsonUtility.FromJson<SettingsData>(json) ?? new SettingsData());
    }
}
