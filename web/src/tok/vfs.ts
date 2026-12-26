// Virtual filesystem & Linux command engine for Terminal tutorial (@Navi c:\User\...).
import { store, MODULE_INFO, DISK_TOTAL_MB, type ModuleId } from './state.ts';
import { sudoReply } from './sudo.ts';
import { WORLD_DIRS, WORLD_TREE } from './world-vfs.ts';

export interface VfsEntry {
  kind: 'dir' | 'file' | 'exec';
  content?: string;
  sizeKB?: number;
}

const BASE_TREE: Record<string, Record<string, VfsEntry>> = {
  'c:\\User': {
    Home: { kind: 'dir' },
  },
  'c:\\User\\Home': {
    WorkSpace: { kind: 'dir' },
    'readme.txt': {
      kind: 'file',
      sizeKB: 1,
      content: 'ls / cd / cat / mv / help',
    },
  },
  'c:\\User\\Home\\WorkSpace': {
    'conference.txt': {
      kind: 'file',
      sizeKB: 2,
      content:
        '[conference.txt]\n' +
        'MOUNT : c:\\User\\Home\\WorkSpace\n' +
        'OWNER : @Navi',
    },
  },
};

export interface ShellOutcome {
  output: string;
  cmd: string;
  args: string[];
  listedDir?: string;
  enteredDir?: string;
  readFile?: string;
  triedMv?: boolean;
  triedSudo?: boolean;
  isError?: boolean;
}

export function escHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function getEntries(dir: string): Record<string, VfsEntry> {
  const base = {
    ...(BASE_TREE[dir] ?? {}),
    ...(WORLD_TREE[dir] ?? {}),
  };
  if (dir === 'c:\\User\\Home\\WorkSpace') {
    for (const mod of store.loop.installed) {
      base[mod] = { kind: 'exec', sizeKB: MODULE_INFO[mod].sizeMB * 1024 };
    }
  }
  return base;
}

export function normalizeDirName(seg: string): string {
  if (seg.toLowerCase() === 'workplace' || seg.toLowerCase() === 'workspace') return 'WorkSpace';
  if (seg.toLowerCase() === 'home') return 'Home';
  if (['world', 'world_texts', 'world-texts', 'archive', 'archives'].includes(seg.toLowerCase())) return 'World';
  return seg;
}

