import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import jsQR from 'jsqr';
import {PNG} from 'pngjs';
import rooms from '#rooms';
import {SceneCommandBus,type SceneKey,type TerminalFrame} from '../desk3d/scene-command-bus.ts';
import {PUZZLE_CONFIG as puzzle,bookLocation} from '../desk3d/puzzleConfig.ts';
import {MemoryRoomStorage} from '../desk3d/room-storage.ts';
import {linkRoom,linkLab,archive,board} from '../desk3d/room-files.ts';
import {folioPath} from '../desk3d/studio-files.ts';
import {catFrame,startMode,recordFinish} from '../desk3d/postgame.ts';
import {tracingPrint} from '../desk3d/tracing-print.ts';

function run(){
  const storage=new MemoryRoomStorage(rooms);
  let scene:SceneKey='Room',frame:TerminalFrame;
  const stops:string[]=[],clears:string[]=[];
  const bus=new SceneCommandBus({
    storage,ids:{room:0,cabinet:1,lab:2,workbench:3,bookshelf:4,studio:5},
    getScene:()=>scene,select:(id,how)=>{
      scene=id<2?'Room':id<5?'Lab':'Studio';
      if(how)stops.push(how);
    },
    present:f=>{frame=f},onDelete:address=>clears.push(address)
  });
  function send(...lines:string[]){
    for(const line of lines){
      assert.ok(bus.handle(line),line);
      assert.equal(frame!.cwd,bus.cwd,line);
    }
    return frame!;
  }
  const call=(to:string)=>send('run phone',to);
  return {send,bus,storage,stops,clears,call};
}

test('complete single-session route through both transfers, the broadcast, print, book and ending',()=>{
  const {send,bus,call,storage,stops,clears}=run();
  assert.match(send('cat card').description,/11098/);
  for(const cmd of ['cd /fileroom/cb3-2/diary','cat fileroom/cb3-2/diary/1225','mv fileroom/cb3-2/diary/1225 /'])
    assert.equal(send('q',cmd).reply,'permission denied');
  assert.equal(call('11098').cwd,'Lab:/');
  assert.ok(send('cd bookshelf','mount computer','cd x02-y02','cd box').entries.includes('key.obj'));
  send('mv key ../cb2-2');
  assert.equal(storage.snapshot.files[linkRoom],storage.snapshot.files[linkLab]);
  assert.equal(call('82460').cwd,'Room:/');
  assert.deepEqual(send('cd fileroom/cb2-2').entries,['key.obj']);
  const diary=send('run key','cd /fileroom/cb3-2/diary','cat 1225').description;
  assert.match(diary,/DavidT/);
  assert.match(diary,/draw ur dream/);
  assert.match(send('q','cat /fileroom/cb4-2/20c_broadcast').description,/FM 97\.5/);
  call('11098');
  assert.equal(send('run radio','FM 97.5','run mic','draw ur dream').cwd,'Studio:/');
  assert.ok(send('cd diary').entries.includes('2026-12-25.txt'));
  send('run easel','missing');
  assert.equal(bus.awaitingAnswer,true);
  send('2026-12-25');
  assert.equal(bus.studioFiles.canvas,'dream.png');
  send('cd /easel','mv DREAM /sketchbook','cd /sketchbook','cat dream');
  assert.equal(bus.awaitingAnswer,false);
  assert.equal(send('q','cat easel','n').cwd,'Studio:/sketchbook');
  assert.equal(send('cat easel','yes').cwd,archive+'/sketchbook');
  assert.deepEqual(stops,['phone','phone','phone','broadcast','painting']);
  assert.deepEqual(send('q').entries,[...puzzle.portfolio,'dream.png']);
  send('mv dream.png /fileroom/cb2-2');
  assert.ok('dream.png' in storage.snapshot.files[folioPath]);
  assert.ok(!('dream.png' in storage.snapshot.files[archive+'/sketchbook']));
  call('11098');
  assert.ok(send('cd /bookshelf/x02-y02/cb2-2').entries.includes('dream.png'));
  send('mv dream.png /workbench/drafting-board','cd /workbench/drafting-board');
  assert.equal(bus.cwd,board);
  assert.ok(!('dream.png' in storage.snapshot.files[linkRoom]));
  assert.match(send('run board').description,/drafting1.*dream.png/);
  assert.equal(bus.revealingCode,false);
  send('DREAM');
  bus.update(performance.now()+60000);
  assert.equal(bus.revealingCode,true);
  send('q','run board','drafting1');
  assert.equal(bus.revealingCode,false);
  send('q','run board','dream.png','cd /bookshelf','mount computer','cd x07-y03');
  assert.equal(bus.boardActive,false);
  assert.match(send('cat 4').description,/114514/);
  send('q','cd /');
  call('82460');
  send('del all 114515','del all 114514 extra');
  assert.deepEqual(clears,[]);
  send('del all 114514');
  assert.deepEqual(clears,['114514']);
});

