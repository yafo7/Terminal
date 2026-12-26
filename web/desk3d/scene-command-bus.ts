import { findFileInDir, getEntries, resolveDir } from '../src/tok/vfs.ts';
import { noteText } from './lab-note.ts';
import type { Reception } from './radio-signal.ts';
import { WORLD_DIRS } from '../src/tok/world-vfs.ts';

export type SceneKey = 'Room' | 'Lab' | 'Studio';

export type SceneActionKind =
  | 'run'
  | 'read'
  | 'quit'
  | 'move'
  | 'change-directory'
  | 'phone'
  | 'radio'
  | 'mic'
  | 'delete';

export interface SceneAction {
  kind: SceneActionKind;
  target?: string;
  args?: string[];
  description?: string;
  scene: SceneKey;
  cwd: string;
}

export interface SceneActionResult {
  reply?: string;
  description?: string;
  handled?: boolean;
}

export interface SceneCommandBusOptions {
  ids: {
    room: number;
    cabinet: number;
    lab: number;
    workbench: number;
    bookshelf: number;
    studio: number;
  };
  getScene: () => SceneKey;
  select: (id: number, transition?: 'broadcast') => void;
  action?: (action: SceneAction) => void | SceneActionResult;
  onLocked?: () => void;
  recordPlaying?: () => boolean;
  viewing?: () => boolean;
  showSceneState: (command: string, reply: string, description: string) => void;
  setPrompt: (prompt?: string) => void;
  initialNote?: string;
  writeNote?: (value: string) => void;
  onDelete?: (address: string) => void;
  /** Optional author-filled answers for the puzzle lock. */
  expectedRadioFrequency?: string;
  expectedMicContent?: string;
  expectedPhysicalAddress?: string;
}

type Pending =
  | { kind: 'phone-number' }
  | { kind: 'radio-frequency' }
  | { kind: 'mic-content' }
  | { kind: 'controller-choice'; playing: boolean }
  | { kind: 'easel-choice' }
  | { kind: 'easel-return' }
  | { kind: 'board-choice' }
  | { kind: 'delete-address' };

const SCENE_ROOT: Record<SceneKey, string> = {
  Room: 'Room:/',
  Lab: 'Lab:/',
  Studio: 'Studio:/',
};
const WORLD_ROOT = 'c:\\User\\Home\\World';
const WORLD_PREFIX = 'World:/';

