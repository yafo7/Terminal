using System;
using System.Collections.Generic;
using UnityEngine;

namespace TerminalOK.Game.Core
{
    [Serializable]
    public abstract class Condition
    {
        public abstract bool Evaluate(GameContext ctx);
    }

    [Serializable]
    public sealed class HasTag : Condition
    {
        public TagDef tag;
        public override bool Evaluate(GameContext ctx) => tag != null && ctx != null && ctx.Persistent.Note.HasTag(tag.id);
    }

    [Serializable]
    public sealed class HasItem : Condition
    {
        public ItemDef item;
        public override bool Evaluate(GameContext ctx) =>
            item != null && ctx != null && (ctx.Loop.Inventory.Has(item.id) || ctx.Persistent.Note.IsCarried(item.id));
    }

    [Serializable]
    public sealed class KnowsContact : Condition
    {
        public CharacterDef who;
        public override bool Evaluate(GameContext ctx) => who != null && ctx != null && ctx.Persistent.Note.KnowsContact(who.id);
    }

    [Serializable]
    public sealed class WorldFlag : Condition
    {
        public string key;
        public bool value = true;
        public override bool Evaluate(GameContext ctx) => !string.IsNullOrEmpty(key) && ctx != null && ctx.Loop.Flags.Get(key) == value;
    }

    [Serializable]
    public sealed class DayAtLeast : Condition
    {
        public int day = 1;
        public override bool Evaluate(GameContext ctx) => ctx != null && ctx.Loop.Day >= day;
    }

    [Serializable]
    public sealed class ModuleInstalled : Condition
    {
        public ModuleDef module;
        public override bool Evaluate(GameContext ctx) => module != null && ctx != null && ctx.Loop.Modules.IsInstalled(module.id);
    }

    [Serializable]
    public sealed class NoteCapability : Condition
    {
        public NoteCap cap = NoteCap.Record;
        public override bool Evaluate(GameContext ctx) => ctx != null && ctx.Persistent.Note.HasCap(cap);
    }

    [Serializable]
    public sealed class CharacterHasFate : Condition
    {
        public CharacterDef who;
        public CharacterFate fate = CharacterFate.Saved;
        public override bool Evaluate(GameContext ctx) => who != null && ctx != null && ctx.Loop.GetFate(who.id) == fate;
    }

    [Serializable]
    public sealed class All : Condition
    {
        [SerializeReference] public List<Condition> items = new List<Condition>();
        public override bool Evaluate(GameContext ctx)
        {
            if (items == null) return true;
            for (int i = 0; i < items.Count; i++)
                if (items[i] != null && !items[i].Evaluate(ctx)) return false;
            return true;
        }
    }

    [Serializable]
    public sealed class Any : Condition
    {
        [SerializeReference] public List<Condition> items = new List<Condition>();
        public override bool Evaluate(GameContext ctx)
        {
            if (items == null || items.Count == 0) return false;
            for (int i = 0; i < items.Count; i++)
                if (items[i] != null && items[i].Evaluate(ctx)) return true;
            return false;
        }
    }

    [Serializable]
    public sealed class Not : Condition
    {
        [SerializeReference] public Condition inner;
        public override bool Evaluate(GameContext ctx) => inner == null || !inner.Evaluate(ctx);
    }

    public static class ConditionEvaluator
    {
        public static bool Evaluate(Condition condition, GameContext ctx) => condition == null || condition.Evaluate(ctx);
    }
}
