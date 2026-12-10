using System.Collections;
using UnityEngine;

namespace TerminalOK.Examples
{
    // 4-5 花盆碎了: we are 阿岩, who broke grandma's favourite pot.
    public sealed class BoyBody : StoryBody
    {
        public Transform boy, ball, cat, grandma, grandmaWindow;
        public SpriteRenderer boyArt, pot, oldPot, newPot, warm;
        public SpriteRenderer[] shards = new SpriteRenderer[3];
        public SpriteRenderer[] stations = new SpriteRenderer[4];   // scissors, cup, soil, sill
        public Sprite[] growth = new Sprite[4];                     // stem, sprout, leaves, bloom
        public float ground = -2.9f, minX = -7.6f, maxX = 3.5f, sillX = -4.7f, sillY = -1.55f;
        public float stride = 2.2f;
        Vector3 boyHome, potHome, ballHome, catHome;
        float look, lift;
        bool replay, busy, sawThisLoop;
        float replayT;

        bool Saw => IslandSession.Has("boy.saw");
        int Collected { get => IslandSession.Count("boy.shards"); set => IslandSession.SetCount("boy.shards", value); }
        int StationStep { get => IslandSession.Count("boy.station"); set => IslandSession.SetCount("boy.station", value); }

        protected override void Begin()
        {
            boyHome = boy.position; potHome = pot.transform.position; ballHome = ball.position; catHome = cat.position;
            replay = WorkbenchSession.Clock && !IslandSession.Has("boy.told");
            if (replay) StartReplay(); else Present();
        }
        void Present()
        {
            replay = false; busy = false;
            WorkbenchSession.SetHour(15);
            warm.enabled = false;
            boy.position = new Vector3(boy.position.x, ground, 0);
            grandmaWindow.gameObject.SetActive(false);
            ball.gameObject.SetActive(false);
            cat.gameObject.SetActive(false);
            pot.enabled = false;
            for (int i = 0; i < shards.Length; i++) {
                shards[i].enabled = i >= Collected && !IslandSession.Has("boy.told");
                shards[i].transform.position = new Vector3(-6.2f + i * .15f, ground + .05f, 0);
            }
            bool planted = IslandSession.Has("boy.planted");
            oldPot.enabled = planted; newPot.enabled = planted;
            foreach (var s in stations) s.enabled = false;
            if (IslandSession.Has("boy.told") && !planted) Stations();
            if (planted) StartCoroutine(Grow());
            else if (!Saw) bubble.Show(boy, 2.5f, "hourglass", "question");
        }

        // ---------- The morning, seen again ----------
        void StartReplay()
        {
            replay = true; busy = false;
            WorkbenchSession.SetHour(9);
            warm.enabled = true;
            replayT = 0; sawThisLoop = false;
            ball.gameObject.SetActive(true); cat.gameObject.SetActive(true);
            pot.enabled = true; pot.transform.position = potHome; pot.transform.rotation = Quaternion.identity;
            foreach (var s in shards) s.enabled = false;
            oldPot.enabled = newPot.enabled = false;
            foreach (var s in stations) s.enabled = false;
            boy.position = new Vector3(-4.1f, ground, 0);
        }
        void Replay(float dt)
        {
            replayT += dt;
            float t = replayT;
            // 0-3s bouncing; 3s the bounce goes wide; 3.6s the cat leaps; 4s the pot falls; 4.6-7s grandma at the window; 6s shards kicked.
            if (t < 3) ball.position = new Vector3(-3.7f, ground + .1f + Mathf.Abs(Mathf.Sin(t * 4)) * .8f, 0);
            else if (t < 4) ball.position = Vector3.Lerp(new Vector3(-3.7f, ground + .6f, 0), new Vector3(sillX + .1f, sillY + .1f, 0), (t - 3));
            else ball.position = Vector3.Lerp(new Vector3(sillX + .1f, sillY, 0), new Vector3(-2.6f, ground + .1f, 0), Mathf.Clamp01(t - 4));
            cat.position = catHome + Vector3.up * (t > 3.4f && t < 4.2f ? Mathf.Sin((t - 3.4f) / .8f * Mathf.PI) * .7f : 0) + Vector3.left * Mathf.Clamp01((t - 3.4f) / .8f) * .5f;
            if (t >= 4 && t < 4.5f) { pot.transform.position = Vector3.Lerp(potHome, new Vector3(sillX, ground + .1f, 0), (t - 4) * 2); pot.transform.rotation = Quaternion.Euler(0, 0, (t - 4) * 160); }
            if (t >= 4.5f && pot.enabled) { pot.enabled = false; for (int i = 0; i < shards.Length; i++) { shards[i].enabled = true; shards[i].transform.position = new Vector3(sillX + (i - 1) * .18f, ground + .05f, 0); } }
            if (t >= 6 && t < 7) for (int i = 0; i < shards.Length; i++) shards[i].transform.position = Vector3.Lerp(new Vector3(sillX + (i - 1) * .18f, ground + .05f, 0), new Vector3(-6.2f + i * .15f, ground + .05f, 0), t - 6);
            if (t > 5.5f && t < 7) boy.position = Vector3.Lerp(new Vector3(-4.1f, ground, 0), new Vector3(-5.8f, ground, 0), (t - 5.5f) / 1.5f);
            bool atWindow = t > 4.6f && t < 7.2f;
            grandmaWindow.gameObject.SetActive(atWindow);
            float top = view.transform.position.y + view.orthographicSize;
            if (atWindow && top > grandmaWindow.position.y + .12f) sawThisLoop = true;
            if (t > 8.5f) {
                if (sawThisLoop) {
                    IslandSession.Mark("boy.saw");
                    IslandSession.Save();
                    grandmaWindow.gameObject.SetActive(true);
                    bubble.Show(boy, 0, "elder", "exclaim");
                    busy = true;
                } else {
                    var c = grandmaWindow.GetComponentInChildren<SpriteRenderer>();
                    if (c) c.color = Color.Lerp(c.color, Color.white, .5f);
                    StartReplay();
                }
            }
        }

