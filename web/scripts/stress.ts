import assert from 'node:assert/strict';
import rooms from '#rooms';
import {MemoryRoomStorage} from '../desk3d/room-storage.ts';
import {SceneCommandBus,type SceneKey} from '../desk3d/scene-command-bus.ts';
import {PUZZLE_CONFIG as p} from '../desk3d/puzzleConfig.ts';
import {linkRoom,linkLab,lockDrawer} from '../desk3d/room-files.ts';

const route=[
  'cat card','q','run phone',p.labPhone,'echo 82460 > note','cd bookshelf','mount computer',
  'cd x02-y02','cd box','mv key ../cb2-2','cd /','run phone',p.roomPhone,'cd fileroom/cb2-2','run key',
  'cd /fileroom/cb3-2/diary','cat 061231','q','cd /','run phone',p.labPhone,
  'run radio',p.targetRadioChannel,'run mic',p.targetMicPhrase,'cd diary','run easel',p.dreamDiaryName,
  'cd /easel','mv hometown /sketchbook','cd /sketchbook','cat hometown','q','cat easel','n','cat easel','y',
  'q','mv hometown.png /fileroom/cb2-2','cd /','run phone',p.labPhone,
  'cd /bookshelf/x02-y02/cb2-2','mv hometown.png /workbench/drafting-board','cd /workbench/drafting-board',
  'run board','hometown.png','q','cd /bookshelf','mount computer','cd x07-y03','cat 4','q',
  'cd /','run phone',p.roomPhone,p.finalDeleteCommand+' '+p.finalDeleteAddress
];
const interruption=['q','quit','ls','cat','run','cd .','cd ../../..','cd missing','mv / /','cd /','run phone','run mic',
  'n','yes','cat 404','mount computer','umount','mv missing cb2-2','del all '+p.finalDeleteAddress,
  p.finalDeleteCommand,p.finalDeleteCommand+' invalid','echo abc > note','cat note',
  'AM720','97.5','AM720,FM97.5','FM97.5','am97.5','run radio',
  'cat ../../..','run controller','play','stop','reverse','pause','run radio','run board','y','echo > note','cd box','run dvd','?','键'.repeat(1024),
  'sleep','cd room','cd /lab','cd studio','draw_your_dream.txt'];
const seed=new MemoryRoomStorage(rooms).snapshot;
const rounds=Number(process.argv[2]||1000);
assert.ok(Number.isSafeInteger(rounds)&&rounds>=route.length);
let state=13579,inputs=0,resets=0,endings=0;
for(let round=0;round<rounds;round++){
  let scene:SceneKey='Room',ended=false;
  const storage=new MemoryRoomStorage(rooms);
  const bus=new SceneCommandBus({storage,ids:{room:0,cabinet:1,lab:2,workbench:3,bookshelf:4,studio:5},
    getScene:()=>scene,select:id=>{scene=id<2?'Room':id<5?'Lab':'Studio'},
    present:()=>{},onDelete:value=>{assert.equal(value,p.finalDeleteAddress);ended=true;endings++}
  });
  const send=(command:string)=>{
    bus.handle(command);inputs++;
    if(bus.painting)bus.update(performance.now()+p.paintMs+1);
    assert.equal(storage.snapshot.files[linkRoom],storage.snapshot.files[linkLab]);
    assert.ok(Object.hasOwn(storage.snapshot.files,bus.cwd),bus.cwd);
  };
  const complete=round%5===0;
  const stop=complete?route.length:Math.floor(round*4/5)%route.length;
  for(const line of route.slice(0,stop))send(line);
  if(complete){
    assert.equal(ended,true);
    assert.equal(scene,'Room');
    assert.ok(p.dreamPaintingFile in storage.snapshot.files['Lab:/workbench/drafting-board']);
    assert.ok(!('key.obj' in storage.snapshot.files[linkLab]));
    assert.ok('key.obj' in storage.snapshot.files[lockDrawer]);
    assert.ok('lock.obj' in storage.snapshot.files[lockDrawer]);
    assert.deepEqual(Object.keys(storage.snapshot.files['Room:/fileroom/cb4-1/sketchbook']),p.portfolio);
  }else{
    for(let i=0;i<32;i++){
      state=Math.imul(1664525,state)+1013904223>>>0;
      send(interruption[state%interruption.length]);
      if(i%4===0)bus.update(performance.now()+60000);
    }
    assert.equal(ended,false);
  }
  const revision=storage.snapshot.revision;
  bus.resetFiles();resets++;
  assert.ok(!storage.importExternal(revision,[{type:'write',path:'Lab:/note.txt',text:'late'}]));
  assert.deepEqual(storage.snapshot.files,seed.files);
  assert.ok(!bus.awaitingAnswer&&!bus.boardActive&&!bus.microphoneActive&&!bus.controllerActive&&!bus.radioChannel);
  bus.dispose();
}
console.log(JSON.stringify({rounds,inputs,resets,endings,interrupted:rounds-endings}));
