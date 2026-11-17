import { DISK, HOME, KERNEL_RELEASE } from '../content/system.ts';
import { PACKAGES } from '../content/modules/catalog.ts';
import { blockBytes, createState, diskUsed, humanBytes, parentOf, pathOf, putDirectory, putFile, treeBytes } from './filesystem.ts';
import { parseCommand } from '../terminal/parser.ts';
import { MAILBOX_PATH, readMailbox } from './mailbox.ts';
import type { AppId, CommandResult, DiskConfig, Mail, PackageDefinition, SystemState } from './types.ts';

export const COMMANDS = ['help', 'man', 'pwd', 'whoami', 'uname', 'ls', 'cd', 'cat', 'echo', 'touch', 'mkdir', 'rm', 'df', 'du', 'lsblk', 'mount', 'apt', 'dpkg', 'lsmod', 'modinfo', 'modprobe', 'ip', 'systemctl', 'startx', 'ok-browser', 'ok-comms', 'ok-platformer', 'okb', 'clear', 'history', 'sudo'];

export const HELP: Record<string, string> = {
  help: 'help [命令] / man 命令\n查看已实现的命令。Tab 补全；↑ ↓ 历史；Ctrl+L 清屏；Ctrl+C 清除当前输入。',
  ls: 'ls [-a] [-l] [路径]\n列出目录。-a 显示隐藏文件，-l 显示详细信息。',
  cd: 'cd [路径]\n切换目录；不带参数回到 /home/agent；支持 ..、~、绝对路径。',
  cat: 'cat 路径 [路径...]\n读取虚拟文件。',
  echo: 'echo 文本\necho "文本" > ~/note.txt\necho "文本" >> ~/note.txt\n写入仅开放 /home/agent 与 /tmp。',
  touch: 'touch 路径\n创建空文件；不会截断已有文件。',
  mkdir: 'mkdir [-p] 路径\n创建目录；-p 同时创建缺失父目录。',
  rm: 'rm [-r] 路径\n删除个人目录或 /tmp 中的文件；-r 删除子目录。',
  df: 'df [-h] [-T]\n显示根分区容量、已用、可用和占用百分比。-h 使用 1024 进制。',
  du: 'du [-h] [-s] [路径]\n统计路径占用的根分区文件块。-s 仅显示汇总。',
  lsblk: 'lsblk\n列出虚拟块设备 vda 与根分区 vda1。',
  mount: 'mount\n查看根分区及 proc、sysfs、tmpfs 挂载。这里只实现查询。',
  apt: 'apt list [--installed]\napt show 包名\nsudo apt install 包名 [包名...]\nsudo apt remove 包名\nsudo apt purge 包名\ninstall 自动补齐依赖；remove 保留配置；purge 移除包配置，保留个人文件。\n软件源是本地 /media/repository，不依赖网卡。',
  dpkg: 'dpkg -l\ndpkg -L 包名\n查看包状态或包内文件。ii = 已安装；rc = 仅配置残留。',
  lsmod: 'lsmod\n显示已加载的内核模块；安装驱动包与加载驱动是两个状态。',
  modinfo: 'modinfo ok_net\n查看已经安装的虚拟驱动信息。',
  modprobe: 'sudo modprobe ok_net\nsudo modprobe -r ok_net\n加载／卸载驱动。加载后出现 eth0；卸载不会删除磁盘上的驱动文件。',
  ip: 'ip link [show]\nip addr [show]\nsudo ip link set eth0 up\nsudo ip link set eth0 down\nsudo ip addr add 192.0.2.2/24 dev eth0\n接口、驱动、地址分别记录。192.0.2.0/24 是文档地址，外部服务器未接入。',
  systemctl: 'systemctl status [okb | ok-desktop]\nsudo systemctl start|stop|restart okb\nsudo systemctl start|stop ok-desktop\n管理本原型的两项服务。',
  startx: 'startx\n启动已安装的 ok-desktop 图形会话。',
  'ok-browser': 'ok-browser\n在图形会话中打开已安装的浏览器；内置地址 http://localhost/。',
  'ok-comms': 'ok-comms\n打开本地通讯工具。可向 agent@localhost 回环发送，邮件持久保存到个人目录。',
  'ok-platformer': 'ok-platformer\n打开二维操作场景。点击画面取得焦点；A/D 移动，空格跳跃。',
  okb: 'okb help [命令]\nokb status\nOkb 是本地操作助手，通过固定帮助与系统状态作答。',
  uname: 'uname [-a] [-r]\n显示本虚拟系统的标识或内核版本。',
  sudo: 'sudo 命令\n以虚拟管理员身份执行已实现的命令；不会调用宿主系统。',
  pwd: 'pwd\n显示当前目录。', whoami: 'whoami\n显示当前虚拟用户。', clear: 'clear\n清除屏幕输出，不清除文件。', history: 'history\n显示本会话的命令历史。',
};

