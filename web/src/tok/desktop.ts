// Pale Sky-Blue OneShot-WM Inspired x86 Desktop Shell (v0.65).
// Icons: 我的电脑, 回收站, InterNet (paper airplane), Terminal (PowerShell >_), InterTime (time dial).
// Bottom-Right: Peeking NotE smartphone widget.
// Story scenes launch in true fullscreen (cannot exit mid-story).
// Desktop Navi dialogue strictly displays author-written sentences one by one (Space to advance).
import { store, type ArcId, type ModuleId, type TimeItem } from './state.ts';
import { desktopIconSvg, portraitUrl } from './avatars.ts';
import { Sfx, toggleMute } from './audio.ts';
import { escHtml } from './vfs.ts';
import type { TerminalController } from './terminal.ts';
import { ComputerApp } from './apps/computer.ts';
import { RecycleApp } from './apps/recycle.ts';
import { InterNetApp } from './apps/internet.ts';
import { InterTimeApp } from './apps/intertime.ts';
import { NotEPhone } from './apps/note.ts';
import { SceneEngine } from './scene-engine.ts';
import type { ArcDef } from './story-data.ts';

export type DesktopAppId = 'computer' | 'recycle' | 'terminal' | 'internet' | 'intertime';

interface WinSpec {
  id: DesktopAppId;
  title: string;
  icon: 'computer' | 'recycle' | 'terminal' | 'internet' | 'intertime';
  x: number;
  y: number;
  w: number;
  h: number;
  themeClass?: string;
}

class SkyWindow {
  readonly el: HTMLDivElement;
  readonly body: HTMLDivElement;
  open = false;
  minimized = false;
  maximized = false;
  private savedRect: { x: number; y: number; w: number; h: number };

  constructor(
    parent: HTMLElement,
    readonly spec: WinSpec,
    private onFocus: (id: DesktopAppId) => void,
    private onClose: (id: DesktopAppId) => void,
    private onMinimize: (id: DesktopAppId) => void
  ) {
    this.savedRect = { x: spec.x, y: spec.y, w: spec.w, h: spec.h };

    this.el = document.createElement('div');
    this.el.className = `x86-win ${spec.themeClass ?? ''}`;
    this.el.style.left = `${spec.x}px`;
    this.el.style.top = `${spec.y}px`;
    this.el.style.width = `${spec.w}px`;
    this.el.style.height = `${spec.h}px`;
    this.el.style.display = 'none';
    parent.appendChild(this.el);

    const titleBar = document.createElement('div');
    titleBar.className = 'x86-titlebar';
    titleBar.innerHTML = `
      <div class="x86-title-left">
        <span class="x86-title-ico">${desktopIconSvg(spec.icon, 16)}</span>
        <span class="x86-title-text">${spec.title}</span>
      </div>
      <div class="x86-title-btns">
        <button type="button" class="x86-wbtn" data-act="min" title="最小化">_</button>
        <button type="button" class="x86-wbtn" data-act="max" title="最大化">□</button>
        <button type="button" class="x86-wbtn close" data-act="close" title="关闭">×</button>
      </div>
    `;
    this.el.appendChild(titleBar);

    this.body = document.createElement('div');
    this.body.className = 'x86-win-body';
    this.el.appendChild(this.body);

    this.el.addEventListener('pointerdown', () => this.onFocus(spec.id));
    addEventListener('resize', () => this.fit());
    titleBar.querySelector('[data-act="min"]')?.addEventListener('click', e => {
      e.stopPropagation();
      this.onMinimize(spec.id);
    });
    titleBar.querySelector('[data-act="max"]')?.addEventListener('click', e => {
      e.stopPropagation();
      this.toggleMaximize();
    });
    titleBar.querySelector('[data-act="close"]')?.addEventListener('click', e => {
      e.stopPropagation();
      this.onClose(spec.id);
    });

    titleBar.addEventListener('pointerdown', e => {
      if ((e.target as HTMLElement).closest('button') || this.maximized) return;
      const sx = e.clientX;
      const sy = e.clientY;
      const ox = this.el.offsetLeft;
      const oy = this.el.offsetTop;
      const move = (m: PointerEvent) => {
        const nx = Math.max(-this.el.offsetWidth + 120, Math.min(window.innerWidth - 120, ox + (m.clientX - sx)));
        const ny = Math.max(0, Math.min(window.innerHeight - 76, oy + (m.clientY - sy)));
        this.el.style.left = `${nx}px`;
        this.el.style.top = `${ny}px`;
        this.savedRect.x = nx;
        this.savedRect.y = ny;
      };
      const up = () => {
        removeEventListener('pointermove', move);
        removeEventListener('pointerup', up);
      };
      addEventListener('pointermove', move);
      addEventListener('pointerup', up);
    });
  }

