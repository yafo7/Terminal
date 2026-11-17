import { HOME } from '../content/system.ts';
import type { Mail, SystemState } from './types.ts';

export const MAILBOX_PATH = `${HOME}/.local/share/ok-comms/mailbox.json`;
export function readMailbox(state: SystemState): Mail[] {
  const file = state.nodes[MAILBOX_PATH]; if (!file) return [];
  try {
    if (file.kind !== 'file') throw new Error('not a file');
    const messages: unknown = JSON.parse(file.content);
    if (!Array.isArray(messages) || messages.length > 100) throw new Error('invalid messages');
    const ids = new Set<number>();
    for (const m of messages) {
      if (!m || !Number.isSafeInteger(m.id) || m.id < 1 || ids.has(m.id) || m.from !== 'agent@localhost' || m.to !== 'agent@localhost' || typeof m.text !== 'string' || m.text.length > 4000 || typeof m.timestamp !== 'string' || !Number.isFinite(Date.parse(m.timestamp))) throw new Error('invalid message');
      ids.add(m.id);
    }
    return messages as Mail[];
  } catch { throw new Error('本地邮箱文件格式无效。可在终端检查或删除 ~/.local/share/ok-comms/mailbox.json。'); }
}
