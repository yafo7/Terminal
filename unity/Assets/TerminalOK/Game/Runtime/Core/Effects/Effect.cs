using System;
using System.Collections.Generic;

namespace TerminalOK.Game.Core
{
    [Serializable]
    public abstract class Effect
    {
        public abstract void Apply(GameContext ctx);
    }

    [Serializable]
    public sealed class GiveTag : Effect
    {
        public TagDef tag;
        public override void Apply(GameContext ctx)
        {
            if (tag == null || ctx == null) return;
            if (ctx.Persistent.Note.AddTag(tag.id))
                ctx.NotifyTagAdded(tag);
            if (tag.isContact && tag.contactOf != null)
            {
                if (ctx.Persistent.Note.AddContact(tag.contactOf.id))
                    ctx.NotifyContactAdded(tag.contactOf);
            }
        }
    }

    [Serializable]
    public sealed class GiveItem : Effect
    {
        public ItemDef item;
        public override void Apply(GameContext ctx)
        {
            if (item == null || ctx == null) return;
            if (ctx.Loop.Inventory.Add(item.id))
                ctx.NotifyItemAdded(item);
        }
    }

    [Serializable]
    public sealed class GiveContact : Effect
    {
        public CharacterDef who;
        public override void Apply(GameContext ctx)
        {
            if (who == null || ctx == null) return;
            bool added = ctx.Persistent.Note.AddContact(who.id);
            var contactTag = ctx.Database != null ? ctx.Database.FindContactTag(who.id) : null;
            if (contactTag != null && ctx.Persistent.Note.AddTag(contactTag.id))
                ctx.NotifyTagAdded(contactTag);
            if (added)
                ctx.NotifyContactAdded(who);
        }
    }

    [Serializable]
    public sealed class SetFlag : Effect
    {
        public string key;
        public bool value = true;
        public override void Apply(GameContext ctx)
        {
            if (string.IsNullOrEmpty(key) || ctx == null) return;
            ctx.Loop.Flags.Set(key, value);
            ctx.NotifyWorldChanged(key);
        }
    }

    [Serializable]
    public sealed class AdvanceTime : Effect
    {
        public int hours = 12;
        public override void Apply(GameContext ctx)
        {
            if (ctx == null || hours <= 0) return;
            ctx.AdvanceTime(hours);
        }
    }

    [Serializable]
    public sealed class StartDialogue : Effect
    {
        public DialogueDef dialogue;
        public override void Apply(GameContext ctx)
        {
            if (dialogue == null || ctx == null) return;
            ctx.Host?.StartDialogue(dialogue);
        }
    }

    [Serializable]
    public sealed class SendChatMessage : Effect
    {
        public CharacterDef who;
        public string messageId;
        public string text;
        public bool fromPlayer;
        public override void Apply(GameContext ctx)
        {
            if (who == null || ctx == null || string.IsNullOrEmpty(text)) return;
            ctx.Host?.PushChatMessage(who, messageId, text, fromPlayer);
        }
    }

    [Serializable]
    public sealed class UnlockNoteCapability : Effect
    {
        public NoteCap capability = NoteCap.Carry;
        public override void Apply(GameContext ctx)
        {
            if (ctx == null) return;
            if (ctx.Persistent.Note.UnlockCap(capability))
                ctx.NotifyNoteCapUnlocked(capability);
        }
    }

    [Serializable]
    public sealed class WriteWorldFile : Effect
    {
        public string path;
        public string content;
        public override void Apply(GameContext ctx)
        {
            if (ctx == null || string.IsNullOrEmpty(path)) return;
            ctx.Vfs.WriteFile(path, content ?? "", ctx);
        }
    }

    [Serializable]
    public sealed class SetCharacterFate : Effect
    {
        public CharacterDef who;
        public CharacterFate fate = CharacterFate.Saved;
        public override void Apply(GameContext ctx)
        {
            if (who == null || ctx == null) return;
            ctx.Loop.SetFate(who.id, fate);
            ctx.Loop.Flags.Set("fate_" + who.id + "_" + fate.ToString().ToLowerInvariant(), true);
            ctx.NotifyWorldChanged("fate_" + who.id);
        }
    }

    [Serializable]
    public sealed class PlayCollapseLocal : Effect
    {
        public string targetId;
        public float duration = 1.8f;
        public override void Apply(GameContext ctx)
        {
            if (ctx == null || string.IsNullOrEmpty(targetId)) return;
            ctx.Host?.PlayLocalCollapse(targetId, duration);
        }
    }

    [Serializable]
    public sealed class OpenApp : Effect
    {
        public string windowId;
        public override void Apply(GameContext ctx)
        {
            if (ctx == null || string.IsNullOrEmpty(windowId)) return;
            ctx.Host?.OpenApp(windowId);
        }
    }

    [Serializable]
    public sealed class FyySay : Effect
    {
        public string text;
        public bool showFace = false;
        public override void Apply(GameContext ctx)
        {
            if (ctx == null || string.IsNullOrEmpty(text)) return;
            ctx.Host?.FyySay(text, showFace);
        }
    }

    [Serializable]
    public sealed class DropMetaFile : Effect
    {
        public string relativeFileName;
        public string fileContent;
        public string promptReason;
        public override void Apply(GameContext ctx)
        {
            if (ctx == null || string.IsNullOrEmpty(relativeFileName)) return;
            ctx.Host?.RequestWriteOutsideFile(relativeFileName, fileContent ?? "", promptReason ?? "");
        }
    }

    [Serializable]
    public sealed class TriggerEnding : Effect
    {
        public override void Apply(GameContext ctx)
        {
            ctx?.Host?.TriggerEnding();
        }
    }

    public static class EffectRunner
    {
        public static void Run(List<Effect> effects, GameContext ctx)
        {
            if (effects == null || ctx == null) return;
            for (int i = 0; i < effects.Count; i++)
                effects[i]?.Apply(ctx);
            ctx.CheckEndingCondition();
        }
    }
}
