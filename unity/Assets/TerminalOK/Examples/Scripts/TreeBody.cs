using System.Collections;
using UnityEngine;

namespace TerminalOK.Examples
{
    // 4-4 一棵树的打算: we are the old tree on the cape.
    public sealed class TreeBody : StoryBody
    {
        public Transform crown;
        public SpriteRenderer[] seeds = new SpriteRenderer[6];
        public SpriteRenderer clearing, sapling, branch, swingSeat, soak;
        public Transform swing, swingKid;
        public float ground = -2.85f, clearMin = 4.4f, clearMax = 7.2f;
        Vector3 crownHome;
        Vector3[] seedVelocity;
        bool falling, busy;
        int bubbleTurn;
        float nextBubble;

        protected override void Begin()
        {
            crownHome = crown.localPosition;
            foreach (var leaf in crown.GetComponentsInChildren<SpriteRenderer>()) leaf.enabled = false;
            seedVelocity = new Vector3[seeds.Length];
            foreach (var s in seeds) s.enabled = false;
            bool slept = IslandSession.Has("tree.slept");
            branch.enabled = slept;
            swing.gameObject.SetActive(slept);
            sapling.enabled = slept;
            clearing.enabled = IslandSession.Has("tree.seeded") && !slept;
            soak.enabled = false;
            WorkbenchSession.SetHour(slept ? 9 : 16);
            if (slept) { StartCoroutine(Morning()); return; }
            if (IslandSession.Has("tree.seeded")) { bubble.Show(crown, 0, "rain", "question"); CheckRain(); }
        }

        IEnumerator Morning()
        {
            busy = true;
            WorkbenchSession.Set(Cartridge.Sun, true);
            crown.localPosition = crownHome + Vector3.down * .25f;
            yield return new WaitForSeconds(1.5f);
            bubble.Show(crown, 4f, "tree", "check", "heart");
            for (float t = 0; t < 4; t += Time.deltaTime) {
                swing.localRotation = Quaternion.Euler(0, 0, Mathf.Sin(t * 2.4f) * 14);
                yield return null;
            }
            Finish(1.5f);
            while (true) { swing.localRotation = Quaternion.Euler(0, 0, Mathf.Sin(Time.time * 2.4f) * 14); yield return null; }
        }

        protected override void Tick()
        {
            if (busy) return;
            float sway = (Input.GetKey(KeyCode.D) || Input.GetKey(KeyCode.RightArrow) ? 1 : 0) - (Input.GetKey(KeyCode.A) || Input.GetKey(KeyCode.LeftArrow) ? 1 : 0);
            float lift = (Input.GetKey(KeyCode.W) ? 1 : 0) - (Input.GetKey(KeyCode.S) ? 1 : 0);
            float wind = WorkbenchSession.Wind;
            var target = crownHome + new Vector3(sway * .18f + wind * .1f + Mathf.Sin(Time.time * 1.3f) * .03f, lift * .1f, 0);
            crown.localPosition = Vector3.Lerp(crown.localPosition, target, 1 - Mathf.Exp(-6 * Time.deltaTime));
            if (sway != 0 || lift != 0) Poke();
            if (Input.GetKeyDown(KeyCode.E)) Drop();
            if (!IslandSession.Has("tree.seeded") && Time.time > nextBubble) {
                string[][] lines = { new[] { "wave", "wind", "tree" }, new[] { "tree", "question" }, new[] { "seed", "arrow", "child" } };
                bubble.Show(crown, 2.6f, lines[bubbleTurn++ % 3]);
                nextBubble = Time.time + 3.4f;
            }
            if (WorkbenchSession.Cold) Shed();
        }

        // Cold strips the old tree for a moment: a few leaves fall past the painted crown.
        float shedAt;
        void Shed()
        {
            if (Time.time < shedAt) return;
            shedAt = Time.time + .25f;
            var leaves = crown.GetComponentsInChildren<SpriteRenderer>(true);
            var leaf = leaves[Random.Range(0, leaves.Length)];
            leaf.enabled = true;
            StartCoroutine(FallLeaf(leaf));
        }
        IEnumerator FallLeaf(SpriteRenderer leaf)
        {
            var t = leaf.transform; var home = t.localPosition;
            for (float k = 0; k < 2.5f; k += Time.deltaTime) { t.localPosition = home + new Vector3(Mathf.Sin(k * 3) * .2f, -k * 1.2f, 0); yield return null; }
            t.localPosition = home; leaf.enabled = false;
        }

        public void Drop()
        {
            if (falling || IslandSession.Has("tree.seeded")) return;
            Poke();
            falling = true;
            for (int i = 0; i < seeds.Length; i++) {
                seeds[i].enabled = true;
                seeds[i].transform.position = crown.position + new Vector3(Random.Range(-.4f, .4f), Random.Range(-.2f, .3f), 0);
                seedVelocity[i] = new Vector3(WorkbenchSession.Wind * 1.9f + Random.Range(-.18f, .18f), -.85f + Random.Range(-.1f, .1f), 0);
            }
            StartCoroutine(Fall());
        }
        IEnumerator Fall()
        {
            int landed = 0, home = 0;
            while (landed < seeds.Length) {
                landed = 0;
                for (int i = 0; i < seeds.Length; i++) {
                    var s = seeds[i];
                    if (!s.enabled) { landed++; continue; }
                    var p = s.transform.position + seedVelocity[i] * Time.deltaTime;
                    p.x += Mathf.Sin(Time.time * 5 + i) * .004f;
                    if (p.y <= ground) {
                        p.y = ground;
                        if (p.x >= clearMin && p.x <= clearMax) home++;
                        s.enabled = p.x >= clearMin && p.x <= clearMax;
                        seedVelocity[i] = Vector3.zero;
                        if (s.enabled) { s.transform.position = p; landed++; continue; }
                    }
                    s.transform.position = p;
                }
                yield return null;
                if (seeds[0].transform.position.y <= ground && seedVelocity[0] == Vector3.zero) { }
                bool all = true;
                foreach (var v in seedVelocity) if (v != Vector3.zero) all = false;
                if (all) break;
            }
            falling = false;
            if (home > 0) {
                IslandSession.Mark("tree.seeded");
                clearing.enabled = true;
                bubble.Show(crown, 0, "rain", "question");
                IslandSession.Save();
            } else {
                foreach (var s in seeds) s.enabled = false;
                bubble.Show(crown, 1.8f, WorkbenchSession.Wind < 0 ? "wave" : "seed", "cross");
                nextBubble = Time.time + 2.4f;
            }
        }

        void LateUpdate() { if (Started) CheckRain(); }
        void CheckRain()
        {
            if (busy || !IslandSession.Has("tree.seeded") || IslandSession.Has("tree.soaked") || !WorkbenchSession.Wet) return;
            StartCoroutine(Soak());
        }
        IEnumerator Soak()
        {
            busy = true;
            yield return new WaitForSeconds(1f);
            soak.enabled = true;
            IslandSession.Mark("tree.soaked");
            bubble.Show(clearing.transform, 0, "seed", "zzz");
            bubble.height = .6f;
            Play(Sfx.Chime, .6f);
            BackToTerminal(3f);
        }

        public override void Test(string action)
        {
            if (action == "agree") Agree();
            else if (action == "drop") Drop();
        }
        public bool Falling => falling;
    }
}
