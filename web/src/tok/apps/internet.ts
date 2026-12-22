// Desktop App: InterNet (Telegram-inspired Cross-Time Messenger).
// Features per v0.63:
// 1. Paper-airplane splash animation (flies in from right -> loops in center -> exits bottom-left -> trail splits open)
// 2. Telegram-style pale sky-blue chat interface
// 3. Navi Easter Egg: clicking Navi flips camera off the monitor directly to Navi in person
// 4. fyy chat displays drawer01.png -> triggers Navi's NotE archival & InterTime tutorial
import { store, type ChatMsg } from '../state.ts';
import { contactAvatarHtml, portraitUrl } from '../avatars.ts';
import { escHtml } from '../vfs.ts';
import { Sfx } from '../audio.ts';

export interface InterNetCallbacks {
  onNaviEasterEgg: () => void;
  onUnlockNotEWithDrawer01: () => void;
  onOpenTerminalForInterTime: () => void;
  onOpenInterTime: () => void;
}

export class InterNetApp {
  readonly root: HTMLDivElement;
  private splashEl: HTMLDivElement;
  private splashCanvas: HTMLCanvasElement;
  private shellEl: HTMLDivElement;
  private listEl: HTMLDivElement;
  private headEl: HTMLDivElement;
  private threadEl: HTMLDivElement;
  private footerEl: HTMLDivElement;
  private lightboxEl: HTMLDivElement;
  private currentContact = 'fyy';
  private fastMode = new URLSearchParams(location.search).has('fast');
  private imageIndex = 0;

  constructor(parent: HTMLElement, private cb: InterNetCallbacks) {
    this.root = document.createElement('div');
    this.root.className = 'app-internet';
    parent.appendChild(this.root);

    // Main Telegram-inspired two-pane shell
    this.shellEl = document.createElement('div');
    this.shellEl.className = 'inet-tg-shell';
    this.root.appendChild(this.shellEl);

    this.listEl = document.createElement('div');
    this.listEl.className = 'inet-tg-sidebar';
    this.shellEl.appendChild(this.listEl);

    const right = document.createElement('div');
    right.className = 'inet-tg-main';
    this.shellEl.appendChild(right);

    this.headEl = document.createElement('div');
    this.headEl.className = 'inet-tg-head';
    right.appendChild(this.headEl);

    this.threadEl = document.createElement('div');
    this.threadEl.className = 'inet-tg-thread';
    right.appendChild(this.threadEl);

    this.footerEl = document.createElement('div');
    this.footerEl.className = 'inet-tg-footer';
    right.appendChild(this.footerEl);

    // Image lightbox for drawer01.png
    this.lightboxEl = document.createElement('div');
    this.lightboxEl.className = 'inet-lightbox';
    this.lightboxEl.style.display = 'none';
    document.body.appendChild(this.lightboxEl);

    // Paper-airplane splash overlay
    this.splashEl = document.createElement('div');
    this.splashEl.className = 'inet-splash';
    this.splashEl.style.display = 'none';
    this.splashCanvas = document.createElement('canvas');
    this.splashCanvas.width = 640;
    this.splashCanvas.height = 420;
    this.splashEl.appendChild(this.splashCanvas);
    this.root.appendChild(this.splashEl);

    store.onChange(() => this.render());
    this.render();
  }

