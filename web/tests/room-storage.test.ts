import {test} from 'node:test';
import assert from 'node:assert/strict';
import rooms from '#rooms';
import {Countdown} from '../desk3d/countdown.ts';
import {PUZZLE_CONFIG as puzzle} from '../desk3d/puzzleConfig.ts';
import {MemoryRoomStorage,connectRoomMirror,slots,rack,type RoomChange,type RoomEdit} from '../desk3d/room-storage.ts';
import {SceneCommandBus,type TerminalFrame,type SceneKey} from '../desk3d/scene-command-bus.ts';

function session(){
  let scene:SceneKey='Room';
  const storage=new MemoryRoomStorage(rooms);
  const media:[string,boolean][]=[];
  const changes:RoomChange[]=[],frames:TerminalFrame[]=[],ink:string[]=[],actions:string[]=[];
  const initial=storage.snapshot;
  storage.subscribe(e=>changes.push(e));
  const bus=new SceneCommandBus({
    storage,
    ids:{room:0,cabinet:1,lab:2,workbench:3,bookshelf:4,studio:5},
    getScene:()=>scene,select:id=>{scene=id<2?'Room':id<5?'Lab':'Studio'},
    present:frame=>frames.push(frame),writeNote:text=>ink.push(text),
    onExternalMedia:(slot,occupied)=>media.push([slot,occupied]),
    action:a=>{actions.push(a.kind)}
  });
  function send(...commands:string[]){
    for(const command of commands){
      bus.handle(command);
      if(bus.painting)bus.update(performance.now()+puzzle.paintMs+1);
    }
    return frames.at(-1)!;
  }
  const incoming=(...edits:RoomEdit[])=>storage.importExternal(storage.snapshot.revision,edits);
  return {storage,bus,changes,initial,frames,ink,actions,send,incoming,media};
}

test('external changes update live cat, listing and completion without a second command or feedback',()=>{
  const {bus,storage,frames,changes,ink,actions,send,incoming}=session();
  send('cat fileroom/cb2-2/card.txt');
  const original=rooms.files['Room:/fileroom/cb2-2']['card.txt'];
  incoming({type:'write',path:'Room:/fileroom/cb2-2/card.txt',text:'100'});
  assert.equal(frames.at(-1)?.description,'100');
  assert.deepEqual(actions,['read']);
  assert.equal(rooms.files['Room:/fileroom/cb2-2']['card.txt'],original);
  assert.ok(Object.isFrozen(storage.snapshot.files['Room:/']));
  send('ls');
  incoming({type:'mkdir',path:'Room:/temp'},{type:'write',path:'Room:/temp/new.txt',text:'new'});
  assert.ok(frames.at(-1)?.reply.includes('temp/'));
  assert.deepEqual(bus.completionEntries('temp/'),['new.txt']);
  incoming({type:'move',path:'Room:/temp',to:'Room:/temp2'});
  assert.deepEqual(bus.completionEntries('temp/'),[]);
  assert.equal(send('cd temp2','cat new').description,'new');
  incoming({type:'remove',path:'Room:/temp2'});
  assert.equal(bus.cwd,'Room:/');
  assert.ok(!frames.at(-1)?.entries.includes('temp2/'));
  send('run phone');
  incoming({type:'write',path:'Room:/a.txt',text:'A'});
  assert.ok(bus.awaitingAnswer);
  assert.equal(send('11098').scene,'Lab');
  send('cat note');
  incoming({type:'write',path:'Lab:/note.txt',text:'008'});
  assert.equal(ink.at(-1),'008');
  assert.equal(frames.at(-1)?.description,'cat: note: Permission denied');
  assert.ok(changes.every(e=>e.origin==='external'));
  send('echo 82460 > note');
  assert.equal(storage.snapshot.files['Lab:/']['note.txt'],'008');
  assert.equal(changes.at(-1)?.origin,'external');
  assert.equal(ink.at(-1),'008');
  const count=frames.length;
  bus.dispose();
  incoming({type:'remove',path:'Lab:/note.txt'});
  assert.equal(frames.length,count);
});

