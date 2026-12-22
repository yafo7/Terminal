import { store, ITEM_CATALOG, type ArcId } from './state.ts';
import { STORY_ARCS, type ArcDef, type Cue, type Frame, type HotspotDef, type SceneDef } from './story-data.ts';
import { portraitUrl } from './avatars.ts';
import { Sfx, wakeAudio } from './audio.ts';
import { SceneLight } from './scene-light.ts';
export interface SceneEngineCallbacks {
  onWhiteoutReplayEyEball: (arc: ArcDef) => void;
  onToggleNotE: (timeline: boolean) => void;
  closeNotE: () => void;
  isReadingNote: () => boolean;
}

import { CastLayer, PEOPLE, STAGING, actorUrl, frameUrl, type Actor } from './staging.ts';

export class SceneEngine {
  readonly root = document.createElement('div');
  private readonly cb: SceneEngineCallbacks;
  private readonly stage: HTMLElement;
  private readonly hotspots: HTMLElement;
  private readonly dialog: HTMLElement;
  private readonly choices: HTMLElement;
  private readonly cut: HTMLButtonElement;
  private readonly light: SceneLight;
  private readonly note: HTMLButtonElement;
  private readonly flash: HTMLElement;
  private readonly flags = new Set<string>();
  private readonly visited = new Set<string>();
  private readonly cast: CastLayer;
  private readonly hint: HTMLElement;
  private readonly fast = new URLSearchParams(location.search).has('fast');
  private arc: ArcDef | null = null;
  private cue?: Cue;
  private timer = 0;
  private queue: Cue[] = [];
  private after?: () => void;
  private frame?: Frame;
  private noteRead = false;
  private pinned: HTMLImageElement[] = [];

  constructor(parent: HTMLElement, cb: SceneEngineCallbacks) {
    this.cb = cb;
    this.root.className = 'tok-scene-fullscreen';
    this.root.hidden = true;
    this.root.innerHTML = `
      <div class="seven-stage">
        <div class="seven-film"></div>
        <canvas class="tok-scene-snow" width="640" height="360"></canvas>
        <div class="stage-cast"></div>
        <div class="tok-hotspots-layer"></div>
      </div>
      <div class="stage-hint" hidden aria-hidden="true"></div>
      <button class="seven-cut" hidden aria-label="继续"></button>
      <div class="tok-os-dialog" hidden aria-live="polite">
        <div class="tok-os-dlg-left">
          <div class="tok-os-speaker"></div>
          <div class="tok-os-text"></div>
          <div class="tok-os-choices"></div>
          <div class="tok-os-next">SPACE ▾</div>
        </div>
        <div class="tok-os-portrait"></div>
      </div>
      <div class="seven-gift" hidden></div>
      <button type="button" class="tok-fs-note-btn">NotE</button>
      <div class="tok-scene-whiteout"></div>`;
    parent.append(this.root);
    this.stage = this.root.querySelector('.seven-stage')!;
    this.hotspots = this.root.querySelector('.tok-hotspots-layer')!;
    this.cast = new CastLayer(this.root.querySelector('.stage-cast')!);
    this.hint = this.root.querySelector('.stage-hint')!;
    this.light = new SceneLight(this.root.querySelector('canvas')!);
    this.dialog = this.root.querySelector('.tok-os-dialog')!;
    this.choices = this.root.querySelector('.tok-os-choices')!;
    this.note = this.root.querySelector('.tok-fs-note-btn')!;
    this.flash = this.root.querySelector('.tok-scene-whiteout')!;
    this.cut = this.root.querySelector('.seven-cut')!;
    this.note.onclick = () => { Sfx.select(); this.cb.onToggleNotE(this.note.classList.contains('calling')); };
    this.dialog.onclick = e => {
      if (!(e.target as Element).closest('button')) this.advance();
    };
    this.cut.onclick = () => this.advance();
  }

  get active() { return this.arc !== null; }

