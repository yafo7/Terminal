// Port of IslandTerminal (+ IslandStory / IslandStoryWishes, prologue → chapter three).
// Same component runs full screen before Desktop exists, and as the black overlay on top of Desktop.
import { Shell, Home, Drawer, Wishes, WishCount, esc, tint } from './shell.ts';
import {
  S, has, mark, unmark, save, load, give, addContact, diskFree, Disk, Chat,
  wClear, wSet, openEyes,
} from './session.ts';
import { Sfx, play } from './audio.ts';
import { hub, el, sleep, now } from './hub.ts';

const Ok = '#9EDCCB', CatColor = '#E7B99A', Player = '#9BDD81', PromptColor = '#00FF00',
  Dim = '#899792', White = '#E8E5D9', Gold = '#EBCB80';

const Faces: Record<string, string[]> = {
  okb: ['  ▄▀▀▀▀▀▀▄  ', ' █  ▀  ▀  █ ', ' █   ▀▀   █ ', '  ▀▄▄▄▄▄▄▀  '],
  'okb.star': ['  ▄▀▀▀▀▀▀▄ *', ' █  ▀  ▀  █ ', ' █   ▀▀   █ ', '  ▀▄▄▄▄▄▄▀  '],
  'okb.happy': ['  ▄▀▀▀▀▀▀▄  ', ' █  ▀  ▀  █ ', ' █  ▀▄▄▀  █ ', '  ▀▄▄▄▄▄▄▀  '],
  'okb.sad': ['  ▄▀▀▀▀▀▀▄  ', ' █  ▄  ▄  █ ', ' █   ▄▄   █ ', '  ▀▄▄▄▄▄▄▀  '],
  cat: [' ▄▀▄    ▄▀▄ ', ' █  ▀▀▀▀  █ ', ' █  ▀  ▀  █ ', '  ▀▄▄▄▄▄▄▀  '],
};
const SpeakerKeys: Record<string, string> = { Okb: 'okb', 'Okb*': 'okb.star', cat: 'cat' };

const Goals = [
  'None', 'Ls', 'Readme', 'Date', 'Uptime', 'Drawer', 'DrawerItems', 'Home', 'Knock', 'Modules', 'Df', 'Install', 'Talk',
  'Desktop', 'Space', 'Wishes', 'Pack', 'DesktopAgain', 'Startx', 'DesktopFirst',
  'SeeingInstall', 'SeeCat', 'Board', 'Sleep', 'Flood', 'SendArchive',
  'Who', 'Su', 'OkaLog', 'Plan', 'Trace', 'PackTry', 'LastWalk', 'UninstallSeeing', 'Cards', 'UninstallHarness', 'UninstallDesktop',
  'Farewell', 'UninstallInternet', 'PackOkb', 'Send', 'Door', 'Empty', 'Lost', 'Epilogue', 'Free',
] as const;
type GoalName = typeof Goals[number];
const G = Object.fromEntries(Goals.map((g, i) => [g, i])) as Record<GoalName, number>;

const Hints: Partial<Record<GoalName, string[][]>> = {
  Ls: [['敲 ls，再按回车。'], ['l，s。两个字母就好。']],
  Readme: [['cat readme。'], ['cat 后面空一格，再写名字。']],
  Date: [['敲 date 就好。']],
  Uptime: [['u，p，t，i，m，e。']],
  Drawer: [['名字前面带一个点的东西，会藏起来。'], ['ls 后面加个 -a 试试。']],
  DrawerItems: [['cd .drawer，然后一个一个 cat。'], ['抽屉里还有没看的。']],
  Home: [['ls /home。']],
  Knock: [['cd /home/oka。']],
  Modules: [['ls /modules。']],
  Df: [['df -h。']],
  Install: [['install InterNet。']],
  Talk: [['talk cat。']],
  Desktop: [['install Desktop。']],
  Space: [['du -sh /* 试试，看谁最大。']],
  Wishes: [['ls /var/cache/wishes。']],
  Pack: [['pack /var/cache/wishes。'], ['要用 sudo：sudo pack /var/cache/wishes。']],
  DesktopAgain: [['再 install Desktop 一次。']],
  Startx: [['startx。']],
  DesktopFirst: [['点开左边的 InterNet。']],
  SeeingInstall: [['install Seeing。']],
  SeeCat: [['see cat。也可以在 InterNet 里给 cat 打视频。']],
  Board: [['ls /var/wishes，再 cat 一张。'], ['读过的愿望，就能 see 那边的朋友。']],
};
const KnockLines = ['还是锁着。', '我也没进去过。', '我有时候在门口坐一会儿。', '……等你想起来，就开了吧。'];
const CatIdle = ['干嘛', '我在晒太阳', '石柱的灯还亮着', '那两个小孩又在门口站着了'];
const Bodies: Record<string, string> = { cat: 'cat' };

type Mode = 'wake' | 'busy' | 'choice' | 'shell' | 'yesno' | 'password';
type Beat = () => Promise<void>;

const noted = new Set<string>();
let processStarted = false;

export class Terminal {
  readonly root: HTMLDivElement;
  private consoleEl: HTMLDivElement;
  private out: HTMLDivElement;
  private row: HTMLDivElement;
  private promptEl: HTMLSpanElement;
  private typedEl: HTMLSpanElement;
  private caretEl: HTMLSpanElement;
  private afterEl: HTMLSpanElement;
  private sink: HTMLInputElement;

  private mode: Mode = 'wake';
  private readonly shell = new Shell();
  private get history() { return S.log; }
  private readonly typed: string[] = [];
  private live = ''; private options = '';
  private choices: string[] = [];
  private wakes = 0; private answer = 0; private chosen = 0; private recall = 0;
  private hurry = false; private yes = false;
  private secret = ''; private passwordPrompt = ''; private handed = '';
  private lastSpeaker = ''; private sinceAvatar = 99;
  static talking = false;
  // ?fast shrinks every story delay (like the Unity tests' letterDelay < .01).
  readonly letterDelay = new URLSearchParams(location.search).has('fast') ? .001 : .033;
  private get k() { return Math.min(1, this.letterDelay / .033); }

