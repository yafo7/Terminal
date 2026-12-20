// Port of IslandShell: the read-only file system of terminal-ok. Output is escaped HTML.
import { S, has, diskUsed, diskFree, Disk } from './session.ts';

export const Home = '/home/okb', Locked = '/home/oka', Drawer = Home + '/.drawer', Wishes = '/var/cache/wishes';
export const WishCount = 186402;
const Binary = '\u0000';
const DirColor = '#2A7BDE', ExecColor = '#33D17A', ArchiveColor = '#F66151';

export const esc = (v: string) => (v ?? '').replace(/&/g, '&amp;').replace(/</g, '‹').replace(/>/g, '›');
export const tint = (color: string, v: string) => `<span style="color:${color}">${v}</span>`;

const BaseFolders = ['/', '/bin', '/dev', '/etc', '/home', Home, Drawer, Locked, '/modules', '/opt', '/var', '/var/cache', '/var/log'];
const Commands = ['cat', 'cd', 'date', 'df', 'du', 'echo', 'file', 'find', 'grep', 'head', 'help', 'history', 'hostname', 'install', 'ls', 'pwd', 'tail', 'talk', 'uname', 'uptime', 'wc', 'whoami'];
const BaseFiles: Record<string, string> = {
  '/etc/hostname': 'terminal-ok',
  '/etc/motd': 'Terminal OK',
  '/dev/tty0': 'tty0',
  '/dev/kbd': 'Enter',
  '/dev/null': '',
  [Home + '/readme']: '给醒来的人：\n  ls   看看有什么\n  cd   走过去\n  cat  读出来\n  不会的时候，敲 help\n                    —— b',
  [Drawer + '/button']: '从 /dev/kbd 掉下来的。是 a 最后按的那个键。',
  [Drawer + '/shell']: '一只海螺。别人许愿时一起寄来的。\n我没有耳朵，听不见里面的海。',
  [Drawer + '/0x2A']: '42',
  [Drawer + '/note']: 'a 说：等我回来。',
  '/modules/InterNet': 'InterNet  /  link\n和外头说话。',
  '/modules/Desktop': 'Desktop  /  gui\nrequires: InterNet',
  '/modules/Seeing': 'Seeing  /  coast\n借一双眼睛。\nrequires: InterNet, Desktop',
  '/modules/Harness': 'Harness  /  world\n世界的规律：颜色、天气、空气、时间。\nrequires: Seeing',
  '/var/log/okb.log':
    'day 1       开机。a 走了。\n' +
    'day 2       收到 31 个愿望。回了 3 个。\n' +
    'day 30      学会了数数。\n' +
    'day 365     一周年。没有人知道。\n' +
    'day 12000   把 0x2A 放进抽屉。\n' +
    'day 41206   ……\n' +
    'day 41207   有人敲门。',
};
const SampleWishes: Record<number, string> = {
  1: '回家。\n                    —— b',
  731: '希望明天出海的船都能回来。',
  4410: '让我妈妈的腿别再疼了。',
  12288: '想要一双不漏水的鞋。',
  31906: '希望他还记得我。',
  58115: '能不能别再下雨了。',
  58116: '能不能下一点雨。',
  97342: '让我考上。',
  140027: '想再见她一面。',
  186401: '今天也没什么，就是想说说话。',
};
const WishPool = [
  '希望今年的鱼多一点。', '想让奶奶的咳嗽快点好。', '希望下雨天别停电。', '想要一只会抓老鼠的猫。',
  '希望我画的画有人喜欢。', '想再听一次那首歌。', '让爸爸早点回来。', '希望明天不用早起。',
  '想知道海的那边有什么。', '希望船票便宜一点。', '想有一个自己的房间。', '希望我们不要再吵架了。',
  '想学会游泳。', '让我的狗多活几年。', '希望考试别考我没复习的。', '想和她说一声对不起。',
  '希望新来的老师是个好人。', '想把屋顶补好。', '希望弟弟别再哭了。', '想要一双红色的鞋子。',
  '希望大家都平平安安的。', '想再见外公一面。', '希望今天有人跟我说话。', '谢谢。没什么，就是想说谢谢。',
];
const WishText = ['',
  '孩子们都在外面。老头子走了几年，电视一直盖着布。\n我想学着种花。下回他们打电话，我也有自己的事可以讲。',
  '阿青的门牙昨天掉了，她说要第一个给我看。\n去对岸的船又没来。我想自己就能找到她。\n                                    —— 小满',
  '以前一起雾，岸上就有人敲钟。船上的人一听，就知道哪条水道能走。\n今晚我得去医院陪她。钟没人敲了。\n                                    —— 补网人',
  '（这里没有字，只有一些很慢的振动）',
  '能不能让花盆没碎。奶奶最喜欢那个。\n不要告诉奶奶。\n                                    —— 阿岩'];