test('the archive starts with the old prints, including when the easel is empty or has an unfiled work',()=>{
  const {send,call,storage,bus}=run();
  storage.importExternal(0,[{type:'write',path:linkLab+'/a.txt',text:'a'}]);
  assert.equal(storage.snapshot.files[linkRoom]['a.txt'],'a');
  send('cd fileroom/cb2-2','mv a /');
  assert.ok(!('a.txt' in storage.snapshot.files[linkLab]));
  call('11098');
  send('run radio','97.5','run mic','draw ur dream','cat easel','y');
  assert.equal(bus.cwd,archive+'/sketchbook');
  assert.deepEqual(send('q').entries,puzzle.portfolio);
  call('11098');
  send('run radio','FM97.5','run mic','draw ur dream','run easel','2026-12-23');
  assert.equal(bus.studioFiles.canvas,'2026-12-23.png');
  assert.deepEqual(send('cat easel','y','q').entries,puzzle.portfolio);
  bus.resetFiles();
  assert.equal(storage.snapshot.files[linkLab],storage.snapshot.files[linkRoom]);
  assert.deepEqual(storage.snapshot.files[linkLab],{});
});

test('each archived diary drawing is kept alongside all the original portfolio pictures',()=>{
  const {call,send,storage,bus}=run();
  call(puzzle.labPhone);
  send('run radio',puzzle.targetRadioChannel,'run mic',puzzle.targetMicPhrase);
  const made:string[]=[];
  for(const date of ['2026-12-23','2026-12-24',puzzle.dreamDiaryName]){
    send('run easel',date+'.txt');
    const file=bus.studioFiles.canvas!;
    made.push(file);
    send('mv '+file+' sketchbook');
  }
  const names=[...puzzle.portfolio,...made];
  const album=archive+'/sketchbook';
  assert.deepEqual(send('cat easel','yes').entries,names);
  assert.equal(send('q').cwd,album);
  for(const name of names)assert.match(send('cat '+name).reply,/^\[ok\]/);
  assert.equal(send('cd ..').cwd,archive);
  assert.deepEqual(Object.keys(storage.snapshot.files[folioPath]),names);
  bus.resetFiles();
  assert.deepEqual(Object.keys(storage.snapshot.files[album]),puzzle.portfolio);
});

test('old prints are independent copies: a second trip does not respawn a moved print, but reset does',()=>{
  const {send,call,storage,bus}=run();
  const album=archive+'/sketchbook';
  assert.deepEqual(send('cd '+album,'ls').entries,puzzle.portfolio);
  assert.notEqual(storage.snapshot.files[album],storage.snapshot.files[folioPath]);
  for(const name of puzzle.portfolio){
    assert.match(send('cat '+name).reply,/^\[ok\]/);
    assert.equal(send('q').cwd,archive+'/sketchbook');
  }
  const [first,...rest]=puzzle.portfolio;
  assert.deepEqual(send('mv '+first+' cb2-2').entries,rest);
  assert.ok(first in storage.snapshot.files[linkLab]);
  call(puzzle.labPhone);
  assert.deepEqual(send('run radio','97.5','run mic',puzzle.targetMicPhrase,'cd sketchbook').entries,puzzle.portfolio);
  assert.deepEqual(send('cat easel','yes','q').entries,rest);
  bus.resetFiles();
  assert.deepEqual(send('cd '+album).entries,puzzle.portfolio);
  assert.ok(!(first in storage.snapshot.files[linkLab]));
});

