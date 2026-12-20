using System;

namespace TerminalOK.Game.Core
{
    public enum EraKind
    {
        Now = 0,
        SevenYearsAgo = 1,
        Special = 2
    }

    public enum FileKind
    {
        ReadOnly = 0,
        Editable = 1,
        Lock = 2
    }

    public enum NoteCap
    {
        Record = 0,
        Carry = 1,
        Rescue = 2
    }

    public enum CallBlock
    {
        None = 0,
        NoContact = 1,
        NoItem = 2,
        NotPresent = 3
    }

    public enum InteractKind
    {
        Observe = 0,
        Pickup = 1,
        UseItem = 2,
        Dialogue = 3,
        Trigger = 4
    }

    public enum DialogueNodeKind
    {
        Line = 0,
        Choice = 1,
        Branch = 2,
        Effect = 3,
        End = 4
    }

    public enum CharacterFate
    {
        Normal = 0,
        Saved = 1,
        Lost = 2
    }

    public enum LoopPhase
    {
        Boot = 0,
        Opening = 1,
        Day = 2,
        Collapse = 3,
        Reset = 4,
        Ending = 5
    }
}
