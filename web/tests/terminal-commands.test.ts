import {test} from 'node:test';
import assert from 'node:assert/strict';
import rooms from '#rooms';
import {roomPackage} from '../scripts/room-index.ts';
import {DirectoryIndex,type DirectoryLookup} from '../desk3d/directory-index.ts';
import {SceneCommandBus,type SceneAction,type TerminalFrame} from '../desk3d/scene-command-bus.ts';
import {MemoryRoomStorage,slots,rack,loadedName} from '../desk3d/room-storage.ts';
import {RoomFiles,roots,type SceneKey} from '../desk3d/room-files.ts';
import {clearProgress,endingCommand,startMode} from '../desk3d/postgame.ts';
import {PUZZLE_CONFIG as puzzle} from '../desk3d/puzzleConfig.ts';

function setup(scene:SceneKey){
  const storage=new MemoryRoomStorage(rooms);
  const actions:SceneAction[]=[];
  const index=new DirectoryIndex(52);
  let frame:TerminalFrame,resets=0;
  const bus=new SceneCommandBus({
    ids:{room:0,cabinet:1,lab:2,workbench:3,bookshelf:4,studio:5},
    storage,getScene:()=>scene,select:id=>{scene=id<2?'Room':id<5?'Lab':'Studio'},
    present:f=>{frame=f;index.set(f.cwd,f.entries)},
    onReset:()=>{resets++},action:a=>{actions.push(a)}
  });
  const lookup:DirectoryLookup=(path,mode)=>bus.completionEntries(path,mode);
  const ghost=(line:string)=>index.preview(line,line.length,lookup);
  const tab=(line:string)=>index.complete(line,line.length,lookup)?.value;
  const send=(line:string)=>{bus.handle(line);return frame};
  return {bus,storage,index,actions,send,tab,ghost,get resets(){return resets}};
}

test('both framed photos are actual PNG files with one caption, one index entry and one interaction each',()=>{
  const files=roomPackage(),fs=new RoomFiles();
  const {send,actions,ghost,tab}=setup('Room');
  for(const [stem,w,h] of [['photo1',1259,861],['photo2',1080,1920]] as const){
    const name=stem+'.png',bytes=files.get('Room/'+name);
    assert.ok(Buffer.isBuffer(bytes));
    assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
    assert.equal(bytes.readUInt32BE(16),w);
    assert.equal(bytes.readUInt32BE(20),h);
    assert.ok(!files.has('Room/'+stem+'.txt'));
    assert.deepEqual(fs.names(roots.Room).filter(n=>n.startsWith(stem)),[name]);
    assert.equal(ghost('cat '+stem),'.png');
    assert.equal(tab('cat '+stem),'cat '+name);
    for(const identifier of [name,stem,stem+'.txt',name.toUpperCase()]){
      assert.equal(fs.lookup(roots.Room,identifier)?.name,name);
      assert.equal(send('cat '+identifier).description,rooms.files[roots.Room][name]);
      assert.equal(actions.at(-1)?.target,stem);
      send('q');
    }
  }
  assert.ok(!send('mv photo2 fileroom').entries.includes('photo2.png'));
  assert.ok(send('cd fileroom').entries.includes('photo2.png'));
});

test('ghost text is a read-only preview of Tab, including cross-page matches, locked paths and external edits',()=>{
  const {send,tab,index,storage,ghost}=setup('Room');
  for(let i=0;i<8;i++)assert.equal(ghost('cat ph'),'oto1.png');
  assert.equal(tab('cat ph'),'cat photo1.png');
  for(let i=0;i<8;i++)assert.equal(ghost('cat photo1.png'),'');
  assert.equal(tab('cat photo1.png'),'cat photo2.png');
  assert.equal(ghost('cat zzz'),'');
  assert.equal(ghost('run ph'),'one');
  assert.equal(index.preview('cat ph',4),'');
  assert.equal(ghost('cat fileroom/cb1-2/no'),'te020501.txt');
  assert.equal(ghost('cd fileroom/cb3-2/di'),'');
  assert.equal(ghost('cat Lab:/no'),'');
  send('cd fileroom');
  assert.equal(ghost('cd cb4-5'),'/');
  assert.equal(index.label,'1/2');
  index.turn(1);
  assert.equal(ghost('cd cb1-'),'1/');
  assert.equal(index.label,'2/2');
  send('cd ..');
  storage.importExternal(storage.snapshot.revision,[{type:'remove',path:'Room:/photo1.png'}]);
  assert.equal(ghost('cat ph'),'oto2.png');
  assert.equal(tab('cat ph'),'cat photo2.png');
});