test('FM variants, typed speech, wrong channel and wrong message are independent',()=>{
  for(const [station,input] of [['97.5','draw ur dream'],['FM97.5','draw  ur dream'],
    ['fm 97.5','DRAW UR DREAM'],['FM 97.5','  draw ur dream ']]){
    const {call,send,stops,bus}=run();
    call('11098');
    send('run radio','xxx,yyy');
    assert.equal(bus.reception,'search');
    assert.match(send('q','run radio','98.5','run mic',input).description,/我不知道自己在和谁对话/);
    assert.match(send('run radio',station,'run mic','notdrawyourdream.txt').description,/我到底在说什么呢/);
    for(const file of ['draw_your_dream.txt','DRAW_YOUR_DREAM','draw ur dream.txt','drawurdream','/bookshelf/x02-y02/folder1/draw_your_dream']){
      assert.match(send('run mic',file).description,/我到底在说什么呢/);
    }
    assert.deepEqual(stops,['phone']);
    assert.equal(send('run mic',input).cwd,'Studio:/');
  }
});

test('the fixed PNG is readable and identifies the book containing the configured address',()=>{
  const png=PNG.sync.read(readFileSync(new URL('../desk3d/public'+puzzle.dreamQrLitTexture,import.meta.url)));
  const decoded=jsQR(new Uint8ClampedArray(png.data),png.width,png.height);
  assert.equal(decoded?.data,puzzle.qrDecodeText);
  const {send,call}=run();
  call(puzzle.labPhone);
  assert.ok(send('cat /bookshelf/'+bookLocation(decoded!.data)).description.includes(puzzle.finalDeleteAddress));
});

test('the reverse print appears only after selecting the dream, then clears on quit or replacement',()=>{
  const previous=Object.getOwnPropertyDescriptor(globalThis,'document');
  const sheet={getContext:()=>({fillRect(){}})};
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>sheet}});
  try{
    const sync=tracingPrint(()=>{});
    const name=puzzle.dreamPaintingFile;
    sync(name,false,undefined,0);
    assert.equal(sync.aged.value,1);
    assert.equal(sync.exposure.value,0);
    sync(name,true,undefined,3000);
    assert.equal(sync.exposure.value,0);
    sync(name,true,undefined,3900);
    assert.ok(sync.exposure.value>0&&sync.exposure.value<1);
    sync(name,true,undefined,5000);
    assert.equal(sync.exposure.value,1);
    sync(name,false,undefined,5100);
    assert.equal(sync.exposure.value,0);
    sync(name,true,undefined,5200);
    sync(name,true,undefined,7300);
    sync(puzzle.portfolio[0],true,undefined,7400);
    assert.equal(sync.aged.value,0);
    assert.equal(sync.exposure.value,0);
  }finally{
    if(previous)Object.defineProperty(globalThis,'document',previous);
    else Reflect.deleteProperty(globalThis,'document');
  }
});

test('knowledge shortcut, cancelled two-step entry and wrong addresses never create progress flags',()=>{
  const {send,clears}=run();
  send('del all','q','114514','del all','114514.txt');
  assert.deepEqual(clears,[]);
  send('114514');
  assert.deepEqual(clears,['114514']);
  const saved=new Map<string,string>();
  const storage={getItem:(key:string)=>saved.get(key)??null,removeItem:(key:string)=>saved.delete(key),
    setItem:(key:string,val:string)=>saved.set(key,val)};
  const url=new URL('http://localhost/');
  recordFinish(storage);
  assert.equal(startMode(url,storage),'game');
  assert.equal(saved.size,0);
  recordFinish(storage,clears[0]);
  assert.equal(startMode(url,storage),'cats');
  assert.notEqual(catFrame(0),catFrame(7));
  assert.deepEqual([...saved],[['terminal_ok_cleared','true']]);
  url.search='?reset=1';
  assert.equal(startMode(url,storage),'game');
  assert.equal(url.search,'');
  assert.equal(saved.size,0);
});
