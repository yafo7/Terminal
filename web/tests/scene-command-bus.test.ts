import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SceneCommandBus, type SceneAction, type SceneKey } from '../desk3d/scene-command-bus.ts';
import { PUZZLE_CONFIG as puzzle } from '../desk3d/puzzleConfig.ts';

function harness(options: Partial<ConstructorParameters<typeof SceneCommandBus>[0]> = {}) {
  let scene: SceneKey = 'Lab';
  const output: Array<{ command: string; reply: string; description: string }> = [];
  const actions: SceneAction[] = [];
  const selected: number[] = [];
  const bus = new SceneCommandBus({
    ids: { room: 1, cabinet: 2, lab: 3, workbench: 4, bookshelf: 5, studio: 6 },
    getScene: () => scene,
    select: id => {
      selected.push(id);
      if (id === 1 || id === 2) scene = id === 2 ? 'Room' : 'Room';
      if (id === 3 || id === 4 || id === 5) scene = 'Lab';
      if (id === 6) scene = 'Studio';
    },
    action: action => {
      actions.push(action);
      return undefined;
    },
    present: frame=>output.push(frame),
    ...options,
  });
  return { bus, output, actions, selected, setScene: (next: SceneKey) => { scene = next; } };
}

test('two-stage phone entry is never discarded by the single-action timer',()=>{
  const h=harness();
  h.setScene('Room');
  h.bus.handle('run phone');
  h.bus.update(performance.now()+60000);
  h.bus.handle('run cup');
  assert.equal(h.output.at(-1)?.reply,'phone: invalid number');
  h.bus.handle('11098');
  assert.equal(h.selected.at(-1),3);
});

test('controller waits indefinitely and rejects unrelated commands until a yes/no answer',t=>{
  let now=0;
  t.mock.method(performance,'now',()=>now);
  const h=harness({recordPlaying:()=>true});
  h.bus.handle('run controller');
  h.bus.update(now+=60000);
  assert.equal(h.output.at(-1)?.command,'run controller');
  assert.equal(h.bus.controllerActive,true);
  h.bus.handle('pwd');
  assert.equal(h.output.at(-1)?.reply,'controller: expected y/n');
  h.bus.update(now+=60000);
  assert.equal(h.bus.controllerActive,true);
  assert.equal(h.actions.length,0);
  h.bus.handle('yes');
  assert.equal(h.bus.controllerActive,false);
  assert.deepEqual(h.actions.at(-1)?.args,['no']);
  h.bus.update(now+=60000);
  assert.equal(h.output.at(-1)?.command,'yes');
  h.bus.handle('run controller');
  h.bus.update(now+=60000);
  h.bus.handle('n');
  assert.equal(h.bus.controllerActive,false);
  assert.equal(h.actions.length,1);
});

test('only standalone one-shot runs expire in Room, Lab and Studio',t=>{
  let now=0;
  t.mock.method(performance,'now',()=>now);
  for(const scene of ['Room','Lab','Studio'] as const){
    const h=harness();
    h.setScene(scene);
    h.bus.handle('run computer');
    h.bus.update(now+=2999);
    assert.equal(h.output.at(-1)?.command,'run computer');
    h.bus.update(++now);
    assert.equal(h.output.at(-1)?.command,'');
    h.bus.handle('run computer');
    h.bus.handle('pwd');
    h.bus.update(now+=6000);
    assert.equal(h.output.at(-1)?.command,'pwd');
  }
  const h=harness();
  h.bus.handle('mv rain_window.mp4 dvd');
  for(const device of ['player','dvd']){
    h.bus.handle('run '+device);
    h.bus.update(now+=60000);
    assert.equal(h.output.at(-1)?.command,'run '+device);
    assert.equal(h.actions.at(-1)?.target,device);
  }
});

