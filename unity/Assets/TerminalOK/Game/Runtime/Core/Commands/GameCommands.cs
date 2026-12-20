using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using UnityEngine;

namespace TerminalOK.Game.Core
{
    public sealed class ListDirCommand : IGameCommand
    {
        public string Verb => "ls";
        public readonly string Path;
        public readonly bool LongFormat;
        public ListDirCommand(string path = "", bool longFormat = false) { Path = path; LongFormat = longFormat; }

        public CommandResult Execute(GameContext ctx)
        {
            var entries = ctx.Vfs.ListDir(Path, out var err);
            if (entries == null) return CommandResult.Fail(err);
            if (entries.Count == 0) return CommandResult.Ok("");
            var sb = new StringBuilder();
            for (int i = 0; i < entries.Count; i++)
            {
                var e = entries[i];
                if (LongFormat)
                {
                    string perm = e.IsDir ? "drwxr-xr-x" : (e.Kind == FileKind.ReadOnly ? "-r--r--r--" : "-rw-r--r--");
                    sb.AppendLine($"{perm}  {e.SizeBytes,6}  {e.Name}{(e.IsDir ? "/" : "")}");
                }
                else
                {
                    if (i > 0) sb.Append("  ");
                    sb.Append(e.IsDir ? $"<color=#2A7BDE>{e.Name}/</color>" : e.Name);
                }
            }
            return CommandResult.Ok(sb.ToString().TrimEnd());
        }
    }

    public sealed class ChangeDirCommand : IGameCommand
    {
        public string Verb => "cd";
        public readonly string Path;
        public ChangeDirCommand(string path = "~") { Path = string.IsNullOrWhiteSpace(path) ? "~" : path; }

        public CommandResult Execute(GameContext ctx)
        {
            string resolved = ctx.Vfs.ResolvePath(Path);
            if (!ctx.Vfs.DirectoryExists(resolved))
                return CommandResult.Fail($"cd: {Path}: No such file or directory");
            ctx.Loop.CurrentDir = resolved;
            return CommandResult.Ok("");
        }
    }

    public sealed class ReadFileCommand : IGameCommand
    {
        public string Verb => "cat";
        public readonly string Path;
        public readonly bool OpenEditorOnDesktop;
        public ReadFileCommand(string path, bool openEditorOnDesktop = false) { Path = path; OpenEditorOnDesktop = openEditorOnDesktop; }

        public CommandResult Execute(GameContext ctx)
        {
            var res = ctx.Vfs.ReadFile(Path, ctx, out _, out _);
            if (res.Success && OpenEditorOnDesktop)
                ctx.Host?.OpenFileInEditor(ctx.Vfs.ResolvePath(Path));
            return res;
        }
    }

    public sealed class WriteFileCommand : IGameCommand
    {
        public string Verb => "write";
        public readonly string Path;
        public readonly string Content;
        public WriteFileCommand(string path, string content) { Path = path; Content = content ?? ""; }

        public CommandResult Execute(GameContext ctx) => ctx.Vfs.WriteFile(Path, Content, ctx);
    }

    public sealed class InstallModuleCommand : IGameCommand
    {
        public string Verb => "install";
        public readonly string ModuleId;
        public InstallModuleCommand(string moduleId) { ModuleId = moduleId; }

        public CommandResult Execute(GameContext ctx)
        {
            var mod = ctx.Database != null ? ctx.Database.FindModule(ModuleId) : null;
            if (mod == null) return CommandResult.Fail($"install: package '{ModuleId}' not found");
            if (ctx.Loop.Modules.IsInstalled(mod.id)) return CommandResult.Ok($"{mod.displayName} is already installed");
            if (mod.dependsOn != null)
            {
                for (int i = 0; i < mod.dependsOn.Count; i++)
                {
                    var dep = mod.dependsOn[i];
                    if (dep != null && !ctx.Loop.Modules.IsInstalled(dep.id))
                        return CommandResult.Fail($"install: {mod.displayName} depends on {dep.displayName}");
                }
            }
            if (ctx.DiskFreeKB < mod.sizeKB)
                return CommandResult.Fail($"install: not enough space ({ctx.DiskFreeKB / 1024f:0.#}MB free, need {mod.sizeKB / 1024f:0.#}MB)");

            ctx.Loop.Modules.Install(mod.id);
            ctx.NotifyModuleChanged(mod, true);
            return CommandResult.Ok($"installed {mod.displayName} ({mod.sizeKB / 1024f:0.#}MB)");
        }
    }

