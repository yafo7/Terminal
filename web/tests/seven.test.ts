import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { STAGING, actorUrl, frameUrl } from '../src/tok/staging.ts';
import { STORY_ARCS, type Cue, type Frame } from '../src/tok/story-data.ts';
import { Store, ITEM_CATALOG, SINGLE_LINE_ARCS } from '../src/tok/state.ts';
import { runShellCommand } from '../src/tok/vfs.ts';

const original = readFileSync(new URL('../../docs/design/history/v0.63-original-2026-12-21.md', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const file = (path: string) => existsSync(new URL('../public' + path, import.meta.url));
const frames = new Set<Frame>();
const spoken = new Set<string>();
function checkCues(lines: Cue[]) {
  for (const c of lines) {
    if (c.grantItem) assert.ok(ITEM_CATALOG[c.grantItem]);
    if ('shot' in c) {
      frames.add(c.shot);
      if (c.detail) assert.ok(file('/tok/art/seven/' + c.detail + '.png'), c.detail);
      continue;
    }
    if (c.frame) frames.add(c.frame);
    spoken.add(c.text);
    assert.ok(!/[【】\n]/.test(c.text), c.text);
    assert.ok(original.includes(c.text), 'Missing from author source: ' + c.text);
    if (c.portrait) assert.ok(file('/tok/art/portraits/' + c.portrait + '.png'), c.portrait);
    for (const choice of c.choices ?? []) {
      spoken.add(choice.label);
      assert.ok(original.includes(choice.label), choice.label);
      checkCues(choice.reply);
    }
  }
}

test('every authored scene is reachable, every displayed line and choice is sourced', () => {
  for (const arc of Object.values(STORY_ARCS)) {
    const seen = new Set<string>();
    let endings = 0;
    const visit = (id?: string) => {
      if (!id || seen.has(id)) return;
      const sc = arc.scenes[id];
      assert.ok(sc, id);
      assert.equal(sc.id, id);
      seen.add(id);
      frames.add(sc.bg);
      for (const person of sc.talkTo ?? []) {
        assert.ok(sc.introLines?.length && sc.cast);
        assert.ok(STAGING[sc.cast].some(p => p.id === person), id + ': ' + person);
      }
      checkCues(sc.introLines ?? []);
      if (sc.endOutcome === 'whiteout') endings++;
      else assert.ok(sc.autoNextSceneId || sc.hotspots?.length, 'no exit ' + id);
      visit(sc.autoNextSceneId);
      for (const h of sc.hotspots ?? []) {
        assert.ok(h.x > 0 && h.x < 100 && h.y > 0 && h.y < 100);
        assert.ok(h.actor || h.size, h.id);
        checkCues(h.lines);
        checkCues(h.linesWhenFlag?.lines ?? []);
        visit(h.nextSceneId);
        visit(h.linesWhenFlag?.nextSceneId);
      }
    };
    visit(arc.startSceneId);
    checkCues(arc.postWhiteoutNaviLines ?? []);
    assert.equal(seen.size, Object.keys(arc.scenes).length);
    assert.equal(endings, 1);
  }
  // Also check the reverse direction. Exclude stage directions and scene headers.
  const loop = original.split('fyy篇\n幕1（day1）')[1].split('GFish篇')[0];
  for (const raw of loop.split('\n').slice(1)) {
    const line = raw.trim();
    if (!line || /^(【|幕\d|表示同意|Sakura篇)/.test(line)) continue;
    const utterance = line.replace(/^[^：]*：/, '').replace(/^\d\./, '')
      .replace(/【.*$|（手机铃声响起）|（哭泣）|】$/g, '').trim();
    if (utterance) assert.ok(spoken.has(utterance), 'Missing in the game: ' + utterance);
  }
  for (const pose of Object.values(STAGING)) for (const p of pose) {
    assert.ok(file(actorUrl(p.id)), p.id);
    assert.ok(p.foot >= p.height && p.foot <= 100);
  }
  for (const frame of frames) {
    if (frame !== 'black') assert.ok(file(frameUrl(frame)), frame);
  }
});

test('each interactive item has a runtime thumbnail and a GLB', () => {
  for (const item of Object.values(ITEM_CATALOG)) {
    assert.ok(file(item.thumbUrl));
    assert.ok(file(item.modelUrl));
  }
});

test('InterTime checks possession, order, pairing, replay and the manuscript boundary', () => {
  const s = new Store();
  s.transient = true;
  assert.equal(s.resolveDive('00000', 'drawer01').ok, false);
  s.ensureItem('drawer01');
  s.ensureItem('sakura_card');
  assert.equal(s.resolveDive('11098', 'sakura_card').ok, false);
  assert.equal(s.resolveDive('11098', 'drawer01').ok, false);
  for (const req of SINGLE_LINE_ARCS) {
    assert.equal(s.resolveDive(req.code, req.itemId).arcId, req.arcId);
    s.markArcComplete(req.arcId);
    s.markArcComplete(req.arcId);
    assert.equal(s.resolveDive(req.code, req.itemId).arcId, req.arcId);
  }
  s.ensureItem('gfish_badge');
  assert.equal(s.getNextDive(), null);
  assert.equal(s.resolveDive('83314', 'gfish_badge').ok, false);
  assert.deepEqual(s.loop.completedArcs, ['loop1_fyy', 'loop1_sakura']);
});

test('both original workspace spellings work in the simulated shell, mv never touches a real file', () => {
  assert.match(runShellCommand('ls').output,/WorkSpace/);
  assert.ok(runShellCommand('cd WorkPlace').enteredDir);
  const content = runShellCommand('cat conference.txt');
  assert.ok(content.readFile);
  assert.match(runShellCommand('mv conference.txt ..').output, /Permission denied/);
  assert.equal(runShellCommand('cat conference.txt').output, content.output);
  runShellCommand('cd ..');
  assert.ok(runShellCommand('cd WorkSpace').enteredDir);
  assert.ok(runShellCommand('sudo').triedSudo);
  assert.doesNotMatch(runShellCommand('<abc>').output, /<abc>/);
});