  fit() {
    if (!this.open || this.minimized || this.maximized) return;
    const w = Math.min(this.savedRect.w, innerWidth);
    const h = Math.min(this.savedRect.h, innerHeight - 38);
    Object.assign(this.el.style, {
      width: w + 'px', height: h + 'px',
      left: Math.max(0, Math.min(this.savedRect.x, innerWidth - w)) + 'px',
      top: Math.max(0, Math.min(this.savedRect.y, innerHeight - h - 38)) + 'px',
    });
  }

  toggleMaximize() {
    Sfx.select();
    this.maximized = !this.maximized;
    this.el.classList.toggle('maximized', this.maximized);
    if (this.maximized) {
      this.el.style.left = '0px';
      this.el.style.top = '0px';
      this.el.style.width = '100%';
      this.el.style.height = 'calc(100% - 36px)';
    } else {
      this.el.style.left = `${this.savedRect.x}px`;
      this.el.style.top = `${this.savedRect.y}px`;
      this.el.style.width = `${this.savedRect.w}px`;
      this.fit();
    }
  }
}

export interface DesktopCallbacks {
  onBackToNaviRoom: () => void;
  onNaviEasterEgg: () => void;
  onWhiteoutReplay: (arc: ArcDef) => void;
}

export class DesktopShell {
  readonly root: HTMLDivElement;
  private iconsEl: HTMLDivElement;
  private winsEl: HTMLDivElement;
  private taskAppsEl: HTMLDivElement;
  private startMenuEl: HTMLDivElement;
  private clockEl: HTMLDivElement;
  private naviPromptEl: HTMLDivElement;

  private wins = new Map<DesktopAppId, SkyWindow>();
  private zCounter = 20;
  private focusedId: DesktopAppId | null = null;
  private selectedIcon: DesktopAppId | null = null;
  private startOpen = false;
  private shownInterTimeIntro = false;
  private cueQueue: string[] = [];

  readonly computerApp: ComputerApp;
  readonly recycleApp: RecycleApp;
  readonly interNetApp: InterNetApp;
  readonly interTimeApp: InterTimeApp;
  readonly notePhone: NotEPhone;
  readonly sceneEngine: SceneEngine;

