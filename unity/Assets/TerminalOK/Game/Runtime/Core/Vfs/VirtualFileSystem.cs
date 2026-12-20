using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;

namespace TerminalOK.Game.Core
{
    public struct VfsEntry
    {
        public string Name;
        public string FullPath;
        public bool IsDir;
        public FileKind Kind;
        public int SizeBytes;
    }

    public sealed class WorldFileBinding
    {
        public readonly WorldFileDef Def;

        public WorldFileBinding(WorldFileDef def)
        {
            Def = def;
        }

        public CommandResult OnWrite(string content, GameContext ctx)
        {
            if (Def == null) return CommandResult.Fail("invalid file");
            if (Def.kind == FileKind.ReadOnly)
                return CommandResult.Fail(Def.path + ": Permission denied");

            string norm = GameDatabase.NormalizePath(Def.path);
            ctx.Loop.FileEdits.Set(norm, content ?? "");
            bool valid = Def.validator != null && Def.validator.Validate(content ?? "", ctx);
            if (valid)
            {
                bool firstTime = ctx.Loop.ValidatedWorldFiles.Add(norm);
                EffectRunner.Run(Def.onValid, ctx);
                string msg = !string.IsNullOrEmpty(Def.onValidMessage)
                    ? Def.onValidMessage
                    : (firstTime ? $"wrote {norm} (world updated)" : $"wrote {norm}");
                return CommandResult.Ok(msg);
            }
            return CommandResult.Ok($"wrote {norm}");
        }
    }

    public sealed class VirtualFileSystem
    {
        readonly GameContext ctx;

        public VirtualFileSystem(GameContext context)
        {
            ctx = context;
        }

        public string ResolvePath(string rawPath)
        {
            if (string.IsNullOrWhiteSpace(rawPath)) return ctx.Loop.CurrentDir;
            string p = rawPath.Trim().Replace('\\', '/');
            if (p == "~") return ctx.HomeDir;
            if (p.StartsWith("~/")) p = ctx.HomeDir + p.Substring(1);
            if (!p.StartsWith("/"))
            {
                string baseDir = string.IsNullOrEmpty(ctx.Loop.CurrentDir) ? ctx.HomeDir : ctx.Loop.CurrentDir;
                p = baseDir == "/" ? "/" + p : baseDir + "/" + p;
            }
            var parts = p.Split(new[] { '/' }, StringSplitOptions.RemoveEmptyEntries);
            var stack = new List<string>();
            for (int i = 0; i < parts.Length; i++)
            {
                if (parts[i] == ".") continue;
                if (parts[i] == "..") { if (stack.Count > 0) stack.RemoveAt(stack.Count - 1); continue; }
                stack.Add(parts[i]);
            }
            return stack.Count == 0 ? "/" : "/" + string.Join("/", stack);
        }

        Dictionary<string, (string content, FileKind kind, WorldFileDef worldDef)> BuildSnapshot()
        {
            var files = new Dictionary<string, (string, FileKind, WorldFileDef)>(StringComparer.OrdinalIgnoreCase);

            // /home/<user>
            string home = ctx.HomeDir;
            files[home + "/readme.txt"] = (
                "Terminal OK workspace\n" +
                "  /apps   installed & available modules\n" +
                "  /world  world configuration files\n" +
                "  /note   persistent NotE mirror (read-only)\n",
                FileKind.ReadOnly, null);

            // /apps
            if (ctx.Database != null)
            {
                for (int i = 0; i < ctx.Database.modules.Count; i++)
                {
                    var m = ctx.Database.modules[i];
                    if (m == null) continue;
                    bool inst = ctx.Loop.Modules.IsInstalled(m.id);
                    string deps = m.dependsOn != null && m.dependsOn.Count > 0
                        ? string.Join(", ", m.dependsOn.Where(d => d != null).Select(d => d.id))
                        : "none";
                    string cmds = m.terminalCommands != null && m.terminalCommands.Count > 0
                        ? string.Join(", ", m.terminalCommands)
                        : "-";
                    string info = $"module: {m.displayName} ({m.id})\nstatus: {(inst ? "installed" : "available")}\nsize: {m.sizeKB}KB\ndepends: {deps}\ncommands: {cmds}\n";
                    files["/apps/" + m.id.ToLowerInvariant() + ".pkg"] = (info, FileKind.ReadOnly, null);
                }

                // /world files from WorldFileDef
                for (int i = 0; i < ctx.Database.worldFiles.Count; i++)
                {
                    var wf = ctx.Database.worldFiles[i];
                    if (wf == null || string.IsNullOrWhiteSpace(wf.path)) continue;
                    string norm = GameDatabase.NormalizePath(wf.path);
                    string text = ctx.Loop.FileEdits.TryGet(norm, out var edited) ? edited : (wf.initialContent ?? "");
                    files[norm] = (text, wf.kind, wf);
                }

                // /note read-only mirror
                var sb = new StringBuilder();
                sb.AppendLine($"[NotE] caps: {string.Join(", ", ctx.Persistent.Note.Caps)}");
                sb.AppendLine($"tags: {ctx.Persistent.Note.Tags.Count}, contacts: {ctx.Persistent.Note.Contacts.Count}, carried: {ctx.Persistent.Note.CarriedItems.Count}/{ctx.CarrySlotCount}");
                files["/note/index.txt"] = (sb.ToString(), FileKind.ReadOnly, null);

                foreach (var tagId in ctx.Persistent.Note.Tags)
                {
                    var tag = ctx.Database.FindTag(tagId);
                    if (tag == null) continue;
                    files["/note/" + tag.id + ".note"] = ($"{tag.title}\n{tag.text}\n", FileKind.ReadOnly, null);
                }
            }

            // Custom player-edited non-world files in /home
            foreach (var kv in ctx.Loop.FileEdits.Edits)
            {
                if (!files.ContainsKey(kv.Key))
                    files[kv.Key] = (kv.Value, FileKind.Editable, null);
            }

            return files;
        }

