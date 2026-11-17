import { parseCommand } from './parser.ts';
import type { VirtualSystem } from '../game/system.ts';
import type { CommandResult } from '../game/types.ts';

const result = (text: string, ok = true): CommandResult => ({ ok, lines: [{ text, tone: ok ? 'normal' : 'error' }] });

/** Presentation commands share package state without invoking a host shell. */
export function executeTerminalCommand(system: VirtualSystem, source: string): CommandResult {
  let args: string[];
  try {
    const parsed = parseCommand(source);
    if (parsed.redirect) return system.execute(source);
    args = [...parsed.args];
  } catch { return system.execute(source); }
  if (args[0] === 'sudo') args.shift();
  const [command, ...parameters] = args;
  if (command === 'helloworld' && !parameters.length) return result('hello');
  if (command === 'help' && !parameters.length) return result([
    'sudo apt install ok-desktop', 'sudo apt install ok-platformer', 'run ok-platformer', 'apt list', 'helloworld', 'clear',
  ].join('\n'));
  const runCat = () => {
    if (!system.installed('ok-platformer')) return result('ok-platformer: not installed', false);
    const started = system.execute('startx');
    return started.ok ? system.open('platformer') : started;
  };
  if (command === 'run') return parameters.length === 1 && parameters[0] === 'ok-platformer'
    ? runCat() : result('usage: run ok-platformer', false);
  if (command === 'ok-platformer' && !parameters.length) return runCat();
  const executed = system.execute(source);
  if (!executed.ok) return executed;
  const installedCat = command === 'apt' && parameters[0] === 'install' && parameters.slice(1).includes('ok-platformer');
  if (installedCat) {
    const opened = runCat(); return { ...opened, lines: [...executed.lines, ...opened.lines] };
  }
  return executed;
}