export function resolveDir(cwd: string, target: string): string | null {
  if (!target || target === '~') return 'c:\\User\\Home';
  if (target === '/' || target === '\\') return 'c:\\User';
  const parts =
    target.startsWith('c:') || target.startsWith('C:')
      ? target.replace(/\//g, '\\').split('\\').filter(Boolean)
      : [...cwd.split('\\').filter(Boolean), ...target.replace(/\//g, '\\').split('\\').filter(Boolean)];

  const stack: string[] = [];
  for (const raw of parts) {
    if (raw === '.') continue;
    if (raw === '..') {
      if (stack.length > 2) stack.pop();
      continue;
    }
    if (stack.length === 0 && raw.toLowerCase() === 'c:') {
      stack.push('c:');
    } else if (stack.length === 1 && raw.toLowerCase() === 'user') {
      stack.push('User');
    } else {
      stack.push(normalizeDirName(raw));
    }
  }
  const path = stack.join('\\');
  return path in BASE_TREE || WORLD_DIRS.has(path) ? path : null;
}

export function findFileInDir(dir: string, rawName: string): { name: string; entry: VfsEntry } | null {
  const entries = getEntries(dir);
  const clean = rawName.replace(/^\.[\\/]/, '');
  for (const [k, v] of Object.entries(entries)) {
    if (k.toLowerCase() === clean.toLowerCase()) return { name: k, entry: v };
  }
  return null;
}

export function getPrompt(): string {
  return `@Navi ${store.loop.cwd}>`;
}

export function formatHelpText(): string {
  return [
    '可用指令列表：',
    '  ls            观察当前目录',
    '  cd <dir>      前往目录',
    '  cat <file>    阅读文件',
    '  mv <a> <b>    移动文件',
    '  pwd           查看当前路径',
    '  rm / mkdir / touch / grep / find / ps / top / kill / df / tar',
    '  Install <模块> 安装模块（InterNet / EyEball / InterTime）',
    '  ./<模块>      运行模块',
    '  clear / help  清屏 / 帮助',
  ].join('\n');
}

export function runShellCommand(rawLine: string): ShellOutcome {
  const tokens = rawLine.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return { output: '', cmd: '', args: [] };

  const rawCmd = tokens[0];
  const cmd = rawCmd.toLowerCase();
  const args = tokens.slice(1);
  const cwd = store.loop.cwd;

  if (cmd === 'sudo') {
    return {
      output: '<span class="t-navi">'+sudoReply+'</span>',
      cmd: 'sudo',
      args,
      triedSudo: true,
    };
  }

  if (cmd === 'help') return { output: escHtml(formatHelpText()), cmd: 'help', args };
  if (cmd === 'pwd') return { output: escHtml(cwd), cmd: 'pwd', args };
  if (cmd === 'whoami') return { output: '@Navi', cmd: 'whoami', args };

  if (cmd === 'ls') {
    const targetDir = args.find(a => !a.startsWith('-'));
    const dir = targetDir ? resolveDir(cwd, targetDir) : cwd;
    if (!dir) {
      return { output: `ls: cannot access '${escHtml(targetDir ?? '')}': No such file or directory`, cmd: 'ls', args, isError: true };
    }
    const entries = getEntries(dir);
    const items = Object.entries(entries).map(([name, e]) => {
      if (e.kind === 'dir') return `<span class="t-dir">${escHtml(name)}/</span>`;
      if (e.kind === 'exec') return `<span class="t-exec">${escHtml(name)}*</span>`;
      return `<span class="t-file">${escHtml(name)}</span>`;
    });
    return { output: items.join('    '), cmd: 'ls', args, listedDir: dir };
  }

  if (cmd === 'cd') {
    const next = resolveDir(cwd, args[0] ?? '~');
    if (!next) return { output: `cd: ${escHtml(args[0] ?? '')}: No such file or directory`, cmd: 'cd', args, isError: true };
    store.loop.cwd = next;
    store.save();
    return { output: '', cmd: 'cd', args, enteredDir: next };
  }

  if (cmd === 'cat') {
    if (args.length === 0) return { output: 'cat: missing file operand', cmd: 'cat', args, isError: true };
    const hit = findFileInDir(cwd, args[0]);
    if (!hit) return { output: `cat: ${escHtml(args[0])}: No such file or directory`, cmd: 'cat', args, isError: true };
    if (hit.entry.kind === 'dir') return { output: `cat: ${escHtml(hit.name)}: Is a directory`, cmd: 'cat', args, isError: true };
    if (hit.entry.kind === 'exec') return { output: `cat: ${escHtml(hit.name)}: binary module`, cmd: 'cat', args };
    return { output: escHtml(hit.entry.content ?? ''), cmd: 'cat', args, readFile: `${cwd}\\${hit.name}` };
  }

  if (cmd === 'mv') {
    if (args.length === 0) return { output: 'mv: missing file operand', cmd: 'mv', args, isError: true };
    return {
      output: `<span class="t-err">mv: cannot move '${escHtml(args[0])}': Permission denied</span>`,
      cmd: 'mv',
      args,
      triedMv: true,
      isError: true,
    };
  }

  if (cmd === 'rm' || cmd === 'mkdir' || cmd === 'touch' || cmd === 'tar') {
    return {
      output: `<span class="t-err">${escHtml(cmd)}: Permission denied</span>`,
      cmd,
      args,
      isError: true,
    };
  }

  if (cmd === 'grep' || cmd === 'greg') {
    if (args.length < 2) return { output: 'usage: grep <pattern> <file>', cmd: 'grep', args };
    const hit = findFileInDir(cwd, args[1]);
    if (!hit || !hit.entry.content) return { output: `grep: ${escHtml(args[1])}: No such file`, cmd: 'grep', args, isError: true };
    const matched = hit.entry.content.split('\n').filter(l => l.toLowerCase().includes(args[0].toLowerCase()));
    return { output: escHtml(matched.join('\n') || '(no match)'), cmd: 'grep', args };
  }

  if (cmd === 'find') {
    const query = args[0]?.toLowerCase() ?? '';
    const lines: string[] = [];
    const dirs = new Set([...Object.keys(BASE_TREE), ...Object.keys(WORLD_TREE)]);
    for (const dir of dirs) {
      const entries = getEntries(dir);
      if (!query || dir.toLowerCase().includes(query)) lines.push(dir);
      for (const name of Object.keys(entries)) {
        const full = `${dir}\\${name}`;
        if (!query || full.toLowerCase().includes(query)) lines.push(full);
      }
    }
    return { output: escHtml(lines.join('\n')), cmd: 'find', args };
  }

  if (cmd === 'ps' || cmd === 'top') {
    const rows = [
      'PID   USER    STAT   CMD',
      '0001  @Navi   RUN    terminal-ok',
      ...store.loop.installed.map((m, i) => `000${i + 2}  @Navi   IDLE   ./${m}`),
    ];
    return { output: escHtml(rows.join('\n')), cmd: 'ps', args };
  }

  if (cmd === 'kill') return { output: 'kill: Operation not permitted', cmd: 'kill', args, isError: true };

  if (cmd === 'df') {
    const used = store.diskUsedMB();
    const avail = Math.max(0, DISK_TOTAL_MB - used);
    const pct = Math.round((used / DISK_TOTAL_MB) * 100);
    return {
      output: escHtml(
        `Filesystem      Size  Used  Avail  Use%  Mounted on\n` +
          `/dev/workspace   ${DISK_TOTAL_MB}M   ${String(used).padStart(2)}M    ${String(avail).padStart(2)}M   ${String(pct).padStart(3)}%  c:\\User`
      ),
      cmd: 'df',
      args,
    };
  }

  return {
    output: `${escHtml(rawCmd)}: command not found`,
    cmd: rawCmd,
    args,
    isError: true,
  };
}

export function matchModuleName(raw: string): ModuleId | null {
  const low = raw.trim().replace(/^\.[\\/]/, '').toLowerCase();
  const list: ModuleId[] = ['InterNet', 'EyEball', 'InterTime', 'NotE'];
  return list.find(m => m.toLowerCase() === low) ?? null;
}
