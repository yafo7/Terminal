using System;
using System.Collections.Generic;
using UnityEngine;

namespace TerminalOK.Examples
{
    // Conversations in InterNet. Saved with the story; shown by Messenger.
    public static class ChatLog
    {
        public sealed class Message
        {
            public string contact, text, image;
            public bool mine, system;
        }
        static readonly Dictionary<string, List<Message>> threads = new Dictionary<string, List<Message>>();
        public static event Action<Message> Arrived;
        public static string TypingContact { get; private set; } = "";
        static float typingUntil;
        public static bool IsTyping(string contact) => TypingContact == contact && Time.unscaledTime < typingUntil;

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)]
        static void Reset() { threads.Clear(); Arrived = null; TypingContact = ""; typingUntil = 0; }
        public static void Clear() { threads.Clear(); TypingContact = ""; }

        public static List<Message> Thread(string contact)
        {
            if (!threads.TryGetValue(contact, out var list)) threads[contact] = list = new List<Message>();
            return list;
        }
        public static Message Last(string contact) { var t = Thread(contact); return t.Count > 0 ? t[t.Count - 1] : null; }
        public static int Unread(string contact) => IslandSession.Count("unread." + contact);
        public static void Read(string contact) => IslandSession.SetCount("unread." + contact, 0);

        public static void Typing(string contact, float seconds) { TypingContact = seconds > 0 ? contact : ""; typingUntil = Time.unscaledTime + seconds; }

        public static Message Add(string contact, bool mine, string text, string image = null, bool system = false)
        {
            var m = new Message { contact = contact, mine = mine, text = text ?? "", image = image, system = system };
            Thread(contact).Add(m);
            IslandSession.AddContact(contact);
            if (!mine) IslandSession.SetCount("unread." + contact, Unread(contact) + 1);
            Arrived?.Invoke(m);
            return m;
        }

        // Saving: one line per message.
        public static List<string> Export()
        {
            var list = new List<string>();
            foreach (var pair in threads)
                foreach (var m in pair.Value)
                    list.Add(string.Join("\u001f", m.contact, m.mine ? "1" : "0", m.system ? "1" : "0", m.text, m.image ?? ""));
            return list;
        }
        public static void Import(List<string> lines)
        {
            threads.Clear();
            if (lines == null) return;
            foreach (var line in lines) {
                var p = line.Split('\u001f');
                if (p.Length < 5) continue;
                Thread(p[0]).Add(new Message { contact = p[0], mine = p[1] == "1", system = p[2] == "1", text = p[3], image = p[4].Length > 0 ? p[4] : null });
            }
        }
    }
}