test('an earlier timer cannot clear a two-stage prompt or its answer',t=>{
  let now=0;
  t.mock.method(performance,'now',()=>now);
  for(const [scene,device,answer] of [
    ['Room','phone','11098'],['Lab','radio','FM97.5'],['Lab','mic','draw ur dream'],
    ['Lab','board','drafting1'],['Studio','easel','diary.txt'],['Studio','radio','FM97.5']
  ] as const){
    const h=harness();
    h.setScene(scene);
    h.bus.handle('run computer');
    h.bus.handle('run '+device);
    h.bus.update(now+=60000);
    assert.equal(h.output.at(-1)?.command,'run '+device);
    h.bus.handle(answer);
    h.bus.update(now+=60000);
    assert.equal(h.output.at(-1)?.command,answer);
    assert.doesNotMatch(h.output.at(-1)?.reply??'',/command not found/);
    if(device==='board'){
      // With a drawing already in place this same command is a one-shot.
      h.bus.handle('run board');
      h.bus.update(now+=3000);
      assert.equal(h.output.at(-1)?.command,'');
    }
  }
});

test('inspection accepts both exit spellings and blocks replacement until exit',()=>{
  const h=harness({viewing:()=>true});
  h.bus.handle('run phone');
  assert.equal(h.actions.length,0);
  for(const line of ['q','quit']){
    h.bus.handle(line);
    assert.equal(h.actions.at(-1)?.kind,'quit');
    assert.equal(h.output.at(-1)?.command,line);
  }
});

test('the Lab note is written in place and read without entering prop inspection', () => {
  const ink: string[] = [];
  const h = harness({ initialNote: '0007', writeNote: value => ink.push(value) });
  h.bus.handle('cat note.txt');
  assert.equal(h.output.at(-1)?.description, '0007');
  h.bus.handle('echo 82460 > note');
  assert.equal(h.output.at(-1)?.reply, '[ok] note 已写入');
  h.bus.visit(4);
  h.bus.handle('cat note');
  assert.equal(h.output.at(-1)?.description, '82460');
  h.bus.handle('echo "00 12345678901234" > note');
  h.bus.handle('cat note.txt');
  assert.equal(h.output.at(-1)?.description, '00 123456789012');
  h.bus.handle('echo > note');
  h.bus.handle('cat note');
  assert.match(h.output.at(-1)?.description ?? '', /echo/);
  assert.deepEqual(ink, ['82460', '00 123456789012', '']);
  assert.deepEqual(h.actions, []);
  h.bus.handle('run radio');
  assert.equal(h.bus.reception, 'search');
});

test('radio display follows valid pairs, preserves the dial on cancellation and survives camera changes', () => {
  const {bus} = harness({expectedRadioFrequency:'0720,98.5'});
  const dial = () => [bus.radioChannel, bus.reception];
  assert.deepEqual(dial(), ['', 'idle']);
  bus.handle('run radio');
  bus.handle('1234');
  assert.deepEqual(dial(), ['', 'search']);
  bus.handle('0720,98.0');
  assert.deepEqual(dial(), ['0720,98.0', 'noise']);
  bus.handle('run radio');
  bus.handle('720,');
  assert.deepEqual(dial(), ['0720,98.0', 'search']);
  bus.handle('quit');
  assert.deepEqual(dial(), ['0720,98.0', 'noise']);
  bus.handle('run radio');
  bus.handle('0720,98.5');
  bus.visit(4);
  bus.visit(3);
  assert.deepEqual(dial(), ['0720,98.5', 'tuned']);
});

test('radio and mic use the authored station and switch only after a correct pair', () => {
  const h = harness();
  h.bus.handle('run radio');
  h.bus.handle('93.4');
  assert.equal(h.output.at(-1)?.reply, '[error] 频道错误');
  h.bus.handle('run mic');
  h.bus.handle('draw ur dream');
  assert.equal(h.output.at(-1)?.reply, '[error] 频道错误');
  h.bus.handle('run radio');
  h.bus.handle('FM97.5');
  assert.equal(h.output.at(-1)?.reply, '[ok] 频道已调谐');
  h.bus.handle('run mic');
  h.bus.handle('draw ur dream');
  assert.equal(h.output.at(-1)?.reply, '[ok] 播报内容已提交');
  assert.equal(h.selected.at(-1), 6);
});