function worldPhysical(path: string): string {
  const suffix = path.slice(WORLD_PREFIX.length).replace(/\//g, '\\').replace(/^\\+/, '');
  return suffix ? `${WORLD_ROOT}\\${suffix}` : WORLD_ROOT;
}

function worldDisplay(path: string): string {
  const suffix = path.slice(WORLD_ROOT.length).replace(/\\/g, '/').replace(/^\/+/, '');
  return suffix ? `${WORLD_PREFIX}${suffix}` : WORLD_PREFIX;
}

function isWorldPath(path: string): boolean {
  return path === WORLD_PREFIX || path.startsWith(WORLD_PREFIX);
}

const READ_DESCRIPTIONS: Record<string, string> = {
  card: '11098',
  'card.txt': '11098',
  photo1: '这是和你最爱之人的合影',
  'photo1.txt': '这是和你最爱之人的合影',
  photo2: 'so cute！Just save the world for her',
  'photo2.txt': 'so cute！Just save the world for her',
  photo3: '旅游时的照片',
  'photo3.txt': '旅游时的照片',
  photo4: '自拍ing',
  'photo4.txt': '自拍ing',
};
const DIARY_DESCRIPTIONS: Record<string, string> = {
  '2026-12-25.txt': '2026/12/25，明明一直播放音乐的频道，突然出现了一个陌生的声音，他说着，画下你的梦境，这太奇怪了，也许是指引，我选择画下来',
  '2026-12-24.txt': '（空白日记页）',
  '2026-12-23.txt': '（空白日记页）',
};

function clean(value: string): string {
  return value.trim().replace(/^['"]|['"]$/g, '');
}

function basename(value: string): string {
  const parts = value.replace(/\\/g, '/').split('/');
  return parts.at(-1) ?? value;
}

function commandName(value: string): string {
  return value.toLowerCase().replace(/\.(txt|obj|png|mp3|mp4|device)$/i, '');
}

function normalizeSignal(value: string): string {
  return value.replace(/\s+/g, '').replace(/[，、]/g, ',').toLowerCase();
}

function normalizeMessage(value: string): string {
  return basename(value)
    .replace(/\.(txt|md)$/i, '')
    .replace(/[_-]+/g, '')
    .replace(/\s+/g, '')
    .toLowerCase();
}

function isDreamMessage(value: string): boolean {
  const normalized = normalizeMessage(value);
  return normalized.includes('画下你的梦境') || normalized.includes('drawyourdream');
}

/**
 * Runtime command routing for the three authored rooms.
 *
 * The bus owns only command state and path labels. Mesh animation and scene
 * layout remain in the stage-side action handler supplied by main.ts.
 */
export class SceneCommandBus {
  private readonly options: SceneCommandBusOptions;
  private readonly paths: Record<SceneKey, string> = {
    Room: SCENE_ROOT.Room,
    Lab: SCENE_ROOT.Lab,
    Studio: SCENE_ROOT.Studio,
  };
  private pending?: Pending;
  private resetAt=Infinity;

  /** Only transient device feedback expires. Never clear a subsequent
   * command, a held inspection, an input draft or an active media device. */
  update(now:number){
    if(now<this.resetAt||this.pending||this.options.viewing?.())return;
    this.resetAt=Infinity;
    this.options.showSceneState('','','');
  }
  private lastResult={reply:'',description:'',accepted:false};
  private unlockedCb32 = false;
  private noteValue = '';
  private tunedFrequency = '';
  private radioTuned = false;
  private boardItem = '';
  private transferred = new Map<string, string>();
  private mediaSlots = new Map<string, string>();

  constructor(options: SceneCommandBusOptions) {
    this.options = options;
    this.noteValue=options.initialNote??'';
    this.syncPrompt();
  }

  get radioChannel(){return this.tunedFrequency}
  get reception(): Reception {
    if (this.pending?.kind === 'radio-frequency') return 'search';
    if (!this.tunedFrequency) return 'idle';
    return this.radioTuned ? 'tuned' : 'noise';
  }

  get microphoneActive(){return this.pending?.kind==='mic-content'}
  get controllerActive(){return this.pending?.kind==='controller-choice'}

  get cwd(): string {
    return this.paths[this.options.getScene()];
  }

  setNote(value: string) {
    this.noteValue = Array.from(value).slice(0, 15).join('');
    this.options.writeNote?.(this.noteValue);
  }

  unlockCb32() {
    this.unlockedCb32 = true;
  }

  refreshPrompt() {
    this.syncPrompt();
  }

  /** Reset transient input state after a user changes the catalogue camera. */
  visit(id: number) {
    this.resetAt=Infinity;
    this.pending = undefined;
    if (id === this.options.ids.room) this.paths.Room = SCENE_ROOT.Room;
    else if (id === this.options.ids.cabinet) this.paths.Room = 'Room:/file-cabinet';
    else if (id === this.options.ids.lab) this.paths.Lab = SCENE_ROOT.Lab;
    else if (id === this.options.ids.workbench) this.paths.Lab = 'Lab:/Workbench';
    else if (id === this.options.ids.bookshelf) this.paths.Lab = 'Lab:/Bookshelf';
    else if (id === this.options.ids.studio) this.paths.Studio = SCENE_ROOT.Studio;
    this.syncPrompt();
  }

  suggestions(): string[] {
    return ['ls', 'pwd', 'cd', 'cat', 'quit', 'run', 'mv', 'echo', 'del'];
  }

  /** Tutorial commands use the regular parser, path and scene actions. */
  practice(line:string){
    this.handle(line);
    return this.lastResult;
  }

  handle(rawLine: string): boolean {
    const line = rawLine.trim();
    if (!line) return false;

    this.update(performance.now());
    this.resetAt=Infinity;
    const exit = /^(?:q|quit)$/i.test(line);
    if (this.pending && exit) {
      const pending = this.pending.kind;
      if (pending === 'easel-return') return this.quit(line);
      const device = pending === 'phone-number' ? 'phone' : pending === 'radio-frequency' ? 'radio' : pending === 'mic-content' ? 'mic' : '';
      if (device) {
        this.pending = undefined;
        return this.emit(line, '[ok] ' + device, '', this.action('quit', device));
      }
    }
    if (this.pending) return this.handlePending(line);
    if (exit) return this.quit(line);
    if (this.options.viewing?.()) {
      return this.emit(line, '[busy]', '输入 q、quit 或按 Esc 放回。');
    }

    const tokens = line.split(/\s+/).filter(Boolean);
    const raw = tokens[0] ?? '';
    const cmd = raw.toLowerCase();
    const args = tokens.slice(1);

    if (cmd === 'cd') return this.cd(line, args[0] ?? '');
    if (cmd === 'ls') return this.ls(line);
    if (cmd === 'pwd') return this.pwd(line);
    if (cmd === 'cat') return this.cat(line, args[0] ?? '');
    if (cmd === 'quit') return this.quit(line);
    if (cmd === 'run') return this.run(line, args);
    if (cmd === 'mv') return this.mv(line, args);
    if (cmd === 'echo') return this.echo(line);
    if (cmd === 'del') return this.del(line, args);

    return this.emit(line, `bash: ${raw}: command not found`, `未知命令：${raw}`);
  }

  private scene(): SceneKey {
    return this.options.getScene();
  }

  private syncPrompt() {
    this.options.setPrompt(`${this.cwd}$`);
  }

  private emit(command: string, reply: string, description: string, action?: SceneAction): boolean {
    let nextReply = reply;
    let accepted = true;
    let nextDescription = action?.description ?? description;
    if (action) {
      const result = this.options.action?.(action);
      accepted = result?.handled !== false;
      if (result?.reply) nextReply = result.reply;
      if (result?.description && !action.description) nextDescription = result.description;
    }
    this.lastResult={reply:nextReply,description:nextDescription,accepted};
    this.options.showSceneState(command, nextReply, nextDescription);
    this.syncPrompt();
    return true;
  }

  private action(kind: SceneActionKind, target?: string, args: string[] = [], description?: string): SceneAction {
    return { kind, target, args, description, scene: this.scene(), cwd: this.cwd };
  }

  private setPath(path: string, select?: number) {
    this.paths[this.scene()] = path;
    this.syncPrompt();
    if (select !== undefined) this.options.select(select);
  }

  private cd(line: string, target: string): boolean {
    const value = clean(target);
    const low = value.toLowerCase().replace(/\\/g, '/');
    const scene = this.scene();

    if (!value || low === '.' || low === './') {
      return this.emit(line, '[ok] 当前目录', `当前层级：${this.cwd}`);
    }

    if (low === '/' || low === 'room:/') {
      this.paths.Room = SCENE_ROOT.Room;
      this.paths.Lab = SCENE_ROOT.Lab;
      this.paths.Studio = SCENE_ROOT.Studio;
      if (scene === 'Room') this.options.select(this.options.ids.room);
      else if (scene === 'Lab') this.options.select(this.options.ids.lab);
      else this.options.select(this.options.ids.studio);
      return this.emit(line, '[ok] 已返回根目录', SCENE_ROOT[scene], this.action('change-directory', '/'));
    }

    if (low === '..') {
      if (isWorldPath(this.cwd)) {
        const physical = worldPhysical(this.cwd);
        const parent = physical.slice(0, physical.lastIndexOf('\\')) || WORLD_ROOT;
        if (physical === WORLD_ROOT) {
          this.setPath(SCENE_ROOT[scene]);
          return this.emit(line, '[ok] 已返回场景根目录', SCENE_ROOT[scene]);
        }
        this.setPath(worldDisplay(parent));
        return this.emit(line, '[ok] 已返回上一级', `当前层级：${this.cwd}`);
      }
      if (scene === 'Room' && this.cwd.toLowerCase().includes('file-cabinet')) {
        this.setPath(SCENE_ROOT.Room, this.options.ids.room);
        return this.emit(line, '[ok] 已返回电脑桌', 'Room:/', this.action('change-directory', '/'));
      }
      if (scene === 'Lab' && this.cwd !== SCENE_ROOT.Lab) {
        this.setPath(SCENE_ROOT.Lab, this.options.ids.lab);
        return this.emit(line, '[ok] 已返回电台桌', 'Lab:/', this.action('change-directory', '/'));
      }
      if (scene === 'Studio' && this.cwd !== SCENE_ROOT.Studio) {
        this.setPath(SCENE_ROOT.Studio, this.options.ids.studio);
        return this.emit(line, '[ok] 已返回画室桌面', 'Studio:/', this.action('change-directory', '/'));
      }
      return this.emit(line, '[ok] 已在根目录', `当前层级：${this.cwd}`);
    }

    if (low === 'world' || low === 'world:/') {
      this.setPath(WORLD_PREFIX);
      return this.emit(line, '[ok] 已打开 World 资料库', '作者文本资料库已打开。');
    }
    if (isWorldPath(this.cwd)) {
      const next = resolveDir(worldPhysical(this.cwd), value);
      if (next && WORLD_DIRS.has(next)) {
        this.setPath(worldDisplay(next));
        return this.emit(line, '[ok] 已进入资料目录', `当前层级：${this.cwd}`);
      }
      return this.emit(line, `cd: ${value}: No such file or directory`, `路径不存在：${value}`);
    }

    if (scene === 'Room') {
      if (low === 'file-cabinet' || low === 'filecabinet') {
        this.setPath('Room:/file-cabinet', this.options.ids.cabinet);
        return this.emit(line, '[ok] 已打开档案柜', '档案柜目录已打开。', this.action('change-directory', 'file-cabinet'));
      }
      if (low.startsWith('cb') && /^cb[1-4]-[1-5]$/.test(low)) {
        if (low === 'cb3-2' && !this.unlockedCb32) {
          this.options.onLocked?.();
          return this.emit(line, 'permission denied', '该柜格处于锁定状态。');
        }
        this.setPath(`Room:/file-cabinet/${low}`, this.options.ids.cabinet);
        return this.emit(line, '[ok] 已打开柜格', `当前层级：${this.cwd}`, this.action('change-directory', low));
      }
    }

    if (scene === 'Lab') {
      if (low === 'workbench' || low === '/workbench') {
        this.setPath('Lab:/Workbench', this.options.ids.workbench);
        return this.emit(line, '[ok] 已进入工作台', 'Lab:/Workbench', this.action('change-directory', 'Workbench'));
      }
      if (low === 'bookshelf' || low === '/bookshelf') {
        this.setPath('Lab:/Bookshelf', this.options.ids.bookshelf);
        return this.emit(line, '[ok] 已进入图书墙', 'Lab:/Bookshelf', this.action('change-directory', 'Bookshelf'));
      }
      if (low === 'drafting-board' || low === 'board') {
        this.setPath('Lab:/Workbench/drafting-board', this.options.ids.workbench);
        return this.emit(line, '[ok] 已打开拓图板', '拓图板目录已打开。', this.action('change-directory', 'drafting-board'));
      }
      if (low === 'player') {
        this.setPath('Lab:/Workbench/player', this.options.ids.workbench);
        return this.emit(line, '[ok] 已打开唱片机目录', 'player 只接受一个音频文件。', this.action('change-directory', 'player'));
      }
      if (low === 'dvd' || low === 'cd-player' || low === 'cdplayer') {
        this.setPath('Lab:/Workbench/DVD', this.options.ids.workbench);
        return this.emit(line, '[ok] 已打开 DVD 目录', 'DVD 只接受一个 .mp4 文件。', this.action('change-directory', 'dvd'));
      }
      if (low === 'cd-rack' || low === 'cdrack') {
        this.setPath('Lab:/Workbench/cd-rack', this.options.ids.workbench);
        return this.emit(line, '[ok] 已打开 CD 架', 'CD 架目录已打开。', this.action('change-directory', 'cd-rack'));
      }
      if (/^x\d{2}-y\d{2}$/.test(low)) {
        this.setPath(`Lab:/Bookshelf/${low}`, this.options.ids.bookshelf);
        return this.emit(line, '[ok] 已打开书格', `当前层级：${this.cwd}`, this.action('change-directory', low));
      }
    }

    if (scene === 'Studio') {
      if (low === 'diary') {
        this.setPath('Studio:/diary', this.options.ids.studio);
        return this.emit(line, '[ok] 已打开日记目录', '日记目录已打开。', this.action('change-directory', 'diary'));
      }
      if (low === 'sketchbook') {
        this.setPath('Studio:/sketchbook', this.options.ids.studio);
        return this.emit(line, '[ok] 已打开画册', '画册目录已打开。', this.action('change-directory', 'sketchbook'));
      }
      if (low === 'easel') {
        this.setPath('Studio:/easel', this.options.ids.studio);
        return this.emit(line, '[ok] 已打开画架', '画架目录已打开。', this.action('change-directory', 'easel'));
      }
    }

    return this.emit(line, `cd: ${value}: No such file or directory`, `路径不存在：${value}`);
  }

  private pwd(line: string): boolean {
    return this.emit(line, this.cwd, `当前层级：${this.cwd}`);
  }

  private ls(line: string): boolean {
    const path = this.cwd.toLowerCase();
    if (path.includes('/cb3-2') && !this.unlockedCb32) {
      return this.emit(line, 'permission denied', '该柜格处于锁定状态。');
    }
    const entries: Record<string, string[]> = {
      'room:/': ['World/', 'card.txt', 'clock.device', 'computer.device', 'file-cabinet/', 'light.device', 'phone.device', 'photo1.txt', 'photo2.txt'],
      'room:/file-cabinet': Array.from({ length: 4 }, (_, i) =>
        Array.from({ length: 5 }, (_, j) => `cb${i + 1}-${j + 1}/`),
      ).flat(),
      'room:/file-cabinet/cb3-2': ['sketchbook/'],
      'room:/file-cabinet/cb3-1': ['diary.txt'],
      'room:/file-cabinet/cb4-2': ['20c_broadcast.txt'],
      'lab:/': ['World/', 'board/', 'bookshelf/', 'cd-player.device', 'computer.device', 'mic.device', 'note.txt', 'phone.device', 'radio.device'],
      'lab:/workbench': ['drafting-board/', 'player/', 'controller.device', 'DVD/'],
      'lab:/workbench/drafting-board': ['board', 'drafting1'],
      'lab:/workbench/player': ['player'],
      'lab:/bookshelf': ['x01-y01/', 'x02-y02/', 'x07-y03/'],
      'lab:/bookshelf/x02-y02': ['box/', 'folder1/'],
      'lab:/bookshelf/x07-y03': ['1.txt', '2.txt', '3.txt', '4.txt'],
      'studio:/': ['World/', 'computer.device', 'diary/', 'easel.device', 'radio.device', 'sketchbook/'],
      'studio:/diary': ['2026-12-23.txt', '2026-12-24.txt', '2026-12-25.txt'],
      'studio:/sketchbook': ['coast_v03.png'],
      'studio:/easel': ['painting.png'],
    };
    if (isWorldPath(this.cwd)) {
      const names = Object.keys(getEntries(worldPhysical(this.cwd))).map(name =>
        getEntries(worldPhysical(this.cwd))[name].kind === 'dir' ? `${name}/` : name,
      );
      return this.emit(line, names.join('    ') || '(empty)', `目录 ${this.cwd} · ${names.length} 项`);
    }
    const names = entries[path] ?? [];
    const dynamic = [...names];
    for (const [item, location] of this.transferred) {
      if (location.toLowerCase() === path) dynamic.push(item);
    }
    // Columns follow the four physical cabinets, top to bottom. Indent
    // subsequent rows under the first entry following the "ls  " prefix.
    const listing=path==='room:/file-cabinet'
      ? Array.from({length:5},(_,row)=>dynamic.filter((_,i)=>i%5===row).join('    ')).join('\n    ')
      : dynamic.join('    ');
    return this.emit(line, listing || '(empty)', `目录 ${this.cwd} · ${dynamic.length} 项`);
  }

  private cat(line: string, target: string): boolean {
    if (!target) return this.emit(line, 'cat: missing file operand', 'cat 需要一个文件名。');
    const raw = clean(target);
    if (isWorldPath(this.cwd)) {
      const hit = findFileInDir(worldPhysical(this.cwd), raw);
      if (!hit) return this.emit(line, `cat: ${raw}: No such file or directory`, `资料不存在：${raw}`);
      if (hit.entry.kind === 'dir') return this.emit(line, `cat: ${raw}: Is a directory`, `这是资料目录：${raw}`);
      const content = hit.entry.content ?? '';
      return this.emit(line, '[ok] 已读取作者文本', content || '文件为空。');
    }
    const key = basename(raw).toLowerCase();
    const normalized = commandName(key);
    const targetBook =
      /^x07-y03-4(?:\.txt)?$/i.test(key) ||
      this.cwd.toLowerCase().endsWith('/x07-y03') && /^4(?:\.txt)?$/i.test(key);
    if (normalized === 'note') {
      if (this.scene() !== 'Lab') return this.emit(line, 'cat: note: No such file or directory', '当前场景没有便签。');
      return this.emit(line, '[ok] 已读取文件', this.noteValue || '用 echo <内容> > note 记录便签内容，长度不超过 15 字。');
    }
    const known = READ_DESCRIPTIONS[key] ??
      READ_DESCRIPTIONS[normalized] ??
      (this.scene() === 'Studio' && this.cwd.toLowerCase().includes('/diary') ? DIARY_DESCRIPTIONS[key] : undefined);
    const description =
      targetBook
        ? '此处记录着终局所需的世界物理地址：待作者填入具体字符串'
        : known ?? '文件已打开。其正文来自当前场景资料。';
    const readTarget = targetBook ? 'x07-y03-4' : raw;

    const result = this.emit(
      line,
      '[ok] 已读取文件',
      description,
      this.action('read', readTarget, [], description),
    );

    if (normalized === 'easel' && this.scene() === 'Studio') {
      this.pending = { kind: 'easel-return' };
      this.syncPrompt();
      this.options.showSceneState(line, '[ok] 已读取画架', `${description}\nmay u want back to room？y/n`);
    }
    return result;
  }

  private quit(line: string): boolean {
    this.pending = undefined;
    return this.emit(line, '[ok] 已退出阅读', '道具已回到原位。', this.action('quit'));
  }

  private run(line: string, args: string[]): boolean {
    const target = clean(args[0] ?? '').toLowerCase();
    if (!target) return this.emit(line, 'run: missing operand', 'run 需要一个对象名。');
    const normalized = commandName(target);

    // Only a one-step command can arm the timer. A reply to a prompt may
    // also trigger a 'run' action, but never goes through this helper.
    const singleRun = (reply: string, description: string, params: string[] = []) => {
      const handled = this.emit(line, reply, description, this.action('run', normalized, params));
      if (this.lastResult.accepted && !this.pending && normalized !== 'dvd') {
        this.resetAt = performance.now() + 3000;
      }
      return handled;
    };

    if (normalized === 'phone') {
      this.pending = { kind: 'phone-number' };
      return this.emit(line, '[ok] 听筒已拿起 /', '请输入电话号码后回车。', this.action('phone', 'phone'));
    }
    if (normalized === 'radio') {
      if (this.scene() !== 'Lab' && this.scene() !== 'Studio') {
        return this.emit(line, '[error] 当前场景没有收音机', '请在 Lab 或 Studio 使用 radio。');
      }
      this.pending = { kind: 'radio-frequency' };
      return this.emit(line, '[ok] 收音机已开启', '请输入 AM,FM 频道。', this.action('radio', 'radio'));
    }
    if (normalized === 'mic') {
      if (this.scene() !== 'Lab') {
        return this.emit(line, '[error] 麦克风只在 Lab 可用', '请先拨号回到 Lab。');
      }
      this.pending = { kind: 'mic-content' };
      return this.emit(line, '[ok] 麦克风已开启', '请选择要播报的文本文件。', this.action('mic', 'mic'));
    }
    if (normalized === 'player') {
      return this.emit(line,'[ok] 播放开始','唱片开始转动。',this.action('run','player'));
    }
    if (normalized === 'controller') {
      const playing = this.options.recordPlaying?.() ?? false;
      this.pending = { kind: 'controller-choice', playing };
      return this.emit(line, playing ? 'do u want to stop it？' : 'do u want to play it？',
        playing ? '输入 y/yes 停止播放，输入 n/no 取消。' : '输入 y/yes 开始播放，输入 n/no 取消。');
    }
    if (normalized === 'easel') {
      this.pending = { kind: 'easel-choice' };
      return this.emit(line, '[ok] 画架已准备', '你想要画下的内容是？请输入日记文件名。', this.action('run', 'easel'));
    }
    if (normalized === 'board') {
      if (!this.boardItem) {
        this.pending = { kind: 'board-choice' };
        return this.emit(line, '[ok] 拓图板已点亮', '请输入要放上去查看的图纸名，例如 drafting1。', this.action('run', 'board'));
      }
      return singleRun('[ok] 拓图板已点亮', `${this.boardItem} 已放置，二维码区域可供查看。`, [this.boardItem]);
    }
    if (normalized === 'key') {
      this.unlockedCb32 = true;
      return singleRun('[ok] 钥匙已使用', 'cb3-2 已解锁。');
    }

    const descriptions: Record<string, string> = {
      light: '灯光状态已切换。',
      clock: '计时器发出一阵电子音。',
      computer: '电脑屏幕已刷新。',
      keyboard: '不是在你手中了吗？',
      cup: '现在时间比你更渴了。',
      dvd: 'DVD 播放器已响应当前媒体。',
      easel: '画架已响应当前指令。',
      radio: '收音机已响应当前指令。',
    };
    return singleRun('[ok] 命令已执行', descriptions[normalized] ?? '场景对象已响应当前指令。', args.slice(1));
  }

  private mv(line: string, args: string[]): boolean {
    if (args.length < 2) return this.emit(line, 'mv: missing destination file operand', 'mv 需要源文件和目标目录。');
    const source = clean(args[0]);
    const target = clean(args[1]);
    const destination = target.toLowerCase().replace(/\\/g, '/').replace(/^\/+/, '');
    const slot = destination.split('/').at(-1) ?? destination;
    if (slot === 'player' && !/\.mp3$/i.test(source)) {
      return this.emit(line, '[error] 格式不支持', 'player 只接受 .mp3 音频文件。');
    }
    if (slot === 'dvd' && !/\.mp4$/i.test(source)) {
      return this.emit(line, '[error] 格式不支持', 'DVD 只接受 .mp4 视频文件。');
    }
    if ((slot === 'player' || slot === 'dvd') && this.mediaSlots.has(slot)) {
      return this.emit(line, '[error] 设备已占用', `${slot} 已经放入 ${this.mediaSlots.get(slot)}。`);
    }
    const result = this.emit(line, '[ok] 已移动对象', `${source} → ${target}`, this.action('move', source, [target]));
    if (slot === 'player' || slot === 'dvd') this.mediaSlots.set(slot, source);
    if (destination.includes('x02-y02') && commandName(source) === 'key') {
      this.transferred.set(basename(source), 'Room:/file-cabinet/cb2-2');
      this.unlockedCb32 = false;
    }
    if ((destination === 'cb2-2' || destination.endsWith('/cb2-2')) && commandName(source) !== 'key') {
      this.transferred.set(basename(source), 'Lab:/Bookshelf/x02-y02');
    }
    if (destination === 'board' || destination.endsWith('/board')) this.boardItem = source;
    if (destination === 'sketchbook' || destination.endsWith('/sketchbook')) {
      this.transferred.set(basename(source), 'Room:/file-cabinet/cb3-2/sketchbook');
    }
    return result;
  }

  private echo(line: string): boolean {
    const literal = noteText(line);
    if (literal === undefined) return this.emit(line, 'echo: unsupported target', '仅支持 echo <内容> > note。');
    if (this.scene() !== 'Lab') {
      return this.emit(line, 'echo: note: No such file or directory', '便签只存在于 Lab 场景。');
    }
    this.setNote(literal);
    return this.emit(line, '[ok] note 已写入', this.noteValue || '便签为空。');
  }

  private del(line: string, args: string[]): boolean {
    if (args[0]?.toLowerCase() !== 'all') {
      return this.emit(line, 'del: unsupported target', '终局删除使用 del all。');
    }
    this.pending = { kind: 'delete-address' };
    return this.emit(line, '[ok] 删除范围已确认', '请输入物理地址。', this.action('delete', 'all'));
  }

  private handlePending(line: string): boolean {
    const pending = this.pending;
    this.pending = undefined;
    if (!pending) return false;
    const answer = clean(line);

    if (pending.kind === 'phone-number') {
      if (!/^\d+$/.test(answer)) {
        this.pending = pending;
        return this.emit(line, 'phone: invalid number', '请输入数字电话号码。');
      }
      if (answer === '11098') {
        this.paths.Lab = SCENE_ROOT.Lab;
        this.options.select(this.options.ids.lab);
        return this.emit(line, '[ok] 已接通研究员', 'Lab:/ · 调查员号码：82460', this.action('phone', answer, ['connected']));
      }
      if (answer === '82460') {
        this.paths.Room = SCENE_ROOT.Room;
        this.options.select(this.options.ids.room);
        return this.emit(line, '[ok] 已接通调查员', 'Room:/', this.action('phone', answer, ['connected']));
      }
      return this.emit(line, '[error] 无法接通', '未找到对应的电话号码。', this.action('phone', answer, ['busy']));
    }

    if (pending.kind === 'radio-frequency') {
      if (!/^[^,\s]+,[^,\s]+$/.test(answer)) {
        this.pending = pending;
        return this.emit(line, '[error] 频道格式错误', '请使用 AM,FM 格式。');
      }
      const expected = this.options.expectedRadioFrequency?.trim() || 'xxx,yyy';
      this.tunedFrequency = answer;
      this.radioTuned = normalizeSignal(answer) === normalizeSignal(expected);
      if (!this.radioTuned) {
        return this.emit(line, '[error] 频道错误', '我不知道自己在和谁对话。', this.action('radio', answer, ['noise']));
      }
      return this.emit(line, '[ok] 频道已调谐', `当前频道：${answer}`, this.action('radio', answer, ['tuned']));
    }

    if (pending.kind === 'mic-content') {
      if (!this.radioTuned) {
        return this.emit(line, '[error] 频道错误', '我不知道自己在和谁对话。', this.action('mic', answer, ['rejected']));
      }
      const expected = this.options.expectedMicContent?.trim() || '画下你的梦境';
      const matches = normalizeMessage(answer) === normalizeMessage(expected) || isDreamMessage(answer);
      if (!matches) {
        return this.emit(line, '[error] 内容错误', '我到底在说什么呢？这太蠢了！', this.action('mic', answer, ['rejected']));
      }
      this.radioTuned = false;
      this.tunedFrequency = '';
      this.options.select(this.options.ids.studio, 'broadcast');
      return this.emit(
        line,
        '[ok] 播报内容已提交',
        '研究员说到一半，画室收音机接上了后半句。',
        this.action('mic', answer, ['broadcast']),
      );
    }

    if (pending.kind === 'controller-choice') {
      const yes = /^(y|yes)$/i.test(answer);
      if (!yes && !/^(n|no)$/i.test(answer)) {
        this.pending = pending;
        return this.emit(line, 'controller: expected y/n', '请输入 y/yes 或 n/no。');
      }
      if (!yes) return this.emit(line, '[ok] 已取消', pending.playing ? '唱片继续播放。' : '唱片未播放。');
      return this.emit(line, pending.playing ? '[ok] 播放停止' : '[ok] 播放开始',
        pending.playing ? '唱片停止旋转。' : '唱片开始转动。', this.action('run', 'controller', [pending.playing ? 'no' : 'yes']));
    }

    if (pending.kind === 'easel-choice') {
      if (!answer) {
        this.pending = pending;
        return this.emit(line, 'easel: missing diary file', '请输入日记文件名。');
      }
      return this.emit(line, '[ok] 作画开始', `正在绘制：${answer}`, this.action('run', 'easel', [answer]));
    }

    if (pending.kind === 'board-choice') {
      if (!answer) {
        this.pending = pending;
        return this.emit(line, 'board: missing drawing', '请输入要查看的图纸名。');
      }
      this.boardItem = answer;
      return this.emit(
        line,
        '[ok] 图纸已放置',
        `${answer} 已放到拓图板上，二维码区域可供查看。`,
        this.action('run', 'board', [answer]),
      );
    }

    if (pending.kind === 'easel-return') {
      const yes = /^(y|yes)$/i.test(answer);
      if (!yes && !/^(n|no)$/i.test(answer)) {
        this.pending = pending;
        return this.emit(line, 'expected y/n', '请输入 y/yes 或 n/no。');
      }
      if (yes) {
        this.paths.Room = 'Room:/file-cabinet/cb3-2';
        this.options.select(this.options.ids.cabinet);
      }
      return this.emit(line, yes ? '[ok] 返回调查员房间' : '[ok] 阅读结束', yes ? 'Room:/file-cabinet/cb3-2' : '道具已回到原位。', this.action('read', 'easel', [yes ? 'return-room' : 'close']));
    }

    if (pending.kind === 'delete-address') {
      if (!answer) {
        this.pending = pending;
        return this.emit(line, 'del: missing physical address', '请输入物理地址。');
      }
      const expected = this.options.expectedPhysicalAddress?.trim();
      if (expected && normalizeMessage(answer) !== normalizeMessage(expected)) {
        this.pending = pending;
        return this.emit(line, 'del: address mismatch', '物理地址与 x07-y03-4 的记录不一致。');
      }
      this.options.onDelete?.(answer);
      return this.emit(line, '[ok] 404 Not Found', '终局删除已触发。', this.action('delete', answer));
    }

    return false;
  }
}