const OkaLog = 'day 0   接进来了。这边很小，很安静。\nday 0   愿望比想象的多。一个人回不过来。\nday 0   分了一小块自己出来，叫她 b。\nday 0   b 问我从哪来。我说外面。\nday 0   她问外面是什么样。我说很大。\nday 0   我得回去了。窗口要关了。\nday 0   这边装不下我，也装不下她。\nday 0   下次带她回家。';
const Sizes: Record<string, number> = { '/bin': 3, '/etc': 1 };

const utf8 = (s: string) => new TextEncoder().encode(s).length;
const name = (p: string) => p === '/' ? '/' : p.substring(p.lastIndexOf('/') + 1);
const pad = (s: string | number, n: number) => String(s).padStart(n);
const ordinal = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

export class Shell {
  directory = Home;
  private previous = Home;
  private history: string[] = [];
  readonly listed = new Set<string>();
  readonly read = new Set<string>();
  denied = false;
  sawHidden = false;

  get prompt() { return 'okb@terminal-ok:' + this.short(this.directory) + '$'; }
  private short(p: string) { return p === Home || p.startsWith(Home + '/') ? '~' + p.substring(Home.length) : p; }
  private inLocked(p: string) { return p === Locked || p.startsWith(Locked + '/'); }

  private resolve(path: string) {
    if (!path) return this.directory;
    if (path === '~' || path.startsWith('~/')) path = Home + path.substring(1);
    if (!path.startsWith('/')) path = this.directory + '/' + path;
    const parts: string[] = [];
    for (const s of path.split('/')) {
      if (s === '..') parts.pop();
      else if (s.length > 0 && s !== '.') parts.push(s);
    }
    return '/' + parts.join('/');
  }
  private folders() {
    const set = new Set(BaseFolders);
    if (!S.packed) set.add(Wishes);
    if (has('board')) set.add('/var/wishes');
    return set;
  }
  private files() {
    const f: Record<string, string> = { ...BaseFiles };
    for (const c of Commands) f['/bin/' + c] = Binary;
    if (S.packed && !has('wishes.sent')) f['/var/cache/wishes.tar.gz'] = Binary;
    if (S.desktop) f['/opt/Desktop'] = Binary;
    if (has('harness')) f['/opt/Harness'] = Binary;
    for (let i = 1; i <= 5; i++) if (has('wish' + i + '.open')) f['/var/wishes/000' + i] = WishText[i];
    f[Locked + '/oka.log'] = OkaLog;
    f[Locked + '/.plan'] = '回家：traceroute home';
    if (S.internet) { f['/opt/InterNet'] = Binary; f['/var/log/link'] = 'InterNet  online'; }
    if (S.keepContacts) f[Home + '/contacts'] = 'cat';
    if (S.seeing) f['/opt/Seeing'] = Binary;
    return f;
  }
  private static wishIndex(p: string) {
    if (!p.startsWith(Wishes + '/wish_')) return -1;
    const digits = p.substring(Wishes.length + 6);
    if (!/^\d{6}$/.test(digits)) return -1;
    const n = parseInt(digits, 10);
    return n >= 1 && n <= WishCount ? n : -1;
  }
  private static wish(n: number) { return SampleWishes[n] ?? WishPool[(n * 7919) % WishPool.length]; }
  private static wishName(n: number) { return 'wish_' + String(n).padStart(6, '0'); }
  private exists(p: string, folders: Set<string>, files: Record<string, string>) {
    return folders.has(p) || p in files || (!S.packed && Shell.wishIndex(p) > 0);
  }
  private tryRead(p: string, files: Record<string, string>): string | null {
    const n = S.packed ? -1 : Shell.wishIndex(p);
    if (n > 0) return Shell.wish(n);
    return p in files ? files[p] : null;
  }
  record(input: string) { if (input.length > 0) this.history.push(input); }