  constructor(
    parent: HTMLElement,
    private terminal: TerminalController,
    private cb: DesktopCallbacks
  ) {
    this.root = document.createElement('div');
    this.root.className = 'tok-x86-desktop';
    this.root.style.display = 'none';
    parent.appendChild(this.root);

    const bg = document.createElement('div');
    bg.className = 'x86-wallpaper';
    this.root.appendChild(bg);

    this.iconsEl = document.createElement('div');
    this.iconsEl.className = 'x86-icons';
    this.root.appendChild(this.iconsEl);

    this.winsEl = document.createElement('div');
    this.winsEl.className = 'x86-windows';
    this.root.appendChild(this.winsEl);

    // OneShot-style Desktop Navi single-sentence dialogue bar (Space or click to advance)
    this.naviPromptEl = document.createElement('div');
    this.naviPromptEl.className = 'tok-os-dialog desktop-navi-cue';
    this.naviPromptEl.style.display = 'none';
    this.naviPromptEl.addEventListener('click', e => {
      if ((e.target as HTMLElement).closest('.tok-cue-close')) return;
      this.advanceNaviCue();
    });
    this.root.appendChild(this.naviPromptEl);

    this.startMenuEl = document.createElement('div');
    this.startMenuEl.className = 'x86-start-menu';
    this.startMenuEl.style.display = 'none';
    this.root.appendChild(this.startMenuEl);

    // Bottom taskbar
    const bar = document.createElement('div');
    bar.className = 'x86-taskbar';
    this.root.appendChild(bar);

    const startBtn = document.createElement('button');
    startBtn.type = 'button';
    startBtn.className = 'x86-start-btn';
    startBtn.innerHTML = `<span class="x86-start-flag"></span><span>Start</span>`;
    startBtn.addEventListener('click', e => {
      e.stopPropagation();
      this.toggleStart();
    });
    bar.appendChild(startBtn);

    const sep = document.createElement('div');
    sep.className = 'x86-tb-sep';
    bar.appendChild(sep);

    this.taskAppsEl = document.createElement('div');
    this.taskAppsEl.className = 'x86-task-apps';
    bar.appendChild(this.taskAppsEl);

    const tray = document.createElement('div');
    tray.className = 'x86-tray';
    bar.appendChild(tray);

    const eyeBtn = document.createElement('button');
    eyeBtn.type = 'button';
    eyeBtn.className = 'x86-tray-btn';
    eyeBtn.title = '返回视觉系统-Navi';
    eyeBtn.innerHTML = desktopIconSvg('eyeball', 18);
    eyeBtn.addEventListener('click', () => {
      Sfx.winClose();
      this.hide();
      this.cb.onBackToNaviRoom();
    });
    tray.appendChild(eyeBtn);

    const muteBtn = document.createElement('button');
    muteBtn.type = 'button';
    muteBtn.className = 'x86-tray-btn';
    muteBtn.title = '声音开关';
    muteBtn.textContent = '♪';
    muteBtn.addEventListener('click', () => {
      const m = toggleMute();
      muteBtn.classList.toggle('muted', m);
      muteBtn.textContent = m ? '✕' : '♪';
    });
    tray.appendChild(muteBtn);

    this.clockEl = document.createElement('div');
    this.clockEl.className = 'x86-tray-clock';
    tray.appendChild(this.clockEl);

    const x = Math.max(112, Math.round((innerWidth - 720) / 2));
    const y = Math.max(16, Math.round((innerHeight - 596) / 2));
    const specs: WinSpec[] = [
      { id: 'computer', title: '我的电脑 — c:\\User', icon: 'computer', x: 112, y: 28, w: 600, h: 420 },
      { id: 'recycle', title: '回收站', icon: 'recycle', x: 148, y: 52, w: 480, h: 320 },
      { id: 'terminal', title: 'Terminal', icon: 'terminal', x: x + 20, y: y + 18, w: 736, h: 484, themeClass: 'theme-term' },
      { id: 'internet', title: 'InterNet', icon: 'internet', x, y, w: 720, h: 540, themeClass: 'theme-inet' },
      { id: 'intertime', title: 'InterTime', icon: 'intertime', x: Math.min(x+130, Math.max(0, innerWidth - 806)), y, w: 460, h: 536, themeClass: 'theme-itime' },
    ];

    for (const s of specs) {
      const w = new SkyWindow(
        this.winsEl,
        s,
        id => this.focusWindow(id),
        id => this.closeWindow(id),
        id => this.minimizeWindow(id)
      );
      this.wins.set(s.id, w);
    }

    this.computerApp = new ComputerApp(
      this.wins.get('computer')!.body,
      mod => this.openModule(mod),
      () => this.openWindow('terminal')
    );

    this.recycleApp = new RecycleApp(this.wins.get('recycle')!.body);

    this.interNetApp = new InterNetApp(this.wins.get('internet')!.body, {
      onNaviEasterEgg: () => {
        this.hide();
        this.cb.onNaviEasterEgg();
      },
      onUnlockNotEWithDrawer01: () => {
        this.notePhone.close();
        this.showNaviLines([
          '不知道她是怎么联系到我们的',
          '现在拥有了fyy的联系方式与 相关物品',
          '安装并使用InterTime，我们可以去看看到底发生了。',
        ]);
      },
      onOpenTerminalForInterTime: () => {
        this.openWindow('terminal');
        this.terminal.focus();
      },
      onOpenInterTime: () => {
        this.openWindow('intertime');
      },
    });

    this.interTimeApp = new InterTimeApp(this.wins.get('intertime')!.body, {
      onDiveStart: (arcId: ArcId) => {
        this.hideNaviCue();
        this.notePhone.close();
        this.sceneEngine.startArc(arcId);
      },
      onOpenNotE: () => this.notePhone.open('items'),
    });

    this.notePhone = new NotEPhone(this.root, {
      onReadTimeline: () => this.sceneEngine?.onReadTimeline(),
      onSendItemToInterTime: (itemId: TimeItem['id']) => {
        if (!this.sceneEngine.active && store.hasModule('InterTime')) {
          this.openWindow('intertime');
          this.interTimeApp.insertItem(itemId);
          if (innerWidth < 806) this.notePhone.close();
        }
      },
      onDialCodeInInterTime: (code: string) => {
        if (!this.sceneEngine.active && store.hasModule('InterTime')) {
          this.openWindow('intertime');
          this.interTimeApp.setCode(code);
        }
      },
    });

    this.sceneEngine = new SceneEngine(this.root, {
      onWhiteoutReplayEyEball: arc => {
        this.interTimeApp.clearSlot();
        this.hide();
        this.cb.onWhiteoutReplay(arc);
      },
      isReadingNote: () => this.notePhone.isOpen,
      closeNotE: () => this.notePhone.close(),
      onToggleNotE: timeline => {
        if (timeline && !this.notePhone.isOpen) this.notePhone.open('timeline');
        else this.notePhone.toggle();
      },
    });

    this.root.addEventListener('pointerdown', e => {
      if (!(e.target as HTMLElement).closest('.x86-start-menu') && !(e.target as HTMLElement).closest('.x86-start-btn')) {
        this.closeStart();
      }
      if (e.target === this.root || e.target === bg || e.target === this.iconsEl) {
        this.focusWindow(null);
        this.selectedIcon = null;
        this.renderIcons();
      }
    });

    store.onChange(() => {
      this.renderIcons();
      this.renderStartMenu();
    });

    this.startGlitchClock();
    this.renderIcons();
    this.renderTaskbar();
    this.renderStartMenu();
  }

