import { DISK } from '../content/system.ts';
import { PACKAGES } from '../content/modules/catalog.ts';
import { HOME } from '../content/system.ts';
import { diskUsed, pathOf } from '../game/filesystem.ts';
import { validCidr } from '../game/system.ts';
import type { SystemState } from '../game/types.ts';

export const STORAGE_KEY = 'terminal-ok.system.v1';
export function validateState(value: unknown): value is SystemState {
  if (!value || typeof value !== 'object') return false;
  const s = value as SystemState;
  if (s.version !== 1 || typeof s.cwd !== 'string' || !s.nodes || typeof s.nodes !== 'object' || Array.isArray(s.nodes) || !s.packages || typeof s.packages !== 'object' || Array.isArray(s.packages)) return false;
  for (const key of ['desktopRunning', 'ethernetUp', 'okbRunning'] as const) if (typeof s[key] !== 'boolean') return false;
  if (s.ethernetAddress !== null && (typeof s.ethernetAddress !== 'string' || !validCidr(s.ethernetAddress))) return false;
  if (!Array.isArray(s.loadedDrivers) || s.loadedDrivers.length > 1 || s.loadedDrivers.some(d => d !== 'ok_net')) return false;
  const entries = Object.entries(s.nodes); if (entries.length > 5000) return false;
  let textLength = 0;
  for (const [path, node] of entries) {
    if (!path.startsWith('/') || (pathOf(path, '/') !== path && !['/bin', '/lib'].includes(path)) || !node || typeof node !== 'object') return false;
    if (!['file', 'directory', 'symlink'].includes(node.kind) || !['root', 'agent'].includes(node.owner) || typeof node.content !== 'string') return false;
    if (node.kind === 'symlink' && !((path === '/bin' && node.target === '/usr/bin') || (path === '/lib' && node.target === '/usr/lib'))) return false;
    if (node.sizeBytes !== undefined && (!Number.isSafeInteger(node.sizeBytes) || node.sizeBytes < new TextEncoder().encode(node.content).length || node.sizeBytes > DISK.capacityBytes)) return false;
    textLength += node.content.length; if (textLength > 2_000_000) return false;
  }
  for (const dir of ['/', HOME, '/usr/bin', '/etc', '/var/lib/dpkg']) if (s.nodes[dir]?.kind !== 'directory') return false;
  if (s.nodes[s.cwd]?.kind !== 'directory') return false;
  for (const [id, p] of Object.entries(s.packages)) {
    const pkg = PACKAGES.find(item => item.id === id);
    if (!pkg || !p || !['installed', 'config-files'].includes(p.status) || typeof p.manual !== 'boolean') return false;
    if (p.status === 'installed' && (pkg.dependencies.some(dep => s.packages[dep]?.status !== 'installed') || pkg.files.some(f => s.nodes[f.path]?.kind !== 'file'))) return false;
  }
  if (s.desktopRunning && s.packages['ok-desktop']?.status !== 'installed') return false;
  if ((s.loadedDrivers.length || s.ethernetUp || s.ethernetAddress) && s.packages['ok-net']?.status !== 'installed') return false;
  if ((s.ethernetUp || s.ethernetAddress) && !s.loadedDrivers.length) return false;
  return diskUsed(s, DISK) <= DISK.capacityBytes;
}
export function loadSession(): { state?: SystemState; history: string[]; notice?: string } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY); if (!raw) return { history: [] };
    if (raw.length > 4_000_000) throw new Error('snapshot too large');
    const snapshot = JSON.parse(raw);
    if (!validateState(snapshot.state)) throw new Error('invalid state');
    const history = Array.isArray(snapshot.history) ? snapshot.history.filter((v: unknown) => typeof v === 'string' && v.length <= 8192).slice(-100) : [];
    return { state: snapshot.state, history, notice: '已恢复本地会话。' };
  } catch { return { history: [], notice: '本地会话无法恢复，已使用新会话。原存档未在读取时删除。' }; }
}
export function saveSession(state: SystemState, history: string[]): boolean {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ state, history: history.slice(-100) })); return true; } catch { return false; }
}
