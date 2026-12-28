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
import {startMode,recordFinish} from '../desk3d/postgame.ts';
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
      if(line==='[observe]')bus.update(performance.now()+puzzle.observePaintingMs+1);
      else assert.ok(bus.handle(line),line);
      if(bus.painting)bus.update(performance.now()+puzzle.paintMs+1);
      assert.equal(frame!.cwd,bus.cwd,line);
    }
    return frame!;
  }
  const call=(to:string)=>send('run phone',to);
  return {send,bus,storage,stops,clears,call};
}

test('complete single-session route through both transfers, the broadcast, print, book and ending',()=>{
  const {send,bus,call,storage,stops,clears}=run();
  assert.match(send('cat card').description,/No such file/);
  assert.deepEqual(send('cd fileroom','cd cb2-2').entries,['card.txt']);
  assert.match(send('mount card.txt').description,/11098/);
  assert.ok(!send('cd /').entries.includes('card.txt'));
  assert.match(send('umount card.txt','cat card').description,/11098/);
  for(const cmd of ['cd /fileroom/cb3-2/diary','cat fileroom/cb3-2/diary/061231','mv fileroom/cb3-2/diary/061231 /'])
    assert.equal(send('q',cmd).reply,'permission denied');
  assert.equal(call('11098').cwd,'Lab:/');
  assert.ok(send('cd bookshelf','mount computer','cd x02-y02','cd box').entries.includes('key.obj'));
  send('mv key ../cb2-2');
  assert.equal(storage.snapshot.files[linkRoom],storage.snapshot.files[linkLab]);
  assert.equal(call('82460').cwd,'Room:/');
  assert.deepEqual(send('cd fileroom/cb2-2').entries,['key.obj']);
  const channel=send('run key','cd diary','cat 061223').description;
  assert.match(channel,/DavidT/);
  assert.match(channel,/FM 97\.5/);
  assert.match(send('cat 061225').description,/广播交流/);
  assert.match(send('cat 061231').description,/draw ur dream/);
  assert.match(send('q','cat /fileroom/cb4-2/20c_broadcast').description,/FM 97\.5/);
  call('11098');
  assert.equal(send('run radio','FM 97.5','run mic','draw ur dream').cwd,'Studio:/');
  assert.ok(send('cd diary').entries.includes('061231.txt'));
  send('cat 061225','q','run easel','missing');
  assert.equal(bus.awaitingAnswer,true);
  send('061231');
  assert.equal(bus.studioFiles.canvas,'hometown.png');
  send('cd /easel','cat hometown');
  assert.equal(bus.awaitingAnswer,false);
  assert.equal(send('q','cat easel','q').cwd,'Studio:/easel');
  const returned=send('cat easel','[observe]');
  assert.equal(returned.cwd,archive+'/sketchbook');
  assert.equal(returned.description,'刚才的画，但是好像已经过去，很多年了');
  assert.deepEqual(stops,['phone','phone','phone','broadcast','painting']);
  assert.deepEqual(send('q').entries,[...puzzle.portfolio,'hometown.png']);
  send('mv hometown.png /fileroom/cb2-2');
  assert.ok('hometown.png' in storage.snapshot.files[folioPath]);
  assert.ok(!('hometown.png' in storage.snapshot.files[archive+'/sketchbook']));
  call('11098');
  assert.ok(send('cd /bookshelf/x02-y02/cb2-2').entries.includes('hometown.png'));
  send('mount hometown.png','cd workbench','umount hometown.png');
  assert.ok(bus.entries(board).includes('hometown.png'));
  assert.equal(bus.boardActive,false);
  assert.ok(!('hometown.png' in storage.snapshot.files[linkRoom]));
  assert.equal(send('run board').description,'将图纸放上去，并打开灯光');
  assert.equal(bus.awaitingAnswer,false);
  assert.equal(bus.revealingCode,true);
  bus.update(performance.now()+60000);
  assert.equal(bus.workshop.ringing,true);
  send('run phone','q','cd /bookshelf','mount computer','cd x07-y03');
  assert.equal(bus.boardActive,true);
  assert.equal(puzzle.finalDeleteAddress,'0x20020914');
  assert.ok(send('cat 4').description.includes(puzzle.finalDeleteAddress));
  send('q','cd /');
  call('82460');
  const finish=puzzle.finalDeleteCommand;
  assert.equal(send(finish+' 0x20020915').description,'似乎什么也没有发生');
  send(finish+' '+puzzle.finalDeleteAddress+' extra');
  assert.deepEqual(clears,[]);
  send(finish+' '+puzzle.finalDeleteAddress);
  assert.deepEqual(clears,[puzzle.finalDeleteAddress]);
});