test('mic rejects an incorrect authored phrase after a tuned channel', () => {
  const h = harness();
  h.bus.handle('run radio');
  h.bus.handle('FM97.5');
  h.bus.handle('run mic');
  h.bus.handle('something_else.txt');
  assert.equal(h.output.at(-1)?.reply, '[error] 内容错误');
  assert.equal(h.selected.length, 0);
});

test('board stays lit through selection and invalid input, then quits without unloading the sheet',t=>{
  let now=0;
  t.mock.method(performance,'now',()=>now);
  const {bus,output,actions}=harness();
  bus.handle('cd workbench/drafting-board');
  assert.equal(bus.boardActive,false);
  bus.handle('run board');
  bus.update(now+=9000);
  assert.ok(bus.boardActive&&bus.awaitingAnswer);
  bus.handle('missing-drawing');
  assert.ok(bus.boardActive&&bus.awaitingAnswer);
  bus.handle('q');
  assert.ok(!bus.boardActive&&!bus.awaitingAnswer);

  bus.handle('run board');
  bus.handle('drafting1');
  bus.update(now+=10000);
  assert.ok(bus.boardActive&&!bus.awaitingAnswer);
  assert.equal(actions.at(-1)?.placingDrawing,true);
  assert.doesNotMatch(output.at(-1)?.description??'',/待机|二维码/);
  bus.handle('quit');
  assert.equal(bus.boardActive,false);
  bus.handle('run board');
  assert.deepEqual(actions.at(-1)?.args,['drafting1']);
  assert.ok(!actions.at(-1)?.placingDrawing);
  bus.update(now+=2000);
  bus.handle('ls');
  bus.update(now+=999);
  assert.ok(bus.boardActive&&!bus.awaitingAnswer);
  bus.update(++now);
  assert.equal(bus.boardActive,false);
  assert.equal(output.at(-1)?.command,'ls');
});

test('leaving the board and resetting the loop clear active and pending light states',()=>{
  const {bus}=harness();
  bus.handle('cd workbench/drafting-board');
  bus.handle('run board');
  bus.handle('drafting1');
  assert.equal(bus.boardActive,true);
  bus.handle('cd ..');
  assert.equal(bus.boardActive,false);
  bus.handle('run board');
  assert.ok(bus.boardActive&&!bus.awaitingAnswer);
  bus.resetFiles();
  assert.equal(bus.boardActive,false);
  bus.handle('run board');
  assert.ok(bus.boardActive&&bus.awaitingAnswer);
  bus.resetFiles();
  assert.ok(!bus.boardActive&&!bus.awaitingAnswer);
});

test('board supports both mv placement and the run board follow-up prompt', () => {
  const h = harness();
  h.bus.handle('run board');
  assert.match(h.output.at(-1)?.description ?? '', /图纸名/);
  h.bus.handle('drafting1');
  assert.equal(h.output.at(-1)?.reply, '[ok] 图纸已放置');
  assert.deepEqual(h.actions.at(-1)?.args, ['drafting1']);

  h.setScene('Studio');
  for(const line of ['run easel','2026-12-25','mv dream.png sketchbook','cat easel','yes','mv dream.png cb2-2'])h.bus.handle(line);
  h.setScene('Lab');
  h.bus.handle('cd /bookshelf/x02-y02');
  assert.ok(!h.bus.entries().includes('dream.png'));
  h.bus.handle('cd cb2-2');
  h.bus.handle('mv dream.png board');
  assert.equal(h.bus.boardActive,false);
  h.bus.handle('run board');
  assert.equal(h.bus.boardActive,true);
  assert.equal(h.output.at(-1)?.reply, '[ok] 拓图板已点亮');
  assert.match(h.output.at(-1)!.description,/drafting1.*dream.png/);
  assert.equal(h.bus.revealingCode,false);
  h.bus.handle('dream');
  assert.equal(h.bus.revealingCode,true);
  assert.deepEqual(h.actions.at(-1)?.args, ['dream.png']);
});

