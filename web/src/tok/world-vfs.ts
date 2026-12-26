import { WORLD_TEXTS } from './world-texts.ts';
import type { VfsEntry } from './vfs.ts';

const WORLD_ROOT = 'c:\\User\\Home\\World';

export interface WorldFile {
  path: string;
  dir: string;
  name: string;
  entry: VfsEntry;
}

function makeTree() {
  const tree: Record<string, Record<string, VfsEntry>> = {
    'c:\\User\\Home': { World: { kind: 'dir' } },
    [WORLD_ROOT]: {},
  };
  const files: WorldFile[] = [];
  for (const [relative, content] of Object.entries(WORLD_TEXTS)) {
    const [category, ...nameParts] = relative.split('/');
    if (!category || nameParts.length === 0) continue;
    const name = nameParts.join('/');
    const dir = `${WORLD_ROOT}\\${category}`;
    tree[WORLD_ROOT][category] = { kind: 'dir' };
    tree[dir] ??= {};
    const fileName = name.replace(/\//g, '\\');
    const entry: VfsEntry = {
      kind: 'file',
      content,
      sizeKB: Math.max(1, Math.ceil(new TextEncoder().encode(content).length / 1024)),
    };
    tree[dir][fileName] = entry;
    files.push({ path: `${dir}\\${fileName}`, dir, name: fileName, entry });
  }
  return { tree, files };
}

const generated = makeTree();

export const WORLD_TREE = generated.tree;
export const WORLD_FILES = generated.files;
export const WORLD_DIRS = new Set(Object.keys(WORLD_TREE));

export function isWorldPath(path: string): boolean {
  return path === WORLD_ROOT || path.startsWith(`${WORLD_ROOT}\\`);
}
