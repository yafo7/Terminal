using System;
using System.IO;
using System.Text;
using TerminalOK.Game.Core;
using UnityEngine;

namespace TerminalOK.Game.Runtime
{
    // Safe Meta bridge: read-only username, confirmed writes strictly under Documents\My Games\Terminal OK\outside,
    // and 1s read-only polling of Documents\My Games\Terminal OK\inbox (<=4KB plain text, never executed).
    public sealed class MetaBridge : MonoBehaviour
    {
        public float pollIntervalSeconds = 1f;
        const int MaxInboxBytes = 4096;

        string rootDir;
        float pollTimer;
        GameContext ctx;

        public string PendingOutsideFile { get; private set; }
        public string PendingOutsideContent { get; private set; }
        public bool HasPendingWrite => !string.IsNullOrEmpty(PendingOutsideFile);

        public event Action<string, string, string> WriteConfirmationRequested;
        public event Action<MetaInboxEntry> InboxEntryConsumed;

        public string RootDir
        {
            get
            {
                if (!string.IsNullOrEmpty(rootDir)) return rootDir;
                string testDir = Environment.GetEnvironmentVariable("TERMINALOK_TEST");
                if (!string.IsNullOrEmpty(testDir))
                {
                    rootDir = Path.Combine(testDir, "meta");
                    EnsureSubdirs();
                    return rootDir;
                }
                try
                {
                    string docs = Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments);
                    rootDir = Path.Combine(docs, "My Games", "Terminal OK");
                    EnsureSubdirs();
                    string probe = Path.Combine(rootDir, ".probe");
                    File.WriteAllText(probe, "");
                    File.Delete(probe);
                }
                catch
                {
                    rootDir = Path.Combine(Application.persistentDataPath, "Terminal OK");
                    EnsureSubdirs();
                }
                return rootDir;
            }
        }

        public string OutsideDir => Path.Combine(RootDir, "outside");
        public string InboxDir => Path.Combine(RootDir, "inbox");

        public string RealUserName
        {
            get
            {
                try { return string.IsNullOrWhiteSpace(Environment.UserName) ? "you" : Environment.UserName; }
                catch { return "you"; }
            }
        }

        public void Initialize(GameContext context)
        {
            ctx = context;
            EnsureSubdirs();
        }

        public void RedirectForTest(string path)
        {
            rootDir = path;
            EnsureSubdirs();
        }

        void EnsureSubdirs()
        {
            if (string.IsNullOrEmpty(rootDir)) return;
            Directory.CreateDirectory(rootDir);
            Directory.CreateDirectory(Path.Combine(rootDir, "outside"));
            Directory.CreateDirectory(Path.Combine(rootDir, "inbox"));
        }

        public void RequestOutsideWrite(string relativeFileName, string content, string promptReason)
        {
            if (ctx != null && ctx.Persistent.Meta.WrittenOutsideFiles.Contains(relativeFileName))
                return;
            PendingOutsideFile = SanitizeFileName(relativeFileName);
            PendingOutsideContent = content ?? "";
            string fullPath = Path.Combine(OutsideDir, PendingOutsideFile);
            WriteConfirmationRequested?.Invoke(fullPath, PendingOutsideFile, promptReason ?? "");
        }

        public bool ConfirmPendingWrite(bool allow, out string writtenPath)
        {
            writtenPath = null;
            if (!HasPendingWrite) return false;
            string file = PendingOutsideFile;
            string content = PendingOutsideContent;
            PendingOutsideFile = null;
            PendingOutsideContent = null;
            if (!allow) return false;
            return WriteOutsideDirect(file, content, out writtenPath);
        }

        public bool WriteOutsideDirect(string fileName, string content, out string fullPath)
        {
            EnsureSubdirs();
            string clean = SanitizeFileName(fileName);
            fullPath = Path.Combine(OutsideDir, clean);
            try
            {
                File.WriteAllText(fullPath, (content ?? "").Replace("\n", "\r\n"), new UTF8Encoding(true));
                ctx?.Persistent.Meta.WrittenOutsideFiles.Add(clean);
                return true;
            }
            catch (Exception e)
            {
                Debug.LogWarning("[MetaBridge] Write failed: " + e.Message);
                return false;
            }
        }

