// Local Vite test page. Uses an in-memory store and the same DOM controls as the game.
// ?at=room etc. stops at a particular shot for visual inspection.
import { store } from '../src/tok/state.ts';
import { toggleMute } from '../src/tok/audio.ts';
const query = new URLSearchParams(location.search);
const pauseAt = query.get('at');
query.set('fast','1');
query.delete('preview');
query.delete('reset');
history.replaceState(null, '', '?' + query);
store.transient = true;
toggleMute();

const $ = s => document.querySelector(s);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const visible = s => $(s)?.getClientRects().length && getComputedStyle($(s)).visibility !== 'hidden';
const assert = (ok, msg) => { if (!ok) throw Error(msg); };
let step = '';
async function until(fn, label) {
  step = label;
  const end = performance.now() + 6000;
  while (!fn()) {
    if (performance.now() > end) throw Error('timeout ' + label);
    await sleep(16);
  }
}

const key = (key, ctrlKey = false) => window.dispatchEvent(new KeyboardEvent('keydown', {
  key, code:key === ' ' ? 'Space' : key, ctrlKey, bubbles:true, cancelable:true,
}));
const space = () => key(' ');
const waitFor = s => until(() => visible(s), s);
function click(s, check = false) {
  const b = $(s);
  assert(visible(s), 'missing ' + s);
  if (check) {
    const r = b.getBoundingClientRect();
    const top = document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
    assert(b.contains(top), 'blocked ' + s + ' by ' + top?.className);
  }
  b.click();
}
async function command(value) {
  await waitFor('.tok-term-prompt-row');
  const sink = $('.tok-term-sink');
  sink.value = value;
  sink.dispatchEvent(new Event('input'));
  key('Enter');
}
async function choose(index = 1) {
  const s = '.tok-choice-item:nth-child(' + index + ')';
  await waitFor(s);
  click(s);
}
function openDesktopApp(name) {
  const s = '[data-open="' + name + '"]';
  const btn = $(s);
  for (const detail of [1,2]) btn.dispatchEvent(new MouseEvent('click',{bubbles:true,detail}));
  assert(btn.isConnected,'desktop icon detached before double-click');
  btn.dispatchEvent(new MouseEvent('dblclick',{bubbles:true,detail:2}));
}
function stop(name) {
  if (pauseAt !== name) return false;
  document.title = 'STOP · ' + name;
  return true;
}
const stage = '.tok-scene-fullscreen';
const current = () => $(stage).dataset.frame;
const cut = '.seven-cut';
const dialog = '.tok-scene-fullscreen .tok-os-dialog';
const answer = dialog + ' .tok-os-choice-btn';
const hit = name => click('[data-hit="hs_' + name + '"]', true);
const skipCues = () => {
  for (let n = 0; n < 12 && visible('.desktop-navi-cue'); n++) space();
  assert(!visible('.desktop-navi-cue'), 'desktop cue stuck');
};

