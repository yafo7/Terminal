using System.Collections;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UI;

namespace TerminalOK.Game.Runtime
{
    // Orchestrates local CollapseTargets and the Day-7 Global Collapse sequence:
    // View -> Desktop Icons -> Non-NotE Windows -> Taskbar -> NotE stays intact -> Fade to pure black Terminal.
    public sealed class CollapseDirector : MonoBehaviour
    {
        public DesktopShell desktopShell;
        public CallWindow callWindow;
        public Image blackoutFade;
        public AudioSource sfx;

        AudioClip collapseHum;

        void Awake()
        {
            collapseHum = GameFonts.MakeNoise("CollapseHum", 1.2f, 0.08f);
            if (blackoutFade != null)
            {
                var c = blackoutFade.color;
                c.a = 0f;
                blackoutFade.color = c;
                blackoutFade.raycastTarget = false;
            }
        }

        public void PlayLocalTarget(string targetId, float duration)
        {
            if (string.IsNullOrEmpty(targetId)) return;
            var targets = FindObjectsOfType<CollapseTarget>(true);
            for (int i = 0; i < targets.Length; i++)
            {
                if (targets[i] != null && targets[i].targetId == targetId)
                    targets[i].PlayCollapse(duration);
            }
        }

        public IEnumerator PlayGlobalCollapse(float totalDuration)
        {
            float d = Mathf.Max(0.25f, totalDuration);
            float seg = d / 5f;

            if (sfx != null && collapseHum != null) sfx.PlayOneShot(collapseHum);

            // 1. View screen collapses first
            if (callWindow != null && callWindow.IsVisible)
            {
                var viewTarget = callWindow.GetComponent<CollapseTarget>();
                if (viewTarget != null) viewTarget.PlayCollapse(seg);
                yield return Wait(seg);
            }

            // 2. Desktop icons dissolve (NotE icon stays slightly brighter, NotE window stays completely untouched!)
            var iconTargets = new List<CollapseTarget>();
            if (desktopShell != null)
            {
                foreach (var icon in desktopShell.Icons)
                {
                    if (icon == null || !icon.gameObject.activeSelf) continue;
                    var ct = icon.GetComponent<CollapseTarget>();
                    if (ct != null) { ct.PlayCollapse(seg); iconTargets.Add(ct); }
                }
            }
            yield return Wait(seg);

            // 3. Non-NotE windows dissolve; NotE stays intact & prominent
            var winTargets = new List<CollapseTarget>();
            if (desktopShell != null)
            {
                foreach (var win in desktopShell.Windows)
                {
                    if (win == null || !win.IsOpen) continue;
                    if (win.id == "note")
                    {
                        win.Focus();
                        continue; // NotE is immune to cycle collapse!
                    }
                    var ct = win.GetComponent<CollapseTarget>();
                    if (ct != null) { ct.PlayCollapse(seg); winTargets.Add(ct); }
                }
            }
            yield return Wait(seg);

            // 4. Taskbar dissolves, leaving NotE hovering as the sole surviving warm paper artifact
            CollapseTarget taskbarTarget = desktopShell != null && desktopShell.taskbarRoot != null
                ? desktopShell.taskbarRoot.GetComponent<CollapseTarget>()
                : null;
            if (taskbarTarget != null) taskbarTarget.PlayCollapse(seg);
            yield return Wait(seg);

            // 5. Fade to pure black Terminal
            yield return FadeBlackout(0f, 1f, seg);

            // Restore visuals cleanly before Day 1 starts
            foreach (var ct in iconTargets) ct.ResetVisual();
            foreach (var ct in winTargets) ct.ResetVisual();
            if (taskbarTarget != null) taskbarTarget.ResetVisual();
            if (callWindow != null)
            {
                var vt = callWindow.GetComponent<CollapseTarget>();
                if (vt != null) vt.ResetVisual();
            }
            if (blackoutFade != null)
            {
                var c = blackoutFade.color;
                c.a = 0f;
                blackoutFade.color = c;
            }
        }

        IEnumerator FadeBlackout(float from, float to, float duration)
        {
            if (blackoutFade == null) yield break;
            float t = 0f;
            var c = blackoutFade.color;
            while (t < duration)
            {
                t += Time.unscaledDeltaTime;
                c.a = Mathf.Lerp(from, to, Mathf.Clamp01(t / duration));
                blackoutFade.color = c;
                yield return null;
            }
            c.a = to;
            blackoutFade.color = c;
        }

        static IEnumerator Wait(float seconds)
        {
            float t = 0f;
            while (t < seconds)
            {
                t += Time.unscaledDeltaTime;
                yield return null;
            }
        }
    }
}
