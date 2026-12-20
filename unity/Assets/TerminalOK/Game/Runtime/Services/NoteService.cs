using System;
using System.Collections.Generic;
using TerminalOK.Game.Core;
using UnityEngine;

namespace TerminalOK.Game.Runtime
{
    public sealed class NoteService : MonoBehaviour
    {
        GameContext ctx;
        public event Action BoardChanged;
        public event Action<TagDef> TagPinned;
        public event Action<NoteCap> CapabilityUnlocked;

        public void Initialize(GameContext context)
        {
            ctx = context;
            ctx.TagAdded += HandleTagAdded;
            ctx.NoteCapUnlocked += HandleCapUnlocked;
            ctx.NoteChanged += HandleNoteChanged;
        }

        void OnDestroy()
        {
            if (ctx != null)
            {
                ctx.TagAdded -= HandleTagAdded;
                ctx.NoteCapUnlocked -= HandleCapUnlocked;
                ctx.NoteChanged -= HandleNoteChanged;
            }
        }

        void HandleTagAdded(TagDef tag)
        {
            EnsureLayoutPosition(tag.id);
            TagPinned?.Invoke(tag);
            BoardChanged?.Invoke();
        }

        void HandleCapUnlocked(NoteCap cap)
        {
            CapabilityUnlocked?.Invoke(cap);
            BoardChanged?.Invoke();
        }

        void HandleNoteChanged()
        {
            BoardChanged?.Invoke();
        }

        public Vector2 EnsureLayoutPosition(string tagId)
        {
            if (ctx.Persistent.Note.Layout.TryGetValue(tagId, out var existing))
                return existing;
            int idx = Mathf.Max(0, ctx.Persistent.Note.Tags.IndexOf(tagId));
            int col = idx % 3;
            int row = idx / 3;
            var pos = new Vector2(-200f + col * 200f + ((idx * 17) % 19 - 9), 120f - row * 115f + ((idx * 13) % 15 - 7));
            ctx.Persistent.Note.SetPosition(tagId, pos);
            return pos;
        }

        public List<TagLink> GetAutoLinks() => ctx.DeductionRule != null ? ctx.DeductionRule.GetAutoLinks(ctx) : new List<TagLink>();
        public List<TagLink> GetUserLinks() => ctx.Persistent.Note.Links;

        public Color GetColorForTag(TagDef tag)
        {
            if (ctx == null || ctx.Database == null || ctx.Database.loopConfig == null || tag == null)
                return new Color(0.98f, 0.93f, 0.72f, 1f);
            var cfg = ctx.Database.loopConfig;
            return tag.sourceEra switch
            {
                EraKind.SevenYearsAgo => cfg.sevenYearsAgoNoteColor,
                EraKind.Special => cfg.specialNoteColor,
                _ => cfg.nowNoteColor
            };
        }

        public bool TryRescue(CharacterDef who, ItemDef item)
        {
            if (ctx == null || who == null || item == null) return false;
            var res = ctx.Bus.Run(new RescueCharacterCommand(who.id, item.id));
            return res.Success;
        }
    }
}