    public sealed class UninstallModuleCommand : IGameCommand
    {
        public string Verb => "uninstall";
        public readonly string ModuleId;
        public UninstallModuleCommand(string moduleId) { ModuleId = moduleId; }

        public CommandResult Execute(GameContext ctx)
        {
            var mod = ctx.Database != null ? ctx.Database.FindModule(ModuleId) : null;
            if (mod == null) return CommandResult.Fail($"uninstall: package '{ModuleId}' not found");
            if (!ctx.Loop.Modules.IsInstalled(mod.id)) return CommandResult.Fail($"uninstall: {mod.displayName} is not installed");

            if (ctx.Database != null)
            {
                for (int i = 0; i < ctx.Database.modules.Count; i++)
                {
                    var other = ctx.Database.modules[i];
                    if (other != null && ctx.Loop.Modules.IsInstalled(other.id) && other.dependsOn != null && other.dependsOn.Contains(mod))
                        return CommandResult.Fail($"uninstall: {other.displayName} depends on {mod.displayName}");
                }
            }

            ctx.Loop.Modules.Uninstall(mod.id);
            ctx.NotifyModuleChanged(mod, false);
            return CommandResult.Ok($"removed {mod.displayName}");
        }
    }

    public sealed class DiskInfoCommand : IGameCommand
    {
        public string Verb => "df";
        public CommandResult Execute(GameContext ctx)
        {
            float total = ctx.DiskCapacityKB / 1024f;
            float used = ctx.DiskUsedKB / 1024f;
            float free = ctx.DiskFreeKB / 1024f;
            int pct = ctx.DiskCapacityKB > 0 ? Mathf.RoundToInt(100f * ctx.DiskUsedKB / ctx.DiskCapacityKB) : 0;
            return CommandResult.Ok($"Filesystem      Size   Used  Avail Use%\n/dev/ok0       {total,4:0.#}M  {used,4:0.#}M  {free,4:0.#}M  {pct,2}%");
        }
    }

    public sealed class ListContactsCommand : IGameCommand
    {
        public string Verb => "contacts";
        public CommandResult Execute(GameContext ctx)
        {
            if (!ctx.Loop.Modules.IsInstalled("internet"))
                return CommandResult.Fail("contacts: InterNet module not installed");
            if (ctx.Persistent.Note.Contacts.Count == 0)
                return CommandResult.Ok("(none)");
            var sb = new StringBuilder();
            for (int i = 0; i < ctx.Persistent.Note.Contacts.Count; i++)
            {
                var ch = ctx.Database != null ? ctx.Database.FindCharacter(ctx.Persistent.Note.Contacts[i]) : null;
                if (ch != null) sb.AppendLine($"  {ch.id,-12} {ch.displayName}");
            }
            return CommandResult.Ok(sb.ToString().TrimEnd());
        }
    }

    public sealed class OpenChatCommand : IGameCommand
    {
        public string Verb => "msg";
        public readonly string CharacterId;
        public OpenChatCommand(string characterId) { CharacterId = characterId; }

        public CommandResult Execute(GameContext ctx)
        {
            if (!ctx.Loop.Modules.IsInstalled("internet"))
                return CommandResult.Fail("msg: InterNet module not installed");
            var ch = ctx.Database != null ? ctx.Database.FindCharacter(CharacterId) : null;
            if (ch == null || !ctx.Persistent.Note.KnowsContact(ch.id))
                return CommandResult.Fail($"msg: unknown contact '{CharacterId}'");

            ctx.Loop.Chats.MarkRead(ch.id);
            ctx.Host?.OpenChat(ch);
            var thread = ctx.Loop.Chats.GetThread(ch.id);
            var sb = new StringBuilder();
            sb.AppendLine($"-- {ch.displayName} --");
            for (int i = 0; i < thread.Count; i++)
                sb.AppendLine(thread[i].FromPlayer ? $"  > {thread[i].Text}" : $"  {ch.displayName}: {thread[i].Text}");
            return CommandResult.Ok(sb.ToString().TrimEnd());
        }
    }

