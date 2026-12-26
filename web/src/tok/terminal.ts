// Pure-black Terminal + Claude Code-style ./InterNet CLI mode.
// Start and the first contact with fyy, from the author's Terminal Seven manuscript.
import { store, MODULE_INFO, type ModuleId } from './state.ts';
import { Sfx, wakeAudio } from './audio.ts';
import { naviAvatarSvg, fyyAvatarSvg, type NaviMood } from './avatars.ts';
import { runShellCommand, getPrompt, escHtml, matchModuleName, getEntries } from './vfs.ts';

export interface TerminalCallbacks {
  onLaunchEyEball: () => void;
  onOpenDesktopApp: (app: 'internet' | 'intertime' | 'computer' | 'recycle') => void;
  onModuleInstalled: (mod: ModuleId) => void;
  onExitToDesktop?: () => void;
  onShellCommand?: (line: string) => boolean;
}

type InputMode = 'idle' | 'busy' | 'choice' | 'shell' | 'inet_slash' | 'inet_pick';

interface SlashDef {
  cmd: string;
  desc: string;
}

const INET_SLASH_COMMANDS: SlashDef[] = [
  { cmd: '/chooseone', desc: '选择联系人节点' },
  { cmd: '/exit', desc: '退出当前联系人界面' },
];

export class TerminalController {
  readonly root: HTMLDivElement;
  private scrollEl: HTMLDivElement;
  private logEl: HTMLDivElement;
  private liveEl: HTMLDivElement;
  private choiceEl: HTMLDivElement;
  private commandPanel: HTMLDivElement;
  private commandEl: HTMLDivElement;
  private replyEl: HTMLDivElement;
  private descriptionPanel: HTMLDivElement;
  private descriptionEl: HTMLDivElement;
  private inputBar: HTMLDivElement;
  private promptRow: HTMLDivElement;
  private promptSpan: HTMLSpanElement;
  private typedBefore: HTMLSpanElement;
  private caretEl: HTMLSpanElement;
  private typedAfter: HTMLSpanElement;
  private slashHintEl: HTMLDivElement;
  private footerBar: HTMLDivElement;
  private sink: HTMLInputElement;

  private mode: InputMode = 'idle';
  private hurry = false;
  private fastMode = new URLSearchParams(location.search).has('fast');
  private choices: string[] = [];
  private choiceIdx = 0;
  private choiceResolve: ((idx: number) => void) | null = null;
  private commandResolve: ((line: string) => void) | null = null;

  private history: string[] = [];
  private historyIdx = 0;

  // InterNet CLI session state
  private inInterNet = false;
  private inetActiveContact: '' | 'navi' | 'fyy' = '';
  private inetVisitedNavi = false;
  private inetFinishedFyy = false;
  private ctrlCResolve: (() => void) | null = null;
  private isDesktopEmbedded = false;
  private interTimeGuided = false;
  private promptOverride = '';
  private sceneStateWritten = false;

  constructor(parent: HTMLElement, private cb: TerminalCallbacks) {
    this.root = document.createElement('div');
    this.root.className = 'tok-term';
    parent.appendChild(this.root);

    this.commandPanel = document.createElement('div');
    this.commandPanel.className = 'tok-term-command-panel';
    this.commandPanel.innerHTML = `
      <div class="tok-term-panel-label">CURRENT COMMAND</div>
      <div class="tok-term-command"></div>
      <div class="tok-term-reply"></div>
    `;
    this.commandEl = this.commandPanel.querySelector('.tok-term-command')!;
    this.replyEl = this.commandPanel.querySelector('.tok-term-reply')!;
    this.root.appendChild(this.commandPanel);

    this.scrollEl = document.createElement('div');
    this.scrollEl.className = 'tok-term-scroll';
    this.root.appendChild(this.scrollEl);

    this.logEl = document.createElement('div');
    this.logEl.className = 'tok-term-log';
    this.scrollEl.appendChild(this.logEl);

    this.liveEl = document.createElement('div');
    this.liveEl.className = 'tok-term-live';
    this.scrollEl.appendChild(this.liveEl);

    this.choiceEl = document.createElement('div');
    this.choiceEl.className = 'tok-term-choices';
    this.scrollEl.appendChild(this.choiceEl);

    this.descriptionPanel = document.createElement('div');
    this.descriptionPanel.className = 'tok-term-description-panel';
    this.descriptionPanel.innerHTML = `
      <div class="tok-term-panel-label">DESCRIPTION</div>
      <div class="tok-term-description"></div>
    `;
    this.descriptionEl = this.descriptionPanel.querySelector('.tok-term-description')!;
    this.descriptionEl.textContent = '就绪。输入 help 查看可用指令。';
    this.root.appendChild(this.descriptionPanel);

    this.inputBar = document.createElement('div');
    this.inputBar.className = 'tok-term-input-bar';
    this.root.appendChild(this.inputBar);

    this.promptRow = document.createElement('div');
    this.promptRow.className = 'tok-term-prompt-row';
    this.promptRow.style.display = 'none';
    this.inputBar.appendChild(this.promptRow);

    this.promptSpan = document.createElement('span');
    this.promptSpan.className = 'tok-term-prompt';
    this.promptRow.appendChild(this.promptSpan);

    this.typedBefore = document.createElement('span');
    this.typedBefore.className = 'tok-term-typed';
    this.promptRow.appendChild(this.typedBefore);

    this.caretEl = document.createElement('span');
    this.caretEl.className = 'tok-term-caret blink';
    this.promptRow.appendChild(this.caretEl);

    this.typedAfter = document.createElement('span');
    this.typedAfter.className = 'tok-term-typed';
    this.promptRow.appendChild(this.typedAfter);

    this.slashHintEl = document.createElement('div');
    this.slashHintEl.className = 'tok-slash-popup';
    this.slashHintEl.style.display = 'none';
    this.scrollEl.appendChild(this.slashHintEl);

    this.footerBar = document.createElement('div');
    this.footerBar.className = 'tok-inet-footer';
    this.footerBar.style.display = 'none';
    this.root.appendChild(this.footerBar);

    this.sink = document.createElement('input');
    this.sink.className = 'tok-term-sink';
    this.sink.autocomplete = 'off';
    this.sink.setAttribute('aria-label', 'Terminal');
    this.sink.setAttribute('autocapitalize', 'off');
    this.sink.spellcheck = false;
    this.root.appendChild(this.sink);

    this.sink.addEventListener('input', () => this.syncInputDisplay());
    this.sink.addEventListener('keyup', () => this.syncInputDisplay());
    this.root.addEventListener('mousedown', e => {
      const target = e.target as HTMLElement;
      if (target.closest('.tok-choice-item') || target.closest('.tok-slash-opt') || target.closest('.tok-ctrlc-btn')) return;
      wakeAudio();
      this.focus();
    });
  }