test('player and DVD enforce their authored media extensions and single-slot rule', () => {
  const h = harness();
  h.bus.handle('mv note.txt player');
  assert.equal(h.output.at(-1)?.reply, '[error] 格式不支持');
  h.bus.handle('mv song.mp3 player');
  assert.equal(h.output.at(-1)?.reply, '[ok] 已移动对象');
  h.bus.handle('mv other.mp3 player');
  assert.equal(h.output.at(-1)?.reply, '[error] 设备已占用');
  h.bus.handle('mv track.mp3 cd-player');
  assert.equal(h.output.at(-1)?.reply,'[error] 格式不支持');
  h.bus.handle('mv clip.mp4 dvd');
  assert.match(h.output.at(-1)!.reply,/No such/);
  h.bus.handle('mv seaside_1998.mp4 dvd');
  assert.equal(h.output.at(-1)?.reply, '[ok] 已移动对象');
  h.bus.handle('mv clip2.mp4 Lab:/Workbench/DVD/');
  assert.equal(h.output.at(-1)?.reply,'[error] 设备已占用');
  h.bus.handle('mv clip2.mp4 cdplayer');
  assert.equal(h.output.at(-1)?.reply,'[error] 设备已占用');
});

test('the archive groups five cells per cabinet in the new page order',()=>{
  const h=harness();
  h.setScene('Room');
  h.bus.handle('cd file-cabinet');
  assert.equal(h.selected.at(-1),2);
  h.bus.handle('ls');
  const rows=h.output.at(-1)!.reply.split('\n');
  assert.equal(rows.length,4);
  for(const [row,line] of rows.entries()){
    assert.deepEqual(line.trim().split(/\s+/),[1,2,3,4,5].map(slot=>`cb${row+1}-${slot}/`));
  }
  h.bus.handle('cd cb3-2');
  assert.equal(h.output.at(-1)?.reply,'permission denied');
  assert.equal(h.bus.cwd,'Room:/fileroom');
  h.bus.handle('cd cb4-2');
  assert.equal(h.actions.at(-1)?.target,'cb4-2');
  h.bus.handle('ls');
  assert.match(h.output.at(-1)!.reply,/20c_broadcast\.txt/);
  h.bus.handle('cd ..');
  assert.equal(h.bus.cwd,'Room:/fileroom');
  h.bus.handle('cd ..');
  assert.equal(h.selected.at(-1),1);
  assert.equal(h.bus.cwd,'Room:/');
});

test('cross-room moves are reflected by the destination directory listing', () => {
  const h = harness();
  h.setScene('Lab');
  h.bus.handle('mv key.obj cb2-2');
  h.setScene('Room');
  h.bus.handle('cd file-cabinet');
  h.bus.handle('cd cb2-2');
  h.bus.handle('ls');
  assert.match(h.output.at(-1)?.reply ?? '', /key\.obj/);

  h.setScene('Studio');
  for(const line of ['run easel','2026-12-25.txt','mv dream.png sketchbook','cat easel','y'])h.bus.handle(line);
  assert.equal(h.bus.cwd,'Room:/fileroom/cb4-1/sketchbook');
  assert.deepEqual(h.bus.entries(),[...puzzle.portfolio,'dream.png']);
  h.bus.handle('q');
  assert.equal(h.bus.cwd,'Room:/fileroom/cb4-1/sketchbook');
  h.bus.handle('cat dream.png');
  assert.equal(h.actions.at(-1)?.paper?.name,'dream.png');
  h.bus.handle('quit');
  assert.equal(h.bus.cwd,'Room:/fileroom/cb4-1/sketchbook');
  assert.deepEqual(h.bus.entries(),[...puzzle.portfolio,'dream.png']);
  h.bus.handle('mv dream.png cb2-2');
  assert.deepEqual(h.actions.at(-1)?.paper,{
    name:'dream.png',from:'Room:/fileroom/cb4-1/sketchbook',to:'Room:/fileroom/cb2-2'
  });
  assert.deepEqual(h.bus.entries(),puzzle.portfolio);
  const count=h.actions.length;
  h.bus.handle('mv dream.png cb2-2');
  assert.equal(h.actions.length,count);
  h.setScene('Lab');
  h.bus.handle('cd Bookshelf');
  h.bus.handle('cd /bookshelf/x02-y02');
  assert.ok(!h.bus.entries().includes('dream.png'));
  h.bus.handle('cd cb2-2');
  h.bus.handle('ls');
  assert.match(h.output.at(-1)?.reply ?? '', /dream/);
});

