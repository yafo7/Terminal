// Port of DesktopShell + DesktopWindow + DesktopFile + DesktopTrash + DrawerCabinet (Story_Desktop).
import { S, has, mark, count, setCount, save, Chat } from './session.ts';
import { Sfx, play } from './audio.ts';
import { hub, el, img, art, box, now, backOut, pop } from './hub.ts';
import { Terminal } from './terminal.ts';
import { Messenger } from './messenger.ts';
import { HarnessApp } from './harness.ts';
import { WorldHost } from './world.ts';

export let stageScale = 1;
export function setStageScale(s: number) { stageScale = s; }

const Apps = ['terminal', 'internet', 'seeing', 'harness', 'wishes', 'drawer'] as const;
type App = typeof Apps[number] | 'preview';
const Marks = ['', 'MarkInternet', 'MarkSeeing', 'MarkHarness', 'MarkBoard', 'MarkDrawer'];
const CardText = [['elder', 'flower', 'question'], ['child', 'arrows', 'island'], ['bell', 'arrow', 'hospital'], ['rings', 'rings', 'rings'], ['pot', 'cross', 'tear']];
const PokeLines = ['痒！', '干嘛戳我呀。', '我在看着呢。', '桌面好安静。', '嘿嘿。'];
const WallTints = ['#ffffff', 'rgb(255,219,186)', 'rgb(143,168,199)'];
const CamBgs = ['rgb(94,128,115)', 'rgb(138,112,99)', 'rgb(51,69,84)'];
const CleanLines = ['哗啦一下丢进去了，好解压。', '桌面上干净多了！', '全收干净啦，看着真舒服。'];

class Win {
  readonly el: HTMLDivElement;
  readonly body: HTMLDivElement;
  readonly title: HTMLDivElement;
  private home: { x: number; y: number };
  private from = { x: 0, y: 0 };
  private t = 0; private target = 0;
  private maximized = false;
  private normal: { w: number; h: number };
  bigSize: { w: number; h: number } | null = null;
  constructor(readonly desk: Desktop, parent: HTMLElement, readonly id: App, w: number, h: number, at: { x: number; y: number }, mark: string) {
    this.home = { x: at.x, y: -at.y };
    this.normal = { w, h };
    this.el = el('div', 'win', parent);
    this.el.style.width = w + 'px'; this.el.style.height = h + 'px';
    this.title = el('div', 'win-title', this.el);
    img(mark, 'win-mark px', this.title);
    const grips = el('div', 'grips', this.title);
    for (let i = 0; i < 11; i++) box(el('i', '', grips), i * 7, 0, 3, 9, '#A3B29A');
    const close = el('div', 'win-btn close', this.title);
    for (let i = 0; i < 2; i++) el('i', i === 0 ? 'cut a' : 'cut b', close);
    close.addEventListener('click', e => { e.stopPropagation(); desk.close(id); });
    this.body = el('div', 'win-body', this.el);
    this.el.addEventListener('pointerdown', e => { e.stopPropagation(); desk.focus(id); });
    this.title.addEventListener('pointerdown', e => {
      if ((e.target as HTMLElement).closest('.win-btn')) return;
      const sx = e.clientX, sy = e.clientY, hx = this.home.x, hy = this.home.y;
      const move = (m: PointerEvent) => { this.home = { x: hx + (m.clientX - sx) / stageScale, y: hy + (m.clientY - sy) / stageScale }; if (!this.maximized) this.apply(); };
      const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); };
      addEventListener('pointermove', move); addEventListener('pointerup', up);
    });
    this.el.style.opacity = '0'; this.el.style.pointerEvents = 'none'; this.el.style.visibility = 'hidden';
    this.apply();
  }
  addMaximize() {
    const b = el('div', 'win-btn max', this.title);
    img(art.story('Glyph_maximize'), 'px', b);
    b.addEventListener('click', e => { e.stopPropagation(); this.toggleMaximize(); });
  }
  get isOpen() { return this.target > .5; }
  open(icon: { x: number; y: number }) { this.from = icon; this.target = 1; this.el.style.pointerEvents = ''; this.el.style.visibility = ''; this.desk.raise(this.el); this.tick(); }
  close(icon: { x: number; y: number }) { this.from = icon; this.target = 0; this.el.style.pointerEvents = 'none'; this.tick(); }
  toggleMaximize() {
    this.maximized = !this.maximized;
    const s = this.maximized && this.bigSize ? this.bigSize : this.normal;
    this.el.style.width = s.w + 'px'; this.el.style.height = s.h + 'px';
    this.apply();
    hub.world?.resize();
  }
  private running = false;
  private tick() {
    if (this.running) return;
    this.running = true;
    let last = now();
    const step = () => {
      const t = now(), dt = t - last; last = t;
      const rate = this.target > this.t ? .28 : .2;
      this.t = this.target > this.t ? Math.min(this.target, this.t + dt / rate) : Math.max(this.target, this.t - dt / rate);
      this.apply();
      if (this.t !== this.target) requestAnimationFrame(step);
      else { this.running = false; if (this.target === 0) this.el.style.visibility = 'hidden'; }
    };
    requestAnimationFrame(step);
  }
  apply() {
    const e = this.target > .5 ? 1 + 2.2 * Math.pow(this.t - 1, 3) + 1.2 * Math.pow(this.t - 1, 2) : this.t * this.t;
    const scale = .15 + (1 - .15) * e;
    const home = this.maximized ? { x: 0, y: 0 } : this.home;
    const x = this.from.x + (home.x - this.from.x) * e, y = this.from.y + (home.y - this.from.y) * e;
    this.el.style.left = `calc(50% + ${x}px)`; this.el.style.top = `calc(50% + ${y}px)`;
    this.el.style.transform = `translate(-50%, -50%) scale(${scale})`;
    this.el.style.opacity = String(Math.min(1, Math.max(0, this.t * 1.6)));
  }
  shake() {
    const start = now();
    const step = () => {
      const k = now() - start;
      if (k >= .35) { this.el.style.translate = ''; return; }
      this.el.style.translate = `${Math.sin(k * 70) * 8 * (1 - k / .35)}px 0`;
      requestAnimationFrame(step);
    };
    step();
  }
}