  setDesktopMode(embedded: boolean) {
    this.isDesktopEmbedded = embedded;
    this.root.classList.toggle('embedded', embedded);
  }

  mountInto(container: HTMLElement) {
    container.appendChild(this.root);
    this.scrollBottom();
  }

  focus() {
    if (this.mode === 'shell' || this.mode === 'inet_slash') {
      this.sink.focus({ preventScroll: true });
    }
  }

  handleKeyDown(e: KeyboardEvent): boolean {
    wakeAudio();

    // Ctrl+C handling
    if (e.ctrlKey && (e.key === 'c' || e.key === 'C')) {
      const sel = window.getSelection()?.toString();
      if (!sel) {
        e.preventDefault();
        this.triggerCtrlC();
        return true;
      }
    }

    if (this.mode === 'busy') {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        this.hurry = true;
        return true;
      }
      return false;
    }

    if (this.mode === 'choice' || this.mode === 'inet_pick') {
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        this.choiceIdx = (this.choiceIdx + this.choices.length - 1) % this.choices.length;
        Sfx.select();
        this.renderChoices();
        return true;
      }
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        this.choiceIdx = (this.choiceIdx + 1) % this.choices.length;
        Sfx.select();
        this.renderChoices();
        return true;
      }
      if (e.key === '1' || e.key === '2' || e.key === '3') {
        const idx = parseInt(e.key, 10) - 1;
        if (idx >= 0 && idx < this.choices.length) {
          e.preventDefault();
          this.confirmChoice(idx);
          return true;
        }
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        this.confirmChoice(this.choiceIdx);
        return true;
      }
      return false;
    }

    if (this.mode === 'shell' || this.mode === 'inet_slash') {
      this.focus();
      if (e.key === 'Tab' && this.mode === 'inet_slash') {
        e.preventDefault();
        const v = this.sink.value.trim().toLowerCase();
        const hit = INET_SLASH_COMMANDS.find(s => s.cmd.startsWith(v || '/'));
        if (hit) {
          this.sink.value = hit.cmd;
          this.syncInputDisplay();
        }
        return true;
      }
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        const line = this.sink.value;
        this.sink.value = '';
        this.syncInputDisplay();
        this.slashHintEl.style.display = 'none';
        this.submitLine(line);
        return true;
      }
      if (this.mode === 'shell' && this.history.length > 0) {
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          this.historyIdx = Math.max(0, this.historyIdx - 1);
          this.sink.value = this.history[this.historyIdx] ?? '';
          this.syncInputDisplay();
          return true;
        }
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          this.historyIdx = Math.min(this.history.length, this.historyIdx + 1);
          this.sink.value = this.history[this.historyIdx] ?? '';
          this.syncInputDisplay();
          return true;
        }
      }
    }

    return false;
  }

  private triggerCtrlC() {
    if (this.inInterNet && this.ctrlCResolve) {
      this.appendHtml(`<div class="t-dim">^C  [InterNet session terminated]</div>`);
      const res = this.ctrlCResolve;
      this.ctrlCResolve = null;
      this.exitInterNetUI();
      res();
      return;
    }
    // The tutorial owns the pending command promise until the final attachment arrives.
    if (this.inInterNet && this.mode === 'inet_pick') {
      this.choiceEl.replaceChildren();
      const cancel = this.choiceResolve;
      this.choiceResolve = null;
      cancel?.(-1);
      return;
    }
    if (this.mode === 'shell' || this.mode === 'inet_slash') {
      const val = this.sink.value;
      this.sink.value = '';
      this.syncInputDisplay();
      this.appendHtml(`<div class="t-line"><span class="t-prompt">${escHtml(getPrompt())}</span> ${escHtml(val)}<span class="t-dim">^C</span></div>`);
    }
  }

  private scrollBottom() {
    this.scrollEl.scrollTop = this.scrollEl.scrollHeight;
  }

  private wait(ms: number): Promise<void> {
    if (this.fastMode || this.hurry) return Promise.resolve();
    return new Promise(resolve => {
      const start = performance.now();
      const tick = () => {
        if (this.hurry || performance.now() - start >= ms) {
          resolve();
          return;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }

  private waitStrict(ms: number): Promise<void> {
    const scaled = this.fastMode ? Math.min(ms, 80) : ms;
    return new Promise(r => setTimeout(r, scaled));
  }

  appendHtml(html: string) {
    const wrap = document.createElement('div');
    wrap.innerHTML = html;
    while (wrap.firstChild) this.logEl.appendChild(wrap.firstChild);
    this.scrollBottom();
  }

  private setCommandPanel(line: string, reply = '') {
    const prompt = this.promptOverride || getPrompt();
    this.commandEl.innerHTML = `<span class="tok-term-panel-prompt">${escHtml(prompt)}</span> <span class="tok-term-panel-command">${escHtml(line || '—')}</span>`;
    this.replyEl.textContent = reply;
  }

  private setDescription(text: string) {
    this.descriptionEl.textContent = text || '（无附加说明）';
  }

  setPromptOverride(prompt?: string) {
    this.promptOverride = prompt?.trim() ?? '';
    if (this.mode === 'shell') {
      this.promptSpan.textContent = this.promptOverride || getPrompt();
      this.syncInputDisplay();
    }
  }

  showSceneState(command: string, reply: string, description: string) {
    this.sceneStateWritten = true;
    this.setCommandPanel(command, reply);
    this.setDescription(description);
  }

  private plainOutput(value: string): string {
    return value
      .replace(/<[^>]*>/g, '')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'");
  }

  private recordShellOutcome(line: string, output: string, cmd = '') {
    const clean = this.plainOutput(output);
    if (cmd.toLowerCase() === 'cat') {
      const failed = /(?:No such file|Permission denied|missing file|Is a directory|binary module)/i.test(clean);
      this.replyEl.textContent = failed ? clean.split('\n')[0] : clean ? '[ok] 已读取文件' : '[ok] 文件为空';
      this.setDescription(clean || '文件为空。');
      return;
    }
    this.replyEl.textContent = clean.split('\n')[0] || '[ok]';
    if (cmd.toLowerCase() === 'ls') {
      const count = Object.keys(getEntries(store.loop.cwd)).length;
      this.setDescription(`目录 ${store.loop.cwd} · ${count} 项`);
      return;
    }
    if (cmd.toLowerCase() === 'cd') {
      this.setDescription(`当前层级：${store.loop.cwd}`);
      return;
    }
    this.setDescription(clean || '命令已执行。');
  }

  private async playDots(text: string) {
    this.mode = 'busy';
    this.hurry = false;
    this.promptRow.style.display = 'none';
    const row = document.createElement('div');
    row.className = 't-line t-dots';
    this.logEl.appendChild(row);
    for (let i = 0; i < text.length; i++) {
      row.textContent = text.slice(0, i + 1);
      Sfx.dot();
      this.scrollBottom();
      await this.wait(420);
    }
    await this.wait(520);
  }

  private async typeLine(
    text: string,
    cls: 't-navi' | 't-fyy' | 't-sys' | 't-dim' | 't-white',
    sound: 'navi' | 'fyy' | 'sys' | 'none' = 'navi',
    prefixHtml = ''
  ) {
    this.mode = 'busy';
    this.hurry = false;
    this.promptRow.style.display = 'none';
    const row = document.createElement('div');
    row.className = `t-line ${cls}`;
    if (prefixHtml) row.innerHTML = prefixHtml;
    const span = document.createElement('span');
    row.appendChild(span);
    this.logEl.appendChild(row);

    const chars = [...text];
    for (let i = 1; i <= chars.length; i++) {
      span.textContent = chars.slice(0, i).join('');
      if (!this.hurry && i % 3 === 1) {
        if (sound === 'navi') Sfx.navi();
        else if (sound === 'fyy') Sfx.fyy();
        else if (sound === 'sys') Sfx.sys();
      }
      this.scrollBottom();
      if (!this.hurry) await this.wait(64);
    }
    await this.wait(this.hurry ? 20 : 480);
  }

  private async naviSay(...lines: string[]) {
    for (const line of lines) {
      await this.typeLine(line, 't-navi', 'navi');
    }
  }

  private async naviBlock(mood: NaviMood, ...lines: string[]) {
    this.appendHtml(`
      <div class="tok-avatar-header navi">
        <div class="tok-avatar-art">${naviAvatarSvg(mood, 56)}</div>
        <div class="tok-avatar-meta">
          <div class="tok-avatar-name t-navi">Navi</div>
        </div>
      </div>
    `);
    for (const line of lines) {
      await this.typeLine(line, 't-navi', 'navi', '<span class="t-indent">  </span>');
    }
  }

  private async fyyBlock(...lines: string[]) {
    this.appendHtml(`
      <div class="tok-avatar-header fyy">
        <div class="tok-avatar-art fyy-tile">${fyyAvatarSvg(56)}</div>
        <div class="tok-avatar-meta">
          <div class="tok-avatar-name t-fyy">fyy</div>
        </div>
      </div>
    `);
    for (const line of lines) {
      await this.typeLine(line, 't-fyy', 'fyy', '<span class="t-indent">  </span>');
    }
  }

  private askChoice(options: string[], pickMode: 'choice' | 'inet_pick' = 'choice'): Promise<number> {
    this.sink.blur();
    this.mode = pickMode;
    this.choices = options;
    this.choiceIdx = 0;
    this.promptRow.style.display = 'none';
    this.renderChoices();
    return new Promise(resolve => {
      this.choiceResolve = resolve;
    });
  }

  private renderChoices() {
    this.choiceEl.innerHTML = '';
    this.choices.forEach((label, i) => {
      const btn = document.createElement('div');
      btn.className = `tok-choice-item${i === this.choiceIdx ? ' active' : ''}`;
      btn.innerHTML = `<span class="tok-choice-arrow">${i === this.choiceIdx ? '▸' : ' '}</span> <span class="tok-choice-num">${i + 1}.</span> ${escHtml(label)}`;
      btn.addEventListener('pointermove', () => {
        if (this.choiceIdx === i) return;
        this.choiceIdx = i;
        Array.from(this.choiceEl.children).forEach((row, index) => {
          row.classList.toggle('active', index === i);
          row.querySelector('.tok-choice-arrow')!.textContent = index === i ? '▸' : ' ';
        });
      });
      btn.addEventListener('click', () => {
        wakeAudio();
        this.confirmChoice(i);
      });
      this.choiceEl.appendChild(btn);
    });
    this.scrollBottom();
  }

  private confirmChoice(idx: number) {
    if (this.mode !== 'choice' && this.mode !== 'inet_pick') return;
    const picked = this.choices[idx];
    Sfx.confirm();
    this.choiceEl.innerHTML = '';
    this.appendHtml(`<div class="t-line t-player">  › ${escHtml(picked)}</div>`);
    this.mode = 'busy';
    const res = this.choiceResolve;
    this.choiceResolve = null;
    res?.(idx);
  }

  private readShellCommand(): Promise<string> {
    this.mode = 'shell';
    this.promptSpan.textContent = this.promptOverride || getPrompt();
    this.promptSpan.className = 'tok-term-prompt';
    this.promptRow.style.display = 'flex';
    this.slashHintEl.style.display = 'none';
    this.sink.value = '';
    this.syncInputDisplay();
    this.focus();
    this.scrollBottom();
    return new Promise(resolve => {
      this.commandResolve = resolve;
    });
  }

  private readSlashCommand(): Promise<string> {
    this.mode = 'inet_slash';
    this.promptSpan.textContent = 'InterNet ›';
    this.promptSpan.className = 'tok-term-prompt inet';
    this.promptRow.style.display = 'flex';
    this.sink.value = '';
    this.syncInputDisplay();
    this.focus();
    this.scrollBottom();
    return new Promise(resolve => {
      this.commandResolve = resolve;
    });
  }

  private syncInputDisplay() {
    const val = this.sink.value;
    const at = this.sink.selectionStart ?? val.length;
    this.typedBefore.textContent = val.slice(0, at);
    this.typedAfter.textContent = val.slice(at);
    this.caretEl.classList.remove('blink');
    void this.caretEl.offsetWidth;
    this.caretEl.classList.add('blink');

    // Claude Code-style slash popup when in InterNet mode
    if (this.mode === 'inet_slash') {
      const q = val.trim().toLowerCase();
      const show = q === '' || q.startsWith('/');
      const matches = INET_SLASH_COMMANDS.filter(s => !q || s.cmd.startsWith(q));
      if (show && matches.length > 0) {
        this.slashHintEl.style.display = 'block';
        this.slashHintEl.innerHTML = matches
          .map(
            s =>
              `<div class="tok-slash-opt" data-cmd="${s.cmd}"><span class="tok-slash-cmd">${s.cmd}</span><span class="tok-slash-desc">${escHtml(s.desc)}</span></div>`
          )
          .join('');
        for (const opt of this.slashHintEl.querySelectorAll<HTMLElement>('.tok-slash-opt')) {
          opt.addEventListener('click', () => {
            const cmd = opt.dataset.cmd ?? '';
            this.sink.value = '';
            this.syncInputDisplay();
            this.slashHintEl.style.display = 'none';
            this.submitLine(cmd);
          });
        }
      } else {
        this.slashHintEl.style.display = 'none';
      }
    } else {
      this.slashHintEl.style.display = 'none';
    }
    this.scrollBottom();
  }

  private submitLine(raw: string) {
    const line = raw.trim();
    this.setCommandPanel(line, line ? '处理中…' : '等待输入');
    if (this.mode === 'shell') {
      this.appendHtml(`<div class="t-line"><span class="t-prompt">${escHtml(getPrompt())}</span> <span class="t-white">${escHtml(line)}</span></div>`);
      if (line && this.history[this.history.length - 1] !== line) this.history.push(line);
      this.historyIdx = this.history.length;
    } else if (this.mode === 'inet_slash') {
      this.appendHtml(`<div class="t-line"><span class="t-prompt inet">InterNet ›</span> <span class="t-white">${escHtml(line)}</span></div>`);
    }
    this.promptRow.style.display = 'none';
    this.mode = 'busy';
    if (this.commandResolve) {
      const r = this.commandResolve;
      this.commandResolve = null;
      r(line);
    } else {
      void this.handleFreeShellCommand(line);
    }
  }

  private async runInstallAnimation(mod: ModuleId) {
    this.hurry = false;
    const info = MODULE_INFO[mod];
    this.appendHtml(`<div class="t-line t-dim">:: resolving package ${escHtml(mod)} (${info.sizeMB}M)</div>`);
    await this.wait(220);
    const steps =
      mod === 'InterNet'
        ? ['net/node-link', 'net/slash-cli', 'InterNet']
        : mod === 'EyEball'
          ? ['optic/filter-noise', 'optic/iris-lens', 'EyEball']
          : mod === 'InterTime'
            ? ['chrono/oscillator', 'chrono/dive-dock', 'InterTime']
            : ['stable/sector-lock', 'stable/note-board', 'NotE'];

    for (let i = 0; i < steps.length; i++) {
      const row = document.createElement('div');
      row.className = 't-line t-white';
      this.logEl.appendChild(row);
      for (let n = 0; n <= 16; n++) {
        const pct = String(Math.floor((n * 100) / 16)).padStart(3);
        row.innerHTML =
          `  (${i + 1}/3) fetching ${escHtml(steps[i].padEnd(20))}` +
          `<span class="t-exec">[${'='.repeat(n)}${' '.repeat(16 - n)}] ${pct}%</span>`;
        this.scrollBottom();
        await this.wait(this.hurry ? 8 : 72);
      }
      Sfx.sys();
    }
    for (const s of steps) {
      this.appendHtml(`<div class="t-line t-dim">  unpacking ${escHtml(s)} ... done</div>`);
      await this.wait(220);
    }
    store.installModule(mod);
    this.cb.onModuleInstalled(mod);
    this.appendHtml(`<div class="t-line t-exec">[ok] ${escHtml(mod)} installed → c:\\User\\Home\\WorkSpace\\${escHtml(mod)}</div>`);
    Sfx.confirm();
  }

  // ==================== STORY: START ====================

  async startStory() {
    if (store.loop.stage === 'ch2_desktop_ready' && store.loop.desktopUnlocked) {
      this.appendHtml(`<div class="t-line t-dim">Terminal OK // @Navi ${escHtml(store.loop.cwd)}</div>`);
      this.enterFreeShell();
      return;
    }

    // 开场：每个点都是一个滴滴音，按回车可以快速播放
    store.loop.stage = 'ch1_intro';
    await this.playDots('...');
    await this.playDots('.....');
    await this.playDots('......');

    await this.naviSay(
      'hello？',
      '如果有人在那边看着这些话，我想你可以帮助到我们。',
      '只是一种预感，但世界的确将要走向终结！',
      '如果可以的话请帮帮我！'
    );

    await this.askChoice(['你是谁？']);
    await this.naviSay('Hey！', '我是Navi，也许我们正通过InterNet链接在这里。');

    // 玩家问完两个问题之后才继续
    const asked = new Set<number>();
    while (asked.size < 2) {
      const remaining: { id: number; text: string }[] = [];
      if (!asked.has(0)) remaining.push({ id: 0, text: '这里是哪里？' });
      if (!asked.has(1)) remaining.push({ id: 1, text: 'InterNet？' });
      const idx = await this.askChoice(remaining.map(r => r.text));
      const chosen = remaining[idx].id;
      asked.add(chosen);
      if (chosen === 0) {
        await this.naviSay('这是一个终端。', 'Terminal，你会很快理解的。');
      } else {
        await this.naviSay('这是把大家联结在一起的工具', '我们用这个相互联系。');
      }
    }

    // 进入新手教程
    store.loop.stage = 'ch1_ls';
    store.save();
    await this.naviSay('我先带你熟悉这里', '输入ls，看看这里有什么吧');

    // Step 1: ls
    while (true) {
      const line = await this.readShellCommand();
      if (!line) continue;
      if (line.toLowerCase() === 'clear') { this.logEl.innerHTML = ''; continue; }
      const out = runShellCommand(line);
      if (out.output) this.appendHtml(`<div class="t-out">${out.output}</div>`);
      if (out.cmd === 'ls' && !out.isError) break;
      if (out.cmd !== 'help' && !out.triedSudo) {
        await this.naviSay('输入ls，看看这里有什么吧');
      }
    }

    // Step 2: cd WorkSpace (WorkPlace also accepted)
    store.loop.stage = 'ch1_cd';
    await this.naviSay(
      '有感兴趣的地方，输入cd可以进入，先尝试进入这个WorkPlace吧',
      '一定要注意系统名前缀，和这个系统名后的这个文件名，这标明了我们当前正处在的区域和身份。'
    );

    while (true) {
      const line = await this.readShellCommand();
      if (!line) continue;
      if (line.toLowerCase() === 'clear') { this.logEl.innerHTML = ''; continue; }
      const out = runShellCommand(line);
      if (out.output) this.appendHtml(`<div class="t-out">${out.output}</div>`);
      if (store.loop.cwd === 'c:\\User\\Home\\WorkSpace') break;
      if (out.cmd !== 'help' && !out.triedSudo && out.cmd !== 'ls') {
        this.appendHtml('<div class="t-out t-dim">cd WorkSpace</div>');
      }
    }

    // Show WorkSpace contents automatically if they haven't ls'd yet so conference.txt is right in front of them
    const wsLs = runShellCommand('ls');
    this.appendHtml(`<div class="t-out t-dim">  [WorkSpace] ${wsLs.output}</div>`);

    // Step 3: cat conference.txt
    store.loop.stage = 'ch1_cat';
    await this.naviSay('对conference.txt很感兴趣吗？你可以使用cat来阅读他');
    while (true) {
      const line = await this.readShellCommand();
      if (!line) continue;
      if (line.toLowerCase() === 'clear') { this.logEl.innerHTML = ''; continue; }
      const out = runShellCommand(line);
      if (out.output) this.appendHtml(`<div class="t-out">${out.output}</div>`);
      if (out.readFile?.toLowerCase().endsWith('conference.txt')) break;
      if (out.cmd !== 'help' && !out.triedSudo && out.cmd !== 'ls') {
        this.appendHtml('<div class="t-out t-dim">cat conference.txt</div>');
      }
    }

    // Step 4: mv -> Permission denied
    store.loop.stage = 'ch1_mv';
    await this.naviSay('If u want，试试移动这些物品', '使用mv，把它移动到你想要的地方去');
    while (true) {
      const line = await this.readShellCommand();
      if (!line) continue;
      if (line.toLowerCase() === 'clear') { this.logEl.innerHTML = ''; continue; }
      const out = runShellCommand(line);
      if (out.triedMv) {
        await this.wait(500);
        Sfx.deny();
        this.appendHtml(`<div class="t-out">${out.output}</div>`);
        break;
      }
      if (out.output) this.appendHtml(`<div class="t-out">${out.output}</div>`);
      if (out.cmd !== 'help' && !out.triedSudo) {
        this.appendHtml('<div class="t-out t-dim">mv conference.txt ..</div>');
      }
    }

    await this.naviSay(
      '看来，并没有权限能修改这里呢',
      'If u feel lost',
      'input help，我会来帮助你的'
    );

    // Step 5: Install InterNet
    store.loop.stage = 'ch1_install_internet';
    await this.naviSay(
      '这里很快会成为我们最熟悉的地方',
      '你要先熟悉我们联结世界的结点',
      'So it about InterNet，要拯救世界，它是必不可少的',
      '我们先尝试获取这个New Function',
      '进入WorkSpace，敲入 Install InterNet'
    );

    while (true) {
      const line = await this.readShellCommand();
      if (!line) continue;
      if (line.toLowerCase() === 'clear') { this.logEl.innerHTML = ''; continue; }
      const tokens = line.split(/\s+/);
      if (tokens[0].toLowerCase() === 'install' && tokens[1] && matchModuleName(tokens[1]) === 'InterNet') {
        if (store.loop.cwd !== 'c:\\User\\Home\\WorkSpace') {
          await this.naviSay('进入WorkSpace，敲入 Install InterNet');
          continue;
        }
        await this.runInstallAnimation('InterNet');
        break;
      }
      const out = runShellCommand(line);
      if (out.output) this.appendHtml(`<div class="t-out">${out.output}</div>`);
    }

    // Step 6: ./InterNet
    store.loop.stage = 'ch1_run_internet';
    await this.naviSay(
      '它像网一般把大家联结在一起。',
      '即使不同地区，或者不同时间',
      '拥有穿越结点的能力，这就是它带给我们的能力',
      'Use it',
      '键入./InterNet'
    );

    while (true) {
      const line = await this.readShellCommand();
      if (!line) continue;
      if (line.toLowerCase() === 'clear') { this.logEl.innerHTML = ''; continue; }
      const norm = line.replace(/\s+/g, '').toLowerCase();
      if (norm === './internet' || norm === 'internet') {
        await this.runInterNetStorySequence();
        break;
      }
      const out = runShellCommand(line);
      if (out.output) this.appendHtml(`<div class="t-out">${out.output}</div>`);
    }

    // Step 7: Install EyEball
    store.loop.stage = 'ch2_install_eyeball';
    await this.naviSay('想要看到图形，需要安装EyEball', '输入 Install EyEball，嵌入眼球吧');

    while (true) {
      const line = await this.readShellCommand();
      if (!line) continue;
      if (line.toLowerCase() === 'clear') { this.logEl.innerHTML = ''; continue; }
      const tokens = line.split(/\s+/);
      if (tokens[0].toLowerCase() === 'install' && tokens[1] && matchModuleName(tokens[1]) === 'EyEball') {
        await this.runInstallAnimation('EyEball');
        break;
      }
      const out = runShellCommand(line);
      if (out.output) this.appendHtml(`<div class="t-out">${out.output}</div>`);
    }

    // Step 8: ./EyEball
    store.loop.stage = 'ch2_run_eyeball';
    await this.naviSay('搞定！Use it！', './EyEball');

    while (true) {
      const line = await this.readShellCommand();
      if (!line) continue;
      if (line.toLowerCase() === 'clear') { this.logEl.innerHTML = ''; continue; }
      const norm = line.replace(/\s+/g, '').toLowerCase();
      if (norm === './eyeball' || norm === 'eyeball') {
        await this.typeLine('视觉系统-EyEball', 't-sys', 'sys');
        await this.wait(320);
        store.loop.eyeballEntered = true;
        store.loop.desktopUnlocked = true;
        store.loop.stage = 'ch2_desktop_ready';
        store.save();
        this.cb.onLaunchEyEball();
        this.enterFreeShell();
        return;
      }
      const out = runShellCommand(line);
      if (out.output) this.appendHtml(`<div class="t-out">${out.output}</div>`);
    }
  }

  // ==================== ./InterNet (Claude Code-style CLI + Chapter 2 fyy opening) ====================

  private enterInterNetUI() {
    this.inInterNet = true;
    this.footerBar.style.display = 'flex';
    this.updateInterNetFooter();
  }

  private updateInterNetFooter() {
    const where = this.inetActiveContact ? `NODE: ${this.inetActiveContact}` : 'LOBBY';
    this.footerBar.innerHTML = `
      <span>InterNet v0.9 · ${escHtml(where)}</span>
      <span class="tok-inet-keys">
        <span>/chooseone</span>
        <span>/exit</span>
        <button type="button" class="tok-ctrlc-btn">Ctrl+C 退出</button>
      </span>
    `;
    this.footerBar.querySelector('.tok-ctrlc-btn')?.addEventListener('click', () => {
      wakeAudio();
      this.triggerCtrlC();
    });
  }

  private exitInterNetUI() {
    this.inInterNet = false;
    this.inetActiveContact = '';
    this.footerBar.style.display = 'none';
    this.slashHintEl.style.display = 'none';
  }

  private async runInterNetStorySequence() {
    this.mode = 'busy';
    Sfx.inetBoot();
    this.appendHtml(`
      <div class="tok-cc-boot">
        <div class="tok-cc-card">
          <div class="tok-cc-head">InterNet · Cross-Node Relay</div>
          <div class="tok-cc-row"><span class="t-navi">●</span> relay://terminal-ok &nbsp;&nbsp; status: <span class="t-exec">CONNECTED</span></div>
          <div class="tok-cc-row">commands: <span class="t-gold">/chooseone</span> &nbsp; <span class="t-gold">/exit</span> &nbsp; <span class="t-dim">Ctrl+C</span></div>
        </div>
      </div>
    `);
    await this.wait(360);
    this.enterInterNetUI();

    store.loop.stage = 'ch1_inet_choose_navi';
    await this.naviBlock('normal', 'Hey！能看见了我吗？', 'InterNet真是不错！', '键入/chooseone，看看能找谁聊聊吗？');
    store.addChat('navi', { contact: 'navi', sender: 'contact', text: 'Hey！能看见了我吗？\nInterNet真是不错！' });

    // Wait for /chooseone -> select Navi
    while (true) {
      const cmd = await this.readSlashCommand();
      if (cmd.toLowerCase() === '/chooseone') {
        if (await this.askChoice(['Navi'], 'inet_pick') < 0) continue;
        break;
      }
      this.appendHtml(`<div class="t-dim">提示：键入 /chooseone 选择联系人。</div>`);
    }

    this.inetActiveContact = 'navi';
    this.inetVisitedNavi = true;
    this.updateInterNetFooter();
    store.loop.stage = 'ch1_inet_navi_chat';

    await this.naviBlock('happy', 'Hey！', '看来我是你第一个想要联系的人呢');
    await this.askChoice(['在这里聊天和Terminal有什么区别？']);
    store.addChat('navi', { contact: 'navi', sender: 'player', text: '在这里聊天和Terminal有什么区别？' });

    await this.naviSay('我是你的指引', '在你需要提示的时候，尽管来这里找我吧', '输入/exit 退出对话框');
    store.addChat('navi', { contact: 'navi', sender: 'contact', text: '我是你的指引\n在你需要提示的时候，尽管来这里找我吧' });

    // Wait for /exit
    store.loop.stage = 'ch1_inet_exit_navi';
    while (true) {
      const cmd = await this.readSlashCommand();
      if (cmd.toLowerCase() === '/exit') {
        this.inetActiveContact = '';
        this.updateInterNetFooter();
        this.appendHtml(`<div class="t-dim">已退出 Navi 对话框。</div>`);
        break;
      }
      this.appendHtml(`<div class="t-dim">输入 /exit 退出当前对话框。</div>`);
    }

    // Choose blank -> fyy!
    store.loop.stage = 'ch1_inet_choose_blank';
    await this.naviSay('再试试有没有别人可以联系吧');
    while (true) {
      const cmd = await this.readSlashCommand();
      if (cmd.toLowerCase() === '/chooseone') {
        const idx = await this.askChoice(['Navi', '[ 空白 ]'], 'inet_pick');
        if (idx === 1) break;
        if (idx === 0) await this.naviSay('再试试有没有别人可以联系吧');
      } else {
        this.appendHtml(`<div class="t-dim">键入 /chooseone 查看联系人列表。</div>`);
      }
    }

    // 第二章-GetInter-fyy篇
    store.loop.stage = 'ch2_fyy_prayer';
    this.inetActiveContact = 'fyy';
    this.updateInterNetFooter();
    await this.naviSay('嗯？好像并没有连上任何人');

    // 静止 3s 后开始出现 fyy 的头像（黑色方块组成猫耳女生）
    await this.waitStrict(3000);

    Sfx.fyySignal();
    await this.fyyBlock(
      '从根本上来说，我并非主动选择面对恐惧，而是对已知世界不得已的逃离',
      '世界似乎每天都在接受灭顶之灾，可除我之外的一切正随规律继续下去',
      '如果神真的存在，如果能听到这些',
      '请指引我吧'
    );
    store.ensureCard({
      id: 'fyy',
      name: 'fyy',
      role: '祈祷者 · 艺术系女生',
      code: '00000',
      avatar: 'fyy',
      unlocked: true,
    });
    store.addChat('fyy', {
      contact: 'fyy',
      sender: 'contact',
      text: '从根本上来说，我并非主动选择面对恐惧，而是对已知世界不得已的逃离\n世界似乎每天都在接受灭顶之灾，可除我之外的一切正随规律继续下去\n如果神真的存在，如果能听到这些\n请指引我吧',
    });

    await this.naviBlock('surprised', 'Listen！', '明明是空白的联系人，却连上了一位祈祷者。', '也许我们应该给她一些回复');
    const q1 = await this.askChoice(['你怎么了？', '告诉我，发生了什么？']);
    store.addChat('fyy', { contact: 'fyy', sender: 'player', text: q1 === 0 ? '你怎么了？' : '告诉我，发生了什么？' });

    await this.fyyBlock('可能什么都不会发生，事实什么也没有发生', '心底里的声音，你的答案是什么呢？');
    store.addChat('fyy', { contact: 'fyy', sender: 'contact', text: '可能什么都不会发生，事实什么也没有发生\n心底里的声音，你的答案是什么呢？' });

    const q2 = await this.askChoice(['。。。', '。。。。。。']);
    store.addChat('fyy', { contact: 'fyy', sender: 'player', text: q2 === 0 ? '。。。' : '。。。。。。' });

    // v0.63 verbatim beat: fyy sends drawer01.png!
    await this.fyyBlock('drawer01.png');
    store.addChat('fyy', {
      contact: 'fyy',
      sender: 'contact',
      text: 'drawer01.png',
      imageUrl: '/tok/art/scenes/drawer01.png',
      imageLabel: 'drawer01.png',
    });

    await this.naviBlock(
      'surprised',
      '根本不知道她在说什么！',
      '这个图片中一定有线索',
      '想要看到这些，we need more Functions',
      'Ctrl c退出这个页面吧。'
    );

    this.inetFinishedFyy = true;
    store.loop.stage = 'ch2_fyy_ctrlc';
    this.appendHtml(`<div class="t-dim">  [ 按 Ctrl+C 退出 InterNet ]</div>`);

    // Wait specifically for Ctrl+C (also allow clicking footer Ctrl+C)
    await new Promise<void>(resolve => {
      this.ctrlCResolve = resolve;
    });
  }

  // ==================== FREE SHELL (after entering desktop / sandbox) ====================

  async guideInterTime() {
    if (this.interTimeGuided || this.mode !== 'shell') return;
    this.interTimeGuided = true;
    await this.naviSay('输入Install InterTime以下载');
    this.enterFreeShell();
    if (this.root.offsetWidth) this.focus();
  }

  enterFreeShell() {
    this.exitInterNetUI();
    this.mode = 'shell';
    this.promptSpan.textContent = this.promptOverride || getPrompt();
    this.promptSpan.className = 'tok-term-prompt';
    this.promptRow.style.display = 'flex';
    this.sink.value = '';
    this.syncInputDisplay();
    this.scrollBottom();
  }

  private async handleFreeShellCommand(line: string) {
    this.sceneStateWritten = false;
    const handledByScene = !!line && !!this.cb.onShellCommand?.(line);
    if (!line || handledByScene) {
      if (!line) this.setDescription('等待输入。');
      else if (!this.sceneStateWritten) {
        this.setCommandPanel(line, '[ok] 场景交互已触发');
        this.setDescription('场景中的对象正在响应当前指令。');
      }
      this.enterFreeShell();
      return;
    }
    const tokens = line.split(/\s+/);
    const cmd = tokens[0].toLowerCase();

    if (cmd === 'clear') {
      this.logEl.innerHTML = '';
      this.setCommandPanel(line, '[ok] 已清屏');
      this.setDescription('终端日志已清空。');
      this.enterFreeShell();
      return;
    }

    if (cmd === 'exit' && this.isDesktopEmbedded) {
      this.setCommandPanel(line, '[ok] 返回桌面');
      this.setDescription('已退出 Terminal 窗口。');
      this.cb.onExitToDesktop?.();
      this.enterFreeShell();
      return;
    }

    if (cmd === 'install') {
      const target = tokens[1] ? matchModuleName(tokens[1]) : null;
      if (!target) {
        this.appendHtml(`<div class="t-out t-err">usage: Install &lt;InterNet | EyEball | InterTime | NotE&gt;</div>`);
        this.recordShellOutcome(line, 'usage: Install <InterNet | EyEball | InterTime | NotE>', 'install');
      } else if (store.hasModule(target)) {
        this.appendHtml(`<div class="t-out t-dim">${escHtml(target)}: already installed</div>`);
        this.recordShellOutcome(line, `${target}: already installed`, 'install');
      } else {
        await this.runInstallAnimation(target);
        this.recordShellOutcome(line, `[ok] ${target} installed`, 'install');
      }
      this.enterFreeShell();
      return;
    }

    if (cmd === './internet' || cmd === 'internet') {
      if (!store.hasModule('InterNet')) {
        this.appendHtml(`<div class="t-out t-err">InterNet: not installed</div>`);
        this.recordShellOutcome(line, 'InterNet: not installed', 'run');
      } else if (this.isDesktopEmbedded) {
        this.appendHtml(`<div class="t-out t-dim">launching InterNet ...</div>`);
        this.recordShellOutcome(line, 'launching InterNet ...', 'run');
        this.cb.onOpenDesktopApp('internet');
      }
      this.enterFreeShell();
      return;
    }

    if (cmd === './eyeball' || cmd === 'eyeball') {
      if (!store.hasModule('EyEball')) {
        this.appendHtml(`<div class="t-out t-err">EyEball: not installed</div>`);
        this.recordShellOutcome(line, 'EyEball: not installed', 'run');
      } else {
        this.appendHtml(`<div class="t-out t-sys">进入了视觉系统-Navi</div>`);
        this.recordShellOutcome(line, '进入了视觉系统-Navi', 'run');
        this.cb.onLaunchEyEball();
      }
      this.enterFreeShell();
      return;
    }

    if (cmd === './intertime' || cmd === 'intertime') {
      if (!store.hasModule('InterTime')) {
        this.appendHtml(`<div class="t-out t-err">InterTime: not installed (run Install InterTime)</div>`);
        this.recordShellOutcome(line, 'InterTime: not installed (run Install InterTime)', 'run');
      } else {
        this.appendHtml(`<div class="t-out t-dim">launching InterTime ...</div>`);
        this.recordShellOutcome(line, 'launching InterTime ...', 'run');
        this.cb.onOpenDesktopApp('intertime');
      }
      this.enterFreeShell();
      return;
    }

    if (cmd === './note' || cmd === 'note') {
      this.appendHtml(`<div class="t-out t-dim">NotE 稳定区已停靠在桌面右下角手机中。</div>`);
      this.recordShellOutcome(line, 'NotE 稳定区已停靠在桌面右下角手机中。', 'run');
      this.enterFreeShell();
      return;
    }

    if (cmd === 'reinstall') {
      this.appendHtml(`<div class="t-out t-dim">reinstalling terminal-ok ...</div>`);
      store.wipeAll();
      setTimeout(() => location.reload(), 300);
      return;
    }

    const out = runShellCommand(line);
    if (out.output) this.appendHtml(`<div class="t-out">${out.output}</div>`);
    this.recordShellOutcome(line, out.output, out.cmd);
    this.enterFreeShell();
  }
}