test('game exports final destinations in one revision including cross-room and mirrored writes',()=>{
  const {storage,changes,send}=session();
  send('run phone','11098','mv key.obj bookshelf/x02-y02/cb2-2');
  assert.equal(changes.length,1);
  assert.deepEqual(changes[0].edits,[{type:'move',path:'Lab:/bookshelf/x02-y02/box/key.obj',to:'Room:/fileroom/cb2-2/key.obj'}]);
  send('run radio','FM97.5','run mic','draw ur dream','run easel','061231.txt','mv hometown.png sketchbook');
  const copy=changes.at(-1)!;
  assert.equal(copy.edits.length,2);
  assert.equal(copy.after.revision,copy.before.revision+1);
  assert.ok(Object.hasOwn(copy.before.files['Studio:/easel'],'hometown.png'));
  assert.ok(!Object.hasOwn(copy.after.files['Studio:/easel'],'hometown.png'));
  assert.equal(copy.after.files['Studio:/sketchbook']['hometown.png'],storage.snapshot.files['Room:/fileroom/cb4-1/sketchbook']['hometown.png']);
});

test('external media placement and an in-game ejection share one slot and one rack',()=>{
  const {storage,incoming,send,media}=session();
  send('run phone','11098','cd workbench/cd-rack');
  incoming({type:'move',path:rack+'/lp2.mp3',to:slots.player+'/lp2.mp3'});
  assert.ok(!send('ls').entries.includes('lp2.mp3'));
  const swapped=send('mv lp1.mp3 ../player');
  assert.ok(swapped.entries.includes('lp2.mp3'));
  assert.deepEqual(send('cd ../player').entries,['lp1.mp3']);
  assert.deepEqual(send('mv lp1.mp3 ../cd-rack').entries,[]);
  assert.ok(Object.hasOwn(storage.snapshot.files[rack],'lp2.mp3'));
  assert.deepEqual(media,[['player',true]]);
  incoming({type:'move',path:rack+'/lp2.mp3',to:slots.player+'/lp2.mp3'});
  incoming({type:'remove',path:slots.player+'/lp2.mp3'});
  assert.deepEqual(media.at(-1),['player',true]);
  assert.match(send('mv lp2.mp3 player').reply,/No such file/);
});

test('420 elapsed seconds restore all rooms exactly once including locks, devices, note and added files',()=>{
  const {bus,storage,initial,changes,ink,incoming,send}=session();
  let now=0;
  const clock=new Countdown(420,()=>now);
  clock.onElapsed=()=>bus.resetFiles();
  clock.start();
  send('run phone','11098','echo 82460 > note','mv key.obj bookshelf/x02-y02/cb2-2','cd workbench/cd-rack','mv lp1.mp3 ../player','mv rain_window.mp4 ../DVD');
  assert.equal(bus.entries().length,8);
  send('run phone','82460','cd fileroom/cb2-2','run key');
  assert.equal(send('cd ../cb3-2').entries[0],'diary/');
  send('run phone','11098','run radio','FM97.5','run mic','draw ur dream','run easel','061231.txt','mv hometown.png sketchbook','cat easel');
  assert.equal(bus.awaitingAnswer,true);
  incoming({type:'write',path:'Lab:/added.txt',text:'new'},{type:'remove',path:'Room:/fileroom/cb2-2/card.txt'});
  const saved=storage.snapshot;
  now=419999;
  assert.equal(clock.checkElapsed(),false);
  assert.equal(storage.snapshot,saved);
  now=420000;
  assert.equal(clock.checkElapsed(),true);
  assert.deepEqual(storage.snapshot.files,initial.files);
  assert.equal(ink.at(-1),rooms.files['Lab:/']['note.txt']);
  assert.equal(bus.awaitingAnswer,false);
  assert.equal(bus.radioChannel,'');
  assert.equal(storage.importExternal(saved.revision,[{type:'write',path:'Lab:/note.txt',text:'late'}]),false);
  now+=60000;
  assert.equal(clock.checkElapsed(),false);
  assert.equal(changes.filter(e=>e.origin==='reset').length,1);
  assert.deepEqual(storage.snapshot.files,initial.files);
  assert.deepEqual(send('cd sketchbook').entries,puzzle.portfolio);
  assert.deepEqual(send('cat easel').entries,puzzle.portfolio);
  assert.equal(bus.awaitingAnswer,false);
  send('q','run easel','061225','cat easel');
  bus.update(performance.now()+5500);
  assert.equal(send('q').cwd,'Room:/fileroom/cb4-1/sketchbook');
  assert.equal(send('cd ..').cwd,'Room:/fileroom/cb4-1');
  assert.equal(send('cd ../cb3-2').reply,'permission denied');
  assert.deepEqual(send('run phone','11098','cd workbench/player').entries,[]);
  assert.equal(send('cd ../cd-rack').entries.length,10);
  assert.ok(send('cd /bookshelf/x02-y02/box').entries.includes('key.obj'));
});

