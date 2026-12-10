using System.Collections;
using UnityEngine;
using UnityEngine.EventSystems;

namespace TerminalOK.Examples
{
    // A draggable desktop file icon (junk cache, wishes parcel, note, wallpaper swatch, or wish keepsake).
    public sealed class DesktopFile : MonoBehaviour, IPointerDownHandler, IBeginDragHandler, IDragHandler, IEndDragHandler, IPointerClickHandler
    {
        public string id, kind;
        public int wishIndex;
        public Sprite previewSprite;
        public DesktopShell shell;

        RectTransform Rt => (RectTransform)transform;
        Vector2 dragStartPos, returnPos;
        bool dragging, moved, returning, swallowing;

        bool ShouldExist()
        {
            if (swallowing) return true;
            switch (kind) {
                case "junk": return !IslandSession.Has("trash." + id);
                case "parcel": return IslandSession.WishesPacked && !IslandSession.Has("wishes.sent");
                case "keepsake": return wishIndex > 0 && IslandSession.Has("wish" + wishIndex + ".done");
                default: return true;
            }
        }
        void Update()
        {
            if (!dragging && !returning && !swallowing) {
                bool on = ShouldExist();
                if (gameObject.activeSelf != on) gameObject.SetActive(on);
            }
            if (returning) {
                Rt.anchoredPosition = Vector2.Lerp(Rt.anchoredPosition, returnPos, 1 - Mathf.Exp(-14 * Time.unscaledDeltaTime));
                Rt.localScale = Vector3.Lerp(Rt.localScale, Vector3.one, 1 - Mathf.Exp(-14 * Time.unscaledDeltaTime));
                if (Vector2.Distance(Rt.anchoredPosition, returnPos) < 1f) { Rt.anchoredPosition = returnPos; Rt.localScale = Vector3.one; returning = false; }
            }
        }
        public void RefreshVisibility()
        {
            if (!dragging && !returning && !swallowing) gameObject.SetActive(ShouldExist());
        }

        public void OnPointerDown(PointerEventData e) { moved = false; }
        public void OnBeginDrag(PointerEventData e)
        {
            if (swallowing) return;
            dragging = true; returning = false;
            dragStartPos = Rt.anchoredPosition;
            Rt.SetAsLastSibling();
            Rt.localScale = Vector3.one * 1.12f;
        }
        public void OnDrag(PointerEventData e)
        {
            if (!dragging) return;
            var parent = (RectTransform)Rt.parent;
            RectTransformUtility.ScreenPointToLocalPointInRectangle(parent, e.position, e.pressEventCamera, out var now);
            RectTransformUtility.ScreenPointToLocalPointInRectangle(parent, e.position - e.delta, e.pressEventCamera, out var prev);
            Rt.anchoredPosition += now - prev;
            if (Vector2.Distance(Rt.anchoredPosition, dragStartPos) > 8) moved = true;
            DesktopTrash.Instance?.SetHover(DesktopTrash.Instance.Contains(e.position, e.pressEventCamera));
        }
        public void OnEndDrag(PointerEventData e)
        {
            if (!dragging) return;
            dragging = false;
            var trash = DesktopTrash.Instance;
            if (trash && trash.Contains(e.position, e.pressEventCamera)) {
                DropInTrash();
                return;
            }
            trash?.SetHover(false);
            Rt.localScale = Vector3.one;
        }

        public bool DropInTrash()
        {
            var trash = DesktopTrash.Instance;
            if (!trash) return false;
            if (trash.AcceptFile(this)) {
                StartCoroutine(Swallow(trash.Area.position));
                return true;
            }
            returnPos = dragStartPos == Vector2.zero ? Rt.anchoredPosition : dragStartPos;
            returning = true;
            return false;
        }
        IEnumerator Swallow(Vector3 intoWorld)
        {
            swallowing = true;
            Vector3 start = Rt.position;
            for (float t = 0; t < 1; t += Time.unscaledDeltaTime / .18f) {
                Rt.position = Vector3.Lerp(start, intoWorld, t * t);
                Rt.localScale = Vector3.one * (1 - t);
                yield return null;
            }
            swallowing = false;
            Rt.localScale = Vector3.one;
            gameObject.SetActive(false);
        }

        public void OnPointerClick(PointerEventData e)
        {
            if (moved || swallowing) return;
            GetComponent<UIPop>()?.Play();
            if (kind == "theme") { shell.CycleTheme(); return; }
            if ((kind == "note" || kind == "keepsake") && previewSprite) { shell.ShowPreview(previewSprite); return; }
            if (kind == "parcel") { shell.ToastOkb("这是叠起来的十八万条旧愿望。"); return; }
            if (kind == "junk") shell.ToastOkb("旧的临时缓存，可以拖进垃圾桶清掉。");
        }
    }
}