        void LateUpdate()
        {
            if (!Started || finished) return;
            bool want = WorkbenchSession.Clock && !IslandSession.Has("boy.told");
            if (want != replay) { if (want) StartReplay(); else Present(); }
            if (replay) { if (!busy) Replay(Time.deltaTime); Frame(1.3f, -2.25f); }
            else Frame(2.0f, ground + 1.25f);
            if (!replay && IslandSession.Has("boy.planted") && !busy && WorkbenchSession.Log.Count > 0) StartCoroutine(Grow());
        }

        protected override void Tick()
        {
            if (replay || busy) return;
            float h = (Input.GetKey(KeyCode.D) || Input.GetKey(KeyCode.RightArrow) ? 1 : 0) - (Input.GetKey(KeyCode.A) || Input.GetKey(KeyCode.LeftArrow) ? 1 : 0);
            Move(h);
            if (Input.GetKeyDown(KeyCode.Space) && lift <= 0) lift = .01f;
            if (Input.GetKeyDown(KeyCode.E)) Interact();
        }
        void Frame(float size, float baseY)
        {
            float v = WorldInput.Active ? (Input.GetKey(KeyCode.W) ? 1 : 0) - (Input.GetKey(KeyCode.S) ? 1 : 0) : 0;
            look = Mathf.Lerp(look, v * .9f, 1 - Mathf.Exp(-8 * Time.deltaTime));
            view.orthographicSize = size;
            float half = size * view.aspect;
            float x = Mathf.Clamp(boy.position.x, -8 + half, 8 - half);
            view.transform.position = new Vector3(x, baseY + look, view.transform.position.z);
        }
        public void Move(float h)
        {
            if (h != 0) { Poke(); boyArt.flipX = h < 0; }
            var p = boy.position;
            p.x = Mathf.Clamp(p.x + h * stride * Time.deltaTime, minX, maxX);
            if (lift > 0) { lift += Time.deltaTime; p.y = ground + Mathf.Sin(Mathf.Min(1, lift * 2.5f) * Mathf.PI) * .28f; if (lift >= .4f) { lift = 0; p.y = ground; } }
            boy.position = p;
        }

        public void Interact()
        {
            Poke();
            for (int i = 0; i < shards.Length; i++) {
                if (!shards[i].enabled || Mathf.Abs(shards[i].transform.position.x - boy.position.x) > .7f) continue;
                shards[i].enabled = false; Collected = Collected + 1; IslandSession.Save();
                return;
            }
            if (Mathf.Abs(grandma.position.x - boy.position.x) < 1f && !IslandSession.Has("boy.told")) {
                if (Collected < shards.Length || !Saw) { StartCoroutine(Hesitate()); return; }
                StartCoroutine(Tell()); return;
            }
            if (IslandSession.Has("boy.told") && !IslandSession.Has("boy.planted")) {
                for (int i = 0; i < stations.Length; i++) {
                    if (Mathf.Abs(stations[i].transform.position.x - boy.position.x) > .5f) continue;
                    if (i == StationStep) StartCoroutine(DoStation(i));
                    else bubble.Show(grandma, 1.4f, "arrow", StationGlyph(StationStep));
                    return;
                }
            }
        }
        static string StationGlyph(int i) => new[] { "scissors", "cup", "soil", "window" }[Mathf.Clamp(i, 0, 3)];

