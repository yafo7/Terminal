using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.UI;

namespace TerminalOK.Examples
{
    public sealed class IslandWish : MonoBehaviour
    {
        public CoastCat cat;
        public SpriteRenderer[] rooms;
        public Transform sister, brother, pillar, gate, town;
        public RectTransform canvas, speech;
        public Image key, picture;
        public AudioSource voice;
        public AudioClip[] lines;
        public Sprite[] pictures;
        public float reach = 1.4f;
        enum Exchange { None, Wish, Arrival, Greeting, Barrier }
        Exchange exchange;
        int line;
        Vector3 sisterStart, brotherStart;
        public bool Paused => exchange != Exchange.None;

        void Start()
        {
            IslandSession.OpenEyes();
            sisterStart = sister.position;
            brotherStart = brother.position;
            PositionChildren();
            gate.gameObject.SetActive(!IslandSession.PassageOpen);
            speech.gameObject.SetActive(false);
        }
        public float Limit(float x)
        {
            float end = rooms[rooms.Length - 1].bounds.max.x - .25f;
            if (!IslandSession.PassageOpen && cat.transform.position.x < gate.position.x)
                end = gate.position.x - .36f;
            return Mathf.Clamp(x, rooms[0].bounds.min.x + .25f, end);
        }
        public SpriteRenderer RoomAt(float x)
        {
            for (int i = 0; i < rooms.Length - 1; i++)
                if (x < rooms[i].bounds.max.x) return rooms[i];
            return rooms[rooms.Length - 1];
        }
        void Update()
        {
            var target = Nearest();
            key.enabled = !Paused && target && (target == pillar || !Walking);
            if (key.enabled) {
                PlaceAbove(key.rectTransform,target);
                float pulse = 1 + .10f * Mathf.Sin(Time.time * 3.5f);
                key.rectTransform.localScale = Vector3.one * pulse;
            }
            if (WorldInput.Active && Input.GetKeyDown(KeyCode.E)) Interact();
            // Harness changes the weather from the desktop; the barrier follows at once.
            if (!Paused && gate.gameObject.activeSelf == IslandSession.PassageOpen) gate.gameObject.SetActive(!IslandSession.PassageOpen);
            if (IslandSession.PassageOpen && !IslandSession.Crossed && !Paused) {
                IslandSession.WalkDistance = Mathf.MoveTowards(IslandSession.WalkDistance,
                    town.position.x - sisterStart.x, 2.25f * Time.deltaTime);
                PositionChildren();
                if (sister.position.x >= town.position.x - .01f) IslandSession.Crossed = true;
            }
            if (Paused) PlaceAbove(speech, Speaker());
        }
        bool Walking => IslandSession.PassageOpen && !IslandSession.Crossed;
        void PositionChildren()
        {
            float d = IslandSession.WalkDistance;
            float bob = Walking ? .033f * Mathf.Abs(Mathf.Sin(d * 7f)) : 0;
            sister.position = sisterStart + new Vector3(d,bob,0);
            brother.position = brotherStart + new Vector3(d,bob,0);
        }
        void PlaceAbove(RectTransform anchor, Transform item)
        {
            float h = item == gate ? 1.08f : item == brother ? 1.30f : 1.59f;
            var screen = cat.view.WorldToScreenPoint(item.position + Vector3.up*h);
            RectTransformUtility.ScreenPointToLocalPointInRectangle(canvas,screen,cat.view,out var p);
            anchor.anchoredPosition = p;
        }
        Transform Nearest()
        {
            Transform nearest=null; float distance=reach;
            if (!Walking) { Consider(sister,ref nearest,ref distance); Consider(brother,ref nearest,ref distance); }
            if (WorldHost.Instance == null || IslandSession.Has("lastwalk")) Consider(pillar,ref nearest,ref distance);
            if(gate.gameObject.activeSelf) Consider(gate,ref nearest,ref distance);
            return nearest;
        }
        void Consider(Transform item,ref Transform nearest,ref float distance)
        {
            if (RoomAt(item.position.x) != cat.panorama) return;
            float dx=Mathf.Abs(cat.transform.position.x-item.position.x);
            if(dx<distance) { nearest=item; distance=dx; }
        }
        public void Interact()
        {
            if (Paused) {
                int count = exchange == Exchange.Wish ? 3 : exchange == Exchange.Arrival ? 2 : 1;
                if (++line < count) { ShowLine(); return; }
                if (exchange == Exchange.Wish) IslandSession.HeardWish = true;
                if (exchange == Exchange.Arrival) IslandSession.Thanked = true;
                exchange=Exchange.None;
                voice.Stop(); speech.gameObject.SetActive(false);
                gate.gameObject.SetActive(!IslandSession.PassageOpen);
                return;
            }
            var target=Nearest();
            if (!target) return;
            if (target==pillar) {
                WorkbenchSession.Remember();
                if (IslandSession.Has("lastwalk")) {
                    IslandSession.Mark("lastwalk.done"); IslandSession.Save();
                    if (WorldHost.Instance == null) SceneManager.LoadScene("Wish_Terminal");
                    else { speech.gameObject.SetActive(true); picture.sprite = pictures[pictures.Length - 1]; PlaceAbove(speech, cat.transform); }
                    return;
                }
                if (WorldHost.Instance != null) return;
                IslandSession.Save(); SceneManager.LoadScene("Wish_Desktop"); return;
            }
            exchange = target==gate ? Exchange.Barrier : IslandSession.Thanked ? Exchange.Greeting :
                IslandSession.Crossed ? Exchange.Arrival : Exchange.Wish;
            line=0; key.enabled=false; speech.gameObject.SetActive(true); ShowLine();
        }
        int LineId => exchange == Exchange.Barrier ? 6 : exchange == Exchange.Greeting ? 5 :
            exchange == Exchange.Arrival ? 3 + line : line;
        Transform Speaker() => exchange == Exchange.Barrier ? gate : LineId == 1 || LineId == 3 ? brother : sister;
        void ShowLine()
        {
            int id=LineId;
            picture.sprite=pictures[id];
            PlaceAbove(speech,Speaker());
            voice.Stop();
            if (id<lines.Length) { voice.clip=lines[id]; voice.Play(); }
        }
    }
}