        public void OpenFolder(string subFolder)
        {
            EnsureSubdirs();
            string target = string.Equals(subFolder, "inbox", StringComparison.OrdinalIgnoreCase) ? InboxDir : OutsideDir;
            if (!string.IsNullOrEmpty(Environment.GetEnvironmentVariable("TERMINALOK_TEST"))) return;
            Application.OpenURL("file:///" + target.Replace('\\', '/'));
        }

        void Update()
        {
            if (ctx == null || ctx.Database == null) return;
            pollTimer += Time.unscaledDeltaTime;
            if (pollTimer < pollIntervalSeconds) return;
            pollTimer = 0f;
            PollInboxNow();
        }

        public void PollInboxNow()
        {
            if (ctx == null || ctx.Database == null || !Directory.Exists(InboxDir)) return;
            string[] files;
            try { files = Directory.GetFiles(InboxDir); }
            catch { return; }

            for (int i = 0; i < files.Length; i++)
            {
                string file = files[i];
                string ext = Path.GetExtension(file).ToLowerInvariant();
                if (ext != ".contact" && ext != ".item" && ext != ".txt") continue;

                string name = Path.GetFileName(file);
                if (ctx.Persistent.Meta.ConsumedInboxFiles.Contains(name)) continue;

                var fi = new FileInfo(file);
                if (fi.Length > MaxInboxBytes) continue;

                string text = ReadSafeText(file);
                MatchInboxEntry(name, text);
            }
        }

        void MatchInboxEntry(string fileName, string safeText)
        {
            var entries = ctx.Database.metaInboxEntries;
            for (int i = 0; i < entries.Count; i++)
            {
                var entry = entries[i];
                if (entry == null) continue;
                bool nameMatch = !string.IsNullOrEmpty(entry.fileName) &&
                    string.Equals(fileName, entry.fileName, StringComparison.OrdinalIgnoreCase);
                bool tokenMatch = !string.IsNullOrEmpty(entry.expectedToken) &&
                    safeText.IndexOf(entry.expectedToken, StringComparison.OrdinalIgnoreCase) >= 0;

                if (!nameMatch && !tokenMatch) continue;

                ctx.Persistent.Meta.ConsumedInboxFiles.Add(fileName);
                if (entry.unlockContact != null)
                {
                    new GiveContact { who = entry.unlockContact }.Apply(ctx);
                }
                if (entry.unlockItem != null)
                {
                    new GiveItem { item = entry.unlockItem }.Apply(ctx);
                }
                if (entry.unlockTag != null)
                {
                    new GiveTag { tag = entry.unlockTag }.Apply(ctx);
                }
                InboxEntryConsumed?.Invoke(entry);
                break;
            }
        }

        public static string ReadSafeText(string path)
        {
            try
            {
                var bytes = File.ReadAllBytes(path);
                if (bytes.Length > MaxInboxBytes) Array.Resize(ref bytes, MaxInboxBytes);
                string raw;
                try { raw = new UTF8Encoding(false, true).GetString(bytes); }
                catch
                {
                    try { raw = Encoding.GetEncoding(936).GetString(bytes); }
                    catch { raw = Encoding.Default.GetString(bytes); }
                }
                var sb = new StringBuilder(raw.Length);
                for (int i = 0; i < raw.Length; i++)
                {
                    char c = raw[i];
                    if (c == '\uFEFF') continue;
                    if (char.IsControl(c) && c != '\n' && c != '\r' && c != '\t') continue;
                    if (c == '<') sb.Append("&lt;");
                    else if (c == '>') sb.Append("&gt;");
                    else sb.Append(c);
                }
                return sb.ToString();
            }
            catch { return ""; }
        }

        static string SanitizeFileName(string raw)
        {
            string name = Path.GetFileName(raw ?? "file.txt");
            foreach (char c in Path.GetInvalidFileNameChars())
                name = name.Replace(c, '_');
            return string.IsNullOrWhiteSpace(name) ? "file.txt" : name;
        }
    }
}
