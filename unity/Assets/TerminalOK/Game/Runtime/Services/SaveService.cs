using System;
using System.IO;
using TerminalOK.Game.Core;
using UnityEngine;

namespace TerminalOK.Game.Runtime
{
    public sealed class SaveService : MonoBehaviour
    {
        string saveDir;

        public string SaveDirectory
        {
            get
            {
                if (!string.IsNullOrEmpty(saveDir)) return saveDir;
                string testDir = Environment.GetEnvironmentVariable("TERMINALOK_TEST");
                saveDir = string.IsNullOrEmpty(testDir) ? Application.persistentDataPath : Path.Combine(testDir, "save");
                Directory.CreateDirectory(saveDir);
                return saveDir;
            }
        }

        string LoopPath => Path.Combine(SaveDirectory, "loop.json");
        string NotePath => Path.Combine(SaveDirectory, "note.json");
        string SettingsPath => Path.Combine(SaveDirectory, "settings.json");

        public bool HasLoopSave => File.Exists(LoopPath);
        public bool HasPersistentSave => File.Exists(NotePath);

        public void RedirectForTest(string path)
        {
            saveDir = path;
            Directory.CreateDirectory(saveDir);
        }

        public LoopState LoadLoop()
        {
            if (!File.Exists(LoopPath)) return null;
            try { return SaveDataCodec.DeserializeLoop(File.ReadAllText(LoopPath)); }
            catch (Exception e) { Debug.LogWarning("[SaveService] LoadLoop failed: " + e.Message); return null; }
        }

        public PersistentState LoadPersistent()
        {
            if (!File.Exists(NotePath)) return null;
            try { return SaveDataCodec.DeserializePersistent(File.ReadAllText(NotePath)); }
            catch (Exception e) { Debug.LogWarning("[SaveService] LoadPersistent failed: " + e.Message); return null; }
        }

        public SettingsData LoadSettings()
        {
            if (!File.Exists(SettingsPath)) return new SettingsData();
            try { return SaveDataCodec.DeserializeSettings(File.ReadAllText(SettingsPath)); }
            catch { return new SettingsData(); }
        }

        public void SaveLoop(LoopState state)
        {
            if (state == null) return;
            try { File.WriteAllText(LoopPath, SaveDataCodec.SerializeLoop(state)); }
            catch (Exception e) { Debug.LogWarning("[SaveService] SaveLoop failed: " + e.Message); }
        }

        public void SavePersistent(PersistentState state)
        {
            if (state == null) return;
            try { File.WriteAllText(NotePath, SaveDataCodec.SerializePersistent(state)); }
            catch (Exception e) { Debug.LogWarning("[SaveService] SavePersistent failed: " + e.Message); }
        }

        public void SaveSettings(SettingsData settings)
        {
            if (settings == null) return;
            try { File.WriteAllText(SettingsPath, SaveDataCodec.SerializeSettings(settings)); }
            catch (Exception e) { Debug.LogWarning("[SaveService] SaveSettings failed: " + e.Message); }
        }

        public void SaveAll(GameContext ctx)
        {
            if (ctx == null) return;
            SaveLoop(ctx.Loop);
            SavePersistent(ctx.Persistent);
            SaveSettings(ctx.Settings);
        }

        public void ClearLoopOnly()
        {
            try { if (File.Exists(LoopPath)) File.Delete(LoopPath); }
            catch (Exception e) { Debug.LogWarning(e.Message); }
        }

        public void WipeAll()
        {
            try
            {
                if (File.Exists(LoopPath)) File.Delete(LoopPath);
                if (File.Exists(NotePath)) File.Delete(NotePath);
            }
            catch (Exception e) { Debug.LogWarning(e.Message); }
        }
    }
}
