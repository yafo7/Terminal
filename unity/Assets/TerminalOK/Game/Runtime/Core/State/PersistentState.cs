using System;
using System.Collections.Generic;
using UnityEngine;

namespace TerminalOK.Game.Core
{
    [Serializable]
    public struct TagLink : IEquatable<TagLink>
    {
        public string a;
        public string b;

        public TagLink(string from, string to)
        {
            a = from ?? "";
            b = to ?? "";
        }

        public bool Equals(TagLink other) =>
            (string.Equals(a, other.a, StringComparison.OrdinalIgnoreCase) && string.Equals(b, other.b, StringComparison.OrdinalIgnoreCase)) ||
            (string.Equals(a, other.b, StringComparison.OrdinalIgnoreCase) && string.Equals(b, other.a, StringComparison.OrdinalIgnoreCase));

        public override bool Equals(object obj) => obj is TagLink other && Equals(other);
        public override int GetHashCode()
        {
            int ha = (a ?? "").ToLowerInvariant().GetHashCode();
            int hb = (b ?? "").ToLowerInvariant().GetHashCode();
            return ha ^ hb;
        }
    }

    public sealed class NoteState
    {
        public readonly List<string> Tags = new List<string>();
        public readonly List<string> Contacts = new List<string>();
        public readonly List<string> CarriedItems = new List<string>();
        public readonly HashSet<NoteCap> Caps = new HashSet<NoteCap> { NoteCap.Record };
        public readonly Dictionary<string, Vector2> Layout = new Dictionary<string, Vector2>(StringComparer.OrdinalIgnoreCase);
        public readonly List<TagLink> Links = new List<TagLink>();

        public bool HasTag(string tagId) => !string.IsNullOrEmpty(tagId) && Tags.Contains(tagId);
        public bool AddTag(string tagId)
        {
            if (string.IsNullOrEmpty(tagId) || Tags.Contains(tagId)) return false;
            Tags.Add(tagId);
            return true;
        }

        public bool KnowsContact(string charId)
        {
            if (string.IsNullOrEmpty(charId)) return false;
            for (int i = 0; i < Contacts.Count; i++)
                if (string.Equals(Contacts[i], charId, StringComparison.OrdinalIgnoreCase)) return true;
            return false;
        }

        public bool AddContact(string charId)
        {
            if (string.IsNullOrEmpty(charId) || KnowsContact(charId)) return false;
            Contacts.Add(charId);
            return true;
        }

        public bool IsCarried(string itemId)
        {
            if (string.IsNullOrEmpty(itemId)) return false;
            for (int i = 0; i < CarriedItems.Count; i++)
                if (string.Equals(CarriedItems[i], itemId, StringComparison.OrdinalIgnoreCase)) return true;
            return false;
        }

        public bool Carry(string itemId, int maxSlots)
        {
            if (string.IsNullOrEmpty(itemId) || !HasCap(NoteCap.Carry)) return false;
            if (IsCarried(itemId)) return true;
            if (maxSlots <= 0) return false;
            while (CarriedItems.Count >= maxSlots)
                CarriedItems.RemoveAt(0);
            CarriedItems.Add(itemId);
            return true;
        }

        public bool Uncarry(string itemId)
        {
            for (int i = 0; i < CarriedItems.Count; i++)
            {
                if (string.Equals(CarriedItems[i], itemId, StringComparison.OrdinalIgnoreCase))
                {
                    CarriedItems.RemoveAt(i);
                    return true;
                }
            }
            return false;
        }

        public bool HasCap(NoteCap cap) => Caps.Contains(cap);
        public bool UnlockCap(NoteCap cap) => Caps.Add(cap);

        public bool AddLink(string a, string b)
        {
            if (string.IsNullOrEmpty(a) || string.IsNullOrEmpty(b) || string.Equals(a, b, StringComparison.OrdinalIgnoreCase))
                return false;
            var link = new TagLink(a, b);
            for (int i = 0; i < Links.Count; i++)
                if (Links[i].Equals(link)) return false;
            Links.Add(link);
            return true;
        }

        public void SetPosition(string tagId, Vector2 pos)
        {
            if (!string.IsNullOrEmpty(tagId)) Layout[tagId] = pos;
        }

        public void ClearAll()
        {
            Tags.Clear();
            Contacts.Clear();
            CarriedItems.Clear();
            Caps.Clear();
            Caps.Add(NoteCap.Record);
            Layout.Clear();
            Links.Clear();
        }
    }

    public sealed class MetaFlags
    {
        public bool OpeningSeen;
        public bool SkipOpening = true;
        public readonly HashSet<string> ConsumedInboxFiles = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        public readonly HashSet<string> WrittenOutsideFiles = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
    }

    [Serializable]
    public sealed class SettingsData
    {
        public bool privacyMode;
        public float masterVolume = 0.8f;
        public bool fullscreen;
    }

    public sealed class PersistentState
    {
        public readonly NoteState Note = new NoteState();
        public readonly MetaFlags Meta = new MetaFlags();
    }
}
