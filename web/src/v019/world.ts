// Port of WorldHost (Seeing video call) + Wish_Coast (CoastCat, IslandWish, CoastalLight shader approximated in Canvas 2D).
import { S, W, Chat, save, passageOpen, wet } from './session.ts';
import { Sfx, play, voice, stopVoice } from './audio.ts';
import { hub, el, img, art, box, now } from './hub.ts';
import type { Desktop } from './desktop.ts';

const RTW = 1280, RTH = 720;
const Floor = -2.9, Deck = Floor + .19;
const DeckUV = [.180, .192, .170];
const Rooms = ['Island', 'Causeway', 'Town'].map((n, i) => {
  const cy = -2.9 + 4.5 - 9 * DeckUV[i], cx = (i - 1) * 16;
  return { name: n, minX: cx - 8, maxX: cx + 8, minY: cy - 4.5, maxY: cy + 4.5, cx, cy };
});
type Room = typeof Rooms[number];
const SisterStart = -17.3, BrotherStart = -18.02, PillarX = -3.6, GateX = 5.4, TownX = 18.9;
const Pictures = [art.tide('CutSun'), art.tide('Gate'), art.tide('CutSun'), art.tide('School'), art.bench('Kitten0'), art.bench('Kitten0'), art.tide('CutMoon')];

function load(src: string) { const i = new Image(); i.src = src; return i; }
const Img = {
  rooms: Rooms.map(r => load(art.tide(r.name))),
  sister: load(art.tide('Sister')), brother: load(art.tide('Brother')), pillar: load(art.tide('Pillar')), gate: load(art.tide('Gate')),
  glint: load(art.tide('CutGlint')), bubble: load(art.tide('CutBubble')),
  pictures: Pictures.map(load),
  kitten: Array.from({ length: 7 }, (_, i) => load(art.bench('Kitten' + i))),
};

type Target = 'sister' | 'brother' | 'pillar' | 'gate';
type Exchange = 'none' | 'wish' | 'arrival' | 'greeting' | 'barrier';

class Coast {
  // CoastCat
  x = W.visited ? W.catX : -20; facingLeft = W.catLeft;
  elevation = 0; fall = 0; gait = 0; look = 0; gaze = .55;
  room: Room = Rooms[0];
  cam = { x: 0, y: 0 };
  readonly half = 2.16; readonly ppu = RTH / (2 * 2.16);
  // IslandWish
  exchange: Exchange = 'none'; line = 0;
  get paused() { return this.exchange !== 'none'; }
  get walking() { return passageOpen() && !S.crossed; }
  private drops: { x: number; y: number; layer: number }[] = [];

  constructor() {
    if (!W.visited) { W.visited = true; W.catX = this.x; }
    this.room = this.roomAt(this.x);
    for (let i = 0; i < 420; i++) this.drops.push({ x: Math.random() * (RTW + 400), y: Math.random() * RTH, layer: i % 3 === 0 ? 1 : 0 });
    this.frame(0, 0, false, 0);
  }
  roomAt(x: number) { for (let i = 0; i < Rooms.length - 1; i++) if (x < Rooms[i].maxX) return Rooms[i]; return Rooms[Rooms.length - 1]; }
  limit(x: number) {
    let end = Rooms[2].maxX - .25;
    if (!passageOpen() && this.x < GateX) end = GateX - .36;
    return Math.max(Rooms[0].minX + .25, Math.min(end, x));
  }
  sisterX() { return SisterStart + S.walk; }
  brotherX() { return BrotherStart + S.walk; }
  bob() { return this.walking ? .033 * Math.abs(Math.sin(S.walk * 7)) : 0; }