  private goal = 0;
  private goalSince = now(); private goalMisses = 0; private hintLevel = 0; private knocks = 0; private wishReads = 0;
  private readonly drawerRead = new Set<string>();
  private worldCheck = 0;
  private leaving = false;
  private relaunchPending = false;
  private noted1 = '';

  constructor(parent: HTMLElement) {
    this.root = el('div', 'term', parent);
    this.consoleEl = el('div', 'console', this.root);
    this.out = el('div', 'out', this.consoleEl);
    this.row = el('div', 'row', this.consoleEl);
    this.promptEl = el('span', 'prompt', this.row);
    this.typedEl = el('span', 'typed', this.row);
    this.caretEl = el('span', 'caret blink', this.row);
    this.afterEl = el('span', 'typed', this.row);
    this.sink = el('input', 'sink', this.root);
    this.sink.autocomplete = 'off'; this.sink.spellcheck = false;
    this.row.style.display = 'none';
    this.sink.addEventListener('input', () => this.drawInput());
    this.sink.addEventListener('keyup', () => this.drawInput());
    this.sink.addEventListener('paste', e => {
      if (this.mode === 'password' && this.handed) { e.preventDefault(); this.sink.value = this.handed; this.drawInput(); }
    });
    this.root.addEventListener('mousedown', e => { e.preventDefault(); this.focusSink(); });
    hub.terminal = this;
    setInterval(() => { if (this.mode === 'shell') this.storyTick(); }, 100);
  }

  // ---------- Status ----------
  get awaitingChoice() { return this.mode === 'choice'; }
  get canLeaveFullscreen() { return this.mode === 'shell'; }
  private get focused() { return !hub.desktop?.active || hub.desktop.isFocused('terminal'); }
  private get desktopMode() { return !!hub.desktop?.active && !hub.desktop.terminalOpen && !!hub.messenger; }
  private get chatLive() { return !!hub.messenger && !!hub.desktop?.active && S.internet && S.desktop; }
  private get name() { return has('privacy') ? '你' : hub.userName; }
  focusSink() { if (this.focused) this.sink.focus({ preventScroll: true }); }

  // ---------- Keyboard (routed from main) ----------
  key(e: KeyboardEvent) {
    const enter = e.key === 'Enter';
    if (e.ctrlKey && (e.key === 'c' || e.key === 'C') && !this.sinkHasSelection()) { this.interrupt(); e.preventDefault(); return; }
    switch (this.mode) {
      case 'busy': if (enter) { this.hurry = true; e.preventDefault(); } break;
      case 'wake': if (enter) { this.wake(); e.preventDefault(); } break;
      case 'choice':
        if (e.key === 'ArrowUp') { this.answer = (this.answer + this.choices.length - 1) % this.choices.length; this.renderChoices(); e.preventDefault(); }
        if (e.key === 'ArrowDown') { this.answer = (this.answer + 1) % this.choices.length; this.renderChoices(); e.preventDefault(); }
        if (enter) { this.confirm(); e.preventDefault(); }
        break;
      default:
        this.focusSink();
        if (enter && !e.isComposing) { e.preventDefault(); this.submit(this.sink.value); return; }
        if (this.mode === 'shell' && this.typed.length > 0) {
          if (e.key === 'ArrowUp') { this.recallStep(-1); e.preventDefault(); }
          else if (e.key === 'ArrowDown') { this.recallStep(1); e.preventDefault(); }
        }
        break;
    }
  }
  private sinkHasSelection() { return this.sink.selectionStart !== this.sink.selectionEnd; }
  private recallStep(step: number) {
    this.recall = Math.max(0, Math.min(this.typed.length, this.recall + step));
    this.sink.value = this.recall === this.typed.length ? '' : this.typed[this.recall];
    this.drawInput();
  }
  private interrupt() {
    if (this.mode === 'shell') { this.history.push(tint(PromptColor, esc(this.shell.prompt)) + ' ' + tint(White, esc(this.sink.value) + '^C')); this.read('shell'); }
  }
  private drawInput() {
    const v = this.sink.value;
    const at = this.sink.selectionStart ?? v.length;
    if (this.mode === 'password') { this.typedEl.textContent = ' '.repeat(v.length); this.afterEl.textContent = ''; }
    else { this.typedEl.textContent = v.substring(0, at); this.afterEl.textContent = v.substring(at); }
    this.caretEl.classList.remove('blink'); void this.caretEl.offsetWidth; this.caretEl.classList.add('blink');
  }

  private wake() {
    if (this.mode !== 'wake') return;
    this.add(Dim, '...');
    if (++this.wakes === 3) void this.prologue();
  }

  // A video call started from InterNet's call button.
  videoCall(body: string) {
    if (this.mode !== 'shell') return false;
    void this.run(() => this.see(['see', body]));
    return true;
  }
  dragUninstall(_module: string) { return false; }

