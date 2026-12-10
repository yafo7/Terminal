using UnityEngine;
using UnityEngine.UI;

namespace TerminalOK.Examples
{
    public sealed class WorkbenchDesktop : MonoBehaviour
    {
        public RectTransform window, tray;
        public CanvasGroup glass;
        public RectTransform[] bays;
        public Image[] lamps;
        public Button past, future;
        public RectTransform needle, wake;
        public Image timeTrack;
        public RectTransform previewCat;
        public Vector2 coastLimits;
        public BenchCartridge[] parts;
        public bool island;
        public Image inspected;
        bool open;
        float reveal;
        Vector3 wakeOrigin, needleOrigin, windowScale;
        Vector2 windowPosition;
        int count = -1, index = -2;
        bool clock;
        int guidedBay = -1;
        BenchCartridge pressedPart;
        Vector2 pressPoint;
        Camera eventCamera;

        void Start()
        {
            eventCamera=GetComponentInParent<Canvas>().worldCamera;
            if (wake) wakeOrigin = wake.localPosition;
            needleOrigin = needle.localPosition;
            windowPosition = window.anchoredPosition; windowScale = window.localScale;
            window.gameObject.SetActive(false); glass.alpha = 0;
            Refresh();
            if (island && inspected) Inspect(WorkbenchSession.Weather ?? Cartridge.Prism);
        }
        public void Open() { window.gameObject.SetActive(true); open = true; glass.blocksRaycasts = true; Refresh(); }
        public void Close() {
            open = false; pressedPart=null; glass.blocksRaycasts = false;
        }
        void OnApplicationFocus(bool focus) { if (!focus) pressedPart=null; }

        // A fast press and release can both arrive between uGUI's frame samples.
        // Use the queued mouse positions to finish that drop even if no drag frame was sampled.
        void OnGUI()
        {
            if (!open || !glass.blocksRaycasts) return;
            var ev=Event.current;
            if (ev.button!=0 || (ev.rawType!=EventType.MouseDown && ev.rawType!=EventType.MouseUp)) return;
            Vector2 point=new Vector2(ev.mousePosition.x,Screen.height-ev.mousePosition.y);
            if (ev.rawType==EventType.MouseDown)
            {
                pressPoint=point; pressedPart=null;
                foreach (var part in parts)
                    if (RectTransformUtility.RectangleContainsScreenPoint((RectTransform)part.transform,point,eventCamera))
                    { pressedPart=part; break; }
            }
            else
            {
                if (pressedPart && (point-pressPoint).sqrMagnitude>36)
                    pressedPart.Drop(point,eventCamera);
                pressedPart=null;
            }
        }
        public void Earlier() { if(island) { if(WorkbenchSession.Clock) WorkbenchSession.SetHour(9); } else WorkbenchSession.Travel(-1); Refresh(); }
        public void Later() { if(island) { if(WorkbenchSession.Clock) WorkbenchSession.SetHour(21); } else WorkbenchSession.Travel(1); Refresh(); }
        public void Inspect(Cartridge kind)
        {
            if (inspected) inspected.sprite=parts[(int)kind].GetComponent<Image>().sprite;
        }
        public void Guide(int bay) { guidedBay=bay; Refresh(); }
        public void Refresh()
        {
            for (int i=0;i<lamps.Length;i++) {
                bool live = false;
                foreach (var part in parts) if (WorkbenchSession.Bay(part.kind)==i && WorkbenchSession.Has(part.kind)) live=true;
                lamps[i].color = live ? new Color32(255,223,153,255) : new Color32(103,126,116,255);
            }
            clock=WorkbenchSession.Clock; index=WorkbenchSession.Index; count=WorkbenchSession.Count;
            past.interactable = clock && index>0; future.interactable = clock && index+1<count;
            needle.gameObject.SetActive(clock && count>0);
            timeTrack.color = clock ? new Color32(216,189,157,255) : new Color32(132,149,137,255);
            float fraction=count>1 ? (float)index/(count-1) : 0;
            if (island) {
                past.interactable=clock && !IslandSession.Day;
                future.interactable=clock && IslandSession.Day;
                needle.gameObject.SetActive(clock);
                fraction=IslandSession.Day ? 0 : 1;
            }
            needle.localPosition=needleOrigin + Vector3.right * timeTrack.rectTransform.rect.width * fraction;
            if (previewCat)
            {
                previewCat.gameObject.SetActive(WorkbenchSession.Visited);
                float u=Mathf.InverseLerp(coastLimits.x,coastLimits.y,WorkbenchSession.CatX);
                previewCat.anchorMin=previewCat.anchorMax=new Vector2(u,.146f);
                previewCat.localScale=new Vector3(WorkbenchSession.CatLeft?-1:1,1,1);
            }
        }
        void Update()
        {
            if (island && IslandSession.Seeing && (Input.GetKeyDown(KeyCode.E) || !open && Input.GetKeyDown(KeyCode.Escape))) {
                IslandSession.Save();
                UnityEngine.SceneManagement.SceneManager.LoadScene(IslandSession.BodyScene); return;
            }
            if (open && Input.GetKeyDown(KeyCode.Escape)) { Close(); return; }
            float t=Time.unscaledTime;
            if (wake) wake.localPosition=wakeOrigin + new Vector3(Mathf.Sin(t*.40f)*4,Mathf.Sin(t*.53f)*2,0);
            if (!window.gameObject.activeSelf) return;
            if (guidedBay >= 0)
                lamps[guidedBay].color=Color.Lerp(new Color32(244,213,142,255),Color.white,.5f+.5f*Mathf.Sin(t*12));
            reveal=Mathf.MoveTowards(reveal,open?1:0,Time.unscaledDeltaTime*6);
            float e=1-(1-reveal)*(1-reveal);
            window.anchoredPosition=windowPosition+Vector2.down*(1-e)*14;
            window.localScale=windowScale*Mathf.Lerp(.96f,1,e);
            glass.alpha=e;
            if (!open && reveal<=0) window.gameObject.SetActive(false);
        }
    }
}
