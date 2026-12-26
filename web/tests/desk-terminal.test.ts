import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wrap, caretAt, commandPrefix, COLS } from '../desk3d/phosphor.ts';
import { formatHelpText } from '../src/tok/vfs.ts';

const run=(text:string)=>({text,ink:'white'});
const lines=(text:string)=>wrap([run(text)]).map(row=>row.cells.map(c=>c.char).join(''));

test('CRT fits the original shell help above the prompt and wraps filenames as a unit',()=>{
  const help=lines(formatHelpText());
  assert.ok(help.length<=12);
  for(const name of ['InterNet','EyEball','InterTime'])assert.ok(help.some(line=>line.includes(name)));
  const prefix=' '.repeat(COLS-3);
  assert.deepEqual(lines(prefix+'conference.txt'),[prefix,'conference.txt']);
  assert.deepEqual(lines('x'.repeat(COLS+1)),['x'.repeat(COLS),'x']);
});

test('keep Chinese closing punctuation with the preceding character across ink changes',()=>{
  const before='中'.repeat(COLS/2-1);
  const rows=wrap([run(before+'文'),{text:'。',ink:'amber'}]);
  assert.equal(rows.length,2);
  assert.deepEqual(rows[1].cells.map(c=>[c.x,c.char,c.ink]),[[0,'文','white'],[2,'。','amber']]);
  assert.deepEqual(lines('中\r\n\n文'),['中','','文']);
});

test('native UTF-16 cursor offsets track grapheme clusters, selections and wrapping',()=>{
  const rows=wrap([run('a🖥️'),{...run('中'),selected:true},run('cd')]);
  assert.deepEqual(caretAt(rows,4),{row:0,col:3});
  assert.deepEqual(caretAt(rows,5),{row:0,col:5});
  assert.deepEqual(caretAt(rows,7),{row:0,col:7});
  assert.ok(rows[0].cells[2].selected);
  const full='x'.repeat(COLS);
  assert.deepEqual(caretAt(wrap([run(full)]),full.length),{row:1,col:0});
  const prompt=commandPrefix('>'.repeat(25),'cat conference.txt');
  assert.ok(prompt.endsWith('\n'));
  assert.deepEqual(caretAt(wrap([run(prompt),run('cat conference.txt')]),prompt.length),{row:1,col:0});
  assert.equal(commandPrefix('>','ls'),'> ');
});