  frame(dt: number, horizontal: number, jump: boolean, vertical: number) {
    const next = this.x + horizontal * 2.65 * dt;
    this.x = this.limit(next);
    this.room = this.roomAt(this.x);
    if (horizontal !== 0) this.facingLeft = horizontal < 0;
    if (this.elevation <= 0 && jump) this.fall = 4.4;
    this.fall -= 12 * dt;
    this.elevation = Math.max(0, this.elevation + this.fall * dt);
    if (this.elevation === 0) this.fall = 0;
    this.gait += dt * 9 * Math.abs(horizontal);
    this.look += (vertical * .86 - this.look) * (1 - Math.exp(-8 * dt));
    this.gaze += ((this.facingLeft ? -.55 : .55) - this.gaze) * (1 - Math.exp(-5 * dt));
    const width = this.half * (16 / 9);
    const bob = this.elevation <= 0 ? Math.abs(Math.sin(this.gait * 1.4)) * .035 : 0;
    const r = this.room, ext = 8;
    const tx = this.x + this.gaze;
    this.cam.x = Math.max(r.cx - Math.max(0, ext - width), Math.min(r.cx + Math.max(0, ext - width), tx));
    this.cam.y = Math.max(r.minY + this.half, Math.min(r.maxY - this.half, Deck + this.half * .44 + this.look * 1.1 + this.elevation * .35 + bob));
    W.catX = this.x; W.catLeft = this.facingLeft;
  }
  sprite(horizontal: number) {
    return this.elevation > 0 ? (this.fall > 0 ? 5 : 6) : horizontal !== 0 ? 1 + Math.floor(this.gait) % 4 : 0;
  }

  // IslandWish
  tick(dt: number) {
    if (passageOpen() && !S.crossed && !this.paused) {
      const goal = TownX - SisterStart;
      S.walk = Math.min(goal, S.walk + 2.25 * dt);
      if (this.sisterX() >= TownX - .01) { S.crossed = true; save(); }
    }
  }
  private posOf(t: Target) { return t === 'sister' ? this.sisterX() : t === 'brother' ? this.brotherX() : t === 'pillar' ? PillarX : GateX; }
  nearest(): Target | null {
    let best: Target | null = null, distance = 1.4;
    const consider = (t: Target) => {
      const x = this.posOf(t);
      if (this.roomAt(x) !== this.room) return;
      const dx = Math.abs(this.x - x);
      if (dx < distance) { best = t; distance = dx; }
    };
    if (!this.walking) { consider('sister'); consider('brother'); }
    if (!passageOpen()) consider('gate');
    return best;
  }
  interact() {
    if (this.paused) {
      const n = this.exchange === 'wish' ? 3 : this.exchange === 'arrival' ? 2 : 1;
      if (++this.line < n) { this.showLine(); return; }
      if (this.exchange === 'wish') S.heardWish = true;
      if (this.exchange === 'arrival') S.thanked = true;
      this.exchange = 'none';
      stopVoice();
      save();
      return;
    }
    const target = this.nearest();
    if (!target || target === 'pillar') return;
    this.exchange = target === 'gate' ? 'barrier' : S.thanked ? 'greeting' : S.crossed ? 'arrival' : 'wish';
    this.line = 0;
    this.showLine();
  }
  lineId() { return this.exchange === 'barrier' ? 6 : this.exchange === 'greeting' ? 5 : this.exchange === 'arrival' ? 3 + this.line : this.line; }
  speaker(): Target { const id = this.lineId(); return this.exchange === 'barrier' ? 'gate' : id === 1 || id === 3 ? 'brother' : 'sister'; }
  private showLine() { const id = this.lineId(); stopVoice(); if (id < 6) voice(id); }