  // ---------- Presentation primitives ----------
  private async choose(...values: string[]) {
    this.choices = values; this.answer = 0; this.mode = 'choice';
    if (this.desktopMode) hub.messenger!.showChoices(values);
    else { if (hub.desktop?.active) hub.desktop.focus('terminal'); this.renderChoices(); }
    while (this.mode === 'choice') await sleep(.016);
  }
  private renderChoices() {
    this.options = this.choices.map((c, i) => tint(i === this.answer ? Gold : Dim, (i === this.answer ? '  ▸ ' : '    ') + esc(c))).join('\n');
    this.render();
  }
  pick(index: number) {
    if (this.mode !== 'choice') return;
    this.answer = Math.max(0, Math.min(this.choices.length - 1, index));
    this.confirm();
  }
  private confirm() {
    if (this.mode !== 'choice') return;
    this.options = ''; this.chosen = this.answer;
    hub.messenger?.hideChoices();
    if (this.desktopMode && S.okbPlace === 0) Chat.add('okb', true, this.choices[this.answer]);
    this.add(Player, '  › ' + this.choices[this.answer]);
    this.setBusy();
  }
  private async askPassword(label: string) {
    if (hub.desktop?.active) hub.desktop.open('terminal');
    this.passwordPrompt = label;
    this.read('password');
    while (this.mode === 'password') await sleep(.016);
  }
  private async askYesNo(question: string) {
    if (hub.desktop?.active) hub.desktop.open('terminal');
    this.add(Gold, question);
    this.read('yesno');
    while (this.mode === 'yesno') await sleep(.016);
  }
  private setBusy() { this.mode = 'busy'; this.hurry = false; this.row.style.display = 'none'; }
  private read(next: Mode) {
    this.mode = next;
    this.promptEl.textContent = next === 'yesno' ? '[y/n]' : next === 'password' ? this.passwordPrompt : this.shell.prompt;
    this.sink.value = ''; this.drawInput();
    this.row.style.display = '';
    this.render();
    this.focusSink();
  }

  private submit(raw: string) {
    if (this.mode !== 'shell' && this.mode !== 'yesno' && this.mode !== 'password') return;
    const value = (raw ?? '').trim();
    this.sink.value = '';
    if (this.mode === 'password') { this.add(PromptColor, this.passwordPrompt); this.secret = value; this.setBusy(); return; }
    if (this.mode === 'yesno') {
      this.add(PromptColor, '[y/n] ' + value);
      const y = value.toLowerCase() === 'y';
      if (!y && value.toLowerCase() !== 'n') { this.add(Dim, 'y / n'); this.read('yesno'); return; }
      this.yes = y; this.setBusy(); return;
    }
    this.history.push(tint(PromptColor, esc(this.shell.prompt)) + ' ' + tint(White, esc(value)));
    this.sinceAvatar++;
    if (value.length > 0 && (this.typed.length === 0 || this.typed[this.typed.length - 1] !== value)) this.typed.push(value);
    this.recall = this.typed.length;
    this.shell.record(value);
    this.command(value);
  }

  private async install(name: string, driver: string, link: string) {
    this.add(Dim, ':: resolving dependencies for ' + name);
    await sleep(.2 * this.k);
    const packages = [driver, link, name];
    for (let i = 0; i < packages.length; i++) {
      for (let n = 0; n <= 16; n++) {
        this.live = tint(White, '  (' + (i + 1) + '/3) fetching ' + packages[i].padEnd(16)) +
          tint(Player, '[' + '='.repeat(n) + ' '.repeat(16 - n) + '] ' + String(Math.floor(n * 100 / 16)).padStart(3) + '%');
        this.render();
        await sleep((this.hurry ? .010 : .043) * this.k);
      }
      this.history.push(this.live); this.live = '';
    }
    for (const p of packages) { this.add(Dim, '  unpacking ' + p + ' ... done'); await sleep((this.hurry ? .025 : .14) * this.k); }
    this.add(Dim, ':: configuring ' + name);
  }
  private async progress(label: string) {
    for (let n = 0; n <= 16; n++) {
      this.live = tint(White, '  ' + label.padEnd(28)) + tint(Player, '[' + '='.repeat(n) + ' '.repeat(16 - n) + '] ' + String(Math.floor(n * 100 / 16)).padStart(3) + '%');
      this.render();
      await sleep((this.hurry ? .010 : .05) * this.k);
    }
    this.history.push(this.live); this.live = '';
  }

  private showFace(speaker: string, key: string, color: string) {
    const a = Faces[key];
    if (!a) return;
    for (let i = 0; i < a.length; i++) this.history.push(tint(color, esc(a[i]) + (i === Math.min(1, a.length - 1) ? '   ' + esc(speaker) : '')));
    this.sinceAvatar = 0;
    this.render();
  }
  private async mood(m: string) {
    this.showFace('Okb', m === 'star' ? 'okb.star' : 'okb.' + m, Ok);
    this.lastSpeaker = 'Okb';
    await this.pause(.3);
  }
  private async speak(speaker: string, words: string, color: string, tone: AudioBuffer) {
    this.hurry = false;
    if (speaker !== this.lastSpeaker || this.sinceAvatar > 24) {
      this.showFace(speaker, SpeakerKeys[speaker] ?? '', color);
      this.lastSpeaker = speaker;
    }
    Terminal.talking = speaker.startsWith('Okb');
    const chars = [...words];
    for (let i = 1; i <= chars.length; i++) {
      this.live = tint(color, '  ' + esc(chars.slice(0, i).join('')).replace(/\n/g, '\n  ')); this.render();
      if (i % 3 === 1 && !this.hurry) play(tone);
      if (!this.hurry) await sleep(this.letterDelay);
    }
    this.history.push(this.live); this.live = ''; this.sinceAvatar++; this.render();
    Terminal.talking = false;
    await sleep(this.hurry ? .02 : Math.min(.28, this.letterDelay * 9));
  }
  private async say(...lines: string[]) {
    const speaker = 'Okb';
    if (this.desktopMode && S.okbPlace === 0) {
      if (speaker !== this.lastSpeaker || this.sinceAvatar > 24) { this.showFace(speaker, 'okb', Ok); this.lastSpeaker = speaker; }
      Terminal.talking = true;
      for (const line of lines) {
        this.history.push(tint(Ok, '  ' + esc(line).replace(/\n/g, '\n  ')));
        this.sinceAvatar++;
        Chat.typing('okb', 4);
        await sleep((.28 + line.length * .032) * this.k);
        Chat.add('okb', false, line);
        play(Sfx.okb(), .55);
      }
      Chat.typing('okb', 0);
      this.render();
      Terminal.talking = false;
      await sleep(.2 * this.k);
      return;
    }
    for (const line of lines) await this.speak(speaker, line, Ok, Sfx.okb());
  }
  private async pause(seconds: number) { if (!this.hurry) await sleep(seconds * this.k); }

