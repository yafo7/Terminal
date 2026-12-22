// Desktop Overlay Widget: NotE (v0.63 — Bottom-right peeking smartphone).
// - Collapsed: only the top edge peeks up above the taskbar at bottom-right.
// - Expanded: slides smoothly upward into screen.
// - Tab 1 (故事线): Authored timeline nodes that light up dynamically + unlocked 5-digit contact codes.
// - Tab 2 (道具): Collected props with Blender thumbnails; click opens interactive Three.js 3D orbit viewer;
//   drag any item card directly into InterTime's open slot (or click '放入插槽').
import { store, ITEM_CATALOG, PRESET_TIMELINE, type TimeItem } from '../state.ts';
import { desktopIconSvg } from '../avatars.ts';
import { escHtml } from '../vfs.ts';
import { Sfx } from '../audio.ts';
import type { Prop3DViewer } from '../prop3d.ts';

export interface NotEPhoneCallbacks {
  onReadTimeline: () => void;
  onSendItemToInterTime: (itemId: TimeItem['id']) => void;
  onDialCodeInInterTime: (code: string) => void;
}

export class NotEPhone {
  readonly root: HTMLDivElement;
  private tab: 'timeline' | 'items' = 'items';
  private expanded = false;
  private inspectingItemId: TimeItem['id'] | null = null;
  private viewer: Prop3DViewer | null = null;

  constructor(parent: HTMLElement, private cb: NotEPhoneCallbacks) {
    this.root = document.createElement('div');
    this.root.className = 'note-phone-dock';
    this.root.style.display = 'none';
    parent.appendChild(this.root);

    store.onChange(() => this.render());
    this.render();
  }

  get isOpen() { return this.expanded; }

  open(tab?: 'timeline' | 'items') {
    if (tab) {
      this.inspectingItemId = null;
      this.tab = tab;
    }
    this.expanded = true;
    store.note.hasUnread = false;
    this.render();
  }

  close() {
    this.expanded = false;
    this.disposeViewer();
    this.inspectingItemId = null;
    this.render();
  }

  toggle() {
    if (this.expanded) this.close();
    else this.open();
  }

  private disposeViewer() {
    if (this.viewer) {
      this.viewer.dispose();
      this.viewer = null;
    }
  }

