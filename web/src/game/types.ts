export type AppId = 'files' | 'browser' | 'comms' | 'platformer';
export type Tone = 'normal' | 'muted' | 'success' | 'warning' | 'error' | 'accent';
export interface OutputLine { text: string; tone?: Tone }
export interface VNode { kind: 'file' | 'directory' | 'symlink'; content: string; owner: 'root' | 'agent'; target?: string; sizeBytes?: number }
export interface PackageFile { path: string; content: string; config?: boolean }
export interface PackageDefinition { id: string; name: string; description: string; category: 'user' | 'driver'; dependencies: string[]; app?: AppId; files: PackageFile[]; installedSizeBytes: number | null }
export interface PackageState { status: 'installed' | 'config-files'; manual: boolean }
export interface Mail { id: number; from: string; to: string; text: string; timestamp: string }
export interface SystemState {
  version: 1; cwd: string; nodes: Record<string, VNode>; packages: Record<string, PackageState>;
  loadedDrivers: string[]; desktopRunning: boolean; ethernetUp: boolean; ethernetAddress: string | null;
  okbRunning: boolean;
}
export interface CommandResult { lines: OutputLine[]; clear?: boolean; openApp?: AppId; ok: boolean; hint?: string }
export interface DiskConfig { capacityBytes: number; blockSize: number; label: string }
