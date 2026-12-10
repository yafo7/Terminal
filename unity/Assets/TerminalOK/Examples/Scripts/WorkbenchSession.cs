using System.Collections.Generic;
using UnityEngine;

namespace TerminalOK.Examples
{
    public enum Cartridge { Prism, Rain, Sun, Cold, Time, WindEast, WindWest, Moon }

    // Bays: 0 color (prism), 1 weather (rain / sun), 2 air (cold / wind east / wind west), 3 time (hourglass / moon).
    // Only visited moments exist. Hardware stays on the desk when the clock travels.
    public static class WorkbenchSession
    {
        public struct Moment { public float hour, x; public bool left; }
        static readonly List<Moment> moments = new List<Moment>();
        public static readonly List<Cartridge> Log = new List<Cartridge>();
        public static bool ColorOn { get; private set; }
        public static Cartridge? Weather { get; private set; }
        public static Cartridge? Air { get; private set; }
        public static Cartridge? Dial { get; private set; }
        public static bool Cold => Air == Cartridge.Cold;
        public static bool Clock => Dial == Cartridge.Time;
        public static bool Moon => Dial == Cartridge.Moon;
        public static int Wind => Air == Cartridge.WindEast ? 1 : Air == Cartridge.WindWest ? -1 : 0;
        public static float Hour { get; private set; }
        public static float CatX { get; private set; }
        public static bool CatLeft { get; private set; }
        public static bool Visited { get; private set; }
        public static int Index { get; private set; }
        public static int Count => moments.Count;
        public static bool Wet => Weather == Cartridge.Rain;
        public static bool AnyInserted => ColorOn || Weather.HasValue || Air.HasValue || Dial.HasValue;
        public static void SetHour(float hour) { Hour = Mathf.Repeat(hour, 24); }

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)]
        static void Reset()
        {
            ColorOn = true; Weather = Air = Dial = null;
            Hour = 10; CatX = 0; CatLeft = false; Visited = false;
            moments.Clear(); Index = -1; Log.Clear();
        }

        public static int Bay(Cartridge part)
        {
            switch (part) {
                case Cartridge.Prism: return 0;
                case Cartridge.Rain: case Cartridge.Sun: return 1;
                case Cartridge.Cold: case Cartridge.WindEast: case Cartridge.WindWest: return 2;
                default: return 3;
            }
        }

        public static bool Has(Cartridge part)
        {
            switch (Bay(part)) {
                case 0: return ColorOn;
                case 1: return Weather == part;
                case 2: return Air == part;
                default: return Dial == part;
            }
        }
        public static void Set(Cartridge part, bool inserted)
        {
            switch (Bay(part)) {
                case 0: ColorOn = inserted; break;
                case 1: if (inserted) Weather = part; else if (Weather == part) Weather = null; break;
                case 2: if (inserted) Air = part; else if (Air == part) Air = null; break;
                default: if (inserted) Dial = part; else if (Dial == part) Dial = null; break;
            }
            if (inserted) Log.Add(part);
        }
        public static void Clear() { ColorOn = false; Weather = Air = Dial = null; }

        public static void Arrive(float spawn)
        {
            if (Visited) return;
            Visited = true; CatX = spawn; Remember();
        }
        public static void Advance(float seconds, float hoursPerSecond, float x, bool left)
        {
            Hour = Mathf.Repeat(Hour + seconds * hoursPerSecond, 24);
            CatX = x; CatLeft = left;
        }
        public static void Remember()
        {
            if (!Visited) return;
            if (Index >= 0 && Mathf.Abs(moments[Index].hour - Hour) < .001f &&
                Mathf.Abs(moments[Index].x - CatX) < .001f && moments[Index].left == CatLeft) return;
            moments.Add(new Moment { hour = Hour, x = CatX, left = CatLeft });
            Index = moments.Count - 1;
        }
        public static bool Travel(int offset)
        {
            int next = Index + offset;
            if (!Clock || next < 0 || next >= Count) return false;
            Index = next;
            var moment = moments[Index];
            Hour = moment.hour; CatX = moment.x; CatLeft = moment.left;
            return true;
        }

        // Save support.
        public static int[] Export() => new[] { ColorOn ? 1 : 0, Weather.HasValue ? (int)Weather : -1, Air.HasValue ? (int)Air : -1,
            Dial.HasValue ? (int)Dial : -1, Visited ? 1 : 0, CatLeft ? 1 : 0 };
        public static void Import(int[] v, float hour, float catX)
        {
            if (v == null || v.Length < 6) return;
            ColorOn = v[0] == 1;
            Weather = v[1] < 0 ? (Cartridge?)null : (Cartridge)v[1];
            Air = v[2] < 0 ? (Cartridge?)null : (Cartridge)v[2];
            Dial = v[3] < 0 ? (Cartridge?)null : (Cartridge)v[3];
            Visited = v[4] == 1; CatLeft = v[5] == 1; Hour = hour; CatX = catX;
            moments.Clear(); Index = -1; if (Visited) Remember();
        }
    }
}