test('the target bookshelf entry exposes the authored physical address', () => {
  const h = harness();
  h.setScene('Lab');
  h.bus.handle('cd Bookshelf');
  h.bus.handle('cd x07-y03');
  h.bus.handle('cat 4.txt');
  assert.match(h.output.at(-1)?.description ?? '', /114514/);
  assert.equal(h.actions.at(-1)?.target, 'x07-y03-4');
});

test('the target bookshelf coordinate also works as a direct cat argument', () => {
  const h = harness();
  h.setScene('Lab');
  h.bus.handle('cd Bookshelf');
  h.bus.handle('cat x07-y03-4');
  assert.match(h.output.at(-1)?.description ?? '', /114514/);
  assert.equal(h.actions.at(-1)?.target, 'x07-y03-4');
});

test('del all can enforce an author-provided physical address', () => {
  const h = harness({ expectedPhysicalAddress: 'PHYS-42' });
  h.setScene('Room');
  h.bus.handle('del all');
  h.bus.handle('wrong');
  assert.equal(h.output.at(-1)?.reply, 'del: address mismatch');
  h.bus.handle('PHYS-42');
  assert.equal(h.output.at(-1)?.reply, '[ok] 404 Not Found');
});

test('unknown commands are rendered in the three-region terminal instead of falling through', () => {
  const h = harness();
  assert.equal(h.bus.handle('whoami'), true);
  assert.equal(h.output.at(-1)?.reply, 'bash: whoami: command not found');
});

test('the mic remains open until an answer, cancellation or a camera change',()=>{
  const {bus}=harness();
  assert.equal(bus.microphoneActive,false);
  for(const answer of ['q','quit','draw ur dream']){
    bus.handle('run mic');
    bus.update(performance.now()+60000);
    assert.equal(bus.microphoneActive,true);
    bus.handle(answer);
    assert.equal(bus.microphoneActive,false);
  }
  bus.handle('run radio');
  bus.handle('FM97.5');
  bus.handle('run mic');
  bus.handle('wrong.txt');
  assert.equal(bus.microphoneActive,false);
  bus.handle('run mic');
  bus.visit(4);
  assert.equal(bus.microphoneActive,false);
});

test('only the correct mic submission requests the split voice during scene change', () => {
  const calls:unknown[]=[];
  const h=harness({select:(id,mode)=>calls.push([id,mode])});
  for(const line of ['run radio','93.4','run mic','draw ur dream',
    'run radio','FM97.5','run mic','draw ur dream'])h.bus.handle(line);
  assert.deepEqual(calls,[[6,'broadcast']]);
  assert.deepEqual(h.actions.map(a=>a.args?.[0]),[undefined,'noise',undefined,'rejected',undefined,'tuned',undefined,'broadcast']);
});

test('quit cancels open audio device prompts without consuming the next command',()=>{
  const h=harness();
  for(const device of ['phone','radio','mic']){
    h.bus.handle('run '+device);
    h.bus.handle('quit');
    assert.equal(h.actions.at(-1)?.kind,'quit');
    assert.equal(h.actions.at(-1)?.target,device);
    h.bus.handle('pwd');
    assert.equal(h.output.at(-1)?.reply,'Lab:/');
  }
});

test('record start and stop are only issued on confirmation',()=>{
  let playing=false;
  const h=harness({recordPlaying:()=>playing});
  for(const line of ['run controller','no','run controller','yes'])h.bus.handle(line);
  playing=true;
  for(const line of ['run controller','n','run controller','y'])h.bus.handle(line);
  assert.deepEqual(h.actions.map(a=>a.args),[['yes'],['no']]);
});