  // ---------- Drawing ----------
  private sx(wx: number) { return (wx - this.cam.x) * this.ppu + RTW / 2; }
  private sy(wy: number) { return RTH / 2 - (wy - this.cam.y) * this.ppu; }
  private piece(g: CanvasRenderingContext2D, im: HTMLImageElement, x: number, height: number, bottom = Floor) {
    if (!im.complete || !im.naturalHeight) return;
    const w = height * im.naturalWidth / im.naturalHeight;
    g.drawImage(im, this.sx(x - w / 2), this.sy(bottom + height), w * this.ppu, height * this.ppu);
  }
  draw(g: CanvasRenderingContext2D, dt: number, horizontal: number) {
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#162220'; g.fillRect(0, 0, RTW, RTH);
    Rooms.forEach((r, i) => {
      const im = Img.rooms[i];
      if (!im.complete) return;
      g.drawImage(im, this.sx(r.minX), this.sy(r.maxY), 16 * this.ppu + 1, 9 * this.ppu + 1);
    });
    const day = Math.min(1, Math.max(0, .5 + .65 * Math.cos((W.hour - 12) * .261799)));
    const dusk = 1 - Math.abs(2 * day - 1);
    const sun = (W.weather === 'Sun' ? 1 : 0) * day;
    if (sun > 0) {
      g.globalAlpha = sun;
      g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgb(255,255,232)'; g.fillRect(0, 0, RTW, RTH);
      g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgb(6,6,6)'; g.fillRect(0, 0, RTW, RTH);
      g.globalAlpha = 1;
    }
    if (wet()) {
      g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgb(199,214,224)'; g.fillRect(0, 0, RTW, RTH);
      g.globalCompositeOperation = 'source-over';
      g.lineCap = 'butt';
      for (const d of this.drops) {
        const big = d.layer === 1;
        d.y += dt * 750; d.x -= dt * 270;
        if (d.y > RTH + 20) { d.y -= RTH + 40; d.x = Math.random() * (RTW + 400); }
        if (d.x < -40) d.x += RTW + 400;
        const len = big ? 24 : 17;
        g.strokeStyle = big ? 'rgba(227,245,240,.28)' : 'rgba(227,245,240,.40)';
        g.lineWidth = big ? 3.4 : 2.4;
        g.beginPath(); g.moveTo(d.x, d.y); g.lineTo(d.x + len * .36, d.y - len); g.stroke();
      }
    }
    g.globalCompositeOperation = 'source-over';
    this.piece(g, Img.pillar, PillarX, 1.47);
    if (!passageOpen()) this.piece(g, Img.gate, GateX, .76);
    this.piece(g, Img.brother, this.brotherX(), .96, Floor + this.bob());
    this.piece(g, Img.sister, this.sisterX(), 1.16, Floor + this.bob());
    const k = Img.kitten[this.sprite(horizontal)];
    if (k.complete) {
      const w = .773, h = .516, cx = this.sx(this.x), cy = this.sy(Deck + this.elevation);
      g.save(); g.translate(cx, cy); if (this.facingLeft) g.scale(-1, 1);
      g.imageSmoothingEnabled = false;
      g.drawImage(k, -w / 2 * this.ppu, -h / 2 * this.ppu, w * this.ppu, h * this.ppu);
      g.restore(); g.imageSmoothingEnabled = true;
    }
    const moon = [.072, .155, .34].map(v => Math.round(255 * (v + (1 - v) * day)));
    g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgb(${moon.join(',')})`; g.fillRect(0, 0, RTW, RTH);
    if (dusk > .01) { g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgb(${Math.round(17 * dusk)},${Math.round(4 * dusk)},0)`; g.fillRect(0, 0, RTW, RTH); }
    g.globalCompositeOperation = 'source-over';

    // World canvas overlays (reference 1600x900 scaled into the 1280x720 feed).
    const u = .8;
    const target = this.nearest();
    if (!this.paused && target && (target === 'pillar' || !this.walking)) {
      const p = this.above(target);
      const s = 39 * u * (1 + .10 * Math.sin(now() * 3.5));
      g.globalAlpha = 1;
      g.drawImage(Img.glint, p.x - s / 2 + 1, p.y - s / 2 + 1, s, s);
      g.drawImage(Img.glint, p.x - s / 2, p.y - s / 2, s, s);
    }
    if (this.paused) {
      const p = this.above(this.speaker());
      const s = 86 * u, left = p.x - .36 * s, top = p.y - .97 * s;
      g.drawImage(Img.bubble, left, top, s, s);
      g.drawImage(Img.pictures[this.lineId()], left + 22 * u, top + 14 * u, 46 * u, 47 * u);
    }
  }
  private above(t: Target) {
    const h = t === 'gate' ? 1.08 : t === 'brother' ? 1.30 : 1.59;
    const bob = t === 'sister' || t === 'brother' ? this.bob() : 0;
    return { x: this.sx(this.posOf(t)), y: this.sy(Floor + bob + h) };
  }
}

