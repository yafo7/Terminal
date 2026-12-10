using System.Collections;
using UnityEngine;

namespace TerminalOK.Examples
{
    // 4-2 隔着一片水: we are a young gull carrying half a drawing across the strait.
    public sealed class GullBody : StoryBody
    {
        public SpriteRenderer gull, carried, sillDrawing, flashHere, flashThere;
        public Sprite[] wings = new Sprite[2];
        public Sprite drawingLeft, drawingRight, drawingWhole;
        public Transform xiaoman, aqing, curtain, buoy;
        public float startX = -18.6f, sillX = 16.9f, sillY = -2.15f, sea = -2.55f, sky = 3.2f, minX = -23.5f, maxX = 23.5f;
        public float stamina = 14;
        float energy, vy, flap;
        bool resting, landed;
        float awayStarted = -1;

        int Stage { get => IslandSession.Count("gull.stage"); set => IslandSession.SetCount("gull.stage", value); }
        // 0 receive drawing, 1 carrying, 2 waiting at window, 3 carrying the reply, 4 done

        protected override void Begin()
        {
            WorkbenchSession.SetHour(10);
            energy = stamina;
            float x = IslandSession.Count("gull.x") / 100f;
            if (Stage == 0) x = startX;
            if (Stage == 2) x = sillX;
            gull.transform.position = new Vector3(Mathf.Approximately(x, 0) ? startX : x, Stage == 2 ? sillY : sea + .4f, 0);
            landed = Stage == 0 || Stage == 2;
            carried.enabled = Stage == 1 || Stage == 3;
            carried.sprite = Stage == 3 ? drawingRight : drawingLeft;
            sillDrawing.enabled = Stage == 2;
            sillDrawing.sprite = drawingLeft;
            flashHere.enabled = flashThere.enabled = false;
            curtain.gameObject.SetActive(true);
            aqing.gameObject.SetActive(false);
            if (Stage == 0) StartCoroutine(Receive());
            Follow(true);
        }
        IEnumerator Receive()
        {
            frozen = true;
            bubble.Show(xiaoman, 2.2f, "drawing", "arrow", "shore");
            yield return Hop(xiaoman, 2);
            yield return new WaitForSeconds(1.2f);
            carried.enabled = true; carried.sprite = drawingLeft;
            Stage = 1; frozen = false; landed = true;
            IslandSession.Save();
        }

        protected override void Tick()
        {
            if (resting) return;
            float input = (Input.GetKey(KeyCode.D) || Input.GetKey(KeyCode.RightArrow) ? 1 : 0) - (Input.GetKey(KeyCode.A) || Input.GetKey(KeyCode.LeftArrow) ? 1 : 0);
            Fly(input, Input.GetKey(KeyCode.Space), Time.deltaTime);
            if (Stage == 2) HintAfter(25);
        }

        public void Fly(float input, bool climb, float dt)
        {
            var p = gull.transform.position;
            if (Stage == 2) {
                if (climb && IslandSession.Has("gull.reply")) { Stage = 3; carried.enabled = true; carried.sprite = drawingRight; sillDrawing.enabled = false; landed = false; }
                else { Animate(dt, false); return; }
            }
            if (input != 0 || climb) { landed = false; Poke(); }
            if (landed) { Animate(dt, false); Follow(false); return; }
            bool wet = WorkbenchSession.Wet;
            float wind = WorkbenchSession.Wind * 2.6f;
            float vx = input * 1.2f + wind + (input == 0 && wind == 0 ? 0 : 0);
            if (climb && energy > 0) vy = Mathf.MoveTowards(vy, wet ? .6f : 2.2f, dt * 8);
            else vy = Mathf.MoveTowards(vy, -.75f, dt * 3);
            energy -= dt * (wet ? 2.5f : 1f) * (Mathf.Abs(vx) > .1f || climb ? 1 : .3f);
            p.x = Mathf.Clamp(p.x + vx * dt, minX, maxX);
            p.y = Mathf.Clamp(p.y + vy * dt, sea, sky);
            if (p.y <= sea && vy < 0) { p.y = sea; landed = false; }
            gull.transform.position = p;
            if (vx != 0) gull.flipX = vx < 0;
            Animate(dt, true);
            Follow(false);
            IslandSession.SetCount("gull.x", (int)(p.x * 100));
            if (energy <= 0) { StartCoroutine(Rest()); return; }
            if (Stage == 1 && Mathf.Abs(p.x - sillX) < .9f && p.y < sillY + 1.4f) Arrive();
            if (Stage == 3 && p.x < xiaoman.position.x + 1.6f && p.y < sea + 1.6f) StartCoroutine(Home());
        }
        void Animate(float dt, bool air)
        {
            flap += dt * (air ? (vy > 0 ? 12 : 4) : 0);
            gull.sprite = wings[air && (int)flap % 2 == 0 ? 1 : 0];
        }
        void Follow(bool snap)
        {
            var c = view.transform.position;
            float half = view.orthographicSize * view.aspect;
            float x = Mathf.Clamp(gull.transform.position.x, -24 + half, 24 - half);
            c.x = snap ? x : Mathf.Lerp(c.x, x, 1 - Mathf.Exp(-5 * Time.deltaTime));
            view.transform.position = c;
        }

