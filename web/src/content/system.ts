import type { DiskConfig } from '../game/types.ts';

// Engineering preview value, not a finalized game capacity or balance parameter.
export const DISK: DiskConfig = { capacityBytes: 512 * 1024 * 1024, blockSize: 4096, label: '/dev/vda1' };
export const KERNEL_RELEASE = '6.6.0-ok';
export const HOME = '/home/agent';
export const OS_RELEASE = 'NAME="Terminal OK"\nID=terminal-ok\nID_LIKE=debian\nPRETTY_NAME="Terminal OK / prototype"\nVERSION_ID="0.1"\n';