interface FileDef { id: string; kind: string; right: number; top: number; icon: string; preview?: string; wish?: number }

export class Desktop {
  active = false;
  needTerminal = false;
  focused: string = '';
  readonly root: HTMLDivElement;
  private desk: HTMLDivElement;
  private wallTint: HTMLDivElement;
  private windowsEl: HTMLDivElement;
  private icons: HTMLDivElement[] = [];
  private badges: HTMLImageElement[] = [];
  private shown: boolean[] = [];
  private wins = new Map<App, Win>();
  private previewArt!: HTMLImageElement;
  private clouds: { el: HTMLElement; x: number; speed: number }[] = [];
  private okb!: HTMLDivElement; private okbFace!: HTMLImageElement; private eyeL!: HTMLImageElement; private eyeR!: HTMLImageElement;
  private mouth!: HTMLImageElement; private flower!: HTMLImageElement;
  private cursorBlock!: HTMLDivElement;
  private toast!: HTMLDivElement; private toastFace!: HTMLImageElement; private toastText!: HTMLDivElement;
  private toastUntil = 0; private toastX = 560; private toastContact = 'okb';
  private trash!: HTMLDivElement; private trashArt!: HTMLImageElement; private trashShake = 0; private trashHover = false; private trashScale = 1;
  private files: { def: FileDef; el: HTMLDivElement; dx: number; dy: number; busy: boolean }[] = [];
  private cards: { el: HTMLDivElement; stamp: HTMLImageElement }[] = [];
  private terminalTarget = 1; private terminalAlpha = 1;
  private blinkAt = now() + 2; private blinkUntil = 0; private happyUntil = 0; private pokeIndex = 0;
  private mouse = { x: -9999, y: -9999 };
  private zTop = 10;

  constructor(readonly stage: HTMLElement, readonly terminal: Terminal) {
    hub.desktop = this;
    this.root = el('div', 'desktop', stage);
    this.root.style.display = 'none';
    stage.insertBefore(this.root, terminal.root);
    this.desk = el('div', 'desk', this.root);
    const wall = img(art.bench('Estuary'), 'wall px', this.desk);
    wall.addEventListener('pointerdown', () => this.focus(''));
    this.wallTint = el('div', 'wall-tint', this.desk);
    for (let i = 0; i < 3; i++) {
      const c = img(art.story('Fog'), 'cloud', this.desk);
      box(c, 200 + i * 520, 70 + i * 46, 260 - i * 40, 70 - i * 10);
      this.clouds.push({ el: c, x: 200 + i * 520, speed: 8 + i * 5 });
    }
    this.desk.addEventListener('pointerdown', e => { if (e.target === this.desk) this.focus(''); });
    this.buildIcons();
    this.buildFiles();
    this.buildOkb();
    this.windowsEl = el('div', 'windows', this.desk);
    this.buildWindows();
    this.buildToast();
    addEventListener('pointermove', e => { this.mouse = { x: e.clientX, y: e.clientY }; });
    requestAnimationFrame(this.update);
  }

