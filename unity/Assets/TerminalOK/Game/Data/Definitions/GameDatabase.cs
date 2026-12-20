using System;
using System.Collections.Generic;
using UnityEngine;

namespace TerminalOK.Game.Core
{
    [Serializable]
    public sealed class MetaInboxEntry
    {
        public string fileName;
        public string expectedToken;
        public CharacterDef unlockContact;
        public ItemDef unlockItem;
        public TagDef unlockTag;
        public string terminalNotice;
    }

    [CreateAssetMenu(fileName = "GameDatabase", menuName = "TerminalOK/Data/GameDatabase")]
    public sealed class GameDatabase : ScriptableObject
    {
        public LoopConfig loopConfig;
        public CharacterDef fyyCharacter;
        public List<string> fyyOpeningLines = new List<string>();
        public List<string> fyyResetBootLines = new List<string>();
        public List<ItemDef> startingItems = new List<ItemDef>();
        public List<CharacterDef> startingContacts = new List<CharacterDef>();

        public List<TimePointDef> timePoints = new List<TimePointDef>();
        public List<CharacterDef> characters = new List<CharacterDef>();
        public List<ViewDef> views = new List<ViewDef>();
        public List<ItemDef> items = new List<ItemDef>();
        public List<TagDef> tags = new List<TagDef>();
        public List<WorldFileDef> worldFiles = new List<WorldFileDef>();
        public List<ModuleDef> modules = new List<ModuleDef>();
        public List<DialogueDef> dialogues = new List<DialogueDef>();
        public List<ChatThreadDef> chatThreads = new List<ChatThreadDef>();
        public List<MetaInboxEntry> metaInboxEntries = new List<MetaInboxEntry>();

        public TimePointDef FindTimePoint(string id) => timePoints.Find(x => x != null && x.id == id);
        public CharacterDef FindCharacter(string id) => characters.Find(x => x != null && string.Equals(x.id, id, StringComparison.OrdinalIgnoreCase));
        public ViewDef FindView(string id) => views.Find(x => x != null && x.id == id);
        public ViewDef FindView(TimePointDef tp, CharacterDef who) =>
            tp == null || who == null ? null : views.Find(x => x != null && x.timePoint == tp && x.character == who);
        public ItemDef FindItem(string id) => items.Find(x => x != null && (string.Equals(x.id, id, StringComparison.OrdinalIgnoreCase) || string.Equals(x.displayName, id, StringComparison.OrdinalIgnoreCase)));
        public TagDef FindTag(string id) => tags.Find(x => x != null && x.id == id);
        public TagDef FindContactTag(string charId) => tags.Find(x => x != null && x.isContact && x.contactOf != null && string.Equals(x.contactOf.id, charId, StringComparison.OrdinalIgnoreCase));
        public WorldFileDef FindWorldFile(string path) => worldFiles.Find(x => x != null && string.Equals(NormalizePath(x.path), NormalizePath(path), StringComparison.OrdinalIgnoreCase));
        public ModuleDef FindModule(string id) => modules.Find(x => x != null && (string.Equals(x.id, id, StringComparison.OrdinalIgnoreCase) || string.Equals(x.displayName, id, StringComparison.OrdinalIgnoreCase)));
        public DialogueDef FindDialogue(string id) => dialogues.Find(x => x != null && x.id == id);
        public ChatThreadDef FindChatThread(string charId) => chatThreads.Find(x => x != null && x.character != null && string.Equals(x.character.id, charId, StringComparison.OrdinalIgnoreCase));

        public static string NormalizePath(string path)
        {
            if (string.IsNullOrWhiteSpace(path)) return "/";
            string p = path.Trim().Replace('\\', '/');
            if (!p.StartsWith("/")) p = "/" + p;
            while (p.Contains("//")) p = p.Replace("//", "/");
            if (p.Length > 1 && p.EndsWith("/")) p = p.Substring(0, p.Length - 1);
            return p;
        }
    }
}
