using System;
using System.Collections.Generic;
using TerminalOK.Game.Core;
using UnityEngine;

namespace TerminalOK.Game.Runtime
{
    public sealed class InterNetService : MonoBehaviour
    {
        GameContext ctx;
        public event Action<CharacterDef> ThreadUpdated;
        public event Action ContactsRefreshed;

        public void Initialize(GameContext context)
        {
            ctx = context;
            ctx.ContactAdded += HandleContactAdded;
            ctx.WorldChanged += _ => EvaluatePendingMessages();
            ctx.ModuleChanged += (_, __) => EvaluatePendingMessages();
            ctx.LoopReset += HandleLoopReset;
        }

        void OnDestroy()
        {
            if (ctx != null)
            {
                ctx.ContactAdded -= HandleContactAdded;
                ctx.LoopReset -= HandleLoopReset;
            }
        }

        void HandleContactAdded(CharacterDef who)
        {
            EvaluateThread(who);
            ContactsRefreshed?.Invoke();
        }

        void HandleLoopReset()
        {
            EvaluatePendingMessages();
            ContactsRefreshed?.Invoke();
        }

        public void EvaluatePendingMessages()
        {
            if (ctx == null || ctx.Database == null) return;
            if (!ctx.Loop.Modules.IsInstalled("internet")) return;
            for (int i = 0; i < ctx.Database.chatThreads.Count; i++)
            {
                var thread = ctx.Database.chatThreads[i];
                if (thread == null || thread.character == null) continue;
                if (thread.autoIntroWhenUnseen)
                {
                    // Auto-intro stranger message (Source #1 of contact discovery!)
                    if (!ctx.Persistent.Note.KnowsContact(thread.character.id))
                        new GiveContact { who = thread.character }.Apply(ctx);
                }
                if (ctx.Persistent.Note.KnowsContact(thread.character.id))
                    EvaluateThread(thread.character);
            }
        }

        public void EvaluateThread(CharacterDef who)
        {
            if (ctx == null || who == null) return;
            var thread = who.chatThread != null ? who.chatThread : ctx.Database.FindChatThread(who.id);
            if (thread == null) return;

            bool changed = false;
            for (int i = 0; i < thread.entries.Count; i++)
            {
                var e = thread.entries[i];
                if (e == null) continue;
                if (!ConditionEvaluator.Evaluate(e.triggerCondition, ctx)) continue;
                if (ctx.Loop.Chats.Append(who.id, e.id, e.fromPlayer, e.text))
                {
                    EffectRunner.Run(e.onDelivered, ctx);
                    changed = true;
                }
            }
            if (changed) ThreadUpdated?.Invoke(who);
        }

        public void PushDirect(CharacterDef who, string msgId, string text, bool fromPlayer)
        {
            if (ctx == null || who == null) return;
            if (!ctx.Persistent.Note.KnowsContact(who.id))
                new GiveContact { who = who }.Apply(ctx);
            if (ctx.Loop.Chats.Append(who.id, msgId, fromPlayer, text))
                ThreadUpdated?.Invoke(who);
        }

        public List<CharacterDef> GetKnownContacts()
        {
            var list = new List<CharacterDef>();
            if (ctx == null || ctx.Database == null) return list;
            for (int i = 0; i < ctx.Persistent.Note.Contacts.Count; i++)
            {
                var ch = ctx.Database.FindCharacter(ctx.Persistent.Note.Contacts[i]);
                if (ch != null) list.Add(ch);
            }
            return list;
        }
    }
}
