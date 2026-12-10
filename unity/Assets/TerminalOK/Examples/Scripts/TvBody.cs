using System.Collections;
using UnityEngine;

namespace TerminalOK.Examples
{
    // 4-1 窗台留给春天: we are grandma's old television.
    public sealed class TvBody : StoryBody
    {
        public Transform grandma;
        public float tvX = -2.6f, sillX = -4.7f, homeX = -3.6f;
        public SpriteRenderer pot, cup, scarf, bowl, tvFlower, leaf;
        public Sprite[] potStages = new Sprite[6];   // empty, stem, sprout, leaves, bud, bloom
        public SpriteRenderer channelGlyph;
        public Sprite[] channels = new Sprite[6];      // cut, water, soil, sun, dance, soup
        int channel;
        bool busy;

        int Step { get => IslandSession.Count("tv.step"); set => IslandSession.SetCount("tv.step", value); }
        int Growth { get => IslandSession.Count("tv.growth"); set => IslandSession.SetCount("tv.growth", value); }
        bool Planted => IslandSession.Has("tv.planted");

        protected override void Begin()
        {
            WorkbenchSession.SetHour(11);
            ShowChannel();
            cup.enabled = Step == 2;
            scarf.enabled = IslandSession.Has("tv.scarf");
            bowl.enabled = IslandSession.Has("tv.soup");
            tvFlower.enabled = false; leaf.enabled = false;
            pot.sprite = potStages[Step >= 3 ? 1 + Mathf.Min(Growth, 3) : 0];
            if (Planted) StartCoroutine(Grow());
            else bubble.Show(grandma, 0, "flower", "question");
        }
        void ShowChannel() { channelGlyph.sprite = channels[channel]; }

        protected override void Tick()
        {
            if (busy) return;
            if (Input.GetKeyDown(KeyCode.A) || Input.GetKeyDown(KeyCode.LeftArrow)) { channel = (channel + 5) % 6; ShowChannel(); Poke(); }
            if (Input.GetKeyDown(KeyCode.D) || Input.GetKeyDown(KeyCode.RightArrow)) { channel = (channel + 1) % 6; ShowChannel(); Poke(); }
            if (Input.GetKeyDown(KeyCode.E)) { Poke(); StartCoroutine(PlayChannel(channel)); }
        }

        IEnumerator PlayChannel(int c)
        {
            if (Planted) yield break;
            busy = true;
            bubble.Hide();
            if (c == Step && c < 4) {
                switch (c) {
                    case 0:
                        yield return Walk(grandma, tvX);
                        Play(Sfx.Snip); leaf.enabled = true; leaf.transform.position = grandma.position + new Vector3(.25f, .55f, 0);
                        for (float t = 0; t < 1; t += Time.deltaTime) { leaf.transform.position += Vector3.down * Time.deltaTime * .5f; yield return null; }
                        leaf.enabled = false; break;
                    case 1:
                        yield return Walk(grandma, sillX);
                        cup.enabled = true; break;
                    case 2:
                        yield return Walk(grandma, sillX);
                        cup.enabled = false; pot.sprite = potStages[1]; break;
                    case 3:
                        yield return Walk(grandma, sillX);
                        yield return Hop(pot.transform, 1);
                        IslandSession.Mark("tv.planted");
                        WorkbenchSession.Log.Clear();
                        break;
                }
                Step = c + 1;
                bubble.Show(grandma, 1.2f, "check");
                yield return new WaitForSeconds(1.2f);
                yield return Walk(grandma, homeX);
                if (Planted) bubble.Show(grandma, 0, "rain", "arrow", "sun");
                else bubble.Show(grandma, 0, "flower", "question");
                IslandSession.Save();
            } else if (c == 4) {
                bubble.Show(grandma, 1.6f, "note");
                yield return Hop(grandma, 4);
                bubble.Show(grandma, 0, "flower", "question");
            } else if (c == 5) {
                yield return Walk(grandma, tvX + .9f);
                bowl.enabled = true; IslandSession.Mark("tv.soup");
                bubble.Show(grandma, 1.6f, "bowl", "heart");
                yield return new WaitForSeconds(1.6f);
                yield return Walk(grandma, homeX);
                bubble.Show(grandma, 0, "flower", "question");
            } else {
                bubble.Show(grandma, 1.4f, "question");
                yield return new WaitForSeconds(1.4f);
                bubble.Show(grandma, 0, "flower", "question");
            }
            busy = false;
        }

        // Replays the weather changes made at the workbench since the last visit, one day at a time.
        IEnumerator Grow()
        {
            busy = true;
            int growth = Growth;
            bool watered = IslandSession.Has("tv.watered");
            var seen = WorkbenchSession.Log.ToArray();
            foreach (var e in seen) {
                if (growth >= 3) break;
                if (e == Cartridge.Rain) watered = true;
                else if (e == Cartridge.Sun && watered) {
                    watered = false; growth++;
                    yield return new WaitForSeconds(.5f);
                    pot.sprite = potStages[1 + growth];
                    yield return Hop(pot.transform, 1);
                } else if (e == Cartridge.Cold) {
                    watered = false;
                    if (!scarf.enabled) {
                        yield return Walk(grandma, sillX);
                        scarf.enabled = true; IslandSession.Mark("tv.scarf");
                        yield return Walk(grandma, homeX);
                    }
                    growth = Mathf.Max(0, growth - 1);
                    pot.sprite = potStages[1 + growth];
                }
            }
            WorkbenchSession.Log.RemoveRange(0, Mathf.Min(seen.Length, WorkbenchSession.Log.Count));
            Growth = growth;
            if (watered) IslandSession.Mark("tv.watered"); else IslandSession.Unmark("tv.watered");
            IslandSession.Save();
            if (growth >= 3) { yield return Bloom(); yield break; }
            bubble.Show(pot.transform, 0, watered ? "sun" : "rain", "question");
            bubble.height = .5f;
            busy = false;
        }
        IEnumerator Bloom()
        {
            bubble.height = 1.6f;
            yield return new WaitForSeconds(.6f);
            pot.sprite = potStages[5];
            Play(Sfx.Chime);
            yield return Hop(pot.transform, 2);
            yield return Walk(grandma, sillX);
            yield return new WaitForSeconds(.4f);
            yield return Walk(grandma, tvX);
            tvFlower.enabled = true;
            bubble.Show(grandma, 1.5f, "flower", "heart");
            yield return new WaitForSeconds(1.8f);
            Play(Sfx.Ring);
            yield return new WaitForSeconds(1.2f);
            bubble.Show(grandma, 3.2f, "flower", "heart", "child");
            yield return Hop(grandma, 3);
            Finish(3f);
        }

        void LateUpdate()
        {
            if (Started && Planted && !busy && !finished && WorkbenchSession.Log.Count > 0) StartCoroutine(Grow());
        }

        public override void Test(string action)
        {
            if (action == "agree") Agree();
            else if (action.StartsWith("play")) { channel = int.Parse(action.Substring(4)); StartCoroutine(PlayChannel(channel)); }
        }
        public bool Busy => busy;
    }
}