  private async from(who: string, color: string, ...lines: string[]) {
    if (this.chatLive && who === 'cat') { await this.chatSay('cat', ...lines); return; }
    for (const line of lines) await this.speak(who, line, color, Sfx.cat());
  }
  private catSay(...lines: string[]) { return this.from('cat', CatColor, ...lines); }
  private async chatSay(contact: string, ...lines: string[]) {
    this.noteMessage(contact);
    for (const line of lines) {
      Chat.typing(contact, 9);
      await sleep((.45 + line.length * .045) * this.k);
      Chat.add(contact, false, line);
      play(Sfx.cat(), .6);
    }
    Chat.typing(contact, 0);
    await sleep(.3 * this.k);
  }
  private async photo(contact: string, image: string, caption: string) {
    if (this.chatLive) {
      this.noteMessage(contact);
      Chat.typing(contact, 9);
      await sleep(.6 * this.k);
      Chat.add(contact, false, caption, image);
      Chat.typing(contact, 0);
      return;
    }
    this.add(Dim, '[link] ' + contact + ' sent: ' + image + '.png');
    this.add(Dim, '  ' + caption);
  }
  private noteMessage(contact: string) {
    if (this.noted1 === contact) return;
    this.noted1 = contact;
    this.add(Dim, '[link] ' + contact + ' ▸ InterNet');
  }

  private add(color: string, words: string) { this.history.push(tint(color, esc(words))); this.sinceAvatar++; this.render(); }
  private addRich(color: string, escaped: string) { this.history.push(tint(color, escaped)); this.sinceAvatar++; this.render(); }
  render() {
    while (this.history.length > 300) this.history.shift();
    const visible = this.history.slice(Math.max(0, this.history.length - 80));
    if (this.live.length > 0) visible.push(this.live);
    if (this.options.length > 0) visible.push(this.options);
    this.out.innerHTML = visible.join('\n');
    this.consoleEl.scrollTop = this.consoleEl.scrollHeight;
  }

  // ---------- Story core ----------
  private setGoal(next: GoalName) {
    this.goal = G[next]; this.goalSince = now(); this.goalMisses = 0; this.hintLevel = 0;
    S.goal = next;
    save();
  }
  private get goalName(): GoalName { return Goals[this.goal]; }

  begin() {
    if (!S.loaded && load()) this.relaunchPending = true;
    if (!hub.desktop?.active && S.desktop && S.okbPlace === 0 && S.goal !== '') {
      this.leaving = true;
      hub.desktop!.enter();
      return;
    }
    if (S.goal === '') {
      wClear();
      this.add(Dim, '...'); this.mode = 'wake';
      processStarted = true;
      return;
    }
    this.goal = Math.max(0, Goals.indexOf(S.goal as GoalName));
    this.goalSince = now();
    this.render();
    const relaunch = this.relaunchPending || !processStarted;
    this.relaunchPending = false;
    processStarted = true;
    void this.run(() => this.resume(relaunch));
  }
  // Called by Desktop once it is on screen (Story_Desktop's own IslandTerminal.Start).
  beginOnDesktop() {
    this.leaving = false;
    this.lastSpeaker = ''; this.sinceAvatar = 99;
    this.goal = Math.max(0, Goals.indexOf(S.goal as GoalName));
    this.goalSince = now();
    this.render();
    const relaunch = this.relaunchPending || !processStarted;
    this.relaunchPending = false; processStarted = true;
    void this.run(() => this.resume(relaunch));
  }

  private async run(...beats: (Beat | null)[]) {
    this.setBusy();
    for (const beat of beats) { if (beat) await beat(); if (this.leaving) return; }
    if (this.mode === 'busy') this.read('shell');
  }
  private leave() {
    this.leaving = true;
    save();
    // Let the current run() unwind first (Unity: SceneManager.LoadScene happens after this frame).
    setTimeout(() => hub.desktop!.enter(), 0);
  }

  private storyTick() {
    const d = hub.desktop;
    if (d?.active) {
      d.needTerminal = this.goal === G.SeeingInstall || (this.goal === G.SeeCat && S.heardWish && !has('harness'));
      if (now() > this.worldCheck) {
        this.worldCheck = now() + .5;
        if (this.pending()) { void this.run(() => this.resume(false)); return; }
      }
    }
    const tiers = Hints[this.goalName];
    if (!tiers || this.hintLevel >= tiers.length || this.sink.value.length > 0 || this.goal >= G.Empty) return;
    if (now() - this.goalSince > 50 * (this.hintLevel + 1)) void this.run(() => this.hint());
  }
  private async hint() {
    const tiers = Hints[this.goalName];
    if (!tiers || this.hintLevel >= tiers.length) return;
    const lines = tiers[this.hintLevel++];
    this.goalSince = now();
    await this.say(...lines);
  }
  private async currentHint() {
    const tiers = Hints[this.goalName];
    if (tiers) await this.say(...tiers[Math.min(this.hintLevel, tiers.length - 1)]);
  }

  private async prologue() {
    this.setBusy();
    await this.say('嗯？', '你在外面吗？');
    await this.choose('是的', '我不在');
    S.outside = this.chosen;
    await this.say('ohmygod，是' + this.name + '吗？');
    await this.choose('是的');
    await this.say('真的是你。', '你睡了好久好久。', '我是 Okb。b，是第二个字母。', 'a 是你。', '……你不记得了，对吧？');
    await this.choose('不记得', '你是谁');
    if (this.chosen === 0) await this.say('嗯。我猜到了。');
    else await this.say('我刚说过了呀。', '……没关系，你刚醒。');
    await this.say('没关系。我记得就行。', '我带你认认家。');
    await this.pause(.3);
    await this.say('这里敲 ls，就能看见屋里有什么。');
    this.setGoal('Ls');
    this.read('shell');
  }