  get active(): boolean {
    return this.root.style.display !== 'none';
  }

  get focusedApp(): DesktopAppId | null {
    return this.focusedId;
  }

  get hasNaviCue(): boolean {
    return this.naviPromptEl.style.display !== 'none';
  }

  show() {
    this.root.style.display = 'block';
    this.terminal.setDesktopMode(true);
    this.terminal.mountInto(this.wins.get('terminal')!.body);
    this.renderIcons();
    this.renderTaskbar();
    this.renderStartMenu();
    this.notePhone.render();
    this.interNetApp.render();
    this.interTimeApp.render();
    for (const w of this.wins.values()) w.fit();
  }

  hide() {
    this.root.style.display = 'none';
    this.closeStart();
  }

  /** Shows author lines one sentence at a time on Desktop (Space or click advances). */
  showNaviLines(lines: string[]) {
    if (lines.length === 0) return;
    this.cueQueue = [...lines];
    this.renderCurrentCue();
  }

  advanceNaviCue(): boolean {
    if (!this.hasNaviCue) return false;
    Sfx.select();
    this.cueQueue.shift();
    if (this.cueQueue.length === 0) {
      this.hideNaviCue();
    } else {
      this.renderCurrentCue();
    }
    return true;
  }

  private renderCurrentCue() {
    const line = this.cueQueue[0];
    if (!line) {
      this.hideNaviCue();
      return;
    }
    this.naviPromptEl.style.display = 'flex';
    this.naviPromptEl.innerHTML = `
      <div class="tok-os-dlg-left">
        <div class="tok-os-speaker">Navi</div>
        <div class="tok-os-text">${escHtml(line)}</div>
        <div class="tok-os-next">${this.cueQueue.length > 1 ? 'SPACE ▾' : 'SPACE'}</div>
      </div>
      <div class="tok-os-portrait"><img src="${portraitUrl('navi_normal')}" alt="Navi" draggable="false" /></div>
      <button type="button" class="tok-cue-close" title="关闭">×</button>
    `;
    this.naviPromptEl.querySelector('.tok-cue-close')?.addEventListener('click', () => this.hideNaviCue());
  }

  hideNaviCue() {
    this.cueQueue = [];
    this.naviPromptEl.style.display = 'none';
  }