test('Tab stops after a folder or source, then resumes on the first character of the next name',()=>{
  const {ghost,tab,index}=setup('Room');
  const folder=tab('cd f')!;
  assert.equal(folder,'cd fileroom/');
  assert.equal(ghost(folder),'');
  assert.equal(tab(folder),undefined);
  assert.equal(ghost(folder+'c'),'b1-1/');
  assert.equal(tab(folder+'c'),folder+'cb1-1/');
  assert.equal(ghost(folder+'cb1-1/'),'');
  assert.equal(tab(folder+'cb1-1/'),folder+'cb1-2/');
  index.cancelCompletion();
  assert.equal(tab(folder+'cb1-2/'),undefined);
  assert.equal(tab('cat fileroom/cb1-2/n'),'cat fileroom/cb1-2/note020501.txt');
  const lab=setup('Lab');
  lab.send('cd workbench');
  const source=lab.tab('mv lp2')!;
  assert.equal(source,'mv lp2.mp3');
  assert.equal(lab.ghost(source+' '),'');
  assert.equal(lab.tab(source+' '),undefined);
  assert.equal(lab.tab(source+' p'),source+' player/');
  const studio=setup('Studio');
  assert.equal(studio.ghost('cd '),'');
  assert.equal(studio.tab('cd d'),'cd diary/');
  assert.equal(studio.ghost('cat diary/'),'');
  assert.equal(studio.tab('cat diary/'),undefined);
});

test('both directions of every disc transfer support short names and preserve the actual case index',()=>{
  const {send,storage,actions,ghost,tab,bus}=setup('Lab');
  send('cd workbench/cd-rack');
  for(const device of ['player','dvd'] as const){
    for(const [index,name] of rooms.media[device].entries()){
      const stem=name.slice(0,-4);
      assert.equal(ghost('mv '+stem),name.slice(-4));
      assert.equal(tab('mv '+stem),'mv '+name);
      const dest=device==='dvd'?'DVD':'player';
      assert.equal(tab('mv '+stem+' '+dest[0]),'mv '+stem+' '+dest+'/');
      const insert=send('mv '+stem.toUpperCase()+' ../'+dest);
      assert.ok(!insert.entries.includes(name),name);
      assert.deepEqual(actions.at(-1)?.media,{device,index,remove:false});
      assert.equal(actions.at(-1)?.target,name);
      assert.equal(loadedName(storage.snapshot,device),name);
      if(device==='dvd')assert.equal(bus.dvdDisc?.name,name);
      assert.deepEqual(send('cd ../'+dest).entries,[name]);
      assert.match(send('mv '+stem+' ../cd-rack').reply,/^\[ok\]/);
      assert.deepEqual(actions.at(-1)?.media,{device,index,remove:true});
      assert.equal(loadedName(storage.snapshot,device),undefined);
      assert.ok(send('cd ../cd-rack').entries.includes(name));
    }
  }
});

test('short media names still honour exact paths, extensions, swaps and inventory',()=>{
  const {send,storage,actions,ghost,tab}=setup('Lab');
  send('cd workbench');
  assert.equal(ghost('mv rain_'),'window.mp4');
  assert.equal(ghost('MV "rain_'),'window.mp4');
  assert.equal(tab('mv cd-rack/lp2'),'mv cd-rack/lp2.mp3');
  for(const cmd of ['mv lp1 dvd','mv rain_window player','mv wrong/lp1 player','mv wrong/rain_window dvd',
    'mv missing dvd','mv missing player','mv lp1.txt player','mv rain_window.mp3 dvd']){
    assert.doesNotMatch(send(cmd).reply,/^\[ok\]/,cmd);
  }
  assert.equal(storage.snapshot.revision,0);
  send('mv cd-rack/lp2 player');
  assert.match(send('mv lp1 player').reply,/^\[ok\]/);
  assert.equal(loadedName(storage.snapshot,'player'),'lp1.mp3');
  assert.ok(Object.hasOwn(storage.snapshot.files[rack],'lp2.mp3'));
  assert.match(send('mv player/lp2 cd-rack').reply,/No such/);
  assert.match(send('mv player/lp1 cd-rack').reply,/^\[ok\]/);
  send('cd cd-rack');
  send('mv rain_window ..');
  assert.equal(actions.at(-1)?.media?.caseOnly,true);
  assert.ok(!Object.hasOwn(storage.snapshot.files[rack],'rain_window.mp4'));
  send('mv ../rain_window .');
  assert.ok(Object.hasOwn(storage.snapshot.files[rack],'rain_window.mp4'));
  assert.equal(storage.snapshot.revision,5);
});

