using UnityEngine;

namespace TerminalOK.Game.Runtime
{
    public static class GameFonts
    {
        static Font monoFont;
        static Font uiFont;
        static Font handFont;

        public static Font Mono
        {
            get
            {
                if (monoFont == null)
                    monoFont = Font.CreateDynamicFontFromOSFont(
                        new[] { "Consolas", "Microsoft YaHei", "SimHei", "Noto Sans CJK SC", "Arial Unicode MS" }, 22);
                return monoFont;
            }
        }

        public static Font UI
        {
            get
            {
                if (uiFont == null)
                    uiFont = Font.CreateDynamicFontFromOSFont(
                        new[] { "Microsoft YaHei", "PingFang SC", "SimHei", "Noto Sans CJK SC", "Arial" }, 20);
                return uiFont;
            }
        }

        public static Font Hand
        {
            get
            {
                if (handFont == null)
                    handFont = Font.CreateDynamicFontFromOSFont(
                        new[] { "KaiTi", "FangSong", "Segoe Print", "Microsoft YaHei", "SimHei" }, 19);
                return handFont;
            }
        }

        public static AudioClip MakeTone(string name, float freqA, float freqB, float duration, float gain)
        {
            int sampleRate = 24000;
            int count = Mathf.Max(64, (int)(sampleRate * duration));
            var data = new float[count];
            for (int i = 0; i < count; i++)
            {
                float t = i / (float)sampleRate;
                float env = Mathf.Min(1f, i / 90f) * Mathf.Exp(-t * (4.5f / Mathf.Max(0.05f, duration)));
                float f = t < duration * 0.45f ? freqA : freqB;
                data[i] = gain * Mathf.Sin(2f * Mathf.PI * f * t) * env;
            }
            var clip = AudioClip.Create(name, count, 1, sampleRate, false);
            clip.SetData(data, 0);
            return clip;
        }

        public static AudioClip MakeNoise(string name, float duration, float gain)
        {
            int sampleRate = 24000;
            int count = Mathf.Max(64, (int)(sampleRate * duration));
            var data = new float[count];
            uint seed = 0x51A7E21u;
            for (int i = 0; i < count; i++)
            {
                seed = seed * 1664525u + 1013904223u;
                float n = ((seed >> 9) / (float)0x7FFFFF) * 2f - 1f;
                float t = i / (float)count;
                float env = Mathf.Sin(Mathf.PI * t);
                data[i] = n * gain * env;
            }
            var clip = AudioClip.Create(name, count, 1, sampleRate, false);
            clip.SetData(data, 0);
            return clip;
        }

        public static AudioClip MakePaperSlap()
        {
            return MakeNoise("PaperSlap", 0.08f, 0.14f);
        }
    }
}