    public sealed class SendChatReplyCommand : IGameCommand
    {
        public string Verb => "reply";
        public readonly string CharacterId;
        public readonly string ReplyId;
        public SendChatReplyCommand(string characterId, string replyId) { CharacterId = characterId; ReplyId = replyId; }

        public CommandResult Execute(GameContext ctx)
        {
            if (!ctx.Loop.Modules.IsInstalled("internet"))
                return CommandResult.Fail("reply: InterNet module not installed");
            var ch = ctx.Database != null ? ctx.Database.FindCharacter(CharacterId) : null;
            if (ch == null || ch.chatThread == null)
                return CommandResult.Fail($"reply: unknown contact '{CharacterId}'");
            var opt = ch.chatThread.replies.Find(r => r != null && r.id == ReplyId);
            if (opt == null || !ConditionEvaluator.Evaluate(opt.condition, ctx))
                return CommandResult.Fail("reply: unavailable");

            ctx.Loop.Chats.Append(ch.id, "p_" + opt.id, true, opt.playerText);
            if (!string.IsNullOrEmpty(opt.responseText))
                ctx.Loop.Chats.Append(ch.id, "r_" + opt.id, false, opt.responseText);
            EffectRunner.Run(opt.effects, ctx);
            return CommandResult.Ok(opt.responseText ?? "");
        }
    }

    public sealed class StartCallCommand : IGameCommand
    {
        public string Verb => "call";
        public readonly string CharacterId;
        public readonly string ItemId;
        public StartCallCommand(string characterId, string itemId) { CharacterId = characterId; ItemId = itemId; }

        public CommandResult Execute(GameContext ctx)
        {
            if (!ctx.Loop.Modules.IsInstalled("internet"))
                return CommandResult.Fail("call: InterNet module not installed");
            var who = ctx.Database != null ? ctx.Database.FindCharacter(CharacterId) : null;
            var item = ctx.Database != null ? ctx.Database.FindItem(ItemId) : null;
            var view = ctx.CallResolver.Resolve(who, item, ctx, out var reason);
            if (view == null)
            {
                ctx.Host?.RejectCall(who, item, reason);
                string msg = reason switch
                {
                    CallBlock.NoContact => $"call: no contact '{CharacterId}'",
                    CallBlock.NoItem => $"call: missing item '{ItemId}'",
                    CallBlock.NotPresent => $"call: no answer",
                    _ => "call: failed"
                };
                return CommandResult.Fail(msg, reason);
            }
            ctx.ActiveView = view;
            ctx.Host?.StartCall(view);
            return CommandResult.Ok($"calling {who.displayName}...");
        }
    }

    public sealed class HangUpCommand : IGameCommand
    {
        public string Verb => "hangup";
        public CommandResult Execute(GameContext ctx)
        {
            ctx.Host?.HangUpCall();
            return CommandResult.Ok("");
        }
    }

    public sealed class OpenNoteCommand : IGameCommand
    {
        public string Verb => "note";
        public CommandResult Execute(GameContext ctx)
        {
            if (!ctx.Loop.Modules.IsInstalled("note"))
                return CommandResult.Fail("note: NotE module not installed");
            ctx.Host?.OpenApp("note");
            var sb = new StringBuilder();
            sb.AppendLine($"NotE [{string.Join(" / ", ctx.Persistent.Note.Caps)}]");
            foreach (var tid in ctx.Persistent.Note.Tags)
            {
                var t = ctx.Database != null ? ctx.Database.FindTag(tid) : null;
                if (t != null) sb.AppendLine($"  [{t.id}] {t.title}: {t.text}");
            }
            if (ctx.Persistent.Note.HasCap(NoteCap.Carry))
            {
                string carried = ctx.Persistent.Note.CarriedItems.Count > 0
                    ? string.Join(", ", ctx.Persistent.Note.CarriedItems)
                    : "(empty)";
                sb.AppendLine($"  carry ({ctx.Persistent.Note.CarriedItems.Count}/{ctx.CarrySlotCount}): {carried}");
            }
            return CommandResult.Ok(sb.ToString().TrimEnd());
        }
    }

    public sealed class PinTagCommand : IGameCommand
    {
        public string Verb => "note add";
        public readonly string TagId;
        public PinTagCommand(string tagId) { TagId = tagId; }