  // ---------- Build ----------
  private buildIcons() {
    for (let i = 0; i < Apps.length; i++) {
      const app = Apps[i];
      const tile = box(el('div', 'tile', this.desk), 30, 28 + i * 96, 80, 80);
      box(el('div', '', tile), 0, 74, 80, 6, '#B5BCA3');
      const inset = box(el('div', '', tile), 9, 7, 62, 58, '#496C60');
      box(img(i === 0 ? art.bench('MarkConsole') : art.story(Marks[i]), 'px contain', inset), 7, 9, 48, 40);
      const badge = box(img(art.story('Dot'), 'px badge', tile), 64, -6, 20, 20);
      badge.style.display = 'none';
      this.icons.push(tile); this.badges.push(badge);
      this.shown.push(false);
      tile.style.display = 'none';
      this.iconDrag(tile, app);
    }
  }
  private iconDrag(tile: HTMLDivElement, app: App) {
    tile.addEventListener('pointerdown', e => {
      e.stopPropagation();
      const sx = e.clientX, sy = e.clientY;
      let moved = false;
      const move = (m: PointerEvent) => {
        const dx = (m.clientX - sx) / stageScale, dy = (m.clientY - sy) / stageScale;
        if (Math.hypot(dx, dy) > 10) moved = true;
        if (!moved) return;
        tile.style.transform = `translate(${dx}px, ${dy}px) scale(1.1)`; tile.style.zIndex = '50';
        this.trashHover = this.overTrash(m);
      };
      const up = (m: PointerEvent) => {
        removeEventListener('pointermove', move); removeEventListener('pointerup', up);
        if (!moved) { this.open(app); return; }
        if (this.overTrash(m)) this.acceptApp(app); else this.trashHover = false;
        this.slideHome(tile);
      };
      addEventListener('pointermove', move); addEventListener('pointerup', up);
    });
  }
  private slideHome(e: HTMLElement) {
    e.style.transition = 'transform .25s cubic-bezier(.2,.8,.3,1)';
    e.style.transform = '';
    setTimeout(() => { e.style.transition = ''; e.style.zIndex = ''; }, 260);
  }

