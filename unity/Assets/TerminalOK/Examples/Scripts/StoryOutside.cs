using System;
using System.IO;
using System.Text;
using UnityEngine;
#if UNITY_STANDALONE_WIN && !UNITY_EDITOR
using System.Runtime.InteropServices;
#endif

namespace TerminalOK.Examples
{
    // Everything that reaches outside the game window. Only the game's own folder is ever written.
    public static class StoryOutside
    {
        static string root;
        public static string Root
        {
            get {
                if (root != null) return root;
                if (!string.IsNullOrEmpty(IslandSession.TestDir)) { root = Path.Combine(IslandSession.TestDir, "outside"); Directory.CreateDirectory(root); return root; }
                try {
                    string docs = Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments);
                    root = Path.Combine(docs, "My Games", "Terminal OK");
                    Directory.CreateDirectory(root);
                    string probe = Path.Combine(root, ".probe");
                    File.WriteAllText(probe, ""); File.Delete(probe);
                } catch {
                    root = Path.Combine(Application.persistentDataPath, "Terminal OK");
                    Directory.CreateDirectory(root);
                }
                return root;
            }
        }
        // Validation redirects the folder so tests never touch the real Documents folder.
        public static void Redirect(string path) { root = path; Directory.CreateDirectory(path); }

        public static string PathOf(params string[] parts) => Path.Combine(Root, Path.Combine(parts));
        public static string Door => PathOf("门外");
        public static string Home => PathOf("家");
        public static string OkbAtDoor => Path.Combine(Door, "okb");
        public static string OkbAtHome => Path.Combine(Home, "okb");

        public static bool Write(string relative, string content)
        {
            try {
                string full = PathOf(relative);
                Directory.CreateDirectory(Path.GetDirectoryName(full));
                File.WriteAllText(full, content.Replace("\n", "\r\n"), new UTF8Encoding(true));
                return true;
            } catch (Exception e) { Debug.LogWarning(e.Message); return false; }
        }
        public static void Open(string folder)
        {
            Directory.CreateDirectory(folder);
            if (!string.IsNullOrEmpty(IslandSession.TestDir)) return;
            Application.OpenURL("file:///" + folder.Replace('\\', '/'));
        }

        // Okb is somewhere under the root, but not where she should be.
        public static string FindOkbElsewhere()
        {
            try {
                foreach (var dir in Directory.GetDirectories(Root, "*", SearchOption.AllDirectories))
                    if (File.Exists(Path.Combine(dir, "okb.png")) && dir != OkbAtDoor && dir != OkbAtHome) return dir;
            } catch { }
            return null;
        }

        public static string ReplyFirstLine()
        {
            string file = Path.Combine(OkbAtHome, "回信.txt");
            if (!File.Exists(file)) return "";
            try {
                var bytes = File.ReadAllBytes(file);
                string text;
                try { text = new UTF8Encoding(false, true).GetString(bytes); }
                catch {
                    try { text = Encoding.GetEncoding(936).GetString(bytes); } catch { text = Encoding.Default.GetString(bytes); }
                }
                foreach (var raw in text.Replace("\r", "").Split('\n')) {
                    var line = raw.Trim().TrimStart('\uFEFF');
                    if (line.Length == 0) continue;
                    var clean = new StringBuilder();
                    foreach (char c in line) if (!char.IsControl(c)) clean.Append(c);
                    string s = clean.ToString();
                    return s.Length > 40 ? s.Substring(0, 40) : s;
                }
            } catch { }
            return "";
        }

        // Clipboard: remember what the player had, and give it back afterwards.
        static string saved;
        static bool holding;
        public static void Hand(string value)
        {
            if (!string.IsNullOrEmpty(IslandSession.TestDir)) return;
            if (!holding) { saved = GUIUtility.systemCopyBuffer; holding = true; }
            GUIUtility.systemCopyBuffer = value;
        }
        public static void Restore()
        {
            if (!holding) return;
            GUIUtility.systemCopyBuffer = saved ?? "";
            holding = false;
        }

#if UNITY_STANDALONE_WIN && !UNITY_EDITOR
        [DllImport("user32.dll")] static extern IntPtr GetActiveWindow();
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool SetWindowTextW(IntPtr hWnd, string text);
#endif
        public static void Title(string text)
        {
#if UNITY_STANDALONE_WIN && !UNITY_EDITOR
            try { var w = GetActiveWindow(); if (w != IntPtr.Zero) SetWindowTextW(w, text); } catch { }
#endif
        }
        public static string MachineName
        {
            get { try { return Environment.MachineName; } catch { return "home"; } }
        }
    }
}