test('when two formats share a name the drive selects its own format, with explicit extensions taking priority',()=>{
  const {send,storage}=setup('Lab');
  storage.importExternal(0,['mp3','mp4'].map(ext=>({type:'write' as const,path:rack+'/same.'+ext,text:''})));
  send('cd workbench/cd-rack');
  assert.match(send('mv same.mp3 DVD').reply,/格式/);
  assert.match(send('mv same DVD').reply,/^\[ok\]/);
  assert.equal(loadedName(storage.snapshot,'dvd'),'same.mp4');
  assert.match(send('mv same player').reply,/^\[ok\]/);
  assert.equal(loadedName(storage.snapshot,'player'),'same.mp3');
});

test('file prompts complete valid names while echo, phone and microphone text stay literal',()=>{
  const {send,ghost,tab}=setup('Lab');
  assert.equal(ghost('echo ph'),'');
  assert.equal(ghost('echo 82460 > no'),'');
  assert.equal(tab('echo 82460 > no'),undefined);
  send('echo 82460 > note.txt');
  assert.equal(send('cat note').description,'cat: note: Permission denied');
  send('run phone');
  assert.equal(ghost('ph'),'');
  send('q');
  send('run mic');
  assert.equal(tab('draw ur ph'),undefined);
  send('q');
  assert.equal(ghost('cat bookshelf/note67'),'.txt');
  assert.equal(ghost('cat bookshelf/note69'),'');
  send('cd bookshelf');
  assert.equal(ghost('cat note6'),'7.txt');
  assert.equal(tab('cat note6'),'cat note67.txt');
  const studio=setup('Studio');
  studio.send('run easel');
  assert.equal(studio.ghost(puzzle.dreamDiaryName),'.txt');
  assert.equal(studio.tab(puzzle.dreamDiaryName),puzzle.dreamDiaryName+'.txt');
});

test('explicit reset outranks a pending answer and clears the entire round, unlike normal expiry',()=>{
  const game=setup('Lab');
  const {storage,bus,send}=game;
  const seed=storage.snapshot.files;
  assert.ok(bus.suggestions().includes('reset'));
  const current=send('pwd');
  assert.equal(send('help'),current);
  send('echo reset > note');
  send('cd workbench');
  send('mv rain_window dvd');
  send('run radio');
  send(puzzle.targetRadioChannel);
  send('run mic');
  assert.ok(bus.awaitingAnswer);
  assert.equal(game.resets,0);
  send(' ReSeT ');
  assert.equal(game.resets,1);
  assert.ok(!bus.awaitingAnswer);
  assert.equal(bus.dvdDisc.name,'');
  assert.deepEqual(storage.snapshot.files,seed);
  send('reset extra');
  bus.resetFiles();
  assert.equal(game.resets,1);
});

test('reset on the ending accepts only its own line and preserves preferences outside progress',()=>{
  const state=new Map([[puzzle.clearedKey,'true'],[puzzle.openingCallKey,'3'],['sound','42']]);
  const storage={removeItem:(key:string)=>state.delete(key),getItem:(key:string)=>state.get(key)??null};
  const url=new URL('https://example.test/');
  const input=endingCommand(()=>clearProgress(storage));
  const press=(key:string)=>input({key,ctrlKey:false,metaKey:false,altKey:false,isComposing:false});
  for(const s of ['preset','reset extra','reset!','not-reset']){
    [...s].forEach(press);press('Enter');
    assert.equal(startMode(url,storage),'cleared');
  }
  [...'RESET'].forEach(press);press('Escape');press('Enter');
  assert.equal(startMode(url,storage),'cleared');
  [...'RESEX'].forEach(press);press('Backspace');press('T');press('Enter');
  assert.equal(startMode(url,storage),'game');
  assert.deepEqual([...state],[['sound','42']]);
});