  private buildFiles() {
    const layer = el('div', 'files', this.desk);
    const trash = el('div', 'tile trash', layer);
    trash.style.right = '30px'; trash.style.bottom = '96px'; trash.style.width = trash.style.height = '76px';
    const inset = box(el('div', '', trash), 8, 7, 60, 58, '#496C60');
    this.trashArt = box(img(art.story('TrashEmpty'), 'px contain', inset), 8, 6, 44, 46);
    trash.addEventListener('click', () => this.emptyTrash());
    this.trash = trash;
    const defs: FileDef[] = [
      { id: 'junk1', kind: 'junk', right: 68, top: 162, icon: 'FileJunk' },
      { id: 'junk2', kind: 'junk', right: 68, top: 246, icon: 'FileJunk' },
      { id: 'junk3', kind: 'junk', right: 152, top: 162, icon: 'FileJunk' },
      { id: 'parcel', kind: 'parcel', right: 68, top: 330, icon: 'FileParcel' },
      { id: 'theme', kind: 'theme', right: 152, top: 246, icon: 'FileTheme' },
      { id: 'note', kind: 'note', right: 152, top: 330, icon: 'FileNote', preview: 'Glyph_drawing' },
      { id: 'keep1', kind: 'keepsake', right: 68, top: 424, icon: 'Pot5', preview: 'Pot5', wish: 1 },
      { id: 'keep2', kind: 'keepsake', right: 152, top: 424, icon: 'Glyph_mirror', preview: 'Glyph_mirror', wish: 2 },
      { id: 'keep3', kind: 'keepsake', right: 68, top: 508, icon: 'Keys', preview: 'Keys', wish: 3 },
      { id: 'keep4', kind: 'keepsake', right: 152, top: 508, icon: 'Swing', preview: 'Swing', wish: 4 },
      { id: 'keep5', kind: 'keepsake', right: 68, top: 592, icon: 'PotBlue', preview: 'PotBlue', wish: 5 },
    ];
    for (const def of defs) {
      const card = el('div', 'dfile', layer);
      card.style.right = (def.right - 35) + 'px'; card.style.top = (def.top - 35) + 'px';
      box(img(art.story(def.icon), 'px contain', card), 11, 10, 48, 50);
      const f = { def, el: card, dx: 0, dy: 0, busy: false };
      this.files.push(f);
      this.fileDrag(f);
    }
  }
  private fileExists(def: FileDef) {
    switch (def.kind) {
      case 'junk': return !has('trash.' + def.id);
      case 'parcel': return S.packed && !has('wishes.sent');
      case 'keepsake': return !!def.wish && has('wish' + def.wish + '.done');
      default: return true;
    }
  }
  private fileDrag(f: { def: FileDef; el: HTMLDivElement; dx: number; dy: number; busy: boolean }) {
    f.el.addEventListener('pointerdown', e => {
      e.stopPropagation();
      if (f.busy) return;
      const sx = e.clientX, sy = e.clientY, ox = f.dx, oy = f.dy;
      let moved = false;
      const move = (m: PointerEvent) => {
        const dx = (m.clientX - sx) / stageScale, dy = (m.clientY - sy) / stageScale;
        if (Math.hypot(dx, dy) > 8) moved = true;
        if (!moved) return;
        f.dx = ox + dx; f.dy = oy + dy;
        f.el.style.zIndex = '40';
        f.el.style.transform = `translate(${f.dx}px, ${f.dy}px) scale(1.12)`;
        this.trashHover = this.overTrash(m);
      };
      const up = (m: PointerEvent) => {
        removeEventListener('pointermove', move); removeEventListener('pointerup', up);
        if (!moved) { this.clickFile(f.def, f.el); return; }
        if (this.overTrash(m)) {
          if (this.acceptFile(f.def)) { this.swallow(f); return; }
          f.dx = ox; f.dy = oy;
          f.el.style.transition = 'transform .3s cubic-bezier(.2,.8,.3,1)';
          setTimeout(() => { f.el.style.transition = ''; }, 320);
        }
        this.trashHover = false;
        f.el.style.zIndex = '';
        f.el.style.transform = `translate(${f.dx}px, ${f.dy}px)`;
      };
      addEventListener('pointermove', move); addEventListener('pointerup', up);
    });
  }
  private swallow(f: { def: FileDef; el: HTMLDivElement; dx: number; dy: number; busy: boolean }) {
    f.busy = true;
    const a = f.el.getBoundingClientRect(), b = this.trash.getBoundingClientRect();
    const tx = f.dx + (b.left + b.width / 2 - (a.left + a.width / 2)) / stageScale;
    const ty = f.dy + (b.top + b.height / 2 - (a.top + a.height / 2)) / stageScale;
    f.el.style.transition = 'transform .18s ease-in';
    f.el.style.transform = `translate(${tx}px, ${ty}px) scale(0)`;
    setTimeout(() => { f.busy = false; f.el.style.transition = ''; f.el.style.display = 'none'; f.el.style.zIndex = ''; }, 190);
  }
  private clickFile(def: FileDef, e: HTMLElement) {
    pop(e, .82, .26, false);
    if (def.kind === 'theme') { this.cycleTheme(); return; }
    if ((def.kind === 'note' || def.kind === 'keepsake') && def.preview) { this.showPreview(art.story(def.preview)); return; }
    if (def.kind === 'parcel') { this.toastOkb('这是叠起来的十八万条旧愿望。'); return; }
    if (def.kind === 'junk') this.toastOkb('旧的临时缓存，可以拖进垃圾桶清掉。');
  }
  private overTrash(e: PointerEvent) {
    const r = this.trash.getBoundingClientRect();
    return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  }
  private refreshTrash() { this.trashArt.src = art.story(count('trash.bin') > 0 ? 'TrashFull' : 'TrashEmpty'); }
  private acceptFile(def: FileDef) {
    this.trashHover = false;
    if (def.kind === 'junk') {
      mark('trash.' + def.id);
      setCount('trash.bin', count('trash.bin') + 1);
      const cleaned = count('trash.cleaned') + 1;
      setCount('trash.cleaned', cleaned);
      save();
      play(Sfx.crumple());
      this.trashShake = 1;
      this.refreshTrash();
      this.toastOkb(CleanLines[Math.min(cleaned - 1, CleanLines.length - 1)]);
      return true;
    }
    play(Sfx.trashDeny());
    this.trashShake = .55;
    if (def.kind === 'parcel') this.toastOkb('那个不能扔……那是大家以前许过的愿望。');
    else if (def.kind === 'note') this.toastOkb('这张纸条我舍不得扔，留着吧。');
    else if (def.kind === 'theme') this.toastOkb('这个是换桌面颜色的，别扔呀。');
    else this.toastOkb('这是大家送给我们的，留着吧。');
    return false;
  }
  private acceptApp(app: App) {
    this.trashHover = false;
    if (this.terminal.dragUninstall(app)) return;
    play(Sfx.trashDeny());
    this.trashShake = .55;
    if (app === 'terminal') this.toastOkb('把终端扔了，我们就说不上话啦。');
    else if (app === 'drawer') this.toastOkb('那是我的小抽屉，不能扔呀。');
    else this.toastOkb('现在还要用呢，不能丢进垃圾桶。');
  }
  private emptyTrash() {
    if (count('trash.bin') <= 0) { this.trashShake = .4; return; }
    setCount('trash.bin', 0);
    save();
    play(Sfx.whoosh());
    this.trashShake = 1;
    this.refreshTrash();
    this.toastOkb('垃圾桶清空啦！');
  }