const success = (text = '', hint?: string): CommandResult => ({ ok: true, lines: text ? [{ text }] : [], hint });
const failure = (text: string): CommandResult => ({ ok: false, lines: [{ text, tone: 'error' }], hint: '命令没有完成。可以输入 help 命令名，查看用法。' });

export class VirtualSystem {
  state: SystemState;
  readonly config: DiskConfig;
  readonly catalog: PackageDefinition[];
  constructor(config: DiskConfig = DISK, catalog: PackageDefinition[] = PACKAGES, state?: SystemState) {
    if (!Number.isSafeInteger(config.capacityBytes) || config.capacityBytes <= 0 || !Number.isSafeInteger(config.blockSize) || config.blockSize <= 0) throw new Error('Invalid disk configuration');
    this.config = config; this.catalog = catalog; this.state = state ?? createState();
  }
  get used(): number { return diskUsed(this.state, this.config); }
  get available(): number { return Math.max(0, this.config.capacityBytes - this.used); }
  get messages(): Mail[] { return readMailbox(this.state); }
  get hasEthernet(): boolean { return this.state.loadedDrivers.includes('ok_net'); }
  get networkReady(): boolean { return this.hasEthernet && this.state.ethernetUp && !!this.state.ethernetAddress; }
  installed(id: string): boolean { return this.state.packages[id]?.status === 'installed'; }
  package(id: string): PackageDefinition { const found = this.catalog.find(p => p.id === id); if (!found) throw new Error(`E: Unable to locate package ${id}`); return found; }
  path(input: string): string { return pathOf(input, this.state.cwd); }
  entries(path: string): string[] { return Object.keys(this.state.nodes).filter(p => p !== path && parentOf(p) === path).sort(); }
  packageBytes(id: string): number { return this.package(id).files.reduce((n, f) => n + (this.state.nodes[f.path] ? blockBytes(this.state.nodes[f.path], this.config.blockSize) : 0), 0); }
  read(path: string): string {
    if (path === '/proc/modules') return this.state.loadedDrivers.map(name => `${name} 4096 0 - Live 0x00000000`).join('\n') + (this.state.loadedDrivers.length ? '\n' : '');
    const node = this.state.nodes[path]; if (!node) throw new Error(`${path}: No such file or directory`);
    if (node.kind === 'directory') throw new Error(`${path}: Is a directory`);
    if (node.kind === 'symlink') return this.read(node.target!);
    return node.content;
  }
  mutate(change: (draft: SystemState) => void): void {
    const draft = structuredClone(this.state); change(draft);
    putFile(draft, '/var/lib/dpkg/status', Object.entries(draft.packages).map(([id, p]) => `Package: ${id}\nStatus: ${p.status === 'installed' ? 'install ok installed' : 'deinstall ok config-files'}\nVersion: 0.1\n`).join('\n'));
    const used = diskUsed(draft, this.config);
    if (used > this.config.capacityBytes) throw new Error(`No space left on device (${humanBytes(used)} required; ${humanBytes(this.config.capacityBytes)} total). 未提交此次操作。`);
    this.state = draft;
  }
  requireRoot(root: boolean): void { if (!root) throw new Error('Permission denied: this operation requires sudo.'); }
  writable(path: string): void {
    if (!path.startsWith(HOME + '/') && !path.startsWith('/tmp/')) throw new Error(`${path}: 此原型仅开放个人目录与 /tmp 的文件写入。`);
  }
  install(ids: string[]): string[] {
    const ordered: PackageDefinition[] = [], visiting = new Set<string>(), done = new Set<string>();
    const visit = (id: string) => {
      if (done.has(id) || this.installed(id)) return;
      if (visiting.has(id)) throw new Error('Package dependency cycle');
      const pkg = this.package(id); visiting.add(id); for (const dep of pkg.dependencies) visit(dep);
      visiting.delete(id); done.add(id); ordered.push(pkg);
    };
    ids.forEach(id => { this.package(id); visit(id); });
    this.mutate(draft => {
      for (const pkg of ordered) {
        for (const file of pkg.files) {
          if (file.config && draft.nodes[file.path]) continue;
          putFile(draft, file.path, file.content);
        }
        if (pkg.installedSizeBytes !== null) {
          const first = pkg.files[0];
          const other = pkg.files.slice(1).reduce((n, f) => n + new TextEncoder().encode(f.content).length, 0);
          draft.nodes[first.path].sizeBytes = Math.max(new TextEncoder().encode(first.content).length, pkg.installedSizeBytes - other);
        }
        draft.packages[pkg.id] = { status: 'installed', manual: ids.includes(pkg.id) };
      }
      for (const id of ids) if (draft.packages[id]) draft.packages[id].manual = true;
    });
    return ordered.map(p => p.id);
  }
  remove(id: string, purge: boolean): void {
    const pkg = this.package(id);
    if (!this.state.packages[id]) throw new Error(`${id} is not installed.`);
    const dependents = this.catalog.filter(p => this.installed(p.id) && p.dependencies.includes(id));
    if (dependents.length) throw new Error(`E: ${dependents.map(p => p.id).join(', ')} depends on ${id}. 请先移除依赖此包的软件。`);
    this.mutate(draft => {
      for (const file of pkg.files) if (purge || !file.config) delete draft.nodes[file.path];
      if (purge || !pkg.files.some(f => f.config)) delete draft.packages[id]; else draft.packages[id] = { status: 'config-files', manual: draft.packages[id].manual };
      if (id === 'ok-desktop') draft.desktopRunning = false;
      if (id === 'ok-net') { draft.loadedDrivers = []; draft.ethernetUp = false; draft.ethernetAddress = null; delete draft.nodes['/sys/class/net/eth0']; }
      // Prune only empty directories that belong to the package, never user data.
      const dirs = new Set(pkg.files.flatMap(file => { const out: string[] = []; let p = parentOf(file.path); while (p !== '/') { out.push(p); p = parentOf(p); } return out; }));
      for (const dir of [...dirs].sort((a, b) => b.length - a.length)) {
        if (['/usr', '/usr/bin', '/usr/lib', '/usr/share', '/usr/share/applications', '/usr/lib/modules', '/etc'].includes(dir)) continue;
        if (!Object.keys(draft.nodes).some(p => p !== dir && p.startsWith(dir + '/'))) delete draft.nodes[dir];
      }
      if (!draft.nodes[draft.cwd]) draft.cwd = HOME;
    });
  }
  open(app: AppId): CommandResult {
    const pkg = this.catalog.find(p => p.app === app);
    if (!pkg || !this.installed(pkg.id)) return failure(`${app}: application is not installed`);
    if (!this.state.desktopRunning) return failure('No graphical session. 先输入 startx。');
    return { ...success('', `已打开${pkg.name}。终端仍然可以使用。`), openApp: app };
  }
  sendLocalMessage(text: string): Mail {
    text = text.trim(); if (!text) throw new Error('请输入消息内容。');
    if (text.length > 4000) throw new Error('消息最多 4000 个字符。');
    if (!this.installed('ok-comms')) throw new Error('ok-comms is not installed.');
    const messages = this.messages;
    if (messages.length >= 100) throw new Error('本地邮箱最多保存 100 条消息。');
    const message: Mail = { id: Math.max(0, ...messages.map(m => m.id)) + 1, from: 'agent@localhost', to: 'agent@localhost', text, timestamp: new Date().toISOString() };
    this.mutate(draft => putFile(draft, MAILBOX_PATH, JSON.stringify([...messages, message], null, 2), 'agent'));
    return message;
  }
  execute(input: string): CommandResult {
    try {
      const parsed = parseCommand(input); const args = [...parsed.args]; let root = false;
      if (args[0] === 'sudo') { root = true; args.shift(); if (!args.length) return failure('usage: sudo command'); }
      const command = args.shift(); if (!command) return success();
      if (parsed.redirect && command !== 'echo') throw new Error('此原型目前仅支持 echo 的文件重定向。');
      const help = () => success(HELP[command] ?? '没有该命令的帮助。');
      if (args.includes('--help')) return help();
      switch (command) {
        case 'help': case 'man': return success(args[0] ? (HELP[args[0]] ?? `没有 ${args[0]} 的帮助。`) : '命令索引\n\n文件     pwd · ls · cd · cat · echo · touch · mkdir · rm\n系统     whoami · uname · df · du · lsblk · mount\n软件     apt list / show / install / remove / purge · dpkg\n驱动     lsmod · modinfo · modprobe · ip\n会话     systemctl · startx\n应用     ok-browser · ok-comms · ok-platformer\n助手     okb help · okb status\n终端     clear · history\n\n输入 help 命令名 查看语法。管理员操作需要 sudo。', '可以先用 ls / 查看目录，或用 apt list 查看可安装的软件。');
        case 'clear': return { ...success(), clear: true };
        case 'pwd': return success(this.state.cwd);
        case 'whoami': return success(root ? 'root' : 'agent');
        case 'uname': if (args.some(a => !['-a', '-r'].includes(a))) return help(); return success(args.includes('-r') ? KERNEL_RELEASE : args.includes('-a') ? `Linux terminal-ok ${KERNEL_RELEASE} #1 x86_64 GNU/Linux` : 'Linux');
        case 'cd': {
          if (args.length > 1) throw new Error('cd: too many arguments'); const path = this.path(args[0] ?? HOME);
          if (!this.state.nodes[path]) throw new Error(`cd: ${path}: No such file or directory`);
          if (this.state.nodes[path].kind !== 'directory') throw new Error(`cd: ${path}: Not a directory`);
          this.state.cwd = path; return success('', `当前目录 ${path}。输入 ls 查看内容。`);
        }
        case 'ls': {
          if (args.some(a => a.startsWith('-') && !['-a', '-l', '-la', '-al'].includes(a))) throw new Error('ls: unsupported option');
          const all = args.some(a => a.startsWith('-') && a.includes('a')), long = args.some(a => a.startsWith('-') && a.includes('l'));
          const paths = args.filter(a => !a.startsWith('-')); if (paths.length > 1) throw new Error('ls: only one path is supported');
          const path = this.path(paths[0] ?? '.'); const node = this.state.nodes[path]; if (!node) throw new Error(`ls: ${path}: No such file or directory`);
          const items = node.kind === 'directory' ? this.entries(path) : [path];
          return { ok: true, lines: items.filter(p => all || !p.split('/').at(-1)!.startsWith('.')).map(p => {
            const n = this.state.nodes[p], name = p.split('/').at(-1) + (n.kind === 'directory' ? '/' : n.kind === 'symlink' ? ` → ${n.target}` : '');
            return { text: long ? `${n.kind === 'directory' ? 'drwxr-xr-x' : n.kind === 'symlink' ? 'lrwxrwxrwx' : '-rw-r--r--'}  ${n.owner.padEnd(5)} ${String(n.sizeBytes ?? new TextEncoder().encode(n.content).length).padStart(7)}  ${name}` : name, tone: n.kind === 'file' ? 'normal' : 'accent' };
          }) };
        }
        case 'cat': if (!args.length) return help(); return success(args.map(p => this.read(this.path(p))).join('\n').trimEnd());
        case 'echo': {
          const text = args.join(' ') + '\n'; if (!parsed.redirect) return success(text.trimEnd());
          const path = this.path(parsed.redirect.path); this.writable(path);
          if (this.state.nodes[parentOf(path)]?.kind !== 'directory') throw new Error(`${parentOf(path)}: No such directory`);
          const existing = this.state.nodes[path]; if (existing && existing.kind !== 'file') throw new Error(`${path}: Is a directory`);
          this.mutate(draft => putFile(draft, path, (parsed.redirect!.append ? existing?.content ?? '' : '') + text, 'agent')); return success('', '文件已写入。可以用 cat 读取，du 查看占用。');
        }
        case 'touch': case 'mkdir': {
          const parents = command === 'mkdir' && args[0] === '-p'; if (parents) args.shift();
          if (args.length !== 1 || args[0].startsWith('-')) return help();
          const path = this.path(args[0]); this.writable(path);
          const existing = this.state.nodes[path]; if (existing) { if (command === 'touch' || (parents && existing.kind === 'directory')) return success(); throw new Error(`${path}: File exists`); }
          if (!parents && this.state.nodes[parentOf(path)]?.kind !== 'directory') throw new Error(`${parentOf(path)}: No such directory`);
          this.mutate(draft => command === 'mkdir' ? putDirectory(draft, path, 'agent') : putFile(draft, path, '', 'agent')); return success();
        }
        case 'rm': {
          const recursive = args[0] === '-r'; if (recursive) args.shift(); if (args.length !== 1 || args[0].startsWith('-')) return help();
          const path = this.path(args[0]); this.writable(path); const node = this.state.nodes[path]; if (!node) throw new Error(`${path}: No such file or directory`);
          if (node.kind === 'directory' && !recursive) throw new Error(`${path}: Is a directory (use -r)`);
          this.mutate(draft => { for (const key of Object.keys(draft.nodes)) if (key === path || key.startsWith(path + '/')) delete draft.nodes[key]; if (!draft.nodes[draft.cwd]) draft.cwd = HOME; }); return success();
        }
        case 'df': {
          if (args.some(a => !['-h', '-T', '-hT', '-Th'].includes(a))) return help();
          const human = args.some(a => a.includes('h')); const showType = args.some(a => a.includes('T'));
          const size = (n: number) => (human ? humanBytes(n) : String(Math.ceil(n / 1024))).padStart(10);
          return success(`Filesystem  ${showType ? 'Type  ' : ''}${human ? '      Size' : '1K-blocks '}       Used      Avail  Use% Mounted on\n${this.config.label.padEnd(12)}${showType ? 'ext4  ' : ''}${size(this.config.capacityBytes)} ${size(this.used)} ${size(this.available)}  ${String(Math.ceil(this.used / this.config.capacityBytes * 100)).padStart(3)}% /`, '系统盘按文件块统计。/proc、/sys、/run 和 /tmp 不占根分区。');
        }
        case 'du': {
          if (args.some(a => a.startsWith('-') && !['-h', '-s', '-sh', '-hs'].includes(a))) return help();
          const paths = args.filter(a => !a.startsWith('-')); if (paths.length > 1) return help(); const path = this.path(paths[0] ?? '.');
          if (!this.state.nodes[path]) throw new Error(`${path}: No such file or directory`);
          const human = args.some(a => a.startsWith('-') && a.includes('h')), summary = args.some(a => a.startsWith('-') && a.includes('s'));
          const items = summary || this.state.nodes[path].kind !== 'directory' ? [path] : [...this.entries(path), path];
          return success(items.map(p => `${(human ? humanBytes(treeBytes(this.state, p, this.config)) : Math.ceil(treeBytes(this.state, p, this.config) / 1024)).toString().padEnd(9)}${p}`).join('\n'));
        }
        case 'lsblk': return success(`NAME   TYPE  SIZE  FSTYPE  MOUNTPOINT\nvda    disk  ${humanBytes(this.config.capacityBytes)}\n└─vda1 part  ${humanBytes(this.config.capacityBytes)} ext4    /`);
        case 'mount': return success(`${this.config.label} on / type ext4 (rw)\nproc on /proc type proc (rw)\nsysfs on /sys type sysfs (rw)\ntmpfs on /run type tmpfs (rw)\ntmpfs on /tmp type tmpfs (rw)`);
        case 'apt': {
          const action = args.shift();
          if (action === 'list') {
            if (args.some(a => a !== '--installed')) return help();
            return success('Listing… Done\n' + this.catalog.filter(p => !args.includes('--installed') || this.installed(p.id)).map(p => `${p.id}/stable 0.1 all${this.installed(p.id) ? ' [installed]' : this.state.packages[p.id] ? ' [config-files]' : ''}\n  ${p.description}`).join('\n'));
          }
          if (action === 'show' && args.length === 1) {
            const pkg = this.package(args[0]); return success(`Package: ${pkg.id}\nVersion: 0.1\nSection: ${pkg.category === 'driver' ? 'kernel' : 'utils'}\nDepends: ${pkg.dependencies.join(', ') || '(none)'}\nInstalled-Size: ${pkg.installedSizeBytes === null ? '按登记文件计量；游戏体积待配置' : humanBytes(pkg.installedSizeBytes)}\nDescription: ${pkg.description}`);
          }
          if (action === 'install' && args.length) {
            this.requireRoot(root); if (args.some(a => a.startsWith('-'))) return help(); const installed = this.install(args);
            return success(installed.length ? `Reading package lists… Done\nSource: file:/media/repository\n${installed.map(id => `Unpacking ${id} (0.1)…\nSetting up ${id} (0.1)…`).join('\n')}\n${installed.length} package(s) installed.` : 'All requested packages are already installed.', installed.includes('ok-desktop') ? 'GUI 软件已安装。输入 startx 启动图形会话。' : installed.includes('ok-net') ? '驱动文件已安装。sudo modprobe ok_net 可加载驱动。' : '安装完成。可以在图形会话的应用栏打开软件。');
          }
          if (['remove', 'purge'].includes(action ?? '') && args.length === 1) { this.requireRoot(root); this.remove(args[0], action === 'purge'); return success(`${action === 'purge' ? 'Purging' : 'Removing'} ${args[0]}… Done`, action === 'purge' ? '软件及其系统配置已移除；个人数据保留。' : '软件已移除，系统配置保留。apt purge 可清理配置。'); }
          return help();
        }
        case 'dpkg': {
          if (args[0] === '-l' && args.length === 1) return success('Status  Package\n' + Object.entries(this.state.packages).map(([id, p]) => `${p.status === 'installed' ? 'ii' : 'rc'}      ${id}`).join('\n'));
          if (args[0] === '-L' && args.length === 2) { const pkg = this.package(args[1]); if (!this.state.packages[pkg.id]) throw new Error(`${pkg.id} is not installed.`); return success(pkg.files.filter(f => this.state.nodes[f.path]).map(f => f.path).join('\n')); }
          return help();
        }
        case 'lsmod': return success('Module                  Size  Used by\n' + this.state.loadedDrivers.map(d => `${d.padEnd(24)}4096  0`).join('\n'));
        case 'modinfo': if (args[0] !== 'ok_net' || !this.installed('ok-net')) throw new Error('modinfo: ERROR: Module not found. Install ok-net first.'); return success(`filename: /lib/modules/${KERNEL_RELEASE}/kernel/drivers/net/ok_net.ko\nname: ok_net\ndescription: Terminal OK virtual ethernet driver\nlicense: GPL\nvermagic: ${KERNEL_RELEASE}`);
        case 'modprobe': {
          this.requireRoot(root); const remove = args[0] === '-r'; if (remove) args.shift(); if (args.length !== 1 || args[0] !== 'ok_net' || !this.installed('ok-net')) throw new Error(`modprobe: FATAL: Module not found in directory /lib/modules/${KERNEL_RELEASE}`);
          this.mutate(draft => { draft.loadedDrivers = remove ? [] : ['ok_net']; if (remove) { draft.ethernetUp = false; draft.ethernetAddress = null; delete draft.nodes['/sys/class/net/eth0']; } else putDirectory(draft, '/sys/class/net/eth0'); });
          return success('', remove ? '驱动已卸载；磁盘上的驱动文件仍保留。' : 'ok_net 已加载，eth0 已出现。sudo ip link set eth0 up 可启用接口。');
        }
        case 'ip': {
          if (args[0] === 'link' && args[1] === 'set' && args.length === 4) {
            this.requireRoot(root); if (args[2] !== 'eth0' || !this.hasEthernet) throw new Error('Cannot find device "eth0"'); if (!['up', 'down'].includes(args[3])) return help();
            this.state.ethernetUp = args[3] === 'up'; return success('', this.state.ethernetUp ? 'eth0 已启用。可用 ip addr 查看地址。' : 'eth0 已停用。');
          }
          if (args[0] === 'addr' && args[1] === 'add' && args[3] === 'dev' && args[4] === 'eth0' && args.length === 5) {
            this.requireRoot(root); if (!this.hasEthernet) throw new Error('Cannot find device "eth0"');
            if (!validCidr(args[2])) throw new Error('Invalid IPv4 address / prefix.'); this.state.ethernetAddress = args[2]; return success();
          }
          if (!['link', 'addr'].includes(args[0]) || args.length > 2 || (args[1] && args[1] !== 'show')) return help();
          return success(`1: lo: <LOOPBACK,UP> state UNKNOWN\n    link/loopback 00:00:00:00:00:00${args[0] === 'addr' ? '\n    inet 127.0.0.1/8 scope host lo' : ''}` + (this.hasEthernet ? `\n2: eth0: <BROADCAST${this.state.ethernetUp ? ',UP' : ''}> state ${this.state.ethernetUp ? 'UP' : 'DOWN'}\n    link/ether 02:00:00:00:00:01${args[0] === 'addr' && this.state.ethernetAddress ? `\n    inet ${this.state.ethernetAddress} scope global eth0` : ''}` : ''));
        }
        case 'systemctl': {
          const action = args[0], service = (args[1] ?? 'okb').replace(/\.service$/, '');
          if (!['okb', 'ok-desktop'].includes(service)) throw new Error(`Unit ${service}.service could not be found.`);
          const installed = service === 'okb' || this.installed('ok-desktop');
          if (!installed) throw new Error(`Unit ${service}.service could not be found.`);
          const running = service === 'okb' ? this.state.okbRunning : this.state.desktopRunning;
          if (action === 'status') return success(`● ${service}.service\n   Loaded: loaded\n   Active: ${running ? 'active (running)' : 'inactive (dead)'}`);
          if (!['start', 'stop', 'restart'].includes(action) || args.length !== 2) return help(); this.requireRoot(root);
          if (service === 'okb') this.state.okbRunning = action !== 'stop'; else this.state.desktopRunning = action !== 'stop';
          return success('', `${service} ${action === 'stop' ? '已停止' : '已启动'}。`);
        }
        case 'startx': if (!this.installed('ok-desktop')) throw new Error('startx: command not found. sudo apt install ok-desktop'); this.state.desktopRunning = true; return { ...success('Starting graphical session…\nDisplay :0 ready.', '图形会话已启动。下方终端与上方应用使用同一个系统。'), openApp: 'files' };
        case 'ok-browser': return this.open('browser'); case 'ok-comms': return this.open('comms'); case 'ok-platformer': return this.open('platformer');
        case 'okb': {
          if (!this.state.okbRunning) throw new Error('okb.service is inactive. sudo systemctl start okb');
          if (args[0] === 'status') return success(`Okb · local assistant\nService: active\nDirectory: ${this.state.cwd}\nDesktop: ${this.state.desktopRunning ? 'running' : 'inactive'}\nEthernet: ${this.networkReady ? 'configured' : this.hasEthernet ? 'driver loaded' : 'driver absent'}\nRoot disk: ${humanBytes(this.used)} / ${humanBytes(this.config.capacityBytes)}`, '我可以解释已实现的命令和当前系统状态。');
          if (!args.length || args[0] === 'help') return success(args[1] ? HELP[args[1]] ?? `没有 ${args[1]} 的帮助。` : 'Okb / 操作帮助\n\nhelp                所有命令\nls /                查看目录\ndf -h               查看磁盘\napt list            查看模块对应的软件包\nsudo apt install ok-desktop\nstartx              启动 GUI\n\n需要了解某条命令时，输入 okb help 命令名。', '我在这里。可以问我命令用法，或检查系统状态。');
          return failure('usage: okb help [command] | okb status');
        }
        default: return failure(`${command}: command not found. 输入 help 查看已实现的命令。`);
      }
    } catch (error) { return failure(error instanceof Error ? error.message : 'Unknown error'); }
  }
}

export function validCidr(value: string): boolean {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/.exec(value);
  return !!match && match.slice(1, 5).every(n => Number(n) <= 255) && Number(match[5]) <= 32;
}