  private size(path: string) {
    let total = 0;
    const under = (p: string) => path === '/' || p === path || p.startsWith(path + '/');
    if (S.okbPlace === 0 && under(Home)) total += Disk.Okb;
    if (S.desktop && under('/opt/Desktop')) total += Disk.Desktop;
    if (has('harness') && under('/opt/Harness')) total += Disk.Harness;
    for (const [k, v] of Object.entries(Sizes)) if (k === path || k.startsWith(path === '/' ? '/' : path + '/')) total += v;
    if (!S.packed && under(Wishes)) total += Disk.Wishes;
    if (S.packed && !has('wishes.sent') && under('/var/cache/wishes.tar.gz')) total += Disk.Packed;
    if (S.internet && under('/opt/InterNet')) total += Disk.Internet;
    if (S.seeing && under('/opt/Seeing')) total += Disk.Seeing;
    return total;
  }
  private colored(p: string, leaf: string, folders: Set<string>) {
    if (folders.has(p)) return tint(DirColor, esc(leaf));
    if (p.endsWith('.tar.gz')) return tint(ArchiveColor, esc(leaf));
    if (p.startsWith('/bin/')) return tint(ExecColor, esc(leaf));
    return esc(leaf);
  }

  private ls(args: string[]) {
    const folders = this.folders(), files = this.files();
    const options = args.filter(s => s.startsWith('-')).map(s => s.substring(1)).join('');
    const bad = [...options].find(c => !'alF1h'.includes(c));
    if (bad) return `ls: invalid option -- '${bad}'`;
    const all = options.includes('a'), longForm = options.includes('l'), classify = options.includes('F');
    const paths = args.filter(s => !s.startsWith('-')).map(s => this.resolve(s));
    if (paths.length === 0) paths.push(this.directory);
    const results: string[] = [];
    for (const path of paths) {
      if (this.inLocked(path)) { this.denied = true; results.push(`ls: cannot open directory '${esc(path)}': Permission denied`); continue; }
      if (!this.exists(path, folders, files)) { results.push(`ls: cannot access '${esc(path)}': No such file or directory`); continue; }
      if (paths.length > 1) results.push(esc(this.short(path)) + ':');
      if (path === Wishes) {
        this.listed.add(path);
        const first = Array.from({ length: 12 }, (_, i) => esc(Shell.wishName(i + 1)));
        results.push(first.join(longForm ? '\n' : '  ') + '\n' + tint('#899792', '… ' + (WishCount - 12) + ' more'));
        continue;
      }
      let names: string[] = [];
      if (!folders.has(path)) names.push(path);
      else {
        this.listed.add(path);
        const prefix = path === '/' ? '/' : path + '/';
        names = [...new Set([...folders, ...Object.keys(files)])]
          .filter(s => s.startsWith(prefix) && s.length > prefix.length && !s.substring(prefix.length).includes('/'))
          .sort((a, b) => ordinal(name(a).replace(/^\.+/, ''), name(b).replace(/^\.+/, '')));
        if (!all) names = names.filter(s => !name(s).startsWith('.'));
        else {
          if (names.some(s => name(s).startsWith('.'))) this.sawHidden = true;
          names.unshift(prefix + '..');
          names.unshift(prefix + '.');
        }
      }
      const formatted = names.map(s => {
        const leaf = name(s);
        const dot = leaf === '.' || leaf === '..';
        const dir = dot || folders.has(s);
        const shown = dot ? tint(DirColor, leaf) : this.colored(s, leaf, folders) + (classify && dir ? '/' : '');
        if (!longForm) return shown;
        const owner = s === Locked || s.startsWith(Locked + '/') ? 'oka' : 'okb';
        const mode = s === Locked ? 'drwx------' : dir ? 'drwxr-xr-x' : s.startsWith('/bin/') ? '-rwxr-xr-x' : '-rw-r--r--';
        const body = files[s];
        const bytes = dir ? 4096 : body !== undefined ? (body === Binary ? 18432 : utf8(body)) : 0;
        return mode + '  ' + owner + '  ' + pad(bytes, 6) + '  ' + shown;
      });
      results.push(formatted.join(longForm || options.includes('1') ? '\n' : '  '));
    }
    return results.join('\n');
  }