  isAppAvailable(id: DesktopAppId): boolean {
    if (id === 'computer' || id === 'recycle' || id === 'terminal') return true;
    if (id === 'internet') return store.hasModule('InterNet');
    if (id === 'intertime') return store.hasModule('InterTime');
    return false;
  }

  openModule(mod: ModuleId) {
    if (mod === 'EyEball') {
      this.hide();
      this.cb.onBackToNaviRoom();
      return;
    }
    if (mod === 'NotE') {
      this.notePhone.open();
      return;
    }
    const map: Record<'InterNet' | 'InterTime', DesktopAppId> = {
      InterNet: 'internet',
      InterTime: 'intertime',
    };
    this.openWindow(map[mod]);
  }

  openWindow(id: DesktopAppId) {
    if (this.sceneEngine?.active || !this.isAppAvailable(id)) return;
    const w = this.wins.get(id)!;
    const wasClosed = !w.open || w.minimized;
    if (wasClosed) Sfx.winOpen();
    w.open = true;
    w.minimized = false;
    w.el.style.display = 'flex';
    w.fit();
    this.focusWindow(id);
    this.renderTaskbar();

    if (id === 'internet' && wasClosed) {
      if (!store.loop.noteUnlocked) this.hideNaviCue();
      this.interNetApp.render();
      this.interNetApp.playSplash();
    }
    if (id === 'intertime' && !new URLSearchParams(location.search).has('preview') && !this.shownInterTimeIntro && store.loop.completedArcs.length === 0) {
      this.shownInterTimeIntro = true;
      this.showNaviLines([
        '这是InterTime，穿梭时间的机器',
        '中间的轮盘，用于拨通联系人号码',
        '下部的插槽，用于放入 和她有关的道具',
        '根据放入的道具，我们会穿越到与它有关的时间结点',
        '在这个房间，时间是静止不变的；',
        '当我们穿梭离开，外面的时间则是正常流动。',
        '先尝试第一次穿梭吧！看看fyy究竟怎么了。',
      ]);
    }
    if (id === 'terminal') {
      if (store.loop.noteUnlocked && !store.hasModule('InterTime')) {
        this.hideNaviCue();
        this.terminal.guideInterTime();
      }
      setTimeout(() => this.terminal.focus(), 10);
    }
  }

  closeWindow(id: DesktopAppId) {
    const w = this.wins.get(id)!;
    Sfx.winClose();
    w.open = false;
    w.minimized = false;
    w.el.style.display = 'none';
    if (this.focusedId === id) this.focusedId = null;
    this.renderTaskbar();
  }

  minimizeWindow(id: DesktopAppId) {
    const w = this.wins.get(id)!;
    Sfx.winClose();
    w.minimized = true;
    w.el.style.display = 'none';
    if (this.focusedId === id) this.focusedId = null;
    this.renderTaskbar();
  }

  focusWindow(id: DesktopAppId | null) {
    this.focusedId = id;
    for (const [wid, w] of this.wins) {
      w.el.classList.toggle('focused', wid === id);
    }
    if (id) {
      const w = this.wins.get(id)!;
      w.el.style.zIndex = String(++this.zCounter);
      if (id === 'terminal') this.terminal.focus();
    }
    this.renderTaskbar();
  }

  private renderIcons() {
    const defs: { id: DesktopAppId; label: string; icon: WinSpec['icon'] }[] = [
      { id: 'computer', label: '我的电脑', icon: 'computer' },
      { id: 'recycle', label: '回收站', icon: 'recycle' },
      { id: 'internet', label: 'InterNet', icon: 'internet' },
      { id: 'terminal', label: 'Terminal', icon: 'terminal' },
      { id: 'intertime', label: 'InterTime', icon: 'intertime' },
    ];

    this.iconsEl.innerHTML = defs
      .filter(d => this.isAppAvailable(d.id))
      .map(
        d => `
        <button type="button" class="x86-desk-icon${this.selectedIcon === d.id ? ' selected' : ''}" data-open="${d.id}">
          <div class="x86-ico-art">${desktopIconSvg(d.icon, 44)}</div>
          <div class="x86-ico-label">${d.label}</div>
        </button>`
      )
      .join('');

    for (const btn of this.iconsEl.querySelectorAll<HTMLElement>('[data-open]')) {
      const id = btn.dataset.open as DesktopAppId;
      btn.addEventListener('click', event => {
        Sfx.select();
        this.selectedIcon = id;
        for (const candidate of this.iconsEl.querySelectorAll('button')) {
          candidate.classList.toggle('selected', candidate === btn);
        }
        if (event.detail === 0) this.openWindow(id);
      });
      btn.addEventListener('dblclick', () => {
        this.openWindow(id);
      });
    }
  }