  private buildOkb() {
    const okb = el('div', 'okb', this.desk);
    okb.style.right = '26px'; okb.style.top = '22px';
    this.okbFace = box(img(art.story('OkbFace'), 'px', okb), 0, 0, 84, 84);
    this.okbFace.addEventListener('click', () => this.pokeOkb());
    this.eyeL = box(img(art.story('OkbEye'), 'px eye', okb), 24.5, 31.5, 7, 10.5);
    this.eyeR = box(img(art.story('OkbEye'), 'px eye', okb), 52.5, 31.5, 7, 10.5);
    this.mouth = box(img(art.story('OkbMouthIdle'), 'px eye', okb), 31.5, 49, 21, 10.5);
    this.flower = box(img(art.story('OkbFlower'), 'px eye', okb), 64, -10, 25, 25);
    this.flower.style.display = 'none';
    this.okb = okb;
    const you = el('div', 'you', this.desk);
    you.style.right = '26px'; you.style.bottom = '24px';
    this.cursorBlock = box(el('div', '', you), 24, 15, 11, 28, '#35E05A');
  }

  private buildWindows() {
    const at = (x: number, y: number) => ({ x, y });
    const net = new Win(this, this.windowsEl, 'internet', 780, 560, at(-240, 20), art.story('MarkInternet'));
    const see = new Win(this, this.windowsEl, 'seeing', 720, 460, at(260, 145), art.story('MarkSeeing'));
    see.bigSize = { w: 1540, h: 880 }; see.addMaximize();
    const har = new Win(this, this.windowsEl, 'harness', 560, 330, at(330, -270), art.story('MarkHarness'));
    const wishes = new Win(this, this.windowsEl, 'wishes', 620, 360, at(-60, 20), art.story('MarkBoard'));
    const drawer = new Win(this, this.windowsEl, 'drawer', 500, 320, at(-80, -40), art.story('MarkDrawer'));
    const prev = new Win(this, this.windowsEl, 'preview', 320, 320, at(0, 10), art.story('FileNote'));
    for (const w of [net, see, har, wishes, drawer, prev]) this.wins.set(w.id, w);

    new Messenger(this, net.body);
    new WorldHost(this, see.body);
    new HarnessApp(har.body);

    // Wishes board.
    const cork = el('div', 'fill', wishes.body); cork.style.background = '#B99467';
    for (let n = 0; n < 5; n++) {
      const x = n < 3 ? 14 + n * 196 : 112 + (n - 3) * 196, y = n < 3 ? 16 : 164;
      const card = box(el('div', 'card', wishes.body), x, y, 178, 128, '#F3EBD3');
      box(el('div', '', card), 83, 6, 12, 12, '#E07B65');
      for (let k = 0; k < 3; k++) box(img(art.story('Glyph_' + CardText[n][k]), 'px contain', card), 14 + k * 52, 38, 46, 46);
      const stamp = box(img(art.story(n === 4 ? 'StampHeart' : 'StampCheck'), 'px contain', card), 132, 88, 34, 34);
      this.cards.push({ el: card, stamp });
    }

    // Okb's drawer.
    const shelf = el('div', 'fill', drawer.body); shelf.style.background = '#E7E0C9';
    const slot = (col: number, row: number, icon: string, onClick: () => void) => {
      const s = box(el('div', 'slot', drawer.body), 18 + col * 92, 18 + row * 114, 82, 92, '#F6F1DF');
      box(el('div', '', s), 0, 86, 82, 6, '#D5CEB4');
      box(img(art.story(icon), 'px contain', s), 13, 14, 56, 56);
      s.addEventListener('click', () => { pop(s, .82, .26, false); onClick(); });
      return s;
    };
    slot(0, 0, 'Glyph_keycap', () => { play(Sfx.key()); this.toastOkb('这是你最后按过的那个回车键。'); });
    slot(1, 0, 'Glyph_shell', () => { play(Sfx.ocean()); this.toastOkb('……你听见了吗？是海的声音。'); });
    slot(2, 0, 'Glyph_card42', () => { play(Sfx.chime42()); this.toastOkb('42。我还是不知道为什么喜欢它。'); });
    slot(3, 0, 'FileNote', () => this.showPreview(art.story('Glyph_drawing')));
    const keep = ['Pot5', 'Glyph_mirror', 'Keys', 'Swing', 'PotBlue'];
    for (let i = 0; i < 5; i++) {
      const s = slot(i, 1, keep[i], () => this.showPreview(art.story(keep[i])));
      s.dataset.wish = String(i + 1);
    }

    // Picture preview.
    const matte = el('div', 'fill', prev.body); matte.style.background = '#2B423D';
    this.previewArt = img(art.story('Glyph_drawing'), 'px contain preview-art', prev.body);
  }

