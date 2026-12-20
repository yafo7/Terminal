using System;
using System.Collections.Generic;
using System.Text;

namespace TerminalOK.Game.Core
{
    public interface ITerminalParser
    {
        bool TryParse(string line, out IGameCommand cmd, out string error);
    }

    public sealed class TerminalParser : ITerminalParser
    {
        static readonly string[] KnownCommands =
        {
            "ls", "cd", "pwd", "cat", "edit", "echo", "install", "uninstall", "df",
            "contacts", "msg", "call", "hangup", "note", "carry", "uncarry", "items",
            "open", "date", "uptime", "startx", "exit", "whoami", "privacy", "reinstall", "clear", "help"
        };

        public bool TryParse(string line, out IGameCommand cmd, out string error)
        {
            cmd = null;
            error = null;
            if (string.IsNullOrWhiteSpace(line)) return false;

            string trimmed = line.Trim();

            // Redirection: echo "content" > /path/to/file
            int redir = FindUnquotedRedirect(trimmed);
            if (redir > 0)
            {
                string lhs = trimmed.Substring(0, redir).Trim();
                string rhs = trimmed.Substring(redir + 1).Trim();
                var lhsTokens = Tokenize(lhs);
                if (lhsTokens.Count >= 1 && string.Equals(lhsTokens[0], "echo", StringComparison.OrdinalIgnoreCase) && !string.IsNullOrWhiteSpace(rhs))
                {
                    string content = lhsTokens.Count > 1 ? string.Join(" ", lhsTokens.GetRange(1, lhsTokens.Count - 1)) : "";
                    var rhsTokens = Tokenize(rhs);
                    if (rhsTokens.Count >= 1)
                    {
                        cmd = new WriteFileCommand(rhsTokens[0], content);
                        return true;
                    }
                }
            }

            var tokens = Tokenize(trimmed);
            if (tokens.Count == 0) return false;
            string verb = tokens[0].ToLowerInvariant();

            switch (verb)
            {
                case "ls":
                {
                    bool longFmt = false;
                    string path = "";
                    for (int i = 1; i < tokens.Count; i++)
                    {
                        if (tokens[i].StartsWith("-")) { if (tokens[i].Contains("l")) longFmt = true; }
                        else path = tokens[i];
                    }
                    cmd = new ListDirCommand(path, longFmt);
                    return true;
                }
                case "cd":
                    cmd = new ChangeDirCommand(tokens.Count > 1 ? tokens[1] : "~");
                    return true;
                case "pwd":
                    cmd = new PwdCommand();
                    return true;
                case "cat":
                    if (tokens.Count < 2) { error = "cat: missing file operand"; return false; }
                    cmd = new ReadFileCommand(tokens[1]);
                    return true;
                case "install":
                    if (tokens.Count < 2) { error = "install: missing package name"; return false; }
                    cmd = new InstallModuleCommand(tokens[1]);
                    return true;
                case "uninstall":
                    if (tokens.Count < 2) { error = "uninstall: missing package name"; return false; }
                    cmd = new UninstallModuleCommand(tokens[1]);
                    return true;
                case "df":
                    cmd = new DiskInfoCommand();
                    return true;
                case "contacts":
                    cmd = new ListContactsCommand();
                    return true;
                case "msg":
                    if (tokens.Count < 2) { error = "msg: missing contact"; return false; }
                    cmd = new OpenChatCommand(tokens[1]);
                    return true;
                case "call":
                {
                    if (tokens.Count < 2) { error = "call: usage: call <who> --with <item>"; return false; }
                    string who = tokens[1];
                    string item = "";
                    for (int i = 2; i < tokens.Count; i++)
                    {
                        if (tokens[i] == "--with" && i + 1 < tokens.Count) { item = tokens[i + 1]; break; }
                        if (!tokens[i].StartsWith("-")) { item = tokens[i]; break; }
                    }
                    cmd = new StartCallCommand(who, item);
                    return true;
                }
                case "hangup":
                    cmd = new HangUpCommand();
                    return true;
                case "note":
                    if (tokens.Count == 1) { cmd = new OpenNoteCommand(); return true; }
                    if (tokens[1].Equals("add", StringComparison.OrdinalIgnoreCase) && tokens.Count >= 3)
                    {
                        cmd = new PinTagCommand(tokens[2]);
                        return true;
                    }
                    if (tokens[1].Equals("link", StringComparison.OrdinalIgnoreCase) && tokens.Count >= 4)
                    {
                        cmd = new LinkTagsCommand(tokens[2], tokens[3]);
                        return true;
                    }
                    error = "note: usage: note | note add <tag> | note link <a> <b>";
                    return false;
                case "carry":
                    if (tokens.Count < 2) { error = "carry: missing item"; return false; }
                    cmd = new CarryItemCommand(tokens[1]);
                    return true;
                case "uncarry":
                    if (tokens.Count < 2) { error = "uncarry: missing item"; return false; }
                    cmd = new UncarryItemCommand(tokens[1]);
                    return true;
                case "items":
                    cmd = new ListItemsCommand();
                    return true;
                case "open":
                    if (tokens.Count < 2) { error = "open: specify outside or inbox"; return false; }
                    cmd = new OpenExternalFolderCommand(tokens[1].ToLowerInvariant());
                    return true;
                case "date":
                    cmd = new ShowTimeCommand(false);
                    return true;
                case "uptime":
                    cmd = new ShowTimeCommand(true);
                    return true;
                case "startx":
                    cmd = new SwitchShellCommand(true);
                    return true;
                case "exit":
                    cmd = new SwitchShellCommand(false);
                    return true;
                case "whoami":
                    cmd = new WhoAmICommand();
                    return true;
                case "privacy":
                    cmd = new TogglePrivacyCommand();
                    return true;
                case "reinstall":
                    cmd = new ReinstallCommand();
                    return true;
                case "clear":
                    cmd = new ClearTerminalCommand();
                    return true;
                case "help":
                    cmd = new HelpCommand();
                    return true;
                default:
                    error = $"bash: {tokens[0]}: command not found";
                    return false;
            }
        }