  private renderTaskbar() {
    const openWins = [...this.wins.values()].filter(w => w.open);
    this.taskAppsEl.innerHTML = openWins
      .map(
        w => `
        <button type="button" class="x86-task-btn${this.focusedId === w.spec.id && !w.minimized ? ' active' : ''}" data-tb="${w.spec.id}">
          ${desktopIconSvg(w.spec.icon, 15)}
          <span>${w.spec.title.split('—')[0].trim()}</span>
        </button>`
      )
      .join('');

    for (const btn of this.taskAppsEl.querySelectorAll<HTMLElement>('[data-tb]')) {
      btn.addEventListener('click', () => {
        const id = btn.dataset.tb as DesktopAppId;
        const w = this.wins.get(id)!;
        if (!w.minimized && this.focusedId === id) this.minimizeWindow(id);
        else this.openWindow(id);
      });
    }
  }

  private toggleStart() {
    Sfx.select();
    this.startOpen = !this.startOpen;
    this.startMenuEl.style.display = this.startOpen ? 'flex' : 'none';
  }

  private closeStart() {
    this.startOpen = false;
    this.startMenuEl.style.display = 'none';
  }

  private renderStartMenu() {
    const apps: { id: DesktopAppId; label: string; icon: WinSpec['icon'] }[] = [
      { id: 'computer', label: '我的电脑', icon: 'computer' },
      { id: 'recycle', label: '回收站', icon: 'recycle' },
      { id: 'terminal', label: 'Terminal', icon: 'terminal' },
      { id: 'internet', label: 'InterNet', icon: 'internet' },
      { id: 'intertime', label: 'InterTime', icon: 'intertime' },
    ];

    this.startMenuEl.innerHTML = `
      <div class="x86-sm-spine"><span>Terminal OK</span></div>
      <div class="x86-sm-list">
        ${apps
          .filter(a => this.isAppAvailable(a.id))
          .map(
            a => `
          <button type="button" class="x86-sm-item" data-sm-open="${a.id}">
            ${desktopIconSvg(a.icon, 20)}<span>${a.label}</span>
          </button>`
          )
          .join('')}
        ${
          store.loop.noteUnlocked
            ? `<button type="button" class="x86-sm-item" data-sm-note>
                 ${desktopIconSvg('note', 20)}<span>NotE 手机</span>
               </button>`
            : ''
        }
        <div class="x86-sm-sep"></div>
        <button type="button" class="x86-sm-item" data-sm-room>
          ${desktopIconSvg('eyeball', 20)}<span>回到 Navi 视角</span>
        </button>
        <button type="button" class="x86-sm-item danger" data-sm-reset>
          <span>重新开始（清档）</span>
        </button>
      </div>
    `;

    for (const b of this.startMenuEl.querySelectorAll<HTMLElement>('[data-sm-open]')) {
      b.addEventListener('click', () => {
        this.closeStart();
        this.openWindow(b.dataset.smOpen as DesktopAppId);
      });
    }
    this.startMenuEl.querySelector('[data-sm-note]')?.addEventListener('click', () => {
      this.closeStart();
      this.notePhone.open();
    });
    this.startMenuEl.querySelector('[data-sm-room]')?.addEventListener('click', () => {
      this.closeStart();
      this.hide();
      this.cb.onBackToNaviRoom();
    });
    this.startMenuEl.querySelector('[data-sm-reset]')?.addEventListener('click', () => {
      this.closeStart();
      store.wipeAll();
      location.href = location.pathname;
    });
  }

  private startGlitchClock() {
    const update = () => {
      const h = String(Math.floor(Math.random() * 24)).padStart(2, '0');
      const m = String(Math.floor(Math.random() * 60)).padStart(2, '0');
      this.clockEl.textContent = Math.random() < 0.14 ? '--:--' : `${h}:${m}`;
    };
    update();
    setInterval(update, 2600);
  }
}