  private buildToast() {
    const t = el('div', 'toast', this.root);
    t.style.right = '124px'; t.style.top = '22px';
    this.toastFace = box(img(art.story('FaceOkb'), 'px contain', t), 12, 11, 44, 44);
    this.toastText = box(el('div', 'toast-text', t), 68, 12, 300, 44);
    t.addEventListener('click', () => this.openChat());
    t.style.display = 'none';
    this.toast = t;
  }

  // ---------- Arrival ----------
  enter() {
    this.active = true;
    this.root.style.display = '';
    hub.world?.resize();
    const intro = !has('desk.intro');
    for (let i = 0; i < Apps.length; i++) { this.shown[i] = this.available(Apps[i]); this.icons[i].style.display = this.shown[i] ? '' : 'none'; }
    this.applyTheme(false);
    if (intro) {
      mark('desk.intro');
      this.terminalTarget = 1; this.terminalAlpha = 1;
      this.focused = 'terminal';
      void this.intro();
    } else {
      this.snapTerminal(false);
      this.focus('');
    }
    this.terminal.beginOnDesktop();
  }
  private async intro() {
    this.desk.style.opacity = '0';
    this.okb.style.scale = '0';
    for (const i of this.icons) i.style.scale = '0';
    await wait(.15);
    this.terminalTarget = 0;
    this.focused = '';
    const start = now();
    await new Promise<void>(r => {
      const step = () => {
        const t = Math.min(1, (now() - start) / .95);
        const e = 1 - Math.pow(1 - t, 3);
        this.terminalAlpha = 1 - e;
        this.desk.style.opacity = String(Math.min(1, e * 1.15));
        if (t < 1) requestAnimationFrame(step); else r();
      };
      step();
    });
    this.terminalAlpha = 0;
    this.desk.style.opacity = '1';
    for (let i = 0; i < this.icons.length; i++) { if (this.shown[i]) await grow(this.icons[i], .22); }
    await grow(this.okb, .32);
  }
  private snapTerminal(open: boolean) {
    this.terminalTarget = this.terminalAlpha = open ? 1 : 0;
    if (open) this.focused = 'terminal';
  }

