// x86 Desktop App: 我的电脑 (Virtual File Explorer + Disk Usage + Module Manager).
import { store, DISK_TOTAL_MB, MODULE_INFO, type ModuleId } from '../state.ts';
import { getEntries, escHtml } from '../vfs.ts';
import { desktopIconSvg } from '../avatars.ts';
import { Sfx } from '../audio.ts';

export class ComputerApp {
  readonly root: HTMLDivElement;
  private currentDir = 'c:\\User\\Home\\WorkSpace';
  private selectedFile = 'conference.txt';
  private treeEl: HTMLDivElement;
  private gridEl: HTMLDivElement;
  private previewEl: HTMLDivElement;
  private diskBarEl: HTMLDivElement;

  constructor(
    parent: HTMLElement,
    private onRunModule: (mod: ModuleId) => void,
    private onOpenTerminal: () => void
  ) {
    this.root = document.createElement('div');
    this.root.className = 'app-computer';
    parent.appendChild(this.root);

    const addrBar = document.createElement('div');
    addrBar.className = 'x86-toolbar';
    addrBar.innerHTML = `<span class="x86-tb-label">地址(D)</span><div class="x86-addr-box" data-addr></div>`;
    this.root.appendChild(addrBar);

    const split = document.createElement('div');
    split.className = 'comp-split';
    this.root.appendChild(split);

    this.treeEl = document.createElement('div');
    this.treeEl.className = 'comp-tree';
    split.appendChild(this.treeEl);

    const right = document.createElement('div');
    right.className = 'comp-right';
    split.appendChild(right);

    this.gridEl = document.createElement('div');
    this.gridEl.className = 'comp-grid';
    right.appendChild(this.gridEl);

    this.previewEl = document.createElement('div');
    this.previewEl.className = 'comp-preview';
    right.appendChild(this.previewEl);

    this.diskBarEl = document.createElement('div');
    this.diskBarEl.className = 'x86-statusbar comp-status';
    this.root.appendChild(this.diskBarEl);

    store.onChange(() => this.render());
    this.render();
  }

  render() {
    const addr = this.root.querySelector<HTMLElement>('[data-addr]');
    if (addr) addr.textContent = this.currentDir;

    const dirs = [
      { path: 'c:\\User\\Home', label: 'Home' },
      { path: 'c:\\User\\Home\\WorkSpace', label: 'WorkSpace' },
    ];
    this.treeEl.innerHTML = `
      <div class="comp-tree-head">${desktopIconSvg('computer', 18)}<span>本地磁盘 (C:)</span></div>
      ${dirs
        .map(
          d => `
        <button type="button" class="comp-tree-item${this.currentDir === d.path ? ' active' : ''}" data-dir="${escHtml(d.path)}">
          <span class="comp-folder-glyph">▸</span> ${escHtml(d.label)}
        </button>`
        )
        .join('')}
      <div class="comp-tree-sep"></div>
      <div class="comp-tree-sub">模块状态</div>
      ${(['InterNet', 'EyEball', 'InterTime', 'NotE'] as ModuleId[])
        .map(m => {
          const on = store.hasModule(m);
          return `<div class="comp-mod-row ${on ? 'on' : 'off'}"><span>${m}</span><span>${on ? MODULE_INFO[m].sizeMB + 'M' : '未安装'}</span></div>`;
        })
        .join('')}
    `;

    for (const btn of this.treeEl.querySelectorAll<HTMLElement>('[data-dir]')) {
      btn.addEventListener('click', () => {
        Sfx.select();
        this.currentDir = btn.dataset.dir!;
        this.selectedFile = '';
        this.render();
      });
    }

    const entries = getEntries(this.currentDir);
    this.gridEl.innerHTML = Object.entries(entries)
      .map(([name, e]) => {
        const icon =
          e.kind === 'dir'
            ? `<div class="comp-px-folder"></div>`
            : e.kind === 'exec'
              ? desktopIconSvg(name.toLowerCase() as 'internet' | 'eyeball' | 'intertime' | 'note', 34)
              : `<div class="comp-px-doc"></div>`;
        return `
          <button type="button" class="comp-item${this.selectedFile === name ? ' selected' : ''}" data-name="${escHtml(name)}" data-kind="${e.kind}">
            <div class="comp-item-ico">${icon}</div>
            <div class="comp-item-name">${escHtml(name)}</div>
          </button>
        `;
      })
      .join('');

    for (const item of this.gridEl.querySelectorAll<HTMLElement>('.comp-item')) {
      item.addEventListener('click', () => {
        Sfx.select();
        const name = item.dataset.name!;
        const kind = item.dataset.kind!;
        if (kind === 'dir') {
          this.currentDir = `${this.currentDir}\\${name}`;
          this.selectedFile = '';
          this.render();
          return;
        }
        this.selectedFile = name;
        this.render();
      });
      item.addEventListener('dblclick', () => {
        const name = item.dataset.name!;
        const kind = item.dataset.kind!;
        if (kind === 'exec') {
          this.onRunModule(name as ModuleId);
        }
      });
    }

    const activeEntry = this.selectedFile ? entries[this.selectedFile] : null;
    if (activeEntry?.kind === 'file') {
      this.previewEl.innerHTML = `
        <div class="comp-preview-bar"><span>${escHtml(this.selectedFile)}</span><span class="comp-ro">只读</span></div>
        <pre class="comp-preview-body">${escHtml(activeEntry.content ?? '')}</pre>
      `;
    } else if (activeEntry?.kind === 'exec') {
      const mod = this.selectedFile as ModuleId;
      this.previewEl.innerHTML = `
        <div class="comp-preview-bar"><span>${escHtml(mod)} 模块</span><span>${MODULE_INFO[mod].sizeMB} MB</span></div>
        <div class="comp-preview-exec">
          <div>${escHtml(MODULE_INFO[mod].desc)}</div>
          <button type="button" class="x86-btn" data-launch="${mod}">运行 ./${mod}</button>
        </div>
      `;
      this.previewEl.querySelector('[data-launch]')?.addEventListener('click', () => this.onRunModule(mod));
    } else {
      this.previewEl.innerHTML = `
        <div class="comp-preview-bar"><span>空间检视</span><button type="button" class="x86-btn-sm" data-term>打开 Terminal</button></div>
        <div class="comp-preview-empty">点击文件阅读内容，或双击模块启动。</div>
      `;
      this.previewEl.querySelector('[data-term]')?.addEventListener('click', () => this.onOpenTerminal());
    }

    const used = store.diskUsedMB();
    const pct = Math.min(100, Math.round((used / DISK_TOTAL_MB) * 100));
    this.diskBarEl.innerHTML = `
      <span>工作区磁盘: ${used}M / ${DISK_TOTAL_MB}M</span>
      <span class="comp-bar-track"><span class="comp-bar-fill" style="width:${pct}%"></span></span>
      <span>@Navi · 只读挂载</span>
    `;
  }
}
