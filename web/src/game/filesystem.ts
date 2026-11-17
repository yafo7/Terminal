import { HOME, OS_RELEASE } from '../content/system.ts';
import type { DiskConfig, SystemState, VNode } from './types.ts';

export function pathOf(input: string, cwd = HOME): string {
  if (input === '~' || input.startsWith('~/')) input = HOME + input.slice(1);
  const parts = (input.startsWith('/') ? input : `${cwd}/${input}`).split('/');
  const resolved: string[] = [];
  for (const part of parts) { if (!part || part === '.') continue; if (part === '..') resolved.pop(); else resolved.push(part); }
  let path = '/' + resolved.join('/');
  for (const [alias, target] of [['/bin', '/usr/bin'], ['/lib', '/usr/lib']]) {
    if (path === alias || path.startsWith(alias + '/')) path = target + path.slice(alias.length);
  }
  return path;
}
export function parentOf(path: string): string { return path.slice(0, path.lastIndexOf('/')) || '/'; }
export function virtualMount(path: string): boolean {
  return ['/run', '/tmp', '/proc', '/sys', '/dev'].some(root => path === root || path.startsWith(root + '/'));
}
export function blockBytes(node: VNode, blockSize: number): number {
  if (node.kind === 'directory') return blockSize;
  if (node.kind === 'symlink') return 0;
  const size = node.sizeBytes ?? new TextEncoder().encode(node.content).length;
  return Math.ceil(size / blockSize) * blockSize;
}
export function diskUsed(state: SystemState, config: DiskConfig): number {
  return Object.entries(state.nodes).reduce((total, [path, node]) => total + (virtualMount(path) ? 0 : blockBytes(node, config.blockSize)), 0);
}
export function treeBytes(state: SystemState, path: string, config: DiskConfig): number {
  return Object.entries(state.nodes).reduce((total, [key, node]) => total + ((key === path || key.startsWith(path === '/' ? '/' : path + '/')) && !virtualMount(key) ? blockBytes(node, config.blockSize) : 0), 0);
}
export function putDirectory(state: SystemState, path: string, owner: 'root' | 'agent' = 'root'): void {
  if (state.nodes[path]) { if (state.nodes[path].kind !== 'directory') throw new Error(`${path}: Not a directory`); return; }
  if (path !== '/') putDirectory(state, parentOf(path), owner);
  state.nodes[path] = { kind: 'directory', content: '', owner };
}
export function putFile(state: SystemState, path: string, content: string, owner: 'root' | 'agent' = 'root'): void {
  if (state.nodes[path]?.kind === 'directory') throw new Error(`${path}: Is a directory`);
  putDirectory(state, parentOf(path), owner);
  state.nodes[path] = { kind: 'file', content, owner };
}
export function createState(): SystemState {
  const state: SystemState = { version: 1, cwd: HOME, nodes: {}, packages: {}, loadedDrivers: [], desktopRunning: false,
    ethernetUp: false, ethernetAddress: null, okbRunning: true };
  for (const dir of ['/', '/usr/bin', '/usr/lib', '/usr/share/doc', '/usr/share/applications', '/etc', '/var/lib/dpkg', '/var/cache/apt/archives', '/var/log', HOME, '/run', '/tmp', '/proc', '/sys/class/net/lo', '/dev', '/media/repository']) putDirectory(state, dir);
  state.nodes[HOME].owner = 'agent';
  for (const [path, target] of [['/bin', '/usr/bin'], ['/lib', '/usr/lib']]) state.nodes[path] = { kind: 'symlink', content: '', owner: 'root', target };
  putFile(state, '/etc/os-release', OS_RELEASE);
  putFile(state, '/etc/hostname', 'terminal-ok\n');
  putFile(state, '/etc/fstab', '/dev/vda1 / ext4 defaults 0 1\ntmpfs /tmp tmpfs defaults 0 0\ntmpfs /run tmpfs defaults 0 0\nproc /proc proc defaults 0 0\nsysfs /sys sysfs defaults 0 0\n');
  putFile(state, '/etc/apt/sources.list', 'deb file:/media/repository stable main\n');
  putFile(state, '/usr/share/doc/terminal-ok.txt', 'Terminal OK\n\nhelp                 查看命令\nls /                 查看目录\ndf -h                查看系统盘\napt list             查看软件包\nsudo apt install ok-desktop\nstartx               启动图形会话\nokb help             与 Okb 交互\n\n本地软件源：/media/repository\n');
  putFile(state, '/var/lib/dpkg/status', '');
  putFile(state, `${HOME}/README.txt`, '欢迎使用 Terminal OK。\n\nOkb 提供当前系统的操作帮助。\n输入 help 查看命令，输入 okb help 查看帮助。\n输入 cat /usr/share/doc/terminal-ok.txt 查看系统说明。\n', 'agent');
  putFile(state, '/proc/modules', '');
  return state;
}
export function humanBytes(bytes: number): string {
  if (bytes === 0) return '0';
  const units = ['B', 'K', 'M', 'G']; let n = bytes, index = 0;
  while (n >= 1024 && index < units.length - 1) { n /= 1024; index++; }
  return `${n >= 10 || index === 0 ? Math.ceil(n) : n.toFixed(1)}${units[index]}`;
}