  handleKeyDown(e: KeyboardEvent) {
    if (this.cb.isReadingNote()) return;
    if (e.code === 'Space' || e.key === ' ') {
      if (!this.cue || this.choices.childElementCount) return;
      e.preventDefault();
      if (!e.repeat) this.advance();
    }
  }

  // Only the timeline tab satisfies the script cue "玩家翻阅". No inferred answer.
  onReadTimeline() {
    if (this.cue && 'checkNote' in this.cue && this.cue.checkNote) {
      this.noteRead = true;
      this.renderChoices();
    }
  }

  startArc(id: ArcId, preview?: 'room' | 'cafe' | 'bar') {
    if (this.active) return;
    this.arc = STORY_ARCS[id];
    this.flags.clear();
    this.visited.clear();
    this.frame = undefined;
    this.note.disabled = false;
    this.note.hidden = !store.loop.noteUnlocked;
    this.noteRead = false;
    this.root.hidden = false;
    this.root.parentElement!.classList.add('reading-story');
    const place = store.transient && id === 'loop1_fyy' ? preview : undefined;
    const start = place === 'cafe' ? 'fyy_m3_cafe' : place === 'bar' ? 'fyy_m3_bar' : this.arc.startSceneId;
    this.enter(this.arc.scenes[start], place === 'room');
  }

  private enter(scene: SceneDef, skipOpening = false) {
    const first = !this.visited.has(scene.id);
    this.visited.add(scene.id);
    this.root.dataset.scene = scene.id;
    this.clearTargets();
    this.dialog.hidden = this.cut.hidden = true;
    const opening = first && !skipOpening ? scene.introLines ?? [] : [];
    const initial = opening[0];
    const next = scene.autoNextSceneId && this.arc?.scenes[scene.autoNextSceneId];
    const assets = new Set<string>();
    const preload = (id?: Frame) => { if (id && id !== 'black') assets.add(frameUrl(id)); };
    const preloadCues = (lines: Cue[]) => {
      for (const c of lines) {
        preload('shot' in c ? c.shot : c.frame);
        if (c.cast) for (const p of STAGING[c.cast]) assets.add(actorUrl(p.id));
        if ('detail' in c && c.detail) assets.add('/tok/art/seven/' + c.detail + '.png');
        if ('choices' in c) for (const choice of c.choices ?? []) preloadCues(choice.reply);
      }
    };
    this.showFrame(initial && ('shot' in initial ? initial.shot : initial.frame) || scene.bg);
    this.cast.show(scene.cast ?? 'empty');
    preload(scene.bg);
    preloadCues(opening);
    for (const h of scene.hotspots ?? []) {
      preloadCues(h.lines);
      if (h.linesWhenFlag) preloadCues(h.linesWhenFlag.lines);
      if (h.nextSceneId) preload(this.arc?.scenes[h.nextSceneId]?.bg);
      if (h.linesWhenFlag?.nextSceneId) preload(this.arc?.scenes[h.linesWhenFlag.nextSceneId]?.bg);
    }
    if (next) preload(next.bg);
    this.pinned = Array.from(assets, src => {
      const img = new Image();
      img.src = src;
      return img;
    });
    const begin = () => this.play(opening, () => {
      if (scene.endOutcome === 'whiteout') this.finish();
      else if (next) this.enter(next);
      else this.explore(scene);
    });
    if (opening.length && scene.talkTo?.length) {
      for (const id of scene.talkTo) this.addTarget('hs_talk_' + id, PEOPLE[id], 'talk', begin, id);
    } else begin();
  }

  private showFrame(id: Frame) {
    if (this.frame === id) return;
    this.frame = id;
    const film = this.stage.querySelector('.seven-film')!;
    this.root.dataset.frame = id;
    this.light.show(id);
    if (id === 'black') { film.replaceChildren(); return; }
    const img = document.createElement('img');
    img.alt = '';
    img.draggable = false;
    img.src = frameUrl(id);
    const reveal = () => {
      if (this.frame !== id || !this.active) return;
      film.replaceChildren(img);
    };
    if (img.complete) reveal();
    else img.onload = reveal;
  }

