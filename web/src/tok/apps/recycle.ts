// Desktop App: 回收站 (Low-pixel classic x86 Recycle Bin — clean empty shell, no unauthored lore text).
import { Sfx } from '../audio.ts';

export class RecycleApp {
  readonly root: HTMLDivElement;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'app-recycle';
    parent.appendChild(this.root);
    this.render();
  }

  render() {
    this.root.innerHTML = `
      <div class="x86-toolbar rec-bar">
        <button type="button" class="x86-btn-sm" data-empty>清空回收站</button>
      </div>
      <div class="rec-list">
        <div class="note-empty">回收站为空</div>
      </div>
    `;
    this.root.querySelector('[data-empty]')?.addEventListener('click', () => Sfx.select());
  }
}
