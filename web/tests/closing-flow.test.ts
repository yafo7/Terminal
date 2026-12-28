import {test,type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import rooms from '#rooms';
import {SceneCommandBus,type SceneKey,type TerminalFrame} from '../desk3d/scene-command-bus.ts';
import {MemoryRoomStorage,rack,slots} from '../desk3d/room-storage.ts';
import {linkRoom,linkLab} from '../desk3d/room-files.ts';
import {PUZZLE_CONFIG as p} from '../desk3d/puzzleConfig.ts';
import studio from '../desk3d/studio-script.json' with {type:'json'};
import room from '../desk3d/room-script.json' with {type:'json'};
import lab from '../desk3d/lab-script.json' with {type:'json'};

function visit(t:TestContext,start:SceneKey='Studio'){
  let now=0,scene=start,frame!:TerminalFrame;
  t.mock.method(performance,'now',()=>now);
  const storage=new MemoryRoomStorage(rooms);
  const bus=new SceneCommandBus({
    storage,ids:{room:0,cabinet:1,lab:2,workbench:3,bookshelf:4,studio:5},
    getScene:()=>scene,select:id=>{scene=id<2?'Room':id<5?'Lab':'Studio'},
    present:f=>{frame=f}
  });
  const send=(...lines:string[])=>{
    for(const line of lines)assert.ok(bus.handle(line),line);
    return frame;
  };
  const read=(...lines:string[])=>send(...lines).description;
  const advance=(ms:number)=>{bus.update(now+=ms);return frame.description};
  return {bus,storage,send,read,advance};
}

test('Studio reveals only the authored paragraphs on a half-second beat, interrupts safely and waits five seconds for paint',t=>{
  const {bus,read,advance}=visit(t);
  assert.equal(read('ls'),'桌子上摆着一本精致的日记本，一本画册；');
  assert.doesNotMatch(advance(499),/在下雨/);
  assert.equal(advance(1001),rooms.descriptions['Studio:/']);
  assert.equal(read('run computer'),room.computer);
  assert.equal(read('run keyboard'),room.keyboard);
  assert.equal(read('ls easel'),studio.easel);
  assert.equal(bus.cwd,'Studio:/');
  assert.equal(read('cd easel'),studio.easel);
  assert.equal(read('run easel'),'换上画纸，准备开始作画');
  assert.equal(advance(500),'换上画纸，准备开始作画\n那么');
  assert.equal(advance(500),studio.prepare);
  for(const bad of ['','missing','../easel','../sketchbook/tree.png']){
    assert.equal(read(bad),'并没有什么灵感...');
    assert.equal(advance(500),studio.noIdea);
    assert.ok(bus.awaitingAnswer);
  }
  assert.equal(read(p.dreamDiaryName),studio.painting);
  assert.ok(bus.painting&&!bus.awaitingAnswer);
  assert.equal(advance(4999),studio.painting+'\n完全陷入毁灭的世界\n地面与天空一齐陷入了空间折叠的漩涡');
  assert.equal(advance(1),studio.finished);
  assert.ok(!bus.painting&&!bus.awaitingAnswer);
  assert.equal(read('mv hometown sketchbook'),studio.filePicture);
  assert.equal(read('cat easel'),studio.touch.split('\n')[0]);
  assert.equal(advance(1500),studio.touch+'\n完全陷入毁灭的世界\n地面与天空一齐陷入了空间折叠的漩涡');
  assert.equal(bus.handle('y'),false);
  assert.equal(read('q'),studio.stay);
  assert.ok(!bus.awaitingAnswer);
  advance(6000);
  assert.equal(bus.cwd,'Studio:/easel');
  read('run easel',p.dreamDiaryName,'reset');
  assert.equal(advance(6000),'');
  assert.ok(!bus.painting&&!bus.studioFiles.canvas);
});

test('the day and sheet headings follow the held book, not the last command',t=>{
  const {bus,read,advance,storage}=visit(t);
  const date=p.dreamDiaryName;
  const body=rooms.files['Studio:/diary'][date+'.txt'];
  assert.equal(read('ls diary'),studio.diary);
  assert.equal(read('cd diary'),studio.openDiary);
  assert.equal(read('ls'),studio.diary);
  assert.equal(read('cat '+date),'翻到'+date);
  assert.equal(advance(500),'翻到'+date+'\n'+body);
  assert.equal(read('ls','cat 020808'),'再翻到020808');
  assert.equal(read('cd ..'),studio.closeDiary);
  assert.equal(advance(550),studio.closeDiary);
  assert.equal(read('cd diary','cat '+date+'.txt'),'翻到'+date);
  assert.equal(read('cd /'),studio.closeDiary);
  assert.equal(read('ls sketchbook'),studio.folio);
  assert.equal(read('cd sketchbook'),studio.openFolio);
  assert.equal(read('ls'),studio.folio);
  assert.equal(read('cat forest'),studio.picture);
  assert.equal(read('cat road.png'),studio.nextPicture);
  assert.equal(read('cd /'),studio.closeFolio);
  assert.equal(read('cd sketchbook','cat road.png'),studio.picture);
  assert.equal(read('cd ..'),studio.closeFolio);
  assert.equal(bus.cwd,'Studio:/');
  assert.equal(storage.snapshot.revision,0);
});

test('a free broadcast respects channel, replay, both wordings, cancellation and the quiet LCD',async t=>{
  const {send,bus,read,advance}=visit(t,'Lab');
  assert.equal(read('run radio','AM97.5','run mic',p.targetMicPhrase),lab.offChannel);
  assert.equal(Boolean(bus.transmission),false);
  for(const text of ['只是测试','draw your dream',' Draw  UR DREAM ','draw_your_dream.txt']){
    if(bus.cwd==='Studio:/'){
      send('run easel','020808');advance(p.paintMs);send('cat easel');advance(p.observePaintingMs);
      send('run phone',p.labPhone);
    }
    assert.equal(read('run radio',p.targetRadioChannel,'run mic',text),text.trim());
    assert.equal(bus.cwd,'Studio:/');
    assert.equal(bus.transmission?.matched,/^draw (your| ur) dream$/i.test(text.trim()));
    await bus.showBroadcastUntil(Promise.resolve());
    assert.equal(read(),'');
    assert.ok(send().quiet);
    assert.equal(send('pwd').quiet,undefined);
  }
});

test('linked drawers expose a transferred file only to its recipient, including when it travels back',t=>{
  const {send,bus,read,storage}=visit(t,'Lab');
  assert.equal(read('cd cb2-2'),lab.openDrawer);
  assert.equal(read('cd ../box'),lab.openBox);
  send('mv key ../cb2-2');
  assert.equal(read('cd ../cb2-2'),'拉开档案柜，竟然空空荡荡的，key.obj已经不翼而飞');
  assert.deepEqual(bus.completionEntries(''),[]);
  assert.match(read('cat key'),/No such file/);
  assert.match(read('mv key ../box'),/No such file/);
  assert.equal(read('run phone',p.roomPhone),'欢迎回来，看看还剩多少时间');
  send('cd cb2-2','mount card.txt','cd /','umount card.txt');
  assert.equal(read('cd cb2-2'),'拉开档案柜，里面出现了key.obj');
  assert.equal(read('cat key'),room.inspectKey);
  send('q','mv key .');
  assert.deepEqual(bus.entries(linkRoom),[]);
  assert.deepEqual(bus.entries(linkLab),['key.obj']);
  assert.equal(read('run key'),room.errors.lockedDirectory);
  assert.equal(read('cd .'),'拉开档案柜，竟然空空荡荡的，key.obj已经不翼而飞');
  assert.equal(read('cd ../cb2-1'),room.drawer);
  assert.equal(read('run phone',p.labPhone,'cd cb2-2'),'拉开档案柜，里面出现了key.obj');
  send('mv key ../box');
  assert.equal(read('ls box'),rooms.descriptions['Lab:/bookshelf/x02-y02/box']);
  assert.equal(read('cd cb2-2'),lab.openDrawer);
  assert.equal(storage.snapshot.files[linkRoom],storage.snapshot.files[linkLab]);
  send('reset');
  assert.equal(read('cd cb2-2'),lab.openDrawer);
});

test('two deliveries display both real names, never a literal template, and ordinary cabinets share their line',t=>{
  const {send,read}=visit(t,'Room');
  send('cd cb2-2','mount card.txt','cd /','umount card.txt','cd fileroom/cb4-1/sketchbook','mv forest cb2-2','mv tree cb2-2','cat road','q');
  const message=read('cd cb2-2');
  assert.match(message,/forest\.png/);
  assert.match(message,/tree\.png/);
  assert.doesNotMatch(message,/xxx/);
  assert.deepEqual(send().entries,[]);
  assert.equal(read('run phone',p.labPhone,'cd cb2-2'),'拉开档案柜，里面出现了forest.png、tree.png');
  assert.deepEqual(send('ls').entries,['forest.png','tree.png']);
  send('run phone',p.roomPhone,'cd fileroom');
  for(let x=1;x<=4;x++)for(let y=1;y<=5;y++){
    if(y===2&&(x===2||x===3))continue;
    assert.equal(read('cd cb'+x+'-'+y),room.drawer);
  }
});

test('return number is preprinted, immutable props share one response, shelf books stay readable',t=>{
  const {send,read,storage}=visit(t,'Lab');
  assert.equal(read('echo 00174 > note'),'bash: echo: command not found');
  for(const invalid of ['echo > note','echo "" > note','echo abc > note','echo 1.2 > note','echo 01 2 > note']){
    assert.equal(read(invalid),'bash: echo: command not found');
  }
  for(const name of ['note','note.txt','/note.txt','Lab:/note'])assert.match(read('cat '+name),/Permission denied/);
  for(const cmd of ['mv note workbench','mv computer workbench','mv phone workbench','mv papers box',
    'mv box workbench','mv keyboard workbench','mv bookshelf workbench','mv note player','mv bookshelf/note67 workbench']){
    assert.equal(read(cmd),'该物品不可移动',cmd);
  }
  assert.equal(storage.snapshot.revision,0);
  assert.equal(storage.snapshot.files['Lab:/']['note.txt'],p.roomPhone);
  assert.equal(read('cat /bookshelf/note67'),rooms.files['Lab:/bookshelf']['note67.txt']);
  assert.equal(read('q','cat box'),lab.heldArchive);
  assert.equal(read('q'),room.putBack);
  assert.equal(read('cat papers'),lab.heldArchive);
  assert.equal(send('q').description,room.putBack);
});

test('media swaps are atomic, the old title returns to the rack and both drives can still play after eject',t=>{
  const {read,send,bus,storage}=visit(t,'Lab');
  send('cd workbench');
  const before=bus.entries(rack);
  const checks:[string,string,string][]=[['player','lp1.mp3','lp2.mp3'],['dvd','rain_window.mp4','seaside_1998.mp4']];
  for(const [slot,first,next] of checks){
    const path=slot==='player'?slots.player:slots.dvd;
    assert.equal(read('ls '+slot),slot==='player'?lab.playerLoaded:lab.dvdLoaded);
    send('mv '+first+' '+slot);
    const revision=storage.snapshot.revision;
    send('mv '+next.split('.')[0]+' '+slot);
    assert.equal(storage.snapshot.revision,revision+1);
    assert.deepEqual(bus.entries(path),[next]);
    assert.ok(bus.entries(rack).includes(first));
    assert.ok(!bus.entries(rack).includes(next));
    send('mv '+slot+'/'+next+' cd-rack');
    assert.equal(read('run '+slot),slot==='player'?lab.playerStart:lab.dvdReading);
  }
  assert.deepEqual(bus.entries(rack),before);
});