test('the archive starts with the old prints, including when the easel is empty or has an unfiled work',()=>{
  const {send,call,storage,bus}=run();
  storage.importExternal(0,[{type:'write',path:linkLab+'/a.txt',text:'a'}]);
  assert.equal(storage.snapshot.files[linkRoom]['a.txt'],'a');
  send('cd fileroom/cb2-2','mv a /');
  assert.ok(!('a.txt' in storage.snapshot.files[linkLab]));
  call('11098');
  send('run radio','FM97.5','run mic','draw ur dream','cat easel','[observe]');
  assert.equal(bus.cwd,'Studio:/');
  assert.deepEqual(bus.entries(archive+'/sketchbook'),puzzle.portfolio);
  send('q','run easel','020808');
  assert.equal(bus.studioFiles.canvas,'tree.png');
  assert.deepEqual(send('cat easel','[observe]','q').entries,puzzle.portfolio);
  bus.resetFiles();
  assert.equal(storage.snapshot.files[linkLab],storage.snapshot.files[linkRoom]);
  assert.deepEqual(Object.keys(storage.snapshot.files[linkLab]),['card.txt']);
});

test('each archived diary drawing is kept alongside all the original portfolio pictures',()=>{
  const {call,send,storage,bus}=run();
  call(puzzle.labPhone);
  send('run radio',puzzle.targetRadioChannel,'run mic',puzzle.targetMicPhrase);
  const made:string[]=[];
  for(const date of ['020808','041225',puzzle.dreamDiaryName]){
    send('run easel',date+'.txt');
    const file=bus.studioFiles.canvas!;
    made.push(file);
    send('mv '+file+' sketchbook');
  }
  assert.deepEqual(made,['tree.png','forest.png','hometown.png']);
  const names=[...new Set([...puzzle.portfolio,...made])];
  const album=archive+'/sketchbook';
  assert.deepEqual(send('cat easel','[observe]').entries,names);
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
  assert.deepEqual(send('run radio','FM97.5','run mic',puzzle.targetMicPhrase,'cd sketchbook').entries,puzzle.portfolio);
  assert.deepEqual(send('run easel','051103','cat easel','[observe]','q').entries,rest);
  bus.resetFiles();
  assert.deepEqual(send('cd '+album).entries,puzzle.portfolio);
  assert.ok(!(first in storage.snapshot.files[linkLab]));
});

test('FM variants decide entry, typed speech decides the painter response',()=>{
  for(const [station,input] of [['fm97.5','draw ur dream'],['FM97.5','draw  ur dream'],
    ['fm 97.5','DRAW UR DREAM'],['FM 97.5','  draw ur dream ']]){
    const {call,send,stops,bus}=run();
    call('11098');
    send('run radio','xxx,yyy');
    assert.equal(bus.reception,'search');
    assert.match(send('q','run radio','FM98.5','run mic',input).description,/我不知道自己在和谁对话/);
    assert.deepEqual(stops,['phone']);
    assert.equal(send('run radio',station,'run mic',input).cwd,'Studio:/');
    assert.equal(bus.transmission?.matched,true);
  }
  for(const file of ['draw_your_dream.txt','DRAW_YOUR_DREAM','draw ur dream.txt','drawurdream','/bookshelf/x02-y02/folder1/draw_your_dream']){
    const {call,send,bus}=run();
    call('11098');
    assert.equal(send('run radio','fm97.5','run mic',file).cwd,'Studio:/');
    assert.deepEqual(bus.transmission,{text:file,matched:false});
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

test('partial deletion commands never prompt for an address or create progress flags',()=>{
  const {send,clears,bus}=run();
  assert.equal(puzzle.finalDeleteCommand,'sudo del all');
  for(const cmd of ['del','del all','del other','DEL ALL','del all '+puzzle.finalDeleteAddress]){
    assert.equal(send(cmd).description,'bash: '+cmd.split(' ')[0]+': command not found');
    assert.equal(bus.awaitingAnswer,false);
    assert.equal(send('pwd').description,'Room:/');
  }
  for(const cmd of ['sudo del','sudo del all','sudo del other '+puzzle.finalDeleteAddress,'sudo del all '+puzzle.finalDeleteAddress+' extra']){
    assert.equal(send(cmd).description,'bash: del: command not found');
    assert.equal(bus.awaitingAnswer,false);
    assert.equal(send('pwd').description,'Room:/');
  }
  send('sudo del all',puzzle.finalDeleteAddress);
  const address=puzzle.finalDeleteAddress;
  send('del all','q',address,'del all',address+'.txt',address);
  assert.deepEqual(clears,[]);
  send(puzzle.finalDeleteCommand+' '+puzzle.finalDeleteAddress);
  assert.deepEqual(clears,[puzzle.finalDeleteAddress]);
  const saved=new Map<string,string>();
  const storage={getItem:(key:string)=>saved.get(key)??null,removeItem:(key:string)=>saved.delete(key),
    setItem:(key:string,val:string)=>saved.set(key,val)};
  const url=new URL('http://localhost/');
  recordFinish(storage);
  assert.equal(startMode(url,storage),'game');
  assert.equal(saved.size,0);
  recordFinish(storage,clears[0]);
  assert.equal(startMode(url,storage),'cleared');
  assert.deepEqual([...saved],[['terminal_ok_cleared','true']]);
  url.search='?reset=1';
  assert.equal(startMode(url,storage),'game');
  assert.equal(url.search,'');
  assert.equal(saved.size,0);
});