async function route() {
  await import('../src/tok/main.ts');
  await waitFor('.tok-choice-item');
  if (stop('start')) return;
  const alt = query.has('alt');
  await choose(); await choose(alt ? 1 : 2); await choose();
  for (const c of ['ls','cd WorkPlace','cat conference.txt','mv conference.txt ..','Install InterNet','./InterNet','/chooseone']) await command(c);
  await waitFor('.tok-choice-item');
  key('c',true);
  await command('/chooseone');
  await choose(); await choose();
  await command('/exit'); await command('/chooseone');
  await choose(2); await choose(alt ? 1 : 2); await choose(alt ? 2 : 1);
  await until(() => store.loop.stage === 'ch2_fyy_ctrlc','Ctrl+C');
  if (stop('chat')) return;
  key('c',true);
  await command('Install EyEball'); await command('./EyEball');
  await waitFor('.desktop-navi-cue');
  if (stop('desktop')) return;
  skipCues();
  openDesktopApp('internet');
  await waitFor('[data-view-drawer]');
  if (stop('internet')) return;
  click('[data-view-drawer]', true);
  if (stop('image')) return;
  space();
  assert(!store.loop.noteUnlocked,'image archived before exit');
  space();
  assert(store.note.items.includes('drawer01'), 'missing drawing');
  skipCues();
  openDesktopApp('terminal');
  await command('Install InterTime');
  await waitFor('[data-pupil]');
  skipCues();
  click('[data-toggle-slot]',true);
  click('[data-open-note]',true);
  const drawing = '[data-prop-id="drawer01"]';
  await until(() => {
    if (!visible(drawing)) return false;
    const r = $(drawing).getBoundingClientRect();
    return $(drawing).contains(document.elementFromPoint(r.x + r.width/2, r.y + r.height/2));
  }, 'NotE slide-in');
  click(drawing,true);
  await until(() => $('.note-3d-stage canvas, .note-3d-stage img'), 'inspector');
  if (stop('model')) return;
  assert($('.note-3d-wrap').scrollWidth <= $('.note-3d-wrap').clientWidth,'prop overflow');
  click('[data-3d-back]',true);
  const dt = new DataTransfer();
  $('[data-prop-id="drawer01"]').dispatchEvent(new DragEvent('dragstart',{dataTransfer:dt}));
  $('[data-drop-bay]').dispatchEvent(new DragEvent('drop',{dataTransfer:dt}));
  if (stop('dive')) return;
  click('[data-pupil].lit',true);
  await waitFor(dialog);
  await until(() => !$('.it2-white-portal.expanding'), 'portal');
  assert(current() === 'black','no black wake up');
  await until(() => visible('[data-hit="hs_desk"]') || (space(),false),'bedroom');
  if (stop('room')) return;
  const roomPlate = $('.seven-film img');
  assert(!$('.tok-hs-dot'), 'floating targets');
  hit('desk');
  assert(visible(dialog) && !$('.tok-hs-pin'), 'investigation input leaked');
  space(); hit('easel'); space();
  assert(roomPlate && roomPlate === $('.seven-film img'), 'desk and easel moved the room');
  hit('front_door'); space(); hit('wardrobe'); space();
  hit('bath_door'); hit('mirror');
  assert(current() === 'bath' && visible('[data-actor="tired"]'), 'missing mirror reflection');
  if (stop('mirror')) return;
  space(); hit('shower'); space(); hit('sink');
  assert(current() === 'bath' && visible('[data-actor="washed"]'), 'wash moved the room');
  space();
  hit('back_room');
  assert(!visible(dialog),'replayed room intro');
  hit('wardrobe'); space(); hit('front_door');
  hit('leave_alley');
  await until(() => $('.seven-film img')?.src.endsWith('/cafe.png'), 'cafe plate');
  const cafePlate = $('.seven-film img');
  assert(!visible(dialog) && visible('[data-hit="hs_talk_tian"]') && visible('[data-hit="hs_talk_mako"]'), 'cafe started before click');
  if (stop('cafe')) return;
  hit(alt ? 'talk_tian' : 'talk_mako');
  assert(visible(dialog) && !$('.tok-hs-pin'), 'double conversation');
  let checked = false;
  for (let n = 0; n < 245; n++) {
    const f = current();
    if (visible(stage)) {
      if (f === 'cafe') assert(cafePlate === $('.seven-film img'), 'cafe scene shifted during speech');
      if (visible('.seven-card') && stop('draw')) return;
      if (stop(f)) return;
      key('Escape');
      assert(visible(stage),'Escape exited a story');
      if (visible('.tok-fs-note-btn.calling')) {
        assert(!visible(answer),'answer before note');
        click('.tok-fs-note-btn',true);
        assert(visible('.note-phone-body.timeline'),'timeline hidden');
        assert(!visible('.note-3d-send'),'dive through note');
        checked = true;
        if (stop('timeline')) return;
        click('.tok-fs-note-btn',true);
      } else if (visible(answer)) {
        const opt = query.has('alt') && document.querySelectorAll(answer).length > 1 ? answer+':last-child' : answer;
        click(opt,true);
      } else if (visible(dialog) || visible(cut)) {
        if (!visible('.seven-cut.timed')) space();
      } else if (visible('.tok-hs-pin')) {
        const target = $('.tok-hs-pin');
        if (stop(target.dataset.hit)) return;
        if (target.dataset.hit === 'hs_cards') assert(target.closest('[data-actor="deal"]'), 'cards drift');
        if (target.dataset.hit === 'hs_grab_badge') assert(target.closest('[data-actor="arrest"]'), 'badge drift');
        click('.tok-hs-pin',true);
      }
    } else if (visible('[data-ei]')) {
      click('[data-ei]',true);
    } else if (visible('.tok-x86-desktop')) {
      if (store.loop.completedArcs.includes('loop1_sakura')) break;
      assert(store.loop.completedArcs.includes('loop1_fyy'),'early desktop');
      click('[data-dial="11098"]');
      click('[data-prop-id="sakura_card"]');
      click('[data-3d-insert]');
      click('[data-pupil].lit',true);
      await waitFor(stage);
      await until(() => !$('.it2-white-portal.expanding'), 'second portal');
    }
    await sleep(25);
  }
  assert(checked,'NotE was not opened');
  assert(store.loop.completedArcs.length === 2 && visible('.tok-x86-desktop'), 'story incomplete');
  assert(store.note.items.length === 4, 'props');
  assert(!store.resolveDive('83314','gfish_badge').ok,'unwritten arc open');
  assert(!document.body.innerText.includes('待作者'), 'placeholder');
  document.title = 'PASS · ' + store.loop.completedArcs.join(' / ') + ' · ' + store.note.items.join(' / ');
}
route().catch(e => {
  document.title = 'FAIL · ' + e.message + ' · ' + step + ' · ' + store.loop.stage;
  const error = document.createElement('pre');
  error.style.cssText = 'position:fixed;z-index:9999;left:0;top:0;margin:0;background:#300;color:#fff;padding:12px;white-space:pre-wrap';
  error.textContent = e.stack;
  document.body.append(error);
});
