// Desktop App: InterTime (v0.63 — time dial + 5-digit scrollable wheels + open/close item slot).
// Exact spec:
// - Top: Eye and clock ticks; gray-white when unsynced, glows sky-blue when 5-digit code & item match.
// - Middle: 5-digit vertically scrollable number wheels for contact code input.
// - Bottom: Clickable open/close slot shutter; drag an item from the NotE smartphone into the open slot.
// - Click glowing pupil -> radial white flash expands from pupil to fullscreen -> enters SceneEngine!
import { store, ITEM_CATALOG, type ArcId, type TimeItem } from '../state.ts';
import { timeEyeSvg, desktopIconSvg } from '../avatars.ts';
import { escHtml } from '../vfs.ts';
import { Sfx } from '../audio.ts';

export interface InterTimeCallbacks {
  onDiveStart: (arcId: ArcId) => void;
  onOpenNotE: () => void;
}

export class InterTimeApp {
  readonly root: HTMLDivElement;
  private eyeWrap: HTMLDivElement;
  private wheelsWrap: HTMLDivElement;
  private slotWrap: HTMLDivElement;
  private statusEl: HTMLDivElement;
  private flashOverlay: HTMLDivElement;

  private digits = [0, 0, 0, 0, 0];
  private slotOpen = false;
  private insertedItemId: TimeItem['id'] | null = null;
  private launching = false;
  private fastMode = new URLSearchParams(location.search).has('fast');

  constructor(parent: HTMLElement, private cb: InterTimeCallbacks) {
    this.root = document.createElement('div');
    this.root.className = 'app-intertime-v2';
    parent.appendChild(this.root);

    this.eyeWrap = document.createElement('div');
    this.eyeWrap.className = 'it2-eye-wrap';
    this.root.appendChild(this.eyeWrap);

    this.wheelsWrap = document.createElement('div');
    this.wheelsWrap.className = 'it2-wheels';
    this.root.appendChild(this.wheelsWrap);

    this.slotWrap = document.createElement('div');
    this.slotWrap.className = 'it2-slot-section';
    this.root.appendChild(this.slotWrap);

    this.statusEl = document.createElement('div');
    this.statusEl.className = 'it2-status';
    this.root.appendChild(this.statusEl);

    // Fullscreen radial white-expand portal layer attached to document body
    this.flashOverlay = document.createElement('div');
    this.flashOverlay.className = 'it2-white-portal';
    document.body.appendChild(this.flashOverlay);

    store.onChange(() => this.render());
    this.render();
  }

  getCode(): string {
    return this.digits.join('');
  }

  setCode(code: string) {
    const clean = code.replace(/\D/g, '').padStart(5, '0').slice(0, 5);
    this.digits = clean.split('').map(d => parseInt(d, 10));
    this.render();
  }

  insertItem(itemId: TimeItem['id']) {
    if (!store.note.items.includes(itemId)) return;
    this.slotOpen = true;
    this.insertedItemId = itemId;
    Sfx.confirm();
    this.render();
  }

  clearSlot() {
    this.insertedItemId = null;
    this.render();
  }

  private bumpDigit(idx: number, delta: number) {
    Sfx.wheelTick();
    this.digits[idx] = (this.digits[idx] + delta + 10) % 10;
    const focused = this.wheelsWrap.contains(document.activeElement);
    this.render();
    const face = this.wheelsWrap.querySelector<HTMLElement>(`[data-face="${idx}"]`)!;
    if (focused) face.focus({preventScroll: true});
    face.querySelector('.it2-wcurr')!.animate(
      [{transform: 'translateY(' + (delta * 9) + 'px)', opacity:.25}, {transform: 'translateY(0)', opacity:1}],
      {duration:145, easing:'ease-out'}
    );
  }