test('a stopped or edited clock cannot restore files, resumed and subsequent deadlines fire once',()=>{
  let now=0,count=0;
  const clock=new Countdown(420,()=>now);
  clock.onElapsed=()=>count++;
  clock.start();now=100000;clock.pause();
  now+=500000;
  assert.equal(clock.checkElapsed(),false);
  clock.start();now+=320001;clock.checkElapsed();
  assert.equal(count,1);
  clock.reset(0);clock.start();clock.checkElapsed();
  assert.equal(count,1);
  clock.reset(2);clock.start();now+=3000;clock.checkElapsed();
  assert.equal(count,2);
});

test('desktop port receives committed changes and resets, never its own watcher notifications',()=>{
  const {storage,bus,send}=session();
  const writes:RoomChange[]=[];
  let notify:((revision:number,edits:readonly RoomEdit[])=>boolean)|undefined;
  const disconnect=connectRoomMirror(storage,{
    enqueue:change=>writes.push(change),
    watch:receive=>{notify=receive;return ()=>{notify=undefined}}
  });
  send('run phone','11098','mv key.obj bookshelf/x02-y02/cb2-2');
  assert.equal(writes.length,1);
  const revision=writes[0].after.revision;
  assert.equal(notify!(revision,[{type:'write',path:'Lab:/note.txt',text:'456'}]),true);
  assert.equal(storage.snapshot.files['Lab:/']['note.txt'],'456');
  assert.equal(send('cat note').description,'cat: note: Permission denied');
  assert.equal(writes.length,1);
  bus.resetFiles();
  assert.deepEqual(writes.map(e=>e.origin),['game','reset']);
  assert.equal(writes[1].after.files['Lab:/']['note.txt'],rooms.files['Lab:/']['note.txt']);
  assert.equal(notify!(revision,[{type:'remove',path:'Lab:/note.txt'}]),false);
  disconnect();
  send('mv key.obj bookshelf/x02-y02/cb2-2');
  assert.equal(notify,undefined);
  assert.equal(writes.length,2);
});

test('reject out-of-root paths, metadata and incomplete batches with no partial effects',()=>{
  const {storage,initial,incoming}=session();
  for(const path of ['Room:/../Lab/note.txt','C:/note.txt','Room:/','Lab:/_rules.json','Studio:/dir\\name','Room:/con.txt','Lab:/note.txt:alt']){
    assert.throws(()=>incoming({type:'remove',path:'Room:/fileroom/cb2-2/card.txt'},{type:'write',path,text:'bad'}));
    assert.equal(storage.snapshot,initial);
  }
});
