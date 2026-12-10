using System.Collections;
using System.Text;
using UnityEngine;

namespace TerminalOK.Examples
{
    // 4-3 雾里有回音: we are the old fog bell on the dock.
    public sealed class BellBody : StoryBody
    {
        public Transform bell, zhou, boat;
        public SpriteRenderer mud, water, letter, keys;
        public SpriteRenderer[] fogs = new SpriteRenderer[0];
        public Transform[] lights = new Transform[0];
        public float boatLow = -3.55f, boatHigh = -3.05f, waterLow = -4.6f, waterHigh = -3.9f;
        readonly StringBuilder rung = new StringBuilder();
        float pressed = -1, lastRing, swing;
        bool busy;
        Vector3[] lightHome;

        protected override void Begin()
        {
            lightHome = new Vector3[lights.Length];
            for (int i = 0; i < lights.Length; i++) { lightHome[i] = lights[i].position; lights[i].gameObject.SetActive(false); }
            letter.enabled = IslandSession.Has("bell.letter");
            keys.enabled = false;
        }

        void LateUpdate()
        {
            bool moon = WorkbenchSession.Moon;
            WorkbenchSession.SetHour(moon ? 20.5f : 17.5f);
            float tide = moon ? 1 : 0;
            var w = water.transform.position; w.y = Mathf.MoveTowards(w.y, Mathf.Lerp(waterLow, waterHigh, tide), Time.deltaTime); water.transform.position = w;
            if (!busy) {
                var b = boat.position;
                b.y = Mathf.MoveTowards(b.y, Mathf.Lerp(boatLow, boatHigh, tide) + (moon ? Mathf.Sin(Time.time * 1.6f) * .03f : 0), Time.deltaTime);
                boat.position = b;
                boat.rotation = Quaternion.Euler(0, 0, moon ? Mathf.Sin(Time.time) * 2 : -6);
            }
            int wind = WorkbenchSession.Wind;
            for (int i = 0; i < fogs.Length; i++) {
                var f = fogs[i];
                var c = f.color; c.a = Mathf.MoveTowards(c.a, wind != 0 ? .08f : .38f, Time.deltaTime * .8f); f.color = c;
                var p = f.transform.position;
                p.x += (wind != 0 ? wind * 2.4f : .18f * (i % 2 == 0 ? 1 : -1)) * Time.deltaTime;
                if (p.x > 13) p.x -= 26; if (p.x < -13) p.x += 26;
                f.transform.position = p;
            }
            swing = Mathf.MoveTowards(swing, 0, Time.deltaTime * 40);
            bell.localRotation = Quaternion.Euler(0, 0, Mathf.Sin(Time.time * 14) * swing);
            if (!finished && moon && !IslandSession.Has("bell.letter") && !busy) StartCoroutine(ShowLetter());
        }

        IEnumerator ShowLetter()
        {
            busy = true;
            yield return new WaitForSeconds(1.2f);
            IslandSession.Mark("bell.letter");
            letter.enabled = true;
            yield return Hop(zhou, 1);
            bubble.Show(zhou, 4f, "letter", "question");
            IslandSession.Save();
            Poke();
            busy = false;
        }

        protected override void Tick()
        {
            if (IslandSession.Has("bell.letter") && !IslandSession.Has("bell.read")) HintAfter(15);
            if (Input.GetKeyDown(KeyCode.Space)) pressed = Time.time;
            if (Input.GetKeyUp(KeyCode.Space) && pressed >= 0) { Ring(Time.time - pressed >= .35f); pressed = -1; }
        }

        public void Ring(bool longStroke)
        {
            if (busy) return;
            Poke();
            if (Time.time - lastRing > 2.5f) rung.Length = 0;
            lastRing = Time.time;
            rung.Append(longStroke ? 'L' : 'S');
            if (rung.Length > 3) rung.Remove(0, rung.Length - 3);
            swing = longStroke ? 22 : 10;
            Play(longStroke ? Sfx.BellLong : Sfx.BellShort, .8f);
            if (rung.ToString() == "SLS") StartCoroutine(Answer());
        }

        IEnumerator Answer()
        {
            busy = true;
            rung.Length = 0;
            yield return new WaitForSeconds(1.4f);
            bool moon = WorkbenchSession.Moon, read = IslandSession.Has("bell.read"), wind = WorkbenchSession.Wind != 0;
            if (!read) { bubble.Show(zhou, 1.6f, "question"); busy = false; yield break; }
            for (int i = 0; i < lights.Length; i++) { lights[i].gameObject.SetActive(true); lights[i].position = lightHome[i]; }
            Play(Sfx.BellShort, .3f);
            if (wind) {
                for (float t = 0; t < 2.5f; t += Time.deltaTime) {
                    for (int i = 0; i < lights.Length; i++) lights[i].position = lightHome[i] + new Vector3(t * .6f, Mathf.Sin(t * 9 + i) * .15f, 0);
                    yield return null;
                }
                foreach (var l in lights) l.gameObject.SetActive(false);
                bubble.Show(zhou, 1.8f, "wave", "cross");
                busy = false; yield break;
            }
            if (!moon) { bubble.Show(zhou, 1.8f, "boat", "cross"); yield return new WaitForSeconds(1.5f); foreach (var l in lights) l.gameObject.SetActive(false); busy = false; yield break; }
            finished = true;
            for (float t = 0; t < 3f; t += Time.deltaTime) {
                for (int i = 0; i < lights.Length; i++) lights[i].position = Vector3.Lerp(lightHome[i], lightHome[i] + Vector3.left * (3 + i), t / 3f);
                yield return null;
            }
            bubble.Show(zhou, 1.8f, "bell", "heart");
            yield return new WaitForSeconds(1.2f);
            keys.enabled = true;
            yield return Walk(zhou, boat.position.x);
            zhou.SetParent(boat, true);
            for (float t = 0; t < 3.5f; t += Time.deltaTime) { boat.position += Vector3.right * Time.deltaTime * 1.6f; yield return null; }
            finished = false;
            Finish(1.5f);
        }

        public override void Test(string action)
        {
            if (action == "agree") Agree();
            else if (action == "ring") StartCoroutine(TestRing());
        }
        IEnumerator TestRing() { Ring(false); yield return new WaitForSeconds(.3f); Ring(true); yield return new WaitForSeconds(.3f); Ring(false); }
    }
}