        IEnumerator Hesitate()
        {
            busy = true;
            bubble.Show(boy, 1.5f, Collected < shards.Length ? "pot" : "hourglass", "question");
            yield return Walk(boy, boy.position.x + 1.2f, 2f);
            busy = false;
        }
        IEnumerator Tell()
        {
            busy = true;
            bubble.Show(boy, 2f, "pot", "cross", "tear");
            yield return new WaitForSeconds(2.2f);
            bubble.Show(grandma, 2f, "child", "heart");
            yield return Hop(grandma, 1);
            yield return new WaitForSeconds(1.5f);
            bubble.Show(grandma, 2.2f, "flower", "arrow", "new");
            yield return new WaitForSeconds(2.2f);
            IslandSession.Mark("boy.told");
            IslandSession.Save();
            Stations();
            busy = false;
        }
        void Stations()
        {
            for (int i = 0; i < stations.Length; i++) stations[i].enabled = true;
            Glow();
        }
        void Glow()
        {
            for (int i = 0; i < stations.Length; i++) stations[i].color = i == StationStep ? Color.white : new Color(1, 1, 1, .45f);
        }
        IEnumerator DoStation(int i)
        {
            busy = true;
            Play(i == 0 ? Sfx.Snip : Sfx.Chime, .5f);
            yield return Hop(boy, 1);
            bubble.Show(grandma, 1f, "check");
            StationStep = i + 1;
            if (StationStep >= stations.Length) {
                foreach (var s in stations) s.enabled = false;
                IslandSession.Mark("boy.planted");
                WorkbenchSession.Log.Clear();
                newPot.enabled = true; newPot.sprite = growth[0];
                oldPot.enabled = true;
                yield return new WaitForSeconds(1f);
                bubble.Show(grandma, 0, "rain", "arrow", "sun");
            } else Glow();
            IslandSession.Save();
            busy = false;
        }

        IEnumerator Grow()
        {
            busy = true;
            int g = IslandSession.Count("boy.growth");
            bool watered = IslandSession.Has("boy.watered");
            newPot.sprite = growth[Mathf.Min(g, 3)];
            var seen = WorkbenchSession.Log.ToArray();
            foreach (var e in seen) {
                if (e == Cartridge.Rain) watered = true;
                else if (e == Cartridge.Sun && watered && g < 3) { watered = false; g++; yield return new WaitForSeconds(.5f); newPot.sprite = growth[Mathf.Min(g, 3)]; yield return Hop(newPot.transform, 1); }
            }
            WorkbenchSession.Log.RemoveRange(0, Mathf.Min(seen.Length, WorkbenchSession.Log.Count));
            IslandSession.SetCount("boy.growth", g);
            if (watered) IslandSession.Mark("boy.watered"); else IslandSession.Unmark("boy.watered");
            IslandSession.Save();
            if (g >= 2) {
                newPot.sprite = growth[3];
                Play(Sfx.Chime);
                boy.position = new Vector3(sillX + .9f, ground, 0);
                grandma.position = new Vector3(sillX - .9f, ground, 0);
                yield return new WaitForSeconds(.8f);
                bubble.Show(boy, 2.5f, "flower", "flower", "heart");
                yield return Hop(boy, 2);
                yield return new WaitForSeconds(1.2f);
                Finish(2.5f);
                yield break;
            }
            bubble.Show(grandma, 0, watered ? "sun" : "rain", "question");
            busy = false;
        }

        public override void Test(string action)
        {
            switch (action) {
                case "agree": Agree(); break;
                case "look": look = 2; sawThisLoop = true; replayT = Mathf.Max(replayT, 8.6f); Replay(0); break;
                case "shards":
                    for (int i = 0; i < shards.Length; i++) { boy.position = new Vector3(shards[i].transform.position.x, ground, 0); Interact(); }
                    break;
                case "grandma": boy.position = new Vector3(grandma.position.x + .5f, ground, 0); Interact(); break;
                case "station": boy.position = new Vector3(stations[StationStep].transform.position.x, ground, 0); Interact(); break;
            }
        }
        public bool Busy => busy;
    }
}