  private clearTargets() {
    this.hint.hidden = true;
    this.hotspots.replaceChildren();
    this.cast.clearTargets();
  }

  private addTarget(id: string, label: string, kind: HotspotDef['kind'], run: () => void, actor?: Actor) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.hit = id;
    button.className = 'tok-hs-pin';
    button.setAttribute('aria-label', label);
    const hint = this.hint;
    const show = (x: number, y: number) => {
      if (this.cb.isReadingNote()) return;
      if (hint.hidden || hint.textContent !== label) {
        hint.dataset.kind = kind ?? 'inspect';
        hint.textContent = label;
        hint.hidden = false;
      }
      hint.style.left = Math.max(8, Math.min(x + 15, innerWidth - hint.offsetWidth - 8)) + 'px';
      hint.style.top = (y > 56 ? y - 45 : y + 20) + 'px';
    };
    button.onpointermove = e => { if (e.pointerType !== 'touch') show(e.clientX, e.clientY); };
    button.onfocus = () => {
      const box = button.getBoundingClientRect();
      show(box.left + box.width / 2, box.top + box.height / 2);
    };
    button.onpointerleave = button.onblur = () => { hint.hidden = true; };
    button.onclick = () => {
      if (this.cb.isReadingNote()) return;
      wakeAudio();
      Sfx.select();
      this.clearTargets();
      run();
    };
    if (actor) this.cast.target(actor, button);
    else this.hotspots.append(button);
    return button;
  }

  private explore(scene: SceneDef) {
    this.clearTargets();
    for (const h of scene.hotspots ?? []) {
      if (h.requireFlag && !this.flags.has(h.requireFlag)) continue;
      if (h.hideIfFlag && this.flags.has(h.hideIfFlag)) continue;
      const button = this.addTarget(h.id, h.label, h.kind, () => this.inspect(h, scene), h.actor);
      if (h.actor && !h.size) continue;
      button.classList.remove('person');
      const [width, height] = h.size ?? [16, 24];
      Object.assign(button.style, { left: h.x + '%', top: h.y + '%', width: width + '%', height: height + '%' });
    }
  }

  private inspect(h: HotspotDef, scene: SceneDef) {
    const alt = h.linesWhenFlag && this.flags.has(h.linesWhenFlag.flag) ? h.linesWhenFlag : undefined;
    const next = alt?.nextSceneId ?? h.nextSceneId;
    const actions = alt?.lines ?? h.lines;
    this.play(actions, () => {
      if (h.endOutcome === 'whiteout') this.finish();
      else if (next) this.enter(this.arc!.scenes[next]);
      else {
        if (actions.some(c => 'shot' in c && c.temporary)) {
          this.cast.show(scene.cast ?? 'empty');
          this.light.show(scene.bg);
        }
        this.explore(scene);
      }
    });
  }

  private play(lines: Cue[], done: () => void) {
    this.queue = [...lines];
    this.after = done;
    this.next();
  }

  private advance() {
    if (!this.cue || this.cb.isReadingNote()) return;
    if ('choices' in this.cue && this.cue.choices?.length) return;
    wakeAudio();
    Sfx.select();
    this.next();
  }

  private next() {
    clearTimeout(this.timer);
    const c = this.cue = this.queue.shift();
    const gift = this.root.querySelector<HTMLElement>('.seven-gift')!;
    this.dialog.hidden = this.cut.hidden = gift.hidden = true;
    this.cast.speaker();
    this.note.classList.remove('calling');
    this.choices.replaceChildren();
    if (!c) {
      const done = this.after;
      this.after = undefined;
      done?.();
      return;
    }
    if (c.cast) this.cast.show(c.cast);
    if (c.setFlag) this.flags.add(c.setFlag);
    if (c.grantItem) store.ensureItem(c.grantItem);
    if (c.grantCard) store.ensureCard(c.grantCard);
    if (c.sfx && c.sfx !== 'none') Sfx[c.sfx === 'phone' ? 'phonePing' : c.sfx]();
    if (c.grantItem || c.grantCard) {
      const item = c.grantItem && ITEM_CATALOG[c.grantItem];
      gift.hidden = false;
      gift.replaceChildren();
      if (item) {
        const icon = new Image();
        icon.src = item.thumbUrl;
        icon.alt = '';
        gift.append(icon);
      }
      gift.append([item ? item.name : c.grantCard!.name, c.grantCard?.code].filter(Boolean).join('  ·  '));
    }
    if ('shot' in c) {
      this.showFrame(c.shot);
      if (c.cast === 'washing') this.light.show(c.shot, true);
      this.cut.hidden = false;
      this.cut.classList.toggle('timed', !!c.holdMs);
      this.cut.replaceChildren();
      if (c.detail) {
        const detail = new Image();
        detail.className = 'seven-detail';
        detail.alt = '';
        detail.draggable = false;
        detail.src = '/tok/art/seven/' + c.detail + '.png';
        this.cut.append(detail);
      }
      if (c.cards) this.cards(c.cards === 'pair');
      if (c.holdMs) {
        const resume = () => {
          if (this.cb.isReadingNote()) this.timer = window.setTimeout(resume, 150);
          else this.next();
        };
        this.timer = window.setTimeout(resume, this.fast ? 40 : c.holdMs);
      }
      return;
    }
    if (c.frame) this.showFrame(c.frame);
    this.cast.speaker(c.speaker);
    this.dialog.hidden = false;
    this.dialog.querySelector('.tok-os-speaker')!.textContent = c.speaker;
    this.dialog.querySelector('.tok-os-text')!.textContent = c.text;
    const face = this.dialog.querySelector<HTMLElement>('.tok-os-portrait')!;
    face.hidden = !c.portrait;
    if (c.portrait && face.dataset.face !== c.portrait) {
      const image = new Image();
      image.src = portraitUrl(c.portrait);
      image.alt = c.speaker;
      face.replaceChildren(image);
      face.dataset.face = c.portrait;
    }
    this.renderChoices();
  }

  private renderChoices() {
    const c = this.cue;
    if (!c || !('text' in c)) return;
    this.choices.replaceChildren();
    this.dialog.querySelector<HTMLElement>('.tok-os-next')!.hidden = !!c.choices;
    const waiting = !!c.checkNote && !this.noteRead;
    this.note.classList.toggle('calling', waiting);
    if (waiting) return;
    for (const option of c.choices ?? []) {
      const b = document.createElement('button');
      b.className = 'tok-os-choice-btn';
      b.textContent = option.label;
      b.onclick = e => {
        e.stopPropagation();
        Sfx.confirm();
        this.cb.closeNotE();
        if (option.setFlag) this.flags.add(option.setFlag);
        this.queue.unshift(...option.reply);
        this.next();
      };
      this.choices.append(b);
    }
  }

  private cards(pair: boolean) {
    for (const symbol of pair ? ['♣', '♦'] : ['♣']) {
      const card = document.createElement('span');
      card.className = 'seven-card';
      card.innerHTML = '<b>4<br>' + symbol + '</b><i>' + ('<span>' + symbol + '</span>').repeat(4) + '</i><b>4<br>' + symbol + '</b>';
      this.cut.append(card);
    }
  }

  private finish() {
    const arc = this.arc!;
    this.cb.closeNotE();
    this.note.disabled = true;
    if (arc.onCompleteNode) store.unlockNode(arc.onCompleteNode);
    store.markArcComplete(arc.id);
    Sfx.whiteout();
    this.flash.classList.add('active');
    window.setTimeout(() => {
      this.light.stop();
      this.pinned = [];
      this.arc = null;
      this.root.hidden = true;
      this.root.parentElement!.classList.remove('reading-story');
      this.flash.classList.remove('active');
      this.cb.onWhiteoutReplayEyEball(arc);
    }, this.fast ? 90 : 1200);
  }
}