        public bool DirectoryExists(string rawPath)
        {
            string norm = ResolvePath(rawPath);
            if (norm == "/" || norm == "/home" || norm == ctx.HomeDir || norm == "/apps" || norm == "/world" || norm == "/note")
                return true;
            string prefix = norm + "/";
            foreach (var key in BuildSnapshot().Keys)
                if (key.StartsWith(prefix, StringComparison.OrdinalIgnoreCase))
                    return true;
            return false;
        }

        public bool FileExists(string rawPath)
        {
            string norm = ResolvePath(rawPath);
            return BuildSnapshot().ContainsKey(norm);
        }

        public List<VfsEntry> ListDir(string rawPath, out string error)
        {
            error = null;
            string norm = ResolvePath(rawPath);
            if (!DirectoryExists(norm))
            {
                error = $"ls: cannot access '{rawPath}': No such file or directory";
                return null;
            }

            var snapshot = BuildSnapshot();
            var dirs = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var entries = new List<VfsEntry>();

            if (norm == "/")
            {
                dirs.Add("home");
                dirs.Add("apps");
                dirs.Add("world");
                dirs.Add("note");
            }
            else if (norm == "/home")
            {
                dirs.Add(ctx.EffectiveUserName);
            }

            string prefix = norm == "/" ? "/" : norm + "/";
            foreach (var kv in snapshot)
            {
                if (!kv.Key.StartsWith(prefix, StringComparison.OrdinalIgnoreCase)) continue;
                string rest = kv.Key.Substring(prefix.Length);
                int slash = rest.IndexOf('/');
                if (slash >= 0)
                {
                    dirs.Add(rest.Substring(0, slash));
                }
                else
                {
                    entries.Add(new VfsEntry
                    {
                        Name = rest,
                        FullPath = kv.Key,
                        IsDir = false,
                        Kind = kv.Value.kind,
                        SizeBytes = Encoding.UTF8.GetByteCount(kv.Value.content ?? "")
                    });
                }
            }

            foreach (var d in dirs)
            {
                entries.Add(new VfsEntry
                {
                    Name = d,
                    FullPath = norm == "/" ? "/" + d : norm + "/" + d,
                    IsDir = true,
                    Kind = FileKind.ReadOnly,
                    SizeBytes = 0
                });
            }

            entries.Sort((a, b) =>
            {
                if (a.IsDir != b.IsDir) return a.IsDir ? -1 : 1;
                return string.Compare(a.Name, b.Name, StringComparison.OrdinalIgnoreCase);
            });
            return entries;
        }

        public CommandResult ReadFile(string rawPath, GameContext context, out string content, out FileKind kind)
        {
            content = null;
            kind = FileKind.ReadOnly;
            string norm = ResolvePath(rawPath);
            var snapshot = BuildSnapshot();
            if (!snapshot.TryGetValue(norm, out var entry))
            {
                if (DirectoryExists(norm))
                    return CommandResult.Fail($"cat: {rawPath}: Is a directory");
                return CommandResult.Fail($"cat: {rawPath}: No such file or directory");
            }

            content = entry.content;
            kind = entry.kind;
            if (entry.worldDef != null && entry.worldDef.onRead != null && entry.worldDef.onRead.Count > 0)
            {
                if (context.Loop.ReadWorldFiles.Add(norm))
                    EffectRunner.Run(entry.worldDef.onRead, context);
            }
            return CommandResult.Ok(content);
        }

        public CommandResult WriteFile(string rawPath, string newContent, GameContext context)
        {
            string norm = ResolvePath(rawPath);
            if (norm.StartsWith("/note/", StringComparison.OrdinalIgnoreCase) || norm.StartsWith("/apps/", StringComparison.OrdinalIgnoreCase))
                return CommandResult.Fail(norm + ": Permission denied");

            var wf = context.Database != null ? context.Database.FindWorldFile(norm) : null;
            if (wf != null)
            {
                var binding = new WorldFileBinding(wf);
                return binding.OnWrite(newContent, context);
            }

            if (norm.StartsWith(context.HomeDir + "/", StringComparison.OrdinalIgnoreCase))
            {
                context.Loop.FileEdits.Set(norm, newContent ?? "");
                return CommandResult.Ok($"wrote {norm}");
            }

            return CommandResult.Fail(norm + ": Permission denied");
        }

        public List<string> CompletePath(string partial)
        {
            var results = new List<string>();
            string raw = partial ?? "";
            int lastSlash = raw.LastIndexOf('/');
            string dirPart = lastSlash >= 0 ? raw.Substring(0, lastSlash + 1) : "";
            string namePrefix = lastSlash >= 0 ? raw.Substring(lastSlash + 1) : raw;
            string lookupDir = string.IsNullOrEmpty(dirPart) ? ctx.Loop.CurrentDir : dirPart;
            var entries = ListDir(lookupDir, out _);
            if (entries == null) return results;
            for (int i = 0; i < entries.Count; i++)
            {
                if (entries[i].Name.StartsWith(namePrefix, StringComparison.OrdinalIgnoreCase))
                    results.Add(dirPart + entries[i].Name + (entries[i].IsDir ? "/" : ""));
            }
            return results;
        }
    }
}