        public CommandResult Execute(GameContext ctx)
        {
            var tag = ctx.Database != null ? ctx.Database.FindTag(TagId) : null;
            if (tag == null) return CommandResult.Fail($"note: unknown tag '{TagId}'");
            if (ctx.Persistent.Note.AddTag(tag.id)) ctx.NotifyTagAdded(tag);
            return CommandResult.Ok($"pinned {tag.title}");
        }
    }

    public sealed class LinkTagsCommand : IGameCommand
    {
        public string Verb => "note link";
        public readonly string TagA;
        public readonly string TagB;
        public LinkTagsCommand(string a, string b) { TagA = a; TagB = b; }

        public CommandResult Execute(GameContext ctx)
        {
            if (!ctx.Persistent.Note.HasTag(TagA) || !ctx.Persistent.Note.HasTag(TagB))
                return CommandResult.Fail("note link: tag not found");
            if (!ctx.Persistent.Note.AddLink(TagA, TagB))
                return CommandResult.Ok("already linked");
            ctx.NotifyNoteChanged();
            return CommandResult.Ok($"linked {TagA} <-> {TagB}");
        }
    }

    public sealed class MoveTagCommand : IGameCommand
    {
        public string Verb => "note move";
        public readonly string TagId;
        public readonly Vector2 Position;
        public MoveTagCommand(string tagId, Vector2 pos) { TagId = tagId; Position = pos; }

        public CommandResult Execute(GameContext ctx)
        {
            if (!ctx.Persistent.Note.HasTag(TagId)) return CommandResult.Fail("note move: tag not found");
            ctx.Persistent.Note.SetPosition(TagId, Position);
            ctx.NotifyNoteChanged();
            return CommandResult.Ok("");
        }
    }

    public sealed class CarryItemCommand : IGameCommand
    {
        public string Verb => "carry";
        public readonly string ItemId;
        public CarryItemCommand(string itemId) { ItemId = itemId; }

        public CommandResult Execute(GameContext ctx)
        {
            if (!ctx.Persistent.Note.HasCap(NoteCap.Carry))
                return CommandResult.Fail("carry: NotE carry slot unavailable");
            var item = ctx.Database != null ? ctx.Database.FindItem(ItemId) : null;
            if (item == null || !ctx.OwnsItem(item.id))
                return CommandResult.Fail($"carry: item '{ItemId}' not owned");
            if (!item.carryable)
                return CommandResult.Fail($"carry: '{item.displayName}' cannot be carried");
            ctx.Persistent.Note.Carry(item.id, ctx.CarrySlotCount);
            ctx.NotifyCarryChanged(item.id);
            return CommandResult.Ok($"carried {item.displayName} in NotE");
        }
    }

    public sealed class UncarryItemCommand : IGameCommand
    {
        public string Verb => "uncarry";
        public readonly string ItemId;
        public UncarryItemCommand(string itemId) { ItemId = itemId; }

        public CommandResult Execute(GameContext ctx)
        {
            if (!ctx.Persistent.Note.Uncarry(ItemId)) return CommandResult.Fail("uncarry: not in slot");
            ctx.NotifyCarryChanged(ItemId);
            return CommandResult.Ok($"removed {ItemId} from NotE");
        }
    }

    public sealed class RescueCharacterCommand : IGameCommand
    {
        public string Verb => "rescue";
        public readonly string CharacterId;
        public readonly string ItemId;
        public RescueCharacterCommand(string charId, string itemId) { CharacterId = charId; ItemId = itemId; }

        public CommandResult Execute(GameContext ctx)
        {
            var who = ctx.Database != null ? ctx.Database.FindCharacter(CharacterId) : null;
            var item = ctx.Database != null ? ctx.Database.FindItem(ItemId) : null;
            if (ctx.RescueRule == null || !ctx.RescueRule.CanRescue(who, item, ctx))
                return CommandResult.Fail("rescue: conditions not met");
            ctx.RescueRule.Apply(who, item, ctx);
            return CommandResult.Ok($"saved {who.displayName}");
        }
    }

    public sealed class OpenExternalFolderCommand : IGameCommand
    {
        public string Verb => "open";
        public readonly string SubFolder;
        public OpenExternalFolderCommand(string subFolder) { SubFolder = subFolder; }

