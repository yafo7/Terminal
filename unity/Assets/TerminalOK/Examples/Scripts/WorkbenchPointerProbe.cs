#if UNITY_EDITOR
using UnityEngine;
using UnityEngine.EventSystems;

namespace TerminalOK.Examples.Editor
{
    // Used only by the explicit Play Mode check to exercise Unity's full pointer dispatch.
    public sealed class WorkbenchPointerProbe : BaseInput
    {
        public Vector2 position;
        public bool down,up,held;
        public override bool mousePresent => true;
        public override Vector2 mousePosition => position;
        public override bool touchSupported => false;
        public override bool GetMouseButton(int button) => button==0 && held;
        public override bool GetMouseButtonDown(int button) => button==0 && down;
        public override bool GetMouseButtonUp(int button) => button==0 && up;
        public static void Drag(Vector2 start,Vector2 finish)
        {
            var module=EventSystem.current.GetComponent<StandaloneInputModule>();
            var original=module.inputOverride;
            var probe=module.gameObject.AddComponent<WorkbenchPointerProbe>();
            try {
                module.inputOverride=probe;
                probe.position=start; probe.down=true; probe.held=true; module.Process();
                probe.down=false;
                for(int i=1;i<=8;i++) { probe.position=Vector2.Lerp(start,finish,i/8f);module.Process(); }
                probe.held=false;probe.up=true;module.Process();
            }
            finally { module.inputOverride=original;Destroy(probe); }
        }
    }
}

#endif
