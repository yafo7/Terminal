using System;
using System.Collections.Generic;
using TerminalOK.Game.Core;
using UnityEngine;

namespace TerminalOK.Game.Editor
{
    // Plain-text script importer per architecture §4.8:
    //   # comment / header
    //   == label
    //   @speaker: line text
    //   ? Choice text -> target_label
    //   !give_contact <charId> | !give_item <itemId> | !give_tag <tagId> | !set_flag <key> [true|false]
    //   !unlock_cap <Record|Carry|Rescue> | !advance_time <hours> | !collapse_local <targetId>
    //   !drop_meta <fileName>|<content>|<reason> | !fyy_say <text>
    public static class DialogueScriptImporter
    {
        public static void PopulateDialogue(DialogueDef def, string scriptId, string scriptText, GameDatabase db)
        {
            def.id = scriptId;
            def.nodes.Clear();
            def.entryNodeId = "start";

            var rawLines = (scriptText ?? "").Replace("\r", "").Split('\n');
            var sections = new List<(string label, List<string> lines)>();
            string curLabel = "start";
            var curLines = new List<string>();

            for (int i = 0; i < rawLines.Length; i++)
            {
                string trimmed = rawLines[i].Trim();
                if (string.IsNullOrEmpty(trimmed) || trimmed.StartsWith("#")) continue;
                if (trimmed.StartsWith("=="))
                {
                    if (curLines.Count > 0 || sections.Count > 0)
                        sections.Add((curLabel, curLines));
                    curLabel = trimmed.Substring(2).Trim();
                    curLines = new List<string>();
                }
                else
                {
                    curLines.Add(trimmed);
                }
            }
            sections.Add((curLabel, curLines));

            for (int s = 0; s < sections.Count; s++)
            {
                var (label, lines) = sections[s];
                var sectionNodes = new List<DialogueNode>();
                var pendingEffects = new List<Effect>();
                DialogueNode activeChoiceNode = null;
                int step = 0;

                for (int i = 0; i < lines.Count; i++)
                {
                    string line = lines[i];
                    if (line.StartsWith("!"))
                    {
                        var eff = ParseEffect(line.Substring(1).Trim(), db);
                        if (eff != null) pendingEffects.Add(eff);
                        continue;
                    }
                    if (line.StartsWith("?"))
                    {
                        string body = line.Substring(1).Trim();
                        string choiceText = body;
                        string target = "end";
                        int arrow = body.IndexOf("->", StringComparison.Ordinal);
                        if (arrow >= 0)
                        {
                            choiceText = body.Substring(0, arrow).Trim();
                            target = body.Substring(arrow + 2).Trim();
                        }

                        if (activeChoiceNode == null)
                        {
                            activeChoiceNode = new DialogueNode
                            {
                                id = sectionNodes.Count == 0 ? label : $"{label}_{step++}",
                                kind = DialogueNodeKind.Choice,
                                text = sectionNodes.Count > 0 ? sectionNodes[sectionNodes.Count - 1].text : "",
                                speaker = sectionNodes.Count > 0 ? sectionNodes[sectionNodes.Count - 1].speaker : null,
                                effects = new List<Effect>(pendingEffects)
                            };
                            pendingEffects.Clear();
                            sectionNodes.Add(activeChoiceNode);
                        }
                        activeChoiceNode.choices.Add(new DialogueChoice { text = choiceText, nextNodeId = target });
                        continue;
                    }

                    activeChoiceNode = null;
                    if (line.StartsWith("@"))
                    {
                        int colon = line.IndexOf(':');
                        string speakerKey = colon > 1 ? line.Substring(1, colon - 1).Trim() : "";
                        string text = colon >= 0 ? line.Substring(colon + 1).Trim() : line.Substring(1).Trim();
                        var ch = db != null ? db.FindCharacter(speakerKey) : null;
                        var node = new DialogueNode
                        {
                            id = sectionNodes.Count == 0 ? label : $"{label}_{step++}",
                            kind = DialogueNodeKind.Line,
                            speaker = ch,
                            speakerNameOverride = ch == null ? speakerKey : "",
                            text = text,
                            effects = new List<Effect>(pendingEffects)
                        };
                        pendingEffects.Clear();
                        sectionNodes.Add(node);
                    }
                }

                if (pendingEffects.Count > 0)
                {
                    if (sectionNodes.Count > 0 && sectionNodes[sectionNodes.Count - 1].kind != DialogueNodeKind.Choice)
                    {
                        sectionNodes[sectionNodes.Count - 1].effects.AddRange(pendingEffects);
                    }
                    else
                    {
                        sectionNodes.Add(new DialogueNode
                        {
                            id = sectionNodes.Count == 0 ? label : $"{label}_{step++}",
                            kind = DialogueNodeKind.Effect,
                            effects = new List<Effect>(pendingEffects)
                        });
                    }
                }

                for (int i = 0; i < sectionNodes.Count; i++)
                {
                    if (sectionNodes[i].kind != DialogueNodeKind.Choice)
                        sectionNodes[i].nextNodeId = i + 1 < sectionNodes.Count ? sectionNodes[i + 1].id : "end";
                    def.nodes.Add(sectionNodes[i]);
                }
            }

            def.nodes.Add(new DialogueNode { id = "end", kind = DialogueNodeKind.End });
        }

        static Effect ParseEffect(string raw, GameDatabase db)
        {
            if (string.IsNullOrWhiteSpace(raw)) return null;
            int sp = raw.IndexOf(' ');
            string cmd = (sp > 0 ? raw.Substring(0, sp) : raw).ToLowerInvariant();
            string arg = sp > 0 ? raw.Substring(sp + 1).Trim() : "";

            switch (cmd)
            {
                case "give_contact":
                    return new GiveContact { who = db?.FindCharacter(arg) };
                case "give_item":
                    return new GiveItem { item = db?.FindItem(arg) };
                case "give_tag":
                    return new GiveTag { tag = db?.FindTag(arg) };
                case "set_flag":
                {
                    var parts = arg.Split(new[] { ' ' }, StringSplitOptions.RemoveEmptyEntries);
                    bool val = parts.Length < 2 || !string.Equals(parts[1], "false", StringComparison.OrdinalIgnoreCase);
                    return new SetFlag { key = parts.Length > 0 ? parts[0] : "", value = val };
                }
                case "unlock_cap":
                    if (Enum.TryParse<NoteCap>(arg, true, out var cap))
                        return new UnlockNoteCapability { capability = cap };
                    return null;
                case "advance_time":
                    return int.TryParse(arg, out int h) ? new AdvanceTime { hours = h } : null;
                case "collapse_local":
                    return new PlayCollapseLocal { targetId = arg, duration = 1.6f };
                case "fyy_say":
                    return new FyySay { text = arg, showFace = false };
                case "drop_meta":
                {
                    var parts = arg.Split('|');
                    return new DropMetaFile
                    {
                        relativeFileName = parts.Length > 0 ? parts[0].Trim() : "signal.contact",
                        fileContent = parts.Length > 1 ? parts[1].Trim() : "",
                        promptReason = parts.Length > 2 ? parts[2].Trim() : ""
                    };
                }
                default:
                    Debug.LogWarning("[DialogueScriptImporter] Unknown effect command: " + raw);
                    return null;
            }
        }
    }
}