export class WorldHost {
  busy = false;
  loaded = false;
  contact = '';
  private canvas: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;
  private noise: HTMLImageElement; private mask: HTMLImageElement; private pulseEl: HTMLDivElement;
  private lidT: HTMLDivElement; private lidB: HTMLDivElement;
  private hud: HTMLDivElement; private liveDot: HTMLImageElement; private liveFace: HTMLImageElement; private bars: HTMLDivElement[] = [];
  private hangup: HTMLDivElement; private overlay: HTMLDivElement; private ringA: HTMLImageElement; private ringB: HTMLImageElement; private callFace: HTMLImageElement;
  private flash = 0; private blink = 0;
  private coast: Coast | null = null;
  private held = new Set<string>();
  private jump = false;

  constructor(readonly desk: Desktop, body: HTMLDivElement) {
    hub.world = this;
    body.classList.add('seeing');
    el('div', 'fill', body).style.background = '#162220';
    this.canvas = el('canvas', 'feed', body);
    this.canvas.width = RTW; this.canvas.height = RTH;
    this.canvas.style.display = 'none';
    this.g = this.canvas.getContext('2d')!;
    this.noise = img(art.story('Fog'), 'noise', body);
    this.mask = img(art.story('CatPovMask'), 'fill px', body); this.mask.style.display = 'none';
    this.pulseEl = el('div', 'fill', body); this.pulseEl.style.background = 'rgb(255,242,204)'; this.pulseEl.style.opacity = '0';
    this.lidT = el('div', 'lid top', body); this.lidB = el('div', 'lid bottom', body);
    this.hud = box(el('div', 'live-hud', body), 12, 12, 108, 38);
    this.liveDot = box(img(art.story('Dot'), 'px', this.hud), 10, 13, 12, 12);
    this.liveFace = box(img('', 'px contain', this.hud), 30, 5, 28, 28);
    for (let i = 0; i < 3; i++) this.bars.push(box(el('div', '', this.hud), 68 + i * 10, 24 - i * 5, 6, 8 + i * 5, '#9EDCCB'));
    this.hud.style.display = 'none';
    this.hangup = el('div', 'hangup', body);
    box(img(art.story('Glyph_hangup'), 'px contain', this.hangup), 13, 5, 28, 24);
    this.hangup.addEventListener('click', e => { e.stopPropagation(); this.hangUp(); });
    this.hangup.style.display = 'none';
    this.overlay = el('div', 'fill call', body);
    this.ringA = img(art.story('Ring'), 'ring', this.overlay);
    this.ringB = img(art.story('Ring'), 'ring', this.overlay);
    const frame = el('div', 'avatar', this.overlay);
    this.callFace = box(img('', 'px contain', frame), 12, 12, 60, 60);
    this.overlay.style.display = 'none';
    addEventListener('keyup', e => this.held.delete(e.key.toLowerCase()));
    addEventListener('blur', () => this.held.clear());
    requestAnimationFrame(this.update);
  }
  resize() { /* fixed 1280x720 feed, stretched like the Unity RenderTexture */ }
  pulse() { this.flash = 1; }

  key(e: KeyboardEvent) {
    const k = e.key.toLowerCase();
    if (!e.repeat) {
      if (k === ' ') this.jump = true;
      if (k === 'e' && this.coast) this.coast.interact();
    }
    this.held.add(k);
    if (['a', 'd', 'w', 's', ' ', 'arrowleft', 'arrowright', 'e'].includes(k)) e.preventDefault();
  }

