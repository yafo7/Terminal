using System.Collections.Generic;
using UnityEngine;

namespace TerminalOK.Game.Core
{
    [CreateAssetMenu(fileName = "LoopConfig", menuName = "TerminalOK/Data/LoopConfig")]
    public sealed class LoopConfig : ScriptableObject
    {
        [Header("Loop Time")]
        public int daysPerLoop = 7;
        public int startDay = 1;
        public int startHour = 8;

        [Header("System & Disk")]
        public int diskCapacityKB = 32768; // 32MB
        public int systemBaseKB = 4096;
        public bool resetModulesEachLoop = true;
        public bool skipOpeningAfterFirstLoop = true;
        public bool useRealUsernameInPrompt = true;

        [Header("NotE")]
        public int carrySlotCount = 1;
        public Color nowNoteColor = new Color(0.98f, 0.93f, 0.72f, 1f);
        public Color sevenYearsAgoNoteColor = new Color(0.76f, 0.91f, 0.93f, 1f);
        public Color specialNoteColor = new Color(0.92f, 0.86f, 0.96f, 1f);

        [Header("Collapse & Call FX")]
        public int collapseOmenStartDay = 6;
        public float globalCollapseDuration = 8f;
        public bool showSevenYearsAgoTransitionFx = false;

        [Header("Ending")]
        [SerializeReference] public Condition endingCondition;
        public string endingTitle = "Terminal OK";
        [TextArea(2, 6)] public List<string> endingLines = new List<string>();
    }
}
