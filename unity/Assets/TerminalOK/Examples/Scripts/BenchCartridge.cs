using UnityEngine;
using UnityEngine.EventSystems;

namespace TerminalOK.Examples
{
    public sealed class BenchCartridge : MonoBehaviour, IPointerEnterHandler, IPointerExitHandler,
        IPointerClickHandler, IBeginDragHandler, IDragHandler, IEndDragHandler
    {
        public Cartridge kind;
        public RectTransform home;
        public WorkbenchDesktop board;
        RectTransform card, layer;
        Vector2 grab;
        bool dragging, hover, moved;
        float impulse;
        Vector3 baseScale;
        RectTransform Bay => board.bays[WorkbenchSession.Bay(kind)];
        void Awake()
        {
            card = (RectTransform)transform;
            layer = (RectTransform)card.parent;
            baseScale=card.localScale;
        }
        Vector3 Rest => layer.InverseTransformPoint((WorkbenchSession.Has(kind) ? Bay : home).position);
        void OnEnable() { card.localPosition=Rest; }
        void OnDisable() { if(dragging && board.isActiveAndEnabled) board.Guide(-1); dragging=false; hover=false; }
        public void OnPointerEnter(PointerEventData e) { hover=true; board.Inspect(kind); }
        public void OnPointerExit(PointerEventData e) { hover=false; }
        public void OnPointerClick(PointerEventData e)
        {
            if (e.button != PointerEventData.InputButton.Left || moved) return;
            Set(!WorkbenchSession.Has(kind));
        }
        void Set(bool installed) { board.Inspect(kind); WorkbenchSession.Set(kind,installed); impulse=1; board.Refresh(); }
        Vector2 Local(Vector2 point, Camera camera)
        {
            RectTransformUtility.ScreenPointToLocalPointInRectangle(layer,point,camera,out var p);
            return p;
        }
        public void OnBeginDrag(PointerEventData e)
        {
            if (e.button!=PointerEventData.InputButton.Left) return;
            dragging=true; moved=true; grab=(Vector2)card.localPosition-Local(e.pressPosition,e.pressEventCamera);
            board.Guide(WorkbenchSession.Bay(kind));
            card.SetAsLastSibling();
        }
        public void OnDrag(PointerEventData e) { if (dragging) card.localPosition=Local(e.position,e.pressEventCamera)+grab; }
        public void OnEndDrag(PointerEventData e)
        {
            if (!dragging) return;
            dragging=false;
            board.Guide(-1);
            Drop(e.position,e.pressEventCamera);
        }
        public void Drop(Vector2 point, Camera camera)
        {
            if (RectTransformUtility.RectangleContainsScreenPoint(Bay,point,camera)) Set(true);
            else if (WorkbenchSession.Has(kind) &&
                RectTransformUtility.RectangleContainsScreenPoint(board.tray,point,camera)) Set(false);
        }
        void LateUpdate()
        {
            if (!dragging && !Input.GetMouseButton(0)) moved=false;
            float dt=Time.unscaledDeltaTime;
            float ease=1-Mathf.Exp(-22*dt);
            impulse=Mathf.MoveTowards(impulse,0,dt*4);
            if (!dragging) card.localPosition=Vector3.Lerp(card.localPosition,Rest+Vector3.up*(hover?3:0),ease);
            float scale=(dragging?1.09f:hover?1.035f:1f)+Mathf.Sin(impulse*Mathf.PI)*.055f;
            card.localScale=Vector3.Lerp(card.localScale,baseScale*scale,ease);
            card.localRotation=Quaternion.Lerp(card.localRotation,Quaternion.Euler(0,0,dragging?-4:0),ease);
        }
    }
}