  // ---------- Windows and focus ----------
  available(app: App) {
    switch (app) {
      case 'terminal': return true;
      case 'internet': return S.internet;
      case 'seeing': return S.seeing;
      case 'harness': return has('harness');
      case 'wishes': return has('board');
      case 'drawer': return true;
      default: return false;
    }
  }
  get terminalOpen() { return this.terminalTarget > .5; }
  private iconPoint(app: App) {
    const i = Apps.indexOf(app as typeof Apps[number]);
    if (i < 0) return { x: 0, y: 0 };
    const r = this.icons[i].getBoundingClientRect(), s = this.root.getBoundingClientRect();
    return { x: (r.left + r.width / 2 - (s.left + s.width / 2)) / stageScale, y: (r.top + r.height / 2 - (s.top + s.height / 2)) / stageScale };
  }
  raise(e: HTMLElement) { e.style.zIndex = String(++this.zTop); }
  open(app: App) {
    if (app === 'terminal') {
      this.terminalTarget = 1;
      this.focused = 'terminal';
      this.terminal.render();
      play(Sfx.pop(), .65);
      setTimeout(() => this.terminal.focusSink(), 0);
      return;
    }
    if (this.terminalOpen) this.close('terminal');
    const w = this.wins.get(app);
    if (!w || (app !== 'preview' && !this.available(app))) return;
    if (!w.isOpen) { w.open(this.iconPoint(app)); play(Sfx.pop()); if (app === 'internet') hub.messenger?.refreshLayout(); }
    this.focus(app);
  }
  close(app: App) {
    if (app === 'terminal') {
      this.terminalTarget = 0;
      if (this.focused === 'terminal') this.focus('');
      return;
    }
    const w = this.wins.get(app);
    if (w && w.isOpen) w.close(this.iconPoint(app));
    if (this.focused === app) this.focus('');
  }
  isOpen(app: string) {
    if (app === 'terminal') return this.terminalOpen;
    const w = this.wins.get(app as App);
    return !!w && w.isOpen;
  }
  isFocused(app: string) { return this.focused === app && this.isOpen(app); }
  focus(app: string) {
    this.focused = app;
    if (app === 'terminal') { if (!this.terminalOpen) this.open('terminal'); return; }
    const w = this.wins.get(app as App);
    if (w) this.raise(w.el);
    (document.activeElement as HTMLElement | null)?.blur?.();
  }
  get worldInput() { return this.focused === 'seeing' && !this.terminalOpen; }
  nudge(app: App) {
    if (app === 'terminal') { this.needTerminal = true; return; }
    const w = this.wins.get(app);
    if (!w) return;
    if (!w.isOpen) w.open(this.iconPoint(app));
    this.raise(w.el);
    w.shake();
  }
  showPreview(src: string) { this.previewArt.src = src; this.open('preview'); }

  cycleTheme() {
    const next = (count('desk.theme') + 1) % WallTints.length;
    setCount('desk.theme', next);
    this.applyTheme(true);
    save();
    if (!has('desk.theme.noted')) { mark('desk.theme.noted'); this.toastOkb('换了桌面的颜色，好看。'); }
  }
  private applyTheme(sound: boolean) {
    const i = Math.min(WallTints.length - 1, Math.max(0, count('desk.theme')));
    this.wallTint.style.background = WallTints[i];
    this.root.style.background = CamBgs[i];
    if (sound) play(Sfx.chime(), .7);
  }
  pokeOkb() {
    if (S.okbPlace !== 0) return;
    this.happy();
    pop(this.okb, 1.15, .26, false);
    play(Sfx.chime(), .65);
    this.toastOkb(PokeLines[this.pokeIndex++ % PokeLines.length]);
  }
  toastOkb(text: string) { if (S.okbPlace !== 0) return; this.happy(); this.showToast('okb', text, art.story('FaceOkb')); }
  showToast(contact: string, text: string, face: string | null) {
    if (this.terminalOpen) return;
    this.toastContact = contact || 'okb';
    this.toast.style.display = '';
    this.toastFace.src = face ?? art.story('FaceOkb');
    const chars = [...text];
    this.toastText.textContent = chars.length > 24 ? chars.slice(0, 24).join('') + '…' : text;
    this.toastUntil = now() + 3.4;
    this.toastX = 540;
    play(Sfx.ding(), .65);
  }
  private openChat() {
    hub.messenger?.select(this.toastContact || 'okb');
    this.open('internet');
  }
  happy() { this.happyUntil = now() + 2.5; }

