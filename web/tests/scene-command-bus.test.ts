import { paintingCaption } from '../desk3d/studio-files.ts';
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

test('controller waits for one selection, then closes immediately on unknown input without operating the deck',t=>{
  let now=0;
  t.mock.method(performance,'now',()=>now);
  const h=harness();
  h.bus.handle('run controller');
  h.bus.update(now+=60000);
  assert.equal(h.output.at(-1)?.command,'run controller');
  assert.equal(h.output.at(-1)?.description,'唱片功放\nplay：播放\nstop：停止\nreverse：倒放');
  assert.equal(h.bus.controllerActive,true);
  h.bus.handle('pwd');
  assert.equal(h.output.at(-1)?.description,'');
  h.bus.update(now+=60000);
  assert.equal(h.bus.controllerActive,false);
  assert.equal(h.actions.length,0);
  h.bus.handle('pwd');
  assert.equal(h.output.at(-1)?.description,'Lab:/');
  h.bus.handle('run controller');
  h.bus.update(now+=60000);
  h.bus.handle('reverse');
  assert.equal(h.bus.controllerActive,false);
  assert.deepEqual(h.actions.at(-1)?.args,['reverse']);
  h.bus.update(now+=60000);
  assert.equal(h.output.at(-1)?.description,'开始倒放');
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
    assert.equal(h.output.at(-1)?.command,device==='dvd'?'':'run '+device);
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
      // Even with only one drawing, wait for the player's selection.
      h.bus.handle('run board');
      h.bus.update(now+=3000);
      assert.equal(h.output.at(-1)?.description,'请确认要放上去的文件');
      assert.equal(h.bus.awaitingAnswer,true);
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

test('the Lab note accepts decimal digits and hexadecimal addresses, remains write-only and never cleared by a blank command', () => {
  const ink: string[] = [];
  const h = harness({ initialNote: '0007', writeNote: value => ink.push(value) });
  h.bus.handle('cat note.txt');
  assert.equal(h.output.at(-1)?.description, 'cat: note.txt: Permission denied');
  h.bus.handle('echo 82460 > note');
  assert.equal(h.output.at(-1)?.reply, '[ok] note 已写入');
  h.bus.visit(4);
  h.bus.handle('cat note');
  assert.equal(h.output.at(-1)?.description, 'cat: note: Permission denied');
  h.bus.handle('echo '+puzzle.finalDeleteAddress+' > note.txt');
  assert.equal(h.output.at(-1)?.reply,'[ok] note 已写入');
  h.bus.handle('echo 0XAbCd012345678 > note');
  assert.equal(h.output.at(-1)?.reply,'[ok] note 已写入');
  h.bus.handle('echo 0xABCDEF01234567 > note.txt');
  assert.equal(h.output.at(-1)?.description,'note: 16/15');
  for(const cmd of ['echo 0x > note','echo 0xG1 > note','echo 0xA B > note','echo FF > note','echo "00 12345678901234" > note','echo > note','echo "" > note','echo -32 > note']){
    h.bus.handle(cmd);
    assert.equal(h.output.at(-1)?.description,'bash: echo: command not found');
  }
  assert.deepEqual(ink,['82460',puzzle.finalDeleteAddress,'0XAbCd012345678']);
  assert.deepEqual(h.actions, []);
  h.bus.handle('run radio');
  assert.equal(h.bus.reception, 'search');
});

test('selecting one band preserves the other dial and survives cancellation and camera changes', () => {
  const {bus} = harness({expectedRadioFrequency:'FM98.5'});
  const dial = () => [bus.radioChannel, bus.reception];
  assert.deepEqual(dial(), ['', 'idle']);
  bus.handle('run radio');
  bus.handle('1234');
  assert.deepEqual(dial(), ['', 'search']);
  bus.handle('am0720');
  assert.deepEqual(dial(), ['0720,106.1','noise']);
  assert.equal(bus.radioBand,'AM');
  bus.handle('run radio');
  bus.handle('fm98.0');
  assert.equal(bus.radioBand,'FM');
  assert.deepEqual(dial(), ['0720,98.0', 'noise']);
  bus.handle('run radio');
  bus.handle('720,');
  assert.deepEqual(dial(), ['0720,98.0', 'search']);
  bus.handle('quit');
  assert.deepEqual(dial(), ['0720,98.0', 'noise']);
  bus.handle('run radio');
  bus.handle('FM 98.5');
  bus.visit(4);
  bus.visit(3);
  assert.deepEqual(dial(), ['0720,98.5', 'tuned']);
});

test('radio rejects malformed single-band input without turning, then accepts a correction on the same prompt',()=>{
  const {bus,actions,output}=harness();
  bus.handle('run radio');
  assert.equal(output.at(-1)?.description,'打开电台，请输入频道');
  for(const attempt of ['97.5','AM','fm.','FM9.7.5','FM97.5 AM720','AM720,FM97.5','720,97.5','fm-93','9FM','AF97.5','am97e5','fm 9 7.5']){
    bus.handle(attempt);
    assert.equal(output.at(-1)?.description,'无效地址，请重新调频',attempt);
    assert.equal(bus.awaitingAnswer,true);
    assert.equal(bus.radioChannel,'');
    assert.equal(actions.length,1);
  }
  bus.handle('aM 0720');
  assert.equal(bus.awaitingAnswer,false);
  assert.equal(bus.radioChannel,'0720,106.1');
  assert.equal(actions.at(-1)?.band,'AM');
  assert.deepEqual(actions.at(-1)?.args,['noise']);
  assert.equal(output.at(-1)?.description,'正在切换频道');
});

test('the one-second CRT transition never overwrites a newer command, a visit, a reset or a cancelled retune',t=>{
  let now=150;
  t.mock.method(performance,'now',()=>now);
  const {bus,output,actions}=harness();
  const tune=(answer:string)=>{bus.handle('run radio');bus.handle(answer)};
  for(const answer of ['am720','FM97.5']){
    tune(answer);
    const n=actions.length;
    bus.handle('sleep');
    bus.update(now+=999);
    assert.equal(output.at(-1)?.description,'正在切换频道');
    bus.update(now+=1);
    assert.equal(output.at(-1)?.description,'播放中...');
    const count=output.length;
    bus.update(now+=5000);
    assert.equal(output.length,count);
    assert.equal(actions.length,n);
  }
  for(const cancel of [()=>bus.handle('pwd'),()=>bus.handle('q'),()=>bus.visit(4),
    ()=>{bus.handle('run radio');bus.handle('q')},()=>bus.resetFiles()]){
    tune('fm97.5');
    cancel();
    const count=output.length;
    bus.update(now+=5000);
    assert.equal(output.length,count);
  }
  assert.equal(bus.radioChannel,'');
  assert.equal(bus.reception,'idle');
});

test('only the active band can reach the studio, even with the right number on both dials',()=>{
  const {bus,selected,output}=harness();
  const tune=(answer:string)=>{bus.handle('run radio');bus.handle(answer)};
  tune('FM97.5');
  tune('AM97.5');
  assert.equal(bus.radioChannel,'97.5,97.5');
  assert.equal(bus.reception,'noise');
  bus.handle('run mic');
  bus.handle(puzzle.targetMicPhrase);
  assert.equal(output.at(-1)?.reply,'[error] 频道错误');
  assert.deepEqual(selected,[]);
  tune('fm97.5000000000000001');
  assert.equal(bus.reception,'noise');
  tune('FM097.50');
  assert.equal(bus.reception,'tuned');
  bus.handle('run mic');
  bus.handle(puzzle.targetMicPhrase);
  assert.deepEqual(selected,[6]);
});

test('Lab and Studio retain independent band selections and both reset with the loop',()=>{
  const {bus,setScene}=harness({expectedRadioFrequency:'AM720'});
  const dial=()=>[bus.radioBand,bus.radioChannel,bus.reception];
  bus.handle('run radio');bus.handle('AM720');
  assert.deepEqual(dial(),['AM','720,106.1','tuned']);
  setScene('Studio');bus.visit(6);
  assert.deepEqual(dial(),['FM','','idle']);
  bus.handle('run radio');bus.handle('fm720');
  assert.deepEqual(dial(),['FM','1930,720','noise']);
  setScene('Lab');bus.visit(3);
  assert.deepEqual(dial(),['AM','720,106.1','tuned']);
  bus.resetFiles();
  assert.deepEqual(dial(),['FM','','idle']);
  setScene('Studio');bus.visit(6);
  assert.deepEqual(dial(),['FM','','idle']);
});

test('an empty frequency is valid for listening but cannot deliver a broadcast', () => {
  const h = harness();
  h.bus.handle('run radio');
  h.bus.handle('fm93.4');
  assert.equal(h.output.at(-1)?.reply, '[ok] 频道已调谐');
  assert.equal(h.bus.reception,'noise');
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

test('mic accepts another phrase and preserves it for the painter after tuning', () => {
  const h = harness();
  h.bus.handle('run radio');
  h.bus.handle('FM97.5');
  h.bus.handle('run mic');
  h.bus.handle('something_else.txt');
  assert.equal(h.output.at(-1)?.description,'something_else.txt');
  assert.deepEqual(h.selected,[6]);
  assert.deepEqual(h.bus.transmission,{text:'something_else.txt',matched:false});
});

test('board stays dark during selection and invalid input, then lights only a confirmed sheet',t=>{
  let now=0;
  t.mock.method(performance,'now',()=>now);
  const {bus,output,actions}=harness();
  bus.handle('cd workbench/drafting-board');
  assert.equal(bus.boardActive,false);
  bus.handle('run board');
  bus.update(now+=9000);
  assert.ok(!bus.boardActive&&bus.awaitingAnswer);
  bus.handle('missing-drawing');
  assert.ok(!bus.boardActive&&bus.awaitingAnswer);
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
  assert.deepEqual(actions.at(-1)?.args,[]);
  assert.ok(!actions.at(-1)?.placingDrawing);
  bus.update(now+=2000);
  bus.handle('drafting1');
  bus.handle('ls');
  bus.update(now+=999);
  assert.ok(bus.boardActive&&!bus.awaitingAnswer);
  bus.update(++now);
  assert.equal(bus.boardActive,true);
  assert.equal(output.at(-1)?.command,'ls');
  bus.handle('q');
  assert.equal(bus.boardActive,false);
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
  assert.ok(!bus.boardActive&&bus.awaitingAnswer);
  bus.resetFiles();
  assert.equal(bus.boardActive,false);
  bus.handle('run board');
  assert.ok(!bus.boardActive&&bus.awaitingAnswer);
  bus.resetFiles();
  assert.ok(!bus.boardActive&&!bus.awaitingAnswer);
});

test('board supports both mv placement and the run board follow-up prompt', () => {
  const h = harness();
  h.bus.handle('run board');
  assert.equal(h.output.at(-1)?.description,'请确认要放上去的文件');
  h.bus.handle('drafting1');
  assert.equal(h.output.at(-1)?.reply, '[ok] 图纸已放置');
  assert.deepEqual(h.actions.at(-1)?.args, ['drafting1']);

  h.setScene('Studio');
  for(const line of ['run easel','061231','mv hometown.png sketchbook','cat easel','yes','mv hometown.png cb2-2']){
    h.bus.handle(line);
    if(h.bus.painting)h.bus.update(performance.now()+puzzle.paintMs+1);
  }
  h.setScene('Lab');
  h.bus.handle('cd /bookshelf/x02-y02');
  assert.ok(!h.bus.entries().includes('hometown.png'));
  h.bus.handle('cd cb2-2');
  h.bus.handle('cat hometown.png');
  assert.equal(h.actions.at(-1)?.loosePrint,true);
  assert.equal(h.output.at(-1)?.description,paintingCaption('hometown.png'));
  h.bus.handle('q');
  h.bus.handle('mv hometown.png board');
  h.bus.handle('cd /workbench/drafting-board');
  h.bus.handle('cat hometown.png');
  assert.equal(h.actions.at(-1)?.loosePrint,true);
  h.bus.handle('q');
  assert.equal(h.bus.boardActive,false);
  h.bus.handle('run board');
  assert.equal(h.bus.boardActive,false);
  assert.equal(h.bus.viewingBoard,true);
  assert.equal(h.output.at(-1)!.description,'请确认要放上去的文件');
  assert.ok(h.bus.completionEntries('').includes('hometown.png'));
  assert.equal(h.bus.revealingCode,false);
  h.bus.handle('hometown');
  assert.equal(h.bus.revealingCode,true);
  assert.deepEqual(h.actions.at(-1)?.args, ['hometown.png']);
});

test('easel may put down the held Studio book but cannot displace an unrelated held item',()=>{
  let book=false;
  const h=harness({viewing:()=>true,holdingStudioBook:()=>book});
  h.setScene('Studio');
  h.bus.handle('run easel');
  assert.equal(h.bus.choosingDiary,false);
  book=true;
  h.bus.handle('run easel');
  assert.equal(h.bus.choosingDiary,true);
  h.bus.handle('q');
  assert.equal(h.bus.choosingDiary,false);
});

test('player and DVD enforce formats and swap only the resolved files', () => {
  const h=harness();
  const send=(cmd:string)=>{h.bus.handle(cmd);return h.output.at(-1)!};
  assert.equal(send('mv note.txt player').description,'该物品不可移动');
  assert.match(send('mv song.mp3 player').reply,/No such/);
  assert.equal(send('mv lp2 player').reply,'[ok] 已移动对象');
  assert.equal(send('mv lp3.mp3 player').reply,'[ok] 已移动对象');
  assert.equal(send('mv track.mp3 cd-player').reply,'[error] 格式不支持');
  assert.match(send('mv clip.mp4 dvd').reply,/No such/);
  assert.equal(send('mv seaside_1998.mp4 dvd').reply,'[ok] 已移动对象');
  assert.match(send('mv clip2.mp4 Lab:/Workbench/DVD/').reply,/No such/);
  assert.equal(send('mv rain_window cdplayer').reply,'[ok] 已移动对象');
  assert.equal(h.bus.dvdDisc.name,'rain_window.mp4');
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
  for(const line of ['run easel','061231.txt','mv hometown.png sketchbook','cat easel','y']){
    h.bus.handle(line);
    if(h.bus.painting)h.bus.update(performance.now()+puzzle.paintMs+1);
  }
  assert.equal(h.bus.cwd,'Room:/fileroom/cb4-1/sketchbook');
  assert.deepEqual(h.bus.entries(),[...puzzle.portfolio,'hometown.png']);
  h.bus.handle('q');
  assert.equal(h.bus.cwd,'Room:/fileroom/cb4-1/sketchbook');
  h.bus.handle('cat hometown.png');
  assert.equal(h.actions.at(-1)?.paper?.name,'hometown.png');
  h.bus.handle('quit');
  assert.equal(h.bus.cwd,'Room:/fileroom/cb4-1/sketchbook');
  assert.deepEqual(h.bus.entries(),[...puzzle.portfolio,'hometown.png']);
  h.bus.handle('mv hometown.png cb2-2');
  assert.deepEqual(h.actions.at(-1)?.paper,{
    name:'hometown.png',from:'Room:/fileroom/cb4-1/sketchbook',to:'Room:/fileroom/cb2-2'
  });
  assert.deepEqual(h.bus.entries(),puzzle.portfolio);
  const count=h.actions.length;
  h.bus.handle('mv hometown.png cb2-2');
  assert.equal(h.actions.length,count);
  h.setScene('Lab');
  h.bus.handle('cd Bookshelf');
  h.bus.handle('cd /bookshelf/x02-y02');
  assert.ok(!h.bus.entries().includes('hometown.png'));
  h.bus.handle('cd cb2-2');
  h.bus.handle('ls');
  assert.match(h.output.at(-1)?.reply ?? '', /hometown/);
});

test('the target bookshelf entry exposes the authored physical address', () => {
  const h = harness();
  h.setScene('Lab');
  h.bus.handle('cd Bookshelf');
  h.bus.handle('cd x07-y03');
  h.bus.handle('cat 4.txt');
  assert.ok(h.output.at(-1)?.description.includes(puzzle.finalDeleteAddress));
  assert.equal(h.actions.at(-1)?.target, 'x07-y03-4');
});

test('the target bookshelf coordinate also works as a direct cat argument', () => {
  const h = harness();
  h.setScene('Lab');
  h.bus.handle('cd Bookshelf');
  h.bus.handle('cat x07-y03-4');
  assert.ok(h.output.at(-1)?.description.includes(puzzle.finalDeleteAddress));
  assert.equal(h.actions.at(-1)?.target, 'x07-y03-4');
});

test('only the complete command checks the author-provided physical address', () => {
  const h = harness({ expectedPhysicalAddress: 'PHYS-42' });
  h.setScene('Room');
  h.bus.handle('del all');
  assert.equal(h.output.at(-1)?.description,'bash: del: command not found');
  assert.equal(h.bus.awaitingAnswer,false);
  assert.equal(h.actions.length,0);
  h.bus.handle(puzzle.finalDeleteCommand+' wrong');
  assert.equal(h.output.at(-1)?.reply, 'del: address mismatch');
  assert.equal(h.output.at(-1)?.description,'似乎什么也没有发生');
  h.bus.handle(puzzle.finalDeleteCommand+' PHYS-42');
  assert.equal(h.output.at(-1)?.reply, '[ok] 404 Not Found');
});

test('only sudo del all with one exact address can end the game, in Room, as one command',()=>{
  const cleared:string[]=[];
  const events:string[]=[];
  const h=harness({expectedPhysicalAddress:'PHYS-42',onDelete:address=>cleared.push(address),
    onCommandSuccess:cmd=>events.push(cmd)});
  for(const scene of ['Lab','Studio'] as const){
    h.setScene(scene);
    h.bus.handle('sudo del all PHYS-42');
    assert.equal(h.output.at(-1)?.reply,'permission denied');
  }
  h.setScene('Room');
  for(const line of ['del all PHYS-42','sudo del all','PHYS-42','sudo del all PHYS-42 extra',
    'sudo del all phys-42','sudo del all PHYS-42;','sudo sudo del all PHYS-42','sudo ls']){
    h.bus.handle(line);
    assert.equal(h.bus.awaitingAnswer,false);
  }
  assert.equal(cleared.length,0);
  assert.equal(h.actions.length,0);
  assert.equal(h.output.at(-1)?.description,'sudo并非万能的，你才是呀^-^');
  assert.equal(events.at(-1),'sudo');
  h.bus.handle('  SuDo   DeL   ALL   PHYS-42  ');
  assert.deepEqual(cleared,['PHYS-42']);
  assert.deepEqual(h.actions.map(a=>a.kind),['delete']);
  assert.equal(events.at(-1),'del');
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
  for(const line of ['run radio','AM934','run mic','draw ur dream',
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

test('only the three record operations dispatch buttons, never y/n or a partial word',()=>{
  const h=harness();
  for(const input of ['yes','y','n','no','q','quit','rev','play stop','file.txt','controller']){
    h.bus.handle('run controller');
    h.bus.handle(input);
    assert.equal(h.bus.controllerActive,false);
    assert.equal(h.actions.length,0);
  }
  for(const [input,text] of [['PLAY','开始播放'],['stop','停止播放'],['Reverse','开始倒放'],['pause','停止播放']]){
    h.bus.handle('run controller');
    h.bus.handle(input);
    assert.equal(h.output.at(-1)?.description,text);
    assert.equal(h.bus.controllerActive,false);
  }
  assert.deepEqual(h.actions.map(a=>a.args),[['play'],['stop'],['reverse'],['stop']]);
});