        public List<string> Complete(string input, GameContext ctx)
        {
            var results = new List<string>();
            if (ctx == null) return results;
            string raw = input ?? "";
            int lastSpace = raw.LastIndexOf(' ');
            if (lastSpace < 0)
            {
                for (int i = 0; i < KnownCommands.Length; i++)
                    if (KnownCommands[i].StartsWith(raw, StringComparison.OrdinalIgnoreCase))
                        results.Add(KnownCommands[i]);
                return results;
            }

            string prefix = raw.Substring(0, lastSpace + 1);
            string partial = raw.Substring(lastSpace + 1);
            string verb = raw.Substring(0, raw.IndexOf(' ')).ToLowerInvariant();

            if (verb == "ls" || verb == "cd" || verb == "cat" || verb == "edit")
            {
                var paths = ctx.Vfs.CompletePath(partial);
                for (int i = 0; i < paths.Count; i++) results.Add(prefix + paths[i]);
            }
            else if (verb == "install" || verb == "uninstall")
            {
                if (ctx.Database != null)
                    foreach (var m in ctx.Database.modules)
                        if (m != null && m.id.StartsWith(partial, StringComparison.OrdinalIgnoreCase))
                            results.Add(prefix + m.id);
            }
            else if (verb == "msg" || (verb == "call" && !raw.Contains("--with")))
            {
                foreach (var c in ctx.Persistent.Note.Contacts)
                    if (c.StartsWith(partial, StringComparison.OrdinalIgnoreCase))
                        results.Add(prefix + c);
            }
            else if (verb == "carry" || (verb == "call" && raw.Contains("--with")))
            {
                foreach (var item in ctx.GetAllOwnedItems())
                    if (item.id.StartsWith(partial, StringComparison.OrdinalIgnoreCase))
                        results.Add(prefix + item.id);
            }
            return results;
        }

        static int FindUnquotedRedirect(string s)
        {
            bool inSingle = false, inDouble = false;
            for (int i = 0; i < s.Length; i++)
            {
                char c = s[i];
                if (c == '\'' && !inDouble) inSingle = !inSingle;
                else if (c == '"' && !inSingle) inDouble = !inDouble;
                else if (c == '>' && !inSingle && !inDouble) return i;
            }
            return -1;
        }

        public static List<string> Tokenize(string s)
        {
            var list = new List<string>();
            if (string.IsNullOrWhiteSpace(s)) return list;
            var cur = new StringBuilder();
            bool inSingle = false, inDouble = false;
            for (int i = 0; i < s.Length; i++)
            {
                char c = s[i];
                if (c == '\'' && !inDouble) { inSingle = !inSingle; continue; }
                if (c == '"' && !inSingle) { inDouble = !inDouble; continue; }
                if (char.IsWhiteSpace(c) && !inSingle && !inDouble)
                {
                    if (cur.Length > 0) { list.Add(cur.ToString()); cur.Clear(); }
                    continue;
                }
                cur.Append(c);
            }
            if (cur.Length > 0) list.Add(cur.ToString());
            return list;
        }
    }
}