  render() {
    const inStory = this.root.parentElement!.classList.contains('reading-story');
    this.root.classList.toggle('in-story', inStory);
    const visible = store.loop.noteUnlocked || store.hasModule('NotE');
    this.root.style.display = visible ? 'block' : 'none';
    if (!visible) return;

    this.root.classList.toggle('expanded', this.expanded);
    if (this.expanded && this.tab === 'timeline' && !this.inspectingItemId) this.cb.onReadTimeline();
    const items = store.note.items.map(id => ITEM_CATALOG[id]).filter(Boolean);
    const cards = store.note.cards.filter(c => c.unlocked && c.id !== 'navi');

    this.disposeViewer();

    this.root.innerHTML = `
      <div class="note-phone-bezel">
        <button type="button" class="note-phone-notch" data-toggle-phone>
          <span class="note-phone-speaker"></span>
          <span class="note-phone-title">NotE${store.note.hasUnread ? '<i class="note-unread-dot"></i>' : ''}</span>
          <span class="note-phone-chev">${this.expanded ? '▾' : '▴'}</span>
        </button>

        <div class="note-phone-screen">
          ${
            this.inspectingItemId
              ? this.renderInspectorMarkup(ITEM_CATALOG[this.inspectingItemId])
              : `
                <div class="note-phone-tabs">
                  <button type="button" class="note-ptab${this.tab === 'items' ? ' active' : ''}" data-ptab="items">道具 (${items.length})</button>
                  <button type="button" class="note-ptab${this.tab === 'timeline' ? ' active' : ''}" data-ptab="timeline">故事线</button>
                </div>

                ${
                  this.tab === 'items'
                    ? `
                      <div class="note-phone-body">
                        <div class="note-mini-section">
                          <div class="note-mini-head">联络号码</div>
                          <div class="note-code-chips">
                            ${cards
                              .map(
                                c => `
                              <button type="button" class="note-code-chip" data-dial="${escHtml(c.code)}" ${inStory || !store.hasModule('InterTime') ? 'disabled' : 'title="InterTime"'} >
                                <span class="nc-name">${escHtml(c.name)}</span>
                                <span class="nc-num">${escHtml(c.code)}</span>
                              </button>`
                              )
                              .join('')}
                          </div>
                        </div>
                        <div class="note-mini-section">
                          <div class="note-mini-head">时间道具</div>
                          <div class="note-prop-grid">
                            ${
                              items.length === 0
                                ? `<div class="note-empty">暂无道具</div>`
                                : items
                                    .map(
                                      it => `
                                  <div class="note-prop-card" role="button" tabindex="0" draggable="${!inStory}" data-prop-id="${it.id}">
                                    <div class="note-prop-thumb">
                                      <img draggable="false" src="${it.thumbUrl}" alt="${escHtml(it.name)}" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';" />
                                      <div class="note-prop-fb">${desktopIconSvg(it.fallbackIcon, 36)}</div>
                                    </div>
                                    <div class="note-prop-name">${escHtml(it.name)}</div>
                                    <div class="note-prop-day">${escHtml(it.dayLabel)}</div>
                                  </div>`
                                    )
                                    .join('')
                            }
                          </div>
                        </div>
                      </div>
                    `
                    : `
                      <div class="note-phone-body timeline">
                        <div class="note-tl-list">
                          ${PRESET_TIMELINE.filter(n => store.note.unlockedNodes.includes(n.id)).map(n => {
                            const open = store.note.unlockedNodes.includes(n.id);
                            return `
                              <div class="note-tl-node${open ? ' open' : ''}">
                                <div class="note-tl-rail"><span class="note-tl-dot"></span></div>
                                <div class="note-tl-content">
                                  <div class="note-tl-top">
                                    <span class="note-tl-loop">${n.loop === 0 ? 'START' : `LOOP ${n.loop}`}</span>
                                    <span class="note-tl-char">${open ? escHtml(n.charTag) : '???'}</span>
                                  </div>
                                  <div class="note-tl-title">${open ? escHtml(n.title) : '未抵达节点'}</div>
                                  ${open ? `<div class="note-tl-sum">${escHtml(n.summary)}</div>` : ''}
                                </div>
                              </div>`;
                          }).join('')}
                        </div>
                      </div>
                    `
                }
              `
          }
        </div>
      </div>
    `;

    // Bind top notch toggle
    this.root.querySelector('[data-toggle-phone]')?.addEventListener('click', () => {
      Sfx.select();
      this.toggle();
    });

    // Bind tabs
    for (const b of this.root.querySelectorAll<HTMLElement>('[data-ptab]')) {
      b.addEventListener('click', () => {
        Sfx.select();
        this.tab = b.dataset.ptab as 'timeline' | 'items';
        this.render();
      });
    }

    // Bind quick-dial contact codes
    for (const b of this.root.querySelectorAll<HTMLElement>('[data-dial]')) {
      b.addEventListener('click', () => {
        Sfx.wheelTick();
        this.cb.onDialCodeInInterTime(b.dataset.dial!);
      });
    }

    // Bind prop card click (3D inspect) & drag (drop into InterTime slot)
    for (const card of this.root.querySelectorAll<HTMLElement>('[data-prop-id]')) {
      const id = card.dataset.propId as TimeItem['id'];
      card.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); card.click(); }
      });
      card.addEventListener('click', () => {
        Sfx.select();
        this.inspectingItemId = id;
        this.render();
      });
      card.addEventListener('dragstart', e => {
        e.dataTransfer?.setData('text/tok-item', id);
        if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copy';
      });
    }

    // Mount live Three.js 3D viewer if inspecting an item
    if (this.inspectingItemId) {
      const item = ITEM_CATALOG[this.inspectingItemId];
      const host = this.root.querySelector<HTMLElement>('[data-3d-canvas]');
      if (host && item) {
        const thumbnail = () => {
          const image = new Image();
          image.src = item.thumbUrl;
          image.alt = item.name;
          host.replaceChildren(image);
          this.root.querySelector('.note-3d-hint')?.replaceChildren();
        };
        void import('../prop3d.ts').then(({ Prop3DViewer }) => {
          if (!host.isConnected || !this.expanded) return;
          this.viewer = new Prop3DViewer(host, { modelUrl: item.modelUrl, onFail: thumbnail });
        }).catch(() => { if (host.isConnected) thumbnail(); });
      }
      this.root.querySelector('[data-3d-back]')?.addEventListener('click', () => {
        Sfx.select();
        this.inspectingItemId = null;
        this.render();
      });
      this.root.querySelector('[data-3d-insert]')?.addEventListener('click', () => {
        Sfx.confirm();
        const id = this.inspectingItemId!;
        this.inspectingItemId = null;
        this.render();
        this.cb.onSendItemToInterTime(id);
      });
    }
  }

  private renderInspectorMarkup(item: TimeItem): string {
    return `
      <div class="note-3d-wrap">
        <div class="note-3d-bar">
          <button type="button" class="note-3d-back" data-3d-back>◂ 返回</button>
          <span class="note-3d-title">${escHtml(item.name)}</span>
        </div>
        <div class="note-3d-stage" data-3d-canvas></div>
        <div class="note-3d-hint">拖动以 360° 旋转 · 滚轮缩放</div>
        <div class="note-3d-desc">
          <div class="note-3d-day">${escHtml(item.dayLabel)}</div>
          <div>${escHtml(item.desc)}</div>
        </div>
        ${
          store.hasModule('InterTime') && !this.root.classList.contains('in-story')
            ? `<button type="button" class="note-3d-send" data-3d-insert>放入 InterTime 道具槽</button>`
            : ''
        }
      </div>
    `;
  }
}