  showCall(contact: string, face: string | null) {
    if (!this.busy) void this.dialAndLoad(contact, face);
  }
  private async dialAndLoad(contact: string, face: string | null) {
    this.busy = true;
    this.contact = contact || 'cat';
    if (this.loaded) this.unload();
    this.overlay.style.display = '';
    this.callFace.style.display = face ? '' : 'none';
    if (face) this.callFace.src = face;
    play(Sfx.ring());
    const start = now();
    let second = false;
    await new Promise<void>(r => {
      const step = () => {
        const t = now() - start;
        if (!second && t > .44) { second = true; play(Sfx.ring()); }
        this.rings(t);
        if (t < .82) requestAnimationFrame(step); else r();
      };
      step();
    });
    this.coast = new Coast();
    this.overlay.style.display = 'none';
    this.loaded = true;
    this.canvas.style.display = '';
    this.hud.style.display = '';
    this.liveFace.style.display = face ? '' : 'none';
    if (face) this.liveFace.src = face;
    this.mask.style.display = this.contact === 'cat' ? '' : 'none';
    this.hangup.style.display = '';
    play(Sfx.connect());
    if (S.internet) Chat.add(this.contact, false, this.contact === 'cat' ? '视频已接通 · 猫猫视角' : '视频通话已接通', null, true);
    this.blink = 1; this.flash = 1;
    this.busy = false;
  }
  private rings(t: number) {
    const wave = (r: HTMLImageElement, phase: number) => {
      const k = (t * 1.4 + phase) % 1;
      r.style.scale = String(.75 + (2.2 - .75) * k);
      r.style.opacity = String((1 - k) * .65);
    };
    wave(this.ringA, 0); wave(this.ringB, .5);
  }
  private unload() {
    this.loaded = false;
    this.canvas.style.display = 'none';
    this.hud.style.display = 'none';
    this.mask.style.display = 'none';
    this.hangup.style.display = 'none';
    this.coast = null;
    stopVoice();
    save();
  }
  hangUp() {
    if (this.busy || !this.loaded) { this.desk.close('seeing'); return; }
    play(Sfx.hangup());
    if (this.contact && S.internet) Chat.add(this.contact, false, '视频通话已结束', null, true);
    this.unload();
    this.desk.close('seeing');
  }

  private last = now();
  private update = () => {
    requestAnimationFrame(this.update);
    const t = now(), dt = Math.min(.05, t - this.last); this.last = t;
    this.flash = Math.max(0, this.flash - dt * 1.6);
    this.pulseEl.style.opacity = String(this.flash * .35);
    this.pulseEl.style.scale = String(1 + (1 - this.flash) * .04);
    const noiseOn = !this.loaded && this.overlay.style.display === 'none';
    this.noise.style.display = noiseOn ? '' : 'none';
    if (noiseOn) this.noise.style.translate = `${Math.floor(Math.random() * 6 - 3)}px ${Math.floor(Math.random() * 6 - 3)}px`;
    this.blink = Math.max(0, this.blink - dt / .32);
    const h = this.blink * this.blink * 52;
    this.lidT.style.height = this.lidB.style.height = h + '%';
    this.lidT.style.display = this.lidB.style.display = this.blink > .001 ? '' : 'none';
    if (this.loaded) {
      this.liveDot.style.opacity = String(.45 + .55 * Math.abs(Math.sin(t * 3.2)));
      this.bars.forEach((b, i) => { b.style.opacity = String(.6 + .4 * Math.sin(t * 4 - i * .8)); });
    }
    const c = this.coast;
    if (!c || !this.loaded) return;
    let horizontal = 0, vertical = 0;
    const active = this.desk.worldInput;
    if (!c.paused) {
      if (active) {
        horizontal = (this.held.has('d') || this.held.has('arrowright') ? 1 : 0) - (this.held.has('a') || this.held.has('arrowleft') ? 1 : 0);
        vertical = (this.held.has('w') ? 1 : 0) - (this.held.has('s') ? 1 : 0);
      }
      c.frame(dt, horizontal, active && this.jump, vertical);
    }
    this.jump = false;
    c.tick(dt);
    c.draw(this.g, dt, horizontal);
    this.canvas.style.filter = W.color ? '' : 'grayscale(1)';
  };
}