        IEnumerator Rest()
        {
            resting = true;
            Vector3 from = gull.transform.position, to = buoy.position + Vector3.up * .25f;
            for (float t = 0; t < 1; t += Time.deltaTime * .8f) { gull.transform.position = Vector3.Lerp(from, to, t); Animate(Time.deltaTime, true); Follow(false); yield return null; }
            gull.sprite = wings[0];
            bubble.Show(gull.transform, 1.5f, "zzz");
            yield return new WaitForSeconds(1.8f);
            float back = Stage == 3 ? sillX - .5f : startX + .8f;
            gull.transform.position = new Vector3(back, sea + .5f, 0);
            Follow(true);
            energy = stamina; vy = 0; resting = false; landed = true;
        }

        void Arrive()
        {
            Stage = 2; landed = true;
            gull.transform.position = new Vector3(sillX, sillY, 0);
            carried.enabled = false; sillDrawing.enabled = true; sillDrawing.sprite = drawingLeft;
            IslandSession.Mark("gull.at.window");
            Poke();
            IslandSession.Save();
        }

        // M4: she only comes out when nobody is looking.
        void OnApplicationFocus(bool focus) { Away(!focus); }
        void OnApplicationPause(bool paused) { Away(paused); }
        public void Away(bool away)
        {
            if (Stage != 2 || IslandSession.Has("gull.reply")) return;
            if (away) { awayStarted = Time.realtimeSinceStartup; return; }
            if (awayStarted < 0) return;
            float seconds = Time.realtimeSinceStartup - awayStarted;
            awayStarted = -1;
            if (seconds >= 5) StartCoroutine(Reply());
        }
        IEnumerator Reply()
        {
            IslandSession.Mark("gull.reply");
            sillDrawing.sprite = drawingRight;
            if (hintFace) hintFace.enabled = false;
            aqing.gameObject.SetActive(true);
            yield return new WaitForSeconds(.6f);
            bubble.Show(aqing, 2f, "drawing", "heart");
            yield return new WaitForSeconds(2.2f);
            aqing.gameObject.SetActive(false);
            IslandSession.Save();
        }

        IEnumerator Home()
        {
            Stage = 4; frozen = true;
            gull.transform.position = new Vector3(xiaoman.position.x + 1f, sea + .1f, 0);
            Follow(true);
            carried.enabled = false;
            bubble.Show(xiaoman, 2f, "drawing", "heart");
            yield return Hop(xiaoman, 3);
            yield return new WaitForSeconds(1f);
            WorkbenchSession.Set(Cartridge.Sun, true);
            bubble.Show(xiaoman, 3.5f, "mirror", "arrows", "child");
            for (int i = 0; i < 8; i++) {
                flashHere.enabled = i % 2 == 0; flashThere.enabled = i % 2 == 1;
                yield return new WaitForSeconds(.35f);
            }
            flashHere.enabled = flashThere.enabled = true;
            Finish(2f);
        }

        public override void Test(string action)
        {
            switch (action) {
                case "agree": Agree(); break;
                case "window": gull.transform.position = new Vector3(sillX - .3f, sillY + .5f, 0); landed = false; Fly(1, false, .02f); break;
                case "away": Away(true); awayStarted -= 6; Away(false); break;
                case "takeoff": Fly(0, true, .02f); break;
                case "home": gull.transform.position = new Vector3(xiaoman.position.x + 1.2f, sea + .5f, 0); landed = false; Fly(-1, false, .02f); break;
            }
        }
        public int CurrentStage => Stage;
    }
}