  render() {
    const code = this.getCode();
    const res = store.resolveDive(code, this.insertedItemId);
    const lit = res.ok;

    // 1. Top: time dial (clickable when lit!)
    this.eyeWrap.innerHTML = `
      <button type="button" class="it2-eye-btn${lit ? ' lit' : ''}" data-pupil title="${
        lit ? '点击高亮瞳孔，开始时间穿梭' : '拨通号码并放入道具以点亮瞳孔'
      }">
        ${timeEyeSvg(134, lit)}
      </button>
    `;
    this.eyeWrap.querySelector<HTMLButtonElement>('[data-pupil]')?.addEventListener('click', e => {
      if (!lit || !res.arcId || this.launching) {
        Sfx.deny();
        return;
      }
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      void this.triggerWhiteExpandDive(res.arcId, rect.left + rect.width / 2, rect.top + rect.height / 2);
    });

    // 2. Middle: 5-digit vertically scrollable wheels
    this.wheelsWrap.innerHTML = this.digits
      .map(
        (d, i) => `
      <div class="it2-wheel" data-widx="${i}">
        <button type="button" class="it2-wbtn" data-up="${i}" aria-label="加一">▲</button>
        <div class="it2-wface" tabindex="0" role="spinbutton" aria-valuemin="0" aria-valuemax="9" aria-valuenow="${d}" data-face="${i}">
          <span class="it2-wghost">${(d + 9) % 10}</span>
          <span class="it2-wcurr">${d}</span>
          <span class="it2-wghost">${(d + 1) % 10}</span>
        </div>
        <button type="button" class="it2-wbtn" data-down="${i}" aria-label="减一">▼</button>
      </div>`
      )
      .join('');

    for (const b of this.wheelsWrap.querySelectorAll<HTMLElement>('[data-up]')) {
      b.addEventListener('click', () => this.bumpDigit(parseInt(b.dataset.up!, 10), 1));
    }
    for (const b of this.wheelsWrap.querySelectorAll<HTMLElement>('[data-down]')) {
      b.addEventListener('click', () => this.bumpDigit(parseInt(b.dataset.down!, 10), -1));
    }
    for (const w of this.wheelsWrap.querySelectorAll<HTMLElement>('.it2-wheel')) {
      const idx = parseInt(w.dataset.widx!, 10);
      w.addEventListener(
        'wheel',
        e => {
          e.preventDefault();
          this.bumpDigit(idx, e.deltaY < 0 ? 1 : -1);
        },
        { passive: false }
      );
    }
    for (const face of this.wheelsWrap.querySelectorAll<HTMLElement>('[data-face]')) {
      const idx = parseInt(face.dataset.face!, 10);
      face.addEventListener('keydown', e => {
        if (/^[0-9]$/.test(e.key)) {
          e.preventDefault();
          Sfx.wheelTick();
          this.digits[idx] = parseInt(e.key, 10);
          this.render();
          const nextFace = this.wheelsWrap.querySelector<HTMLElement>(`[data-face="${(idx + 1) % 5}"]`);
          nextFace?.focus();
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          this.bumpDigit(idx, 1);
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          this.bumpDigit(idx, -1);
        }
      });
    }

    // 3. Bottom: Open/Close mechanical shutter slot accepting dragged NotE props
    const inserted = this.insertedItemId ? ITEM_CATALOG[this.insertedItemId] : null;
    this.slotWrap.innerHTML = `
      <div class="it2-slot-bar">
        <button type="button" class="it2-shutter-btn" data-toggle-slot>
          ${this.slotOpen ? '▾ 关闭道具插槽' : '▸ 打开道具插槽'}
        </button>
        <button type="button" class="it2-note-shortcut" data-open-note>NotE</button>
      </div>
      <div class="it2-slot-bay${this.slotOpen ? ' open' : ''}${inserted ? ' filled' : ''}" data-drop-bay>
        ${
          !this.slotOpen
            ? `<div class="it2-shutter-closed"></div>`
            : inserted
              ? `<div class="it2-inserted-card">
                  <img class="it2-ins-thumb" src="${inserted.thumbUrl}" alt="${escHtml(inserted.name)}" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'" />
                  <div class="it2-ins-fallback" style="display:none">${desktopIconSvg(inserted.fallbackIcon, 28)}</div>
                  <div class="it2-ins-info">
                    <div class="it2-ins-name">${escHtml(inserted.name)}</div>
                    <div class="it2-ins-day">${escHtml(inserted.dayLabel)}</div>
                  </div>
                  <button type="button" class="it2-eject" data-eject title="取出道具">×</button>
                </div>`
              : `<div class="it2-drop-empty">从 NotE 拖入道具</div>`
        }
      </div>
    `;

    this.slotWrap.querySelector('[data-toggle-slot]')?.addEventListener('click', () => {
      Sfx.select();
      this.slotOpen = !this.slotOpen;
      this.render();
    });
    this.slotWrap.querySelector('[data-open-note]')?.addEventListener('click', () => {
      Sfx.select();
      this.cb.onOpenNotE();
    });
    this.slotWrap.querySelector('[data-eject]')?.addEventListener('click', e => {
      e.stopPropagation();
      Sfx.winClose();
      this.clearSlot();
    });

    const bay = this.slotWrap.querySelector<HTMLElement>('[data-drop-bay]')!;
    bay.addEventListener('dragover', e => {
      e.preventDefault();
      if (!this.slotOpen) {
        this.slotOpen = true;
        bay.classList.add('open');
      }
      bay.classList.add('dragover');
    });
    bay.addEventListener('dragleave', () => bay.classList.remove('dragover'));
    bay.addEventListener('drop', e => {
      e.preventDefault();
      bay.classList.remove('dragover');
      const itemId = e.dataTransfer?.getData('text/tok-item') as TimeItem['id'] | undefined;
      if (itemId && itemId in ITEM_CATALOG) {
        this.insertItem(itemId);
      }
    });

    // 4. Minimal status line
    this.statusEl.textContent = res.reason;
    this.statusEl.className = `it2-status${lit ? ' ok' : ''}`;
  }

  /** Radial pure-white light expanding from the glowing pupil to fullscreen whiteout. */
  private async triggerWhiteExpandDive(arcId: ArcId, cx: number, cy: number) {
    this.launching = true;
    (document.activeElement as HTMLElement | null)?.blur();
    Sfx.timeLock();
    this.flashOverlay.style.setProperty('--px', `${cx}px`);
    this.flashOverlay.style.setProperty('--py', `${cy}px`);
    this.flashOverlay.classList.add('expanding');
    await new Promise(r => setTimeout(r, this.fastMode ? 90 : 720));
    this.cb.onDiveStart(arcId);
    await new Promise(r => setTimeout(r, this.fastMode ? 40 : 280));
    this.flashOverlay.classList.remove('expanding');
    this.launching = false;
  }
}