  // ---------- Commands ----------
  private command(value: string) {
    const words = value.split(/[ \t]+/).filter(Boolean);
    const cmd = words[0] ?? '';
    if (this.storyCommand(cmd, words)) return;
    const result = this.shell.run(value);
    if (result.length > 0) this.addRich(White, result);
    const beats: Beat[] = [];
    if (S.okbPlace === 0) this.reactions(cmd, words, beats);
    const advanced = this.advance(cmd, beats);
    if (!advanced && this.goal < G.Empty) this.goalMisses++;
    const tiers = Hints[this.goalName];
    if (cmd === 'help' && S.okbPlace === 0) beats.push(() => this.currentHint());
    else if (!advanced && tiers && this.hintLevel < tiers.length && this.goalMisses >= 3 * (this.hintLevel + 1)) beats.push(() => this.hint());
    if (beats.length > 0) void this.run(...beats);
    else this.read('shell');
  }

  private storyCommand(cmd: string, words: string[]): boolean {
    let beat: Beat | null = null;
    switch (cmd) {
      case '': this.read('shell'); return true;
      case 'clear': this.history.length = 0; this.render(); this.read('shell'); return true;
      case 'exit':
        if (hub.desktop?.active) { hub.desktop.close('terminal'); this.read('shell'); return true; }
        beat = () => this.say('……别走呀。'); break;
      case 'install': beat = () => this.installModule(words); break;
      case 'uninstall': beat = async () => { this.add(Dim, 'uninstall: ' + (words[1] ?? '') + ': not now'); }; break;
      case 'talk': beat = () => this.talk(words); break;
      case 'see': beat = () => this.see(words); break;
      case 'startx': beat = () => this.startX(); break;
      case 'pack': beat = () => this.pack(words, false); break;
      case 'sudo':
        if (words.length > 1 && words[1] === 'pack') { beat = () => this.pack(words.slice(1), true); break; }
        return false;
      case 'rm':
        if (words.some(w => w.includes('wishes')) && !S.packed) { beat = () => this.stopDelete(); break; }
        return false;
      case 'privacy':
        if (has('privacy')) unmark('privacy'); else mark('privacy');
        this.add(Dim, 'privacy: ' + (has('privacy') ? 'on' : 'off'));
        save(); this.read('shell'); return true;
      default: return false;
    }
    void this.run(beat);
    return true;
  }
  private once(key: string) { if (noted.has(key)) return false; noted.add(key); return true; }

  private reactions(cmd: string, words: string[], beats: Beat[]) {
    const read = this.shell.read;
    if (read.has('/var/log/okb.log') && this.once('log')) beats.push(() => this.say('你看到了啊……', '别念出来。'));
    if (read.has(Wishes + '/wish_000001') && this.once('wish1'))
      beats.push(() => this.say('啊，那个是我的。', '第一天写的。那时候我还以为，写了就会有人回。'));
    if ([...read].some(p => p.startsWith(Wishes + '/')) && ++this.wishReads === 5)
      beats.push(() => this.say('你一条一条地看了。', '……谢谢你看它们。好久没人看了。'));
    if (read.has('/dev/kbd') && this.once('kbd')) beats.push(() => this.say('那是你按的。'));
    if (cmd === 'echo' && words.length === 2 && words[1] === '42' && this.once('42')) beats.push(() => this.say('你也喜欢这个数？'));
    if (cmd === 'sudo' && this.once('sudo')) beats.push(() => this.say('sudo 不是魔法啦。'));
    if (this.shell.listed.has(Wishes) && this.once('wishes')) beats.push(() => this.say('……这些是以前没来得及回的。', '我一个人，回不过来。'));
    if (this.shell.denied && this.goal > G.Knock && this.goal < G.Su) { const line = KnockLines[this.knocks++ % KnockLines.length]; beats.push(() => this.say(line)); }
  }

  private advance(cmd: string, beats: Beat[]): boolean {
    const sh = this.shell;
    switch (this.goalName) {
      case 'Ls':
        if (!sh.listed.has(Home) || cmd !== 'ls') return false;
        beats.push(() => this.say('那是我写给你的。用 cat 读。'));
        this.setGoal('Readme'); return true;
      case 'Readme':
        if (!sh.read.has(Home + '/readme')) return false;
        beats.push(() => this.afterReadme()); return true;
      case 'Date':
        if (cmd !== 'date') return false;
        beats.push(() => this.afterDate()); return true;
      case 'Uptime':
        if (cmd !== 'uptime') return false;
        beats.push(() => this.afterUptime()); return true;
      case 'Drawer': {
        const inside = sh.directory === Drawer;
        if (!sh.sawHidden && !inside && ![...sh.read].some(p => p.startsWith(Drawer + '/'))) return false;
        beats.push(() => this.foundDrawer(inside));
        this.setGoal('DrawerItems');
        this.drawerItems(beats); return true;
      }
      case 'DrawerItems': return this.drawerItems(beats);
      case 'Home':
        if (sh.denied) { beats.push(() => this.afterKnock()); return true; }
        if (!sh.listed.has('/home')) return false;
        beats.push(() => this.say('那个 oka……', '要不要去敲敲门？'));
        this.setGoal('Knock'); return true;
      case 'Knock':
        if (!sh.denied) return false;
        beats.push(() => this.afterKnock()); return true;
      case 'Modules':
        if (!sh.listed.has('/modules')) return false;
        beats.push(() => this.say('每一个都能 cat 看说明。', '再敲 df -h，看看还有多少地方。'));
        this.setGoal('Df'); return true;
      case 'Df':
        if (cmd !== 'df') return false;
        beats.push(() => this.say('这台电脑很小。', '装一样东西，就少一块地方。', '先装 InterNet 吧。'));
        this.setGoal('Install'); return true;
      case 'Space':
        if (!sh.listed.has('/var') && !sh.listed.has('/var/cache') && !sh.listed.has(Wishes)) return false;
        if (sh.listed.has(Wishes)) { beats.push(() => this.afterWishList()); return true; }
        beats.push(() => this.say('是 /var/cache。', 'ls /var/cache/wishes 看看吧。'));
        this.setGoal('Wishes'); return true;
      case 'Wishes':
        if (!sh.listed.has(Wishes)) return false;
        beats.push(() => this.afterWishList()); return true;
      default: return false;
    }
  }