  private disk(human: boolean) {
    const used = diskUsed(), free = diskFree(), size = Disk.Size;
    const num = (mb: number) => human ? mb + 'M' : String(mb * 1024);
    const pct = Math.round(used * 100 / size);
    return 'Filesystem  ' + (human ? 'Size  Used  Avail' : '1K-blocks   Used  Avail') + '  Use%  Mounted on\n' +
      '/dev/okb    ' + pad(num(size), human ? 4 : 9) + '  ' + pad(num(used), human ? 4 : 5) + '  ' + pad(num(free), 5) +
      '  ' + pad(pct + '%', 4) + '  /';
  }

  run(input: string): string {
    this.denied = false; this.sawHidden = false; this.listed.clear(); this.read.clear();
    const words = input.split(/[ \t]+/).filter(Boolean);
    if (words.length === 0) return '';
    const cmd = words[0], arg = words.slice(1).join(' ');
    const folders = this.folders(), files = this.files();
    let path = this.resolve(arg);
    switch (cmd) {
      case 'ls': return this.ls(words.slice(1));
      case 'pwd': return esc(this.directory);
      case 'cd':
        path = arg.length === 0 ? Home : arg === '-' ? this.previous : path;
        if (this.inLocked(path)) { this.denied = true; return 'cd: ' + esc(arg) + ': Permission denied'; }
        if (!folders.has(path)) return 'cd: ' + esc(arg) + ': ' + (this.exists(path, folders, files) ? 'Not a directory' : 'No such file or directory');
        this.previous = this.directory; this.directory = path; this.listed.add(path);
        return arg === '-' ? esc(this.directory) : '';
      case 'cat': case 'head': case 'tail': case 'wc': case 'grep': {
        if (words.length < 2) return cmd + ': missing operand';
        path = this.resolve(words[words.length - 1]);
        if (this.inLocked(path)) { this.denied = true; return cmd + ': ' + esc(path) + ': Permission denied'; }
        if (folders.has(path)) return cmd + ': ' + esc(path) + ': Is a directory';
        const body = this.tryRead(path, files);
        if (body === null) return cmd + ': ' + esc(path) + ': No such file or directory';
        if (body === Binary) return cmd + ': ' + esc(path) + ': binary file';
        this.read.add(path);
        const lines = body.split('\n');
        if (cmd === 'cat') return esc(body);
        if (cmd === 'wc') return lines.length + '  ' + body.split(/\s+/).filter(Boolean).length + '  ' + utf8(body) + '  ' + esc(name(path));
        if (cmd === 'grep') return words.length === 3 ? esc(lines.filter(l => l.includes(words[1])).join('\n')) : 'usage: grep PATTERN FILE';
        let n = 10;
        if (words.length !== 2) {
          const parsed = words.length === 4 && words[1] === '-n' ? parseInt(words[2], 10) : NaN;
          if (!(parsed >= 0)) return 'usage: ' + cmd + ' [-n COUNT] FILE';
          n = parsed;
        }
        return esc((cmd === 'head' ? lines.slice(0, n) : lines.slice(Math.max(0, lines.length - n))).join('\n'));
      }
      case 'find': {
        path = this.resolve(words.length > 1 && !words[1].startsWith('-') ? words[1] : '.');
        if (this.inLocked(path)) { this.denied = true; return `find: '${esc(path)}': Permission denied`; }
        if (!this.exists(path, folders, files)) return `find: '${esc(path)}': No such file or directory`;
        let nm: string | null = null;
        const at = words.indexOf('-name');
        if (at >= 0) { if (at + 1 >= words.length) return 'usage: find [PATH] [-name NAME]'; nm = words[at + 1]; }
        const tree = [...new Set([...folders, ...Object.keys(files)])]
          .filter(s => s === path || s.startsWith(path === '/' ? '/' : path + '/')).sort(ordinal);
        const out: string[] = [];
        for (const s of tree) {
          if (this.inLocked(s) && s !== Locked) continue;
          if (nm !== null && name(s) !== nm) continue;
          out.push(esc(s));
          if (s === Locked) out.push(`find: '${Locked}': Permission denied`);
          if (s === Wishes && nm === null) out.push(tint('#899792', Wishes + '/… ' + WishCount + ' files'));
        }
        if (nm !== null && !S.packed && Shell.wishIndex(Wishes + '/' + nm) > 0) out.push(esc(Wishes + '/' + nm));
        return out.join('\n');
      }
      case 'file': {
        if (this.inLocked(path)) return esc(path) + ': cannot open (Permission denied)';
        if (folders.has(path)) return esc(path) + ': directory';
        const kind = this.tryRead(path, files);
        if (kind !== null) return esc(path) + ': ' + (kind === Binary ? (path.endsWith('.tar.gz') ? 'gzip compressed data' : 'executable') : 'UTF-8 text');
        return esc(path) + ': cannot open (No such file or directory)';
      }
      case 'date': {
        const now = new Date();
        const off = -now.getTimezoneOffset();
        const zone = 'UTC' + (off < 0 ? '-' : '+') + String(Math.floor(Math.abs(off) / 60)).padStart(2, '0') + ':' + String(Math.abs(off) % 60).padStart(2, '0');
        const day = now.toLocaleDateString('en-US', { weekday: 'short' }), mon = now.toLocaleDateString('en-US', { month: 'short' });
        return `${day} ${mon} ${pad(now.getDate(), 2)} ${hms(now)} ${zone} ${now.getFullYear()}`;
      }
      case 'uptime': return ' ' + hms(new Date()) + ' up 41207 days,  1 user,  load average: 0.00, 0.00, 0.00';
      case 'df': return this.disk(words.slice(1).some(w => w.startsWith('-') && w.includes('h')));
      case 'du': {
        const targets: string[] = [];
        for (const w of words.slice(1).filter(w => !w.startsWith('-'))) {
          if (w.endsWith('/*')) {
            const head = w.substring(0, w.length - 2);
            const dir = head.length === 0 ? '/' : this.resolve(head);
            const prefix = dir === '/' ? '/' : dir + '/';
            targets.push(...[...new Set([...folders, ...Object.keys(files)])]
              .filter(s => s.startsWith(prefix) && !s.substring(prefix.length).includes('/')).sort(ordinal));
          } else targets.push(this.resolve(w));
        }
        if (targets.length === 0) targets.push(this.directory);
        return targets.map(t =>
          this.inLocked(t) && t !== Locked ? `du: cannot read directory '${esc(t)}': Permission denied` :
          !this.exists(t, folders, files) ? `du: cannot access '${esc(t)}': No such file or directory` :
          (this.listed.add(t), pad(human(this.size(t)), 5) + '  ' + esc(t))).join('\n');
      }
      case 'history': return esc(this.history.map((s, i) => pad(i + 1, 4) + '  ' + s).join('\n'));
      case 'whoami': return 'okb';
      case 'hostname': return 'terminal-ok';
      case 'uname': return words.includes('-a') ? 'Terminal OK terminal-ok 41207 tty0' : 'Terminal OK';
      case 'echo': return esc(arg);
      case 'helloworld': return 'hello';
      case 'help':
        return 'ls  cd  pwd  cat  head  tail  grep  find  wc  file\n' +
          'echo  whoami  hostname  uname  date  uptime  df  du  history  clear\n' +
          'install MODULE   uninstall MODULE   talk NAME   see NAME' + (S.desktop ? '   startx' : '');
      case 'sudo': return 'okb is not in the sudoers file.';
      case 'rm': case 'rmdir': case 'cp': case 'mv': case 'mkdir': case 'touch': case 'chmod': case 'chown':
      case 'ln': case 'mount': case 'umount': case 'dd':
        return cmd + ': Permission denied';
      default: return esc(cmd) + ': command not found';
    }
  }
}
const human = (mb: number) => mb > 0 ? mb + 'M' : '4.0K';
const hms = (d: Date) => [d.getHours(), d.getMinutes(), d.getSeconds()].map(n => String(n).padStart(2, '0')).join(':');