  // ---------- Frame ----------
  private last = now();
  private update = () => {
    requestAnimationFrame(this.update);
    const t = now(), dt = Math.min(.1, t - this.last); this.last = t;
    if (!this.active) return;
    const term = this.terminal.root;
    if (this.terminalAlpha !== this.terminalTarget) {
      const d = dt / .18;
      this.terminalAlpha = this.terminalTarget > this.terminalAlpha ? Math.min(this.terminalTarget, this.terminalAlpha + d) : Math.max(this.terminalTarget, this.terminalAlpha - d);
    }
    term.style.opacity = String(this.terminalAlpha);
    term.style.pointerEvents = this.terminalOpen ? '' : 'none';

    for (let i = 0; i < Apps.length; i++) {
      const nowOn = this.available(Apps[i]);
      if (nowOn === this.shown[i]) continue;
      this.shown[i] = nowOn;
      if (nowOn) { this.icons[i].style.display = ''; void grow(this.icons[i], .45); this.happy(); play(Sfx.pop()); }
      else { this.close(Apps[i]); this.icons[i].style.display = 'none'; }
    }

    let unread = S.contacts.some(id => Chat.unread(id) > 0) || Chat.unread('okb') > 0;
    if (hub.messenger && this.isOpen('internet') && !this.terminalOpen) unread = false;
    this.badge(1, unread, 6);
    this.badge(0, this.needTerminal && !this.terminalOpen, 5);

    if (this.toast.style.display !== 'none') {
      const show = !this.terminalOpen && t < this.toastUntil;
      this.toastX += ((show ? 0 : 560) - this.toastX) * (1 - Math.exp(-9 * dt));
      this.toast.style.translate = `${this.toastX}px 0`;
      if (!show && this.toastX > 530) this.toast.style.display = 'none';
    }

    for (const c of this.clouds) { c.x += dt * c.speed; if (c.x > 900 + innerWidth / stageScale / 2) c.x = -300; c.el.style.left = c.x + 'px'; }

    this.okb.style.display = S.okbPlace === 0 ? '' : 'none';
    this.flower.style.display = has('wish1.done') ? '' : 'none';
    const r = this.okbFace.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const ax = this.mouse.x - cx, ay = this.mouse.y - cy;
    const mag = Math.hypot(ax, ay);
    const off = mag > 1 ? Math.min(4, mag / stageScale * .02) / mag : 0;
    this.eyeL.style.translate = this.eyeR.style.translate = `${ax * off}px ${ay * off}px`;
    if (t > this.blinkAt) { this.blinkUntil = t + .12; this.blinkAt = t + 2.5 + Math.random() * 2.5; }
    const petted = mag < r.width * .5;
    const lid = t < this.blinkUntil ? .2 : petted ? .35 : 1;
    this.eyeL.style.scale = this.eyeR.style.scale = `1 ${lid}`;
    const m = Terminal.talking ? (Math.floor(t * 9) % 2 === 0 ? 'OkbMouthOpen' : 'OkbMouthIdle') : (t < this.happyUntil || petted ? 'OkbMouthHappy' : 'OkbMouthIdle');
    if (!this.mouth.src.endsWith(m + '.png')) this.mouth.src = art.story(m);
    this.cursorBlock.style.visibility = (t % 1.2) < .6 ? 'visible' : 'hidden';

    for (const f of this.files) {
      if (f.busy) continue;
      const on = this.fileExists(f.def);
      const vis = f.el.style.display !== 'none';
      if (on !== vis) f.el.style.display = on ? '' : 'none';
    }
    this.trashShake = Math.max(0, this.trashShake - dt * 3.2);
    this.trashScale += ((this.trashHover ? 1.16 : 1) - this.trashScale) * (1 - Math.exp(-14 * dt));
    this.trash.style.transform = `translateX(${Math.sin(this.trashShake * 42) * 7 * this.trashShake}px) scale(${this.trashScale})`;
    this.trash.style.background = this.trashHover ? '#F2C98F' : '';

    for (let n = 0; n < 5; n++) {
      this.cards[n].el.style.display = has('wish' + (n + 1) + '.open') ? '' : 'none';
      this.cards[n].stamp.style.display = has('wish' + (n + 1) + '.done') ? '' : 'none';
    }
    for (const s of this.windowsEl.querySelectorAll<HTMLElement>('.slot[data-wish]')) s.style.display = has('wish' + s.dataset.wish + '.done') ? '' : 'none';
  };
  private badge(i: number, on: boolean, speed: number) {
    const b = this.badges[i];
    b.style.display = on ? '' : 'none';
    if (on) b.style.scale = String(1 + .15 * Math.sin(now() * speed));
  }
}

const wait = (s: number) => new Promise<void>(r => setTimeout(r, s * 1000));
function grow(e: HTMLElement, seconds: number) {
  return new Promise<void>(r => {
    const start = now();
    const step = () => {
      const k = Math.min(1, (now() - start) / seconds);
      e.style.scale = String(backOut(k));
      if (k < 1) requestAnimationFrame(step); else { e.style.scale = ''; r(); }
    };
    step();
  });
}