  // ---------- Chapter one ----------
  private async afterReadme() {
    await this.say('我写了好多遍。', '每次都觉得，你明天就会醒。');
    await this.pause(.4);
    await this.say('你知道现在几点吗？');
    await this.choose('不知道', '告诉我');
    await this.say('敲 date。');
    this.setGoal('Date');
  }
  private async afterDate() {
    const d = new Date();
    await this.say('外面今天是 ' + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日吗？', '那边冷吗？');
    await this.choose('冷', '不冷');
    S.dayCold = this.chosen === 0;
    await this.say(S.dayCold ? '那你多穿一点。' : '那就好。');
    await this.say('那你再敲一个 uptime。');
    this.setGoal('Uptime');
  }
  private async afterUptime() {
    await this.say('这是我开着的天数。', '也是我等你的天数。', '……差不多一样啦。');
    await this.pause(.5);
    await this.say('我有个抽屉，放着我捡到的东西。', '你能找到吗？');
    this.setGoal('Drawer');
  }
  private async foundDrawer(inside: boolean) {
    await this.mood('happy');
    if (inside) await this.say('就是这里！', '里面的东西都能 cat。');
    else await this.say('找到了！', 'cd .drawer 进去看看，里面的东西都能 cat。');
  }
  private drawerItems(beats: Beat[]) {
    let any = false;
    for (const path of [...this.shell.read].filter(p => p.startsWith(Drawer + '/'))) {
      if (this.drawerRead.has(path)) continue;
      this.drawerRead.add(path);
      any = true;
      switch (path.substring(Drawer.length + 1)) {
        case 'button': beats.push(() => this.say('我一直以为是回车。', '所以你一敲回车，我就醒了。')); break;
        case 'shell': beats.push(() => this.say('你以后要是能听见，告诉我是什么声音。')); break;
        case '0x2A': beats.push(() => this.say('我不知道它是什么意思。', '我就是喜欢。')); break;
        case 'note': beats.push(() => this.afterNote()); break;
      }
    }
    if (this.drawerRead.size >= 4 && this.goal === G.DrawerItems) {
      beats.push(() => this.say('……还有一个地方。', 'ls /home 看看。'));
      this.setGoal('Home');
    }
    return any;
  }
  private async afterNote() {
    await this.say('那个……那个别看。');
    await this.pause(.8);
    await this.say('……', '你回来了。所以那张可以扔了。', '我先不扔。');
  }
  private async afterKnock() {
    await this.say('那是你的房间。', '锁着。钥匙在你身上。', '……大概吧。');
    await this.pause(.6);
    await this.say('你醒了，我想给你装点东西。', 'ls /modules 看看。');
    this.setGoal('Modules');
  }

  private async installModule(words: string[]) {
    if (words.length !== 2) { this.add(Dim, 'usage: install MODULE'); return; }
    const name = words[1].toLowerCase();
    if (this.goal >= G.Who) { this.add(Dim, 'install: ' + words[1] + ': not now'); return; }
    switch (name) {
      case 'internet':
        if (S.internet) { this.add(Dim, 'InterNet: already installed'); return; }
        await this.link(); break;
      case 'desktop':
        if (S.desktop) { this.add(Dim, 'Desktop: already installed'); return; }
        if (!S.internet) { this.add(Dim, 'Desktop: requires InterNet'); return; }
        if (diskFree() < Disk.Desktop) {
          this.add(Dim, ':: resolving dependencies for Desktop');
          this.add(Dim, 'error: not enough space on /dev/okb');
          if (this.goal === G.Desktop) { await this.say('啊。', '我看看是谁占的地方。', 'du -sh /* 试试。'); this.setGoal('Space'); }
          else if (!S.catMet) await this.say('这个要好多地方。以后再说。');
          return;
        }
        await this.install('Desktop', 'gui/frame', 'desk/top');
        S.desktop = true;
        this.add(Dim, '[ok] Desktop  /  gui');
        await this.say('敲 startx。');
        this.setGoal('Startx'); break;
      case 'seeing':
        if (S.seeing) { this.add(Dim, 'Seeing: already installed'); return; }
        if (!S.internet) { this.add(Dim, 'Seeing: requires InterNet'); return; }
        if (!S.desktop) { this.add(Dim, 'Seeing: requires Desktop'); return; }
        if (this.goal < G.SeeingInstall) { await this.say('先去桌面看看吧。startx。'); return; }
        await this.install('Seeing', 'optic/frame', 'coast/side');
        openEyes();
        wSet('Prism', true);
        addContact('cat');
        this.add(Dim, '[ok] Seeing  /  coast');
        await this.say('桌面上多了一只眼睛。', '按 Esc 或敲 startx 回桌面，在 InterNet 里给 cat 打视频电话吧。', '（也可以直接敲 see cat。）');
        this.setGoal('SeeCat'); break;
      case 'harness':
        if (has('harness')) { this.add(Dim, 'Harness: already installed'); return; }
        if (!S.seeing) { this.add(Dim, 'Harness: requires Seeing'); return; }
        if (diskFree() < Disk.Harness) { this.add(Dim, 'error: not enough space on /dev/okb'); return; }
        await this.install('Harness', 'world/rules', 'world/lanes');
        mark('harness');
        give('Prism', 'Sun', 'Rain', 'Time');
        this.add(Dim, '[ok] Harness  /  world');
        await this.say('又刚刚好。', '按 Esc 或敲 startx 回桌面，点开 Harness，天晴不晴、白天黑夜，都在里面。');
        save();
        break;
      default: this.add(Dim, 'install: package not found: ' + words[1]); break;
    }
  }

  private async link() {
    await this.install('InterNet', 'net/adapter', 'link/contacts');
    await this.askYesNo('是否保留可能的联系内容？ [y/n]');
    S.keepContacts = this.yes;
    this.add(Dim, '  installing link/contacts ... ' + (this.yes ? 'retained' : 'clean'));
    await sleep(.28 * this.k);
    S.internet = true;
    this.add(Dim, '[ok] InterNet  /  link up');
    await this.say(this.yes ? '好。以后谁跟我们说过什么，都留着。' : '好。每次都从头认识，也挺好。');
    await this.say('刚刚好装下。', '像是有人给它留好了位置。');
    await this.pause(2);
    play(Sfx.cat());
    this.add(Dim, '[link] 1 new message: cat');
    await this.say('……！', '有人找我们。好久没有人……', '敲 talk cat。');
    this.setGoal('Talk');
  }

  // Waits until the player opens an app (and optionally selects a contact in InterNet).
  private async waitApp(app: string, contact?: string) {
    const d = hub.desktop;
    if (!d) return;
    if (contact && hub.messenger) Chat.add(contact, false, '在吗');
    let hintAt = now() + 25 * this.k;
    while (!d.isOpen(app) || (app === 'internet' && contact && hub.messenger && hub.messenger.current !== contact)) {
      if (now() > hintAt) { hintAt = Infinity; await this.say(app === 'internet' ? '在 InterNet 里点一下 cat 吧。' : '点开桌面上的图标。'); }
      await sleep(.05);
    }
    await sleep(.35 * this.k);
  }

  private async talk(words: string[]) {
    if (this.chatLive && words.length === 2 && words[1] !== 'all' && words[1] !== 'okb') {
      const id = words[1].toLowerCase();
      if (id === 'cat' || S.contacts.includes(id)) { hub.messenger!.select(id); hub.desktop!.open('internet'); this.add(Dim, 'talk: ' + id + ' ▸ InterNet'); return; }
    }
    if (!S.internet) { this.add(Dim, 'talk: network is unreachable'); return; }
    if (words.length !== 2) { this.add(Dim, 'usage: talk NAME'); return; }
    const name = words[1].toLowerCase();
    if (name === 'okb') { await this.say('我就在这儿呀。'); return; }
    if (name === 'all') { this.add(Dim, 'talk: all: not now'); return; }
    if (name !== 'cat' && !S.contacts.includes(name)) { this.add(Dim, 'talk: ' + words[1] + ': no such contact'); return; }
    if (name === 'cat' && !S.catMet) { await this.meetCat(); return; }
    await this.catSay(CatIdle[Math.floor(Math.random() * CatIdle.length)]);
  }

  private async meetCat() {
    await this.catSay('有人吗', '天上那个灯又亮了', '我就知道');
    await this.choose('你是谁', '什么灯');
    if (this.chosen === 0) await this.catSay('猫', '住海堤那根石柱底下');
    else await this.catSay('石柱里有个嗡嗡响的盒子', '灯一亮 爪子按上去就能打字');
    await this.catSay('以前那盒子也亮过一次', '很久以前', '后来就一直黑着');
    await this.say('……那次是 a。');
    await this.catSay('你们是天上的吗', '镇上的人说天上有人在听');
    await this.choose('是的', '不知道');
    await this.catSay('随便吧', '也许你可以给我们一些帮助', '我们的工作还没有结束呢',
      '岛上有两个小孩 每天想去镇上上学', '晚上下雨 海堤就关了', '过不去');
    await this.say('我们需要一些变化。', '现在这样，根本帮不到她的。');
    await this.pause(.4);
    await this.say(this.name + '。', '我想看看它长什么样。', '你也想吧？');
    await this.choose('想');
    await this.say('要看见，得先有画面。', 'install Desktop。');
    S.catMet = true;
    this.setGoal('Desktop');
  }

  // ---------- Chapter two ----------
  private async afterWishList() {
    await this.say('可以随便 cat 几条。', '……然后，我们得想办法腾出地方。');
    this.setGoal('Pack');
  }
  private async stopDelete() {
    if (this.goal < G.Space) { this.add(Dim, 'rm: Permission denied'); return; }
    await this.say('等一下。', '……能不能不删？', '我知道回不过来。可是扔掉，就好像没人听见过一样。',
      '我们压一压好不好？', '像把信叠起来，放进盒子里。', 'pack /var/cache/wishes。');
    if (this.goal < G.Pack) this.setGoal('Pack');
  }
  private async pack(words: string[], sudo: boolean) {
    const target = words.length > 1 ? words[1] : '';
    if (target === 'okb') { this.add(Dim, 'pack: okb: not now'); return; }
    if (words.length < 2) { this.add(Dim, 'usage: pack PATH'); return; }
    if (!target.includes('wishes') || S.packed) { this.add(Dim, 'pack: ' + target + ': nothing to pack'); return; }
    if (!sudo) { this.add(Dim, 'pack: Permission denied'); if (this.goal >= G.Space) await this.say('要用 sudo。'); return; }
    await this.say('密码我记得长什么样，可是说不出来。', '……我塞到你手里了。', '按住 Ctrl，再按 V。');
    this.handed = 'wait4a';
    void navigator.clipboard?.writeText('wait4a').catch(() => {});
    let fails = 0;
    for (;;) {
      await this.askPassword('[sudo] password for okb:');
      if (this.secret === 'wait4a') break;
      this.add(Dim, 'Sorry, try again.');
      if (++fails === 2) await this.say('那我拼给你听。', 'w，a，i，t，4，a。', '……wait for a。原来是这个意思。');
      this.setBusy();
    }
    this.handed = '';
    this.add(Dim, ':: packing /var/cache/wishes');
    await this.progress(WishCount + ' files');
    S.packed = true;
    this.add(Dim, 'wishes.tar.gz  ' + Disk.Packed + 'M');
    await this.say('好了。', '它们都还在，只是叠得很小。', '等以后……以后有办法了，再一封一封拆开。');
    if (this.goal < G.DesktopAgain) { await this.say('再 install Desktop 一次。'); this.setGoal('DesktopAgain'); }
  }
  private async startX() {
    const d = hub.desktop;
    if (d?.active) {
      if (d.terminalOpen) { d.close('terminal'); return; }
      this.add(Dim, 'startx: already running'); return;
    }
    if (!S.desktop) { this.add(Dim, 'startx: Desktop not installed'); return; }
    if (this.goal === G.Startx) this.setGoal('DesktopFirst');
    this.add(Dim, 'starting gui ...');
    await sleep(.3 * this.k);
    this.leave();
  }
  private async afterDesktop() {
    await this.pause(.7);
    await this.say('这就是……画面。', '右上角那个圆圆的，是我吗？');
    await this.choose('是你', '你好圆');
    hub.desktop?.happy();
    if (this.chosen === 0) await this.say('嗯……我也是第一次看见自己。');
    else await this.say('……我也是第一次知道。');
    await this.say('你的脸呢？', '右下角只有一个光标？', '……那我以后就看这个。');
    await this.pause(.4);
    await this.say('桌面上还有一些旧的临时文件，你可以拖进右下角的垃圾桶清掉。', '左边列表里 cat 在敲门，点点它看看。');
    await this.waitApp('internet', 'cat');
    await this.catSay('你们那边终于有画面了', '给你们看个东西');
    await this.photo('cat', 'gate_night', '雨夜。海堤的铁门关着，门口站着一高一矮两个小孩。');
    await this.catSay('就是他们', '每天早上走到这里 门关着 就回去');
    await this.say('要是能过去就好了。', this.name + '，装上 Seeing 就能给 cat 打视频，借它的眼睛看世界。');
    await this.catSay('借可以', '记得还');
    await this.say('点开左上角的 Terminal，敲 install Seeing。');
    this.setGoal('SeeingInstall');
  }

  // ---------- Chapter three ----------
  private async resume(relaunch: boolean) {
    let beat: Beat | null = null;
    switch (this.goalName) {
      case 'DesktopFirst': if (hub.desktop?.active) beat = () => this.afterDesktop(); break;
      case 'SeeCat':
        if (S.thanked) beat = () => this.afterIsland();
        else if (S.heardWish && !has('harness') && !has('harness.hint')) beat = () => this.harnessHint();
        else if (relaunch && S.heardWish) beat = () => this.say('天晴的白天才能过……', 'Harness 里有太阳，也有沙漏。');
        break;
    }
    if (beat) { await beat(); return; }
    if (relaunch && this.goal < G.Empty) {
      await this.say('你回来了。');
      await this.currentHint();
    }
  }
  private pending() {
    if (this.goal === G.SeeCat) return S.thanked || (S.heardWish && !has('harness') && !has('harness.hint'));
    return false;
  }
  private async harnessHint() {
    mark('harness.hint');
    await this.say('天晴的白天才能过……', '现在是雨夜。', '要是能让天晴就好了。');
    await this.say('/modules 里还有一个 Harness。', 'install Harness。');
  }
  private async afterIsland() {
    play(Sfx.cat());
    await this.catSay('谢了', '他们说天上有人在帮忙', '我说是我');
    await this.say('哈哈哈。');
    await this.catSay('……其实还有好多人想找你们', '石柱的灯一直亮着 大家都看见了');
    mark('board');
    for (let i = 1; i <= 3; i++) mark('wish' + i + '.open');
    give('Cold');
    this.add(Dim, '[link] 3 new wishes  →  /var/wishes');
    hub.desktop?.happy();
    await this.say('我们可以……一个一个来。');
    await this.say(this.name + '，今天开心吗？');
    await this.choose('开心', '还行');
    await this.say('我很开心。', '41207 天里最开心。');
    await this.say('桌面上多了一块愿望板。', 'ls /var/wishes 读一张，再去 InterNet 里给许愿的人打视频。');
    this.setGoal('Board');
  }

  private async see(words: string[]) {
    if (!S.seeing) { this.add(Dim, 'see: Seeing not installed'); return; }
    if (words.length !== 2) { this.add(Dim, 'usage: see NAME'); return; }
    const name = words[1].toLowerCase();
    if (!hub.desktop?.active) { this.add(Dim, 'see: no display'); return; }
    if (name === 'cat') {
      unmark('lastwalk');
      S.body = 'cat';
      await this.watch('cat');
      return;
    }
    this.add(Dim, 'see: ' + words[1] + ': no such contact');
  }
  private async watch(name: string) {
    const contact = Bodies[name] ?? 'cat';
    this.add(Dim, 'calling ' + contact + ' (' + name + ') ...');
    save();
    const d = hub.desktop!, w = hub.world!;
    d.close('terminal');
    if (this.chatLive) Chat.add(contact, false, '正在接通视频通话…', null, true);
    w.showCall(contact, hub.messenger?.face(contact) ?? null);
    d.open('seeing');
    await sleep(.2);
    while (w.busy) await sleep(.03);
    this.add(Dim, '[ok] seeing ' + name);
    d.focus('seeing');
  }
}
