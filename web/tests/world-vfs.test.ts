import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getEntries, runShellCommand } from '../src/tok/vfs.ts';
import { store } from '../src/tok/state.ts';

test('World资料库挂在Home下，并能通过cd/cat读取作者文本', () => {
  const previous = store.loop.cwd;
  store.loop.cwd = 'c:\\User\\Home';
  assert.equal(getEntries(store.loop.cwd).World?.kind, 'dir');

  const entered = runShellCommand('cd World');
  assert.equal(entered.enteredDir, 'c:\\User\\Home\\World');
  assert.ok(Object.keys(getEntries(store.loop.cwd)).length >= 9);

  const category = runShellCommand('cd 00_作者手稿原文');
  assert.equal(category.enteredDir, 'c:\\User\\Home\\World\\00_作者手稿原文');
  const read = runShellCommand('cat 01_whatis.txt');
  assert.equal(read.readFile, 'c:\\User\\Home\\World\\00_作者手稿原文\\01_whatis.txt');
  assert.match(read.output, /日常/);

  store.loop.cwd = previous;
});