  /** Plays the paper-airplane splash animation (right -> center loop -> bottom-left -> split reveal). */
  playSplash() {
    if (this.fastMode) return;
    Sfx.planeSwoop();
    this.splashEl.style.display = 'block';
    const ctx = this.splashCanvas.getContext('2d')!;
    const W = this.splashCanvas.width;
    const H = this.splashCanvas.height;
    const start = performance.now();
    const flightMs = 980;
    const splitMs = 360;
    const totalMs = flightMs + splitMs;
    const trail: { x: number; y: number }[] = [];

    const samplePath = (t: number): { x: number; y: number; ang: number } => {
      // Phase 1 (0..0.38): right edge -> center entry
      // Phase 2 (0.38..0.72): graceful 360° loop around screen center
      // Phase 3 (0.72..1.0): dart down-left off screen
      let x = 0;
      let y = 0;
      if (t < 0.36) {
        const u = t / 0.36;
        x = W + 30 - u * (W * 0.5 + 30);
        y = H * 0.42 + Math.sin(u * Math.PI) * -28;
      } else if (t < 0.72) {
        const u = (t - 0.36) / 0.36;
        const a = Math.PI * 0.5 - u * Math.PI * 2;
        const r = 56;
        x = W * 0.5 + Math.cos(a) * r;
        y = H * 0.42 - r + Math.sin(a) * r;
      } else {
        const u = (t - 0.72) / 0.28;
        x = W * 0.5 - u * (W * 0.58);
        y = H * 0.42 + u * (H * 0.66);
      }
      const prev = trail[trail.length - 1];
      const ang = prev ? Math.atan2(y - prev.y, x - prev.x) : Math.PI;
      return { x, y, ang };
    };

    const drawPlane = (x: number, y: number, ang: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(22, 0);
      ctx.lineTo(-16, -12);
      ctx.lineTo(-10, 0);
      ctx.lineTo(-16, 12);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#B8E5FA';
      ctx.beginPath();
      ctx.moveTo(22, 0);
      ctx.lineTo(-10, 0);
      ctx.lineTo(-16, 12);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    const tick = () => {
      const elapsed = performance.now() - start;
      ctx.clearRect(0, 0, W, H);

      if (elapsed < flightMs) {
        const t = elapsed / flightMs;
        ctx.fillStyle = '#DCEEF8';
        ctx.fillRect(0, 0, W, H);

        const pt = samplePath(t);
        trail.push({ x: pt.x, y: pt.y });

        // Crisp sky-blue vapor trail
        if (trail.length > 1) {
          ctx.strokeStyle = '#4CA6D9';
          ctx.lineWidth = 4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(trail[0].x, trail[0].y);
          for (let i = 1; i < trail.length; i++) ctx.lineTo(trail[i].x, trail[i].y);
          ctx.stroke();
        }
        drawPlane(pt.x, pt.y, pt.ang);
        requestAnimationFrame(tick);
      } else if (elapsed < totalMs) {
        // Curtain split open from the trail centerline to both sides
        const u = (elapsed - flightMs) / splitMs;
        const ease = 1 - Math.pow(1 - u, 3);
        const halfOpen = (W / 2) * ease;
        ctx.fillStyle = '#DCEEF8';
        ctx.fillRect(0, 0, W / 2 - halfOpen, H);
        ctx.fillRect(W / 2 + halfOpen, 0, W / 2 - halfOpen, H);
        ctx.strokeStyle = '#4CA6D9';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(W / 2 - halfOpen, 0);
        ctx.lineTo(W / 2 - halfOpen, H);
        ctx.moveTo(W / 2 + halfOpen, 0);
        ctx.lineTo(W / 2 + halfOpen, H);
        ctx.stroke();
        requestAnimationFrame(tick);
      } else {
        this.splashEl.style.display = 'none';
      }
    };
    requestAnimationFrame(tick);
  }

  selectContact(id: string) {
    if (id === 'navi') {
      // v0.63 Easter Egg: selecting Navi detaches camera from PC and faces Navi in person!
      this.cb.onNaviEasterEgg();
      return;
    }
    this.currentContact = id;
    this.render();
  }

  get viewing() { return this.lightboxEl.style.display !== 'none'; }

  private openDrawer01Lightbox() {
    Sfx.select();
    this.imageIndex = 0;
    this.lightboxEl.style.display = 'flex';
    this.lightboxEl.innerHTML = `
      <div class="inet-lb-card">
        <div class="inet-lb-bar">
          <span>drawer01.png</span>
          <button type="button" class="inet-lb-close" aria-label="关闭" data-lb-close>×</button>
        </div>
        <img class="inet-lb-img" src="/tok/art/scenes/drawer01.png" alt="drawer01.png" />
      </div>
      <div class="tok-os-dialog">
        <div class="tok-os-dlg-left">
          <div class="tok-os-speaker">Navi</div>
          <div class="tok-os-text">这是她的画吗？</div>
          <div class="tok-os-next">SPACE ▾</div>
        </div>
        <div class="tok-os-portrait"><img src="${portraitUrl('navi_normal')}" alt="Navi" /></div>
      </div>`;
    this.lightboxEl.querySelector<HTMLElement>('.tok-os-dialog')!.hidden = store.loop.noteUnlocked;
    this.lightboxEl.onclick = () => this.advanceImage();
    const close = this.lightboxEl.querySelector<HTMLButtonElement>('[data-lb-close]')!;
    close.hidden = !store.loop.noteUnlocked;
    if (!close.hidden) close.focus();
    document.getElementById('app')!.inert = true;
  }

  advanceImage() {
    if (!this.viewing) return;
    if (!store.loop.noteUnlocked && this.imageIndex++ === 0) {
      Sfx.navi();
      const close = this.lightboxEl.querySelector<HTMLButtonElement>('[data-lb-close]')!;
      close.hidden = false;
      close.focus();
      this.lightboxEl.querySelector('.tok-os-text')!.textContent = '作为关键道具，我会把这个收录到我的NotE中';
      return;
    }
    this.lightboxEl.style.display = 'none';
    document.getElementById('app')!.inert = false;
    this.lightboxEl.replaceChildren();
    if (!store.loop.noteUnlocked) {
      Sfx.phonePing();
      this.archiveDrawer01();
    }
  }

  private archiveDrawer01() {
    if (store.loop.fyyReceivedGift && store.loop.noteUnlocked) return;
    store.loop.fyyReceivedGift = true;
    store.loop.noteUnlocked = true;
    store.installModule('NotE');
    store.ensureCard({
      id: 'fyy',
      name: 'fyy',
      role: '祈祷者 · 艺术系女生',
      code: store.note.cards.find(c => c.id === 'fyy')?.code || '00000',
      avatar: 'fyy',
      unlocked: true,
    });
    store.ensureItem('drawer01');
    store.unlockNode('tl_eyeball');
    store.emit();
    this.cb.onUnlockNotEWithDrawer01();
  }

  render() {
    const cards = store.note.cards.filter(c => c.unlocked);
    if (this.currentContact === 'navi' || !cards.some(c => c.id === this.currentContact)) {
      this.currentContact = cards.find(c => c.id === 'fyy')?.id ?? cards[0]?.id ?? 'fyy';
    }

    this.listEl.innerHTML = `
      <div class="inet-tg-search">InterNet</div>
      ${cards
        .map(c => {
          const msgs = store.loop.chats[c.id] ?? [];
          const last = msgs[msgs.length - 1];
          const preview = c.id === 'navi' ? '点击当面聊一聊' : last ? last.text.split('\n')[0] : c.code || '空白通道';
          return `
            <button type="button" class="inet-tg-contact${c.id === this.currentContact ? ' active' : ''}" data-cid="${c.id}">
              <div class="inet-tg-av">${contactAvatarHtml(c.avatar, 36)}</div>
              <div class="inet-tg-meta">
                <div class="inet-tg-row">
                  <span class="inet-tg-name">${escHtml(c.name)}</span>
                  ${c.code ? `<span class="inet-tg-code">${escHtml(c.code)}</span>` : ''}
                </div>
                <div class="inet-tg-prev">${escHtml(preview)}</div>
              </div>
            </button>
          `;
        })
        .join('')}
    `;

    for (const btn of this.listEl.querySelectorAll<HTMLElement>('[data-cid]')) {
      btn.addEventListener('click', () => {
        Sfx.select();
        this.selectContact(btn.dataset.cid!);
      });
    }

    const active = cards.find(c => c.id === this.currentContact);
    this.headEl.innerHTML = active
      ? `
        <div class="inet-tg-hleft">
          <div class="inet-tg-av sm">${contactAvatarHtml(active.avatar, 30)}</div>
          <div>
            <div class="inet-tg-hname">${escHtml(active.name)}</div>
            <div class="inet-tg-hrole">${escHtml(active.role)}${active.code ? ` · #${escHtml(active.code)}` : ''}</div>
          </div>
        </div>
        <div class="inet-tg-hright">
          ${
            store.hasModule('InterTime')
              ? `<button type="button" class="inet-tg-pill" data-open-it>打开 InterTime</button>`
              : ''
          }
        </div>
      `
      : '';

    this.headEl.querySelector('[data-open-it]')?.addEventListener('click', () => {
      Sfx.select();
      this.cb.onOpenInterTime();
    });

    const msgs: ChatMsg[] = store.loop.chats[this.currentContact] ?? [];
    // Ensure drawer01.png appears in fyy's thread on desktop!
    const hasDrawerMsg = msgs.some(m => m.imageUrl?.includes('drawer01'));
    const displayMsgs: ChatMsg[] =
      this.currentContact === 'fyy' && !hasDrawerMsg
        ? [
            ...msgs,
            {
              id: 'auto_drawer01',
              contact: 'fyy',
              sender: 'contact',
              text: 'drawer01.png',
              imageUrl: '/tok/art/scenes/drawer01.png',
              imageLabel: 'drawer01.png',
            },
          ]
        : msgs;

    this.threadEl.innerHTML = displayMsgs
      .flatMap(m => m.imageUrl || m.sender === 'sys' ? [m] : m.text.split('\n').map(text => ({ ...m, text })))
      .map(m => {
        if (m.sender === 'sys') {
          return `<div class="inet-tg-sys">${escHtml(m.text)}</div>`;
        }
        const mine = m.sender === 'player';
        return `
          <div class="inet-tg-msg ${mine ? 'mine' : 'theirs'}">
            ${!mine && active ? `<div class="inet-tg-mav">${contactAvatarHtml(active.avatar, 28)}</div>` : ''}
            <div class="inet-tg-bubble">
              ${
                m.imageUrl
                  ? `<button type="button" class="inet-img-btn" data-view-drawer>
                      <img src="${m.imageUrl}" alt="${escHtml(m.imageLabel ?? 'image')}" />
                      <span class="inet-img-cap">${escHtml(m.imageLabel ?? '')}</span>
                    </button>`
                  : `<div class="inet-tg-text">${escHtml(m.text)}</div>`
              }
            </div>
          </div>
        `;
      })
      .join('');

    for (const imgBtn of this.threadEl.querySelectorAll('[data-view-drawer]')) {
      imgBtn.addEventListener('click', () => this.openDrawer01Lightbox());
    }

    const scrollEnd = () => { this.threadEl.scrollTop = this.threadEl.scrollHeight; };
    scrollEnd();
    this.threadEl.querySelector('img[alt="drawer01.png"]')?.addEventListener('load', scrollEnd);

    // Footer contextual action bar (teaching flow + clean handoff)
    if (this.currentContact === 'fyy' && !store.loop.noteUnlocked) {
      this.footerEl.innerHTML = `
        <button type="button" class="inet-tg-act" data-inspect-drawer>
          drawer01.png
        </button>
      `;
      this.footerEl.querySelector('[data-inspect-drawer]')?.addEventListener('click', () => {
        this.openDrawer01Lightbox();
      });
    } else if (!store.hasModule('InterTime')) {
      this.footerEl.innerHTML = `
        <button type="button" class="inet-tg-act" data-inst-it>前往 Terminal 安装 InterTime</button>
      `;
      this.footerEl.querySelector('[data-inst-it]')?.addEventListener('click', () => {
        this.cb.onOpenTerminalForInterTime();
      });
    } else {
      this.footerEl.innerHTML = `<div class="inet-tg-hint">InterNet</div>`;
    }
  }
}