        public CommandResult Execute(GameContext ctx)
        {
            if (SubFolder != "outside" && SubFolder != "inbox")
                return CommandResult.Fail($"open: unsupported target '{SubFolder}'");
            ctx.Host?.OpenExternalFolder(SubFolder);
            return CommandResult.Ok($"opened {SubFolder}");
        }
    }

    public sealed class ShowTimeCommand : IGameCommand
    {
        public string Verb => "date";
        public readonly bool UptimeMode;
        public ShowTimeCommand(bool uptime = false) { UptimeMode = uptime; }

        public CommandResult Execute(GameContext ctx)
        {
            if (UptimeMode)
                return CommandResult.Ok($"cycle {ctx.Loop.LoopIndex}, day {ctx.Loop.Day}/{ctx.DaysPerLoop}, {ctx.Loop.Hour:00}:00");
            return CommandResult.Ok($"Day {ctx.Loop.Day}  {ctx.Loop.Hour:00}:00");
        }
    }

    public sealed class SwitchShellCommand : IGameCommand
    {
        public string Verb => ToDesktop ? "startx" : "exit";
        public readonly bool ToDesktop;
        public SwitchShellCommand(bool toDesktop) { ToDesktop = toDesktop; }

        public CommandResult Execute(GameContext ctx)
        {
            if (ToDesktop)
            {
                if (!ctx.Loop.Modules.IsInstalled("desktop"))
                    return CommandResult.Fail("startx: Desktop module not installed");
                ctx.Host?.SwitchToDesktop();
                return CommandResult.Ok("");
            }
            ctx.Host?.SwitchToTerminal();
            return CommandResult.Ok("");
        }
    }

    public sealed class ListItemsCommand : IGameCommand
    {
        public string Verb => "items";
        public CommandResult Execute(GameContext ctx)
        {
            var owned = ctx.GetAllOwnedItems();
            if (owned.Count == 0) return CommandResult.Ok("(none)");
            var sb = new StringBuilder();
            for (int i = 0; i < owned.Count; i++)
            {
                string mark = ctx.Persistent.Note.IsCarried(owned[i].id) ? " [NotE]" : "";
                sb.AppendLine($"  {owned[i].id,-16} {owned[i].displayName}{mark}");
            }
            return CommandResult.Ok(sb.ToString().TrimEnd());
        }
    }

    public sealed class TogglePrivacyCommand : IGameCommand
    {
        public string Verb => "privacy";
        public CommandResult Execute(GameContext ctx)
        {
            ctx.Settings.privacyMode = !ctx.Settings.privacyMode;
            ctx.Loop.CurrentDir = ctx.HomeDir;
            return CommandResult.Ok($"privacy: {(ctx.Settings.privacyMode ? "on" : "off")}");
        }
    }

    public sealed class ReinstallCommand : IGameCommand
    {
        public string Verb => "reinstall";
        public CommandResult Execute(GameContext ctx)
        {
            ctx.Host?.RequestReinstall();
            return CommandResult.Ok("reinstalling workspace...");
        }
    }

    public sealed class ClearTerminalCommand : IGameCommand
    {
        public string Verb => "clear";
        public CommandResult Execute(GameContext ctx)
        {
            ctx.Host?.ClearTerminal();
            return CommandResult.Ok("");
        }
    }

    public sealed class PwdCommand : IGameCommand
    {
        public string Verb => "pwd";
        public CommandResult Execute(GameContext ctx) => CommandResult.Ok(ctx.Loop.CurrentDir);
    }

    public sealed class WhoAmICommand : IGameCommand
    {
        public string Verb => "whoami";
        public CommandResult Execute(GameContext ctx) => CommandResult.Ok(ctx.EffectiveUserName);
    }

    public sealed class HelpCommand : IGameCommand
    {
        public string Verb => "help";
        public CommandResult Execute(GameContext ctx)
        {
            var sb = new StringBuilder();
            sb.AppendLine("ls  cd  pwd  cat  edit  echo \"...\" > <file>");
            sb.AppendLine("install  uninstall  df  items  date  uptime");
            sb.AppendLine("contacts  msg  call <who> --with <item>  hangup");
            sb.AppendLine("note  note link <a> <b>  carry <item>");
            sb.AppendLine("open outside  open inbox  startx  exit  privacy  reinstall  clear");
            return CommandResult.Ok(sb.ToString().TrimEnd());
        }
    }
}
