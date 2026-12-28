import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {existsSync,mkdirSync,mkdtempSync,readdirSync,readFileSync,renameSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import rooms from '#rooms';
import {MemoryRoomStorage,loadedName,slots,rack,type RoomEdit} from '../desk3d/room-storage.ts';
import {attachDesktop} from '../desk3d/desktop-storage.ts';
import {archive,board,linkRoom,linkLab,RoomFiles} from '../desk3d/room-files.ts';
import {diaryPath,folioPath,easelPath} from '../desk3d/studio-files.ts';
import {PUZZLE_CONFIG as puzzle} from '../desk3d/puzzleConfig.ts';
import {roomPackage} from '../scripts/room-index.ts';
import {SceneCommandBus,type TerminalFrame} from '../desk3d/scene-command-bus.ts';
import {lockDrawer} from '../desk3d/room-files.ts';

const {Mirror}=createRequire(import.meta.url)('../desktop/mirror.cjs');
test('workshop upgrade moves only the stock card, fills an unused sticky and respects later file edits',t=>{
  const dir=mkdtempSync(join(tmpdir(),'terminal-workshop-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true,maxRetries:5}));
  const name='card.txt',body=rooms.files[linkRoom][name];
  const links={[linkRoom]:linkLab,[linkLab]:linkRoom};
  const current={files:{'Room:/':{},'Lab:/':{'note.txt':puzzle.roomPhone},
    [linkRoom]:{[name]:body},[linkLab]:{[name]:body}},links};
  for(const custom of [false,true]){
    const root=join(dir,custom?'custom':'stock');
    const old={files:{'Room:/':{[name]:custom?'my card':body},'Lab:/':{'note.txt':custom?'2345':''},
      [linkLab]:{},[linkRoom]:{}},links};
    new Mirror(root,dir,old).close();
    const desk=join(root,'Room',name),sticky=join(root,'Lab','note.txt');
    new Mirror(root,dir,current).close();
    assert.equal(readFileSync(sticky,'utf8'),custom?'2345':puzzle.roomPhone);
    if(custom){
      assert.equal(readFileSync(desk,'utf8'),'my card');
      continue;
    }
    assert.equal(existsSync(desk),false);
    for(const folder of ['Room/fileroom/cb2-2','Lab/bookshelf/x02-y02/cb2-2']){
      const file=join(root,folder,name);
      assert.equal(readFileSync(file,'utf8'),body);
      renameSync(file,join(root,folder,'edited.txt'));
    }
    writeFileSync(desk,body);
    new Mirror(root,dir,current).close();
    assert.equal(readFileSync(desk,'utf8'),body);
    assert.equal(existsSync(join(root,'Room/fileroom/cb2-2',name)),false);
  }
});

test('the 1228 upgrade adds the archive once, retires only known stock and leaves the key and player edits alone',t=>{
  const dir=mkdtempSync(join(tmpdir(),'terminal-archive-')),root=join(dir,'GameFiles');
  t.after(()=>rmSync(dir,{recursive:true,force:true,maxRetries:5}));
  const base='Room:/fileroom/',lab='Lab:/bookshelf/x02-y02/';
  const old={files:{
    [base+'cb1-1']:{'history_01.txt':''},
    [base+'cb1-2']:{'note21.txt':'keep my comments'},
    [base+'cb2-1']:{'02.txt':rooms.files[base+'cb2-5']['02.txt'],'03.txt':'edited draft'},
    [base+'cb3-2/diary']:{'1220.txt':'personal notes'},
    [base+'cb4-2']:{'20c_broadcast.txt':'20世纪，播放音乐的频道为 FM 97.5'},
    'Lab:/bookshelf':{'note68.txt':'','note69.txt':'player note'},
    'Studio:/diary':{'06.txt':'player diary','2026-12-23.txt':'','2026-12-24.txt':'player diary 2'},
    [lab+'folder1']:{'lab_log_01.txt':''},
    [lab+'box']:{}
  },links:{}};
  const current={files:Object.fromEntries(Object.entries(rooms.files).filter(([path])=>
    path.startsWith(base)||path===lab+'folder1'||path===lab+'box'||path==='Lab:/bookshelf'||path==='Studio:/diary')),links:{}};
  const file=(name:string)=>join(root,'Room','fileroom',name);
  new Mirror(root,dir,old).close();
  const disk=new Mirror(root,dir,current);
  try{
    const edits:RoomEdit[]=disk.exchange({});
    assert.ok(edits.some(e=>e.type==='remove'&&e.path===lab+'box/key.obj'));
    assert.equal(edits.filter(e=>e.type==='remove'&&e.path.startsWith(base)&&e.path.endsWith('.txt')).length,0);
    assert.ok(!existsSync(file('cb1-1/history_01.txt'))&&!existsSync(file('cb2-1/02.txt')));
    const kept=readdirSync(join(root,'.kept'));
    assert.equal(kept.length,4);
    for(const path of ['Lab/bookshelf/note68.txt','Studio/diary/2026-12-23.txt']){
      assert.ok(!existsSync(join(root,path)));
      assert.ok(kept.some(name=>name.endsWith('-'+path.split('/').pop())));
    }
    assert.equal(readFileSync(join(root,'Lab/bookshelf/note69.txt'),'utf8'),'player note');
    assert.equal(readFileSync(join(root,'Studio/diary/06.txt'),'utf8'),'player diary');
    assert.equal(readFileSync(join(root,'Studio/diary/2026-12-24.txt'),'utf8'),'player diary 2');
    for(const [name,body] of Object.entries({'cb2-1/03.txt':'edited draft','cb1-2/note21.txt':'keep my comments','cb3-2/diary/1220.txt':'personal notes'})){
      assert.equal(readFileSync(file(name),'utf8'),body);
    }
    for(const [path,files] of Object.entries(current.files)){
      for(const [name,value] of Object.entries(files)){
        if(!name.endsWith('.txt')||path===lab+'box'||name==='draw_your_dream.txt'||path==='Lab:/bookshelf')continue;
        assert.equal(readFileSync(join(root,path.replace(':/','/'),name),'utf8'),value);
      }
    }
  }finally{disk.close()}
  rmSync(file('cb3-2/diary/061231.txt'));
  writeFileSync(join(root,'Lab/bookshelf/note68.txt'),'');
  writeFileSync(file('cb4-2/20c_broadcast.txt'),'my broadcast');
  new Mirror(root,dir,current).close();
  assert.ok(!existsSync(file('cb3-2/diary/061231.txt')));
  assert.ok(existsSync(join(root,'Lab/bookshelf/note68.txt')));
  assert.equal(readFileSync(file('cb4-2/20c_broadcast.txt'),'utf8'),'my broadcast');
});

test('cached scans retry unacknowledged edits, observe replacements of equal size and drop deleted files',t=>{
  const dir=mkdtempSync(join(tmpdir(),'terminal-cache-')),root=join(dir,'GameFiles');
  const disk=new Mirror(root,dir,{files:{'Room:/':{'a.txt':'1234','b.txt':'abcd'}},links:{}});
  t.after(()=>{disk.close();rmSync(dir,{recursive:true,force:true,maxRetries:5})});
  const path=join(root,'Room','a.txt');
  assert.deepEqual(disk.exchange({}),[]);
  const cached=disk.textCache.get(path);
  assert.ok(cached);
  disk.deadline=0;
  assert.deepEqual(disk.exchange({}),[]);
  assert.equal(disk.textCache.get(path),cached);
  writeFileSync(path+'.tmp','5678');
  renameSync(path+'.tmp',path);
  disk.deadline=0;
  const expected=[{type:'write',path:'Room:/a.txt',text:'5678'}];
  assert.deepEqual(disk.exchange({}),expected);
  assert.deepEqual(disk.exchange({}),expected);
  assert.deepEqual(disk.exchange({files:{'Room:/':{'a.txt':'5678','b.txt':'abcd'}}}),[]);
  rmSync(path);
  disk.dirty=true;
  assert.deepEqual(disk.exchange({}),[{type:'remove',path:'Room:/a.txt'}]);
  assert.equal(disk.textCache.has(path),false);
});

test('a desk from before the shelf delivery receives the new books only once and keeps local edits',t=>{
  const dir=mkdtempSync(join(tmpdir(),'terminal-shelf-'));
  const root=join(dir,'GameFiles');
  const shelf='Lab:/bookshelf/',file=(bay:string,n:number)=>join(root,'Lab','bookshelf',bay,n+'.txt');
  const old={files:{
    [shelf+'x01-y01']:{'1.txt':'','2.txt':'local'},
    [shelf+'x07-y03']:{'1.txt':'','4.txt':'这里的地址是 114514'},
    [shelf+'x06-y03']:{'1.txt':'original'}
  },links:{}};
  const current={files:Object.fromEntries(Object.keys(old.files).map(path=>[path,rooms.files[path]])),links:{}};
  t.after(()=>rmSync(dir,{recursive:true,force:true,maxRetries:5}));
  new Mirror(root,dir,old).close();
  new Mirror(root,dir,current).close();
  const read=(bay:string,n:number)=>readFileSync(file(bay,n),'utf8');
  for(const n of [1,3,29])assert.equal(read('x01-y01',n),rooms.files[shelf+'x01-y01'][n+'.txt']);
  assert.equal(read('x01-y01',2),'local');
  assert.equal(read('x06-y03',1),'original');
  assert.ok(read('x07-y03',4).includes(puzzle.finalDeleteAddress));
  rmSync(file('x01-y01',3));
  writeFileSync(file('x07-y03',4),'custom');
  new Mirror(root,dir,current).close();
  assert.ok(!existsSync(file('x01-y01',3)));
  assert.equal(read('x07-y03',4),'custom');
});

function setup(){
  const dir=mkdtempSync(join(tmpdir(),'terminal-mirror-'));
  const root=join(dir,'游戏文件');
  const store=new MemoryRoomStorage(rooms);
  const seed={files:store.snapshot.files,links:Object.fromEntries(Object.entries(rooms.rules).map(([k,v])=>[k,v.transfer]))};
  const disk=new Mirror(root,dir,seed);
  const file=(path:string)=>join(root,...path.replace(':/','/').split('/'));
  const sync=()=>{
    disk.dirty=true;
    const edits=disk.exchange({files:store.snapshot.files});
    if(edits.length){
      assert.ok(store.importExternal(store.snapshot.revision,edits));
      assert.deepEqual(disk.exchange({files:store.snapshot.files}),[]);
    }
    return edits;
  };
  return {root,dir,store,file,disk,sync,cleanup:()=>{disk.close();rmSync(dir,{recursive:true,force:true,maxRetries:4})}};
}
const keySource='Lab:/bookshelf/x02-y02/box/key.obj';
function cabinet(store:MemoryRoomStorage){
  let frame:TerminalFrame;
  const bus=new SceneCommandBus({
    storage:store,ids:{room:0,cabinet:1,lab:2,workbench:3,bookshelf:4,studio:5},
    getScene:()=>'Room',select:()=>{},present:f=>{frame=f},
  });
  const send=(line:string)=>{assert.equal(bus.handle(line),true);return frame};
  return {bus,send};
}
test('removing the actual key on disk opens cb3-2, but moving or copying it does not',t=>{
  const {store,file,disk,sync,cleanup}=setup();
  t.after(cleanup);
  const {bus,send}=cabinet(store);
  const lock=lockDrawer+'/lock.obj';
  assert.ok(existsSync(file(lock)));
  for(const origin of [keySource,linkLab+'/key.obj',linkRoom+'/key.obj']){
    assert.equal(send('cd /fileroom/cb3-2').lockedBy,'lock.obj');
    assert.ok(existsSync(file(keySource)));
    if(origin!==keySource){
      renameSync(file(keySource),file(origin));
      sync();
      assert.equal(bus.cabinetUnlocked,false);
      assert.ok(existsSync(file(linkLab+'/key.obj'))&&existsSync(file(linkRoom+'/key.obj')));
    }
    rmSync(file(origin));
    sync();
    assert.equal(bus.cabinetUnlocked,true);
    assert.deepEqual(send('cd /fileroom/cb3-2').entries,['diary/','lock.obj','note060507.txt','note061114.txt','note061226.txt']);
    assert.equal(send('cd diary').cwd,lockDrawer+'/diary');
    assert.ok(!existsSync(file(lockDrawer+'/key.obj')));
    store.reset();
    disk.exchange({reset:true});
    assert.equal(bus.cabinetUnlocked,false);
  }
  writeFileSync(file('Room:/key.obj'),'');
  sync();
  rmSync(file(keySource));
  sync();
  assert.equal(bus.cabinetUnlocked,false);
  rmSync(file('Room:/key.obj'));
  sync();
  assert.equal(bus.cabinetUnlocked,true);
});
test('using the key publishes the two objects in cb3-2, clears both aliases and resets cleanly',t=>{
  const {store,file,disk,sync,cleanup}=setup();
  t.after(cleanup);
  const {bus,send}=cabinet(store);
  store.commit([{type:'move',path:keySource,to:linkLab+'/key.obj'}]);
  sync();
  assert.equal(bus.cabinetUnlocked,false);
  send('cd /fileroom/cb2-2');
  const opened=send('run key');
  assert.equal(opened.cwd,lockDrawer);
  assert.ok(['key.obj','lock.obj','diary/'].every(name=>opened.entries.includes(name)));
  assert.deepEqual(bus.entries(linkRoom),['card.txt']);
  assert.deepEqual(sync(),[]);
  assert.equal(bus.cabinetUnlocked,true);
  for(const dir of [linkRoom,linkLab])assert.ok(!existsSync(file(dir+'/key.obj')));
  for(const name of ['lock.obj','key.obj'])assert.ok(existsSync(file(lockDrawer+'/'+name)));
  store.reset();
  disk.exchange({reset:true});
  assert.ok(existsSync(file(keySource))&&!existsSync(file(lockDrawer+'/key.obj')));
  assert.equal(send('cd /fileroom/cb3-2').lockedBy,'lock.obj');
});
test('older game directories gain lock.obj once without undoing an offline key deletion',t=>{
  const {store,file,disk,dir,root,cleanup}=setup();
  t.after(cleanup);
  disk.close();
  const lock=file(lockDrawer+'/lock.obj');
  rmSync(lock);
  rmSync(join(root,'.terminal-seven-lock-v1'));
  rmSync(file(keySource));
  const newer=new Mirror(root,dir,disk.seed);
  t.after(()=>newer.close());
  assert.ok(existsSync(lock));
  const {bus}=cabinet(store);
  assert.ok(store.importExternal(0,newer.exchange({})));
  assert.ok(bus.cabinetUnlocked);
  assert.ok(!existsSync(file(keySource)));
  newer.close();
  rmSync(lock);
  const again=new Mirror(root,dir,disk.seed);
  try{assert.ok(!existsSync(lock))}finally{again.close()}
});
test('portable files round trip across both cb2-2 names, note, external edit, physical move and timeout',t=>{
  const {store,file,disk,sync,root,cleanup}=setup();
  t.after(cleanup);
  const source='Lab:/bookshelf/x02-y02/box/key.obj';
  const note='Lab:/note.txt';
  const old=store.snapshot;
  assert.deepEqual(sync(),[]);
  store.commit([{type:'move',path:source,to:linkLab+'/key.obj'},{type:'write',path:note,text:'82460'}]);
  assert.deepEqual(sync(),[]);
  assert.equal(readFileSync(file(note),'utf8'),'82460');
  for(const drawer of [linkLab,linkRoom])assert.ok(existsSync(file(drawer+'/key.obj')));
  writeFileSync(file(note),'\uFEFF中文\r\n1');
  renameSync(file(linkRoom+'/key.obj'),file('Room:/key.obj'));
  sync();
  assert.equal(store.snapshot.files['Lab:/']['note.txt'],'中文\n1');
  assert.ok('key.obj' in store.snapshot.files['Room:/']);
  assert.ok(!existsSync(file(linkLab+'/key.obj')));
  assert.equal(store.snapshot.files[linkLab],store.snapshot.files[linkRoom]);
  writeFileSync(file('Studio:/new.txt'),'extra');
  sync();
  writeFileSync(file('Room:/another.txt'),'late');
  writeFileSync(file('Room:/personal.dat'),'preserved');
  store.reset();
  disk.exchange({reset:true});
  assert.deepEqual(sync(),[]);
  assert.deepEqual(store.snapshot.files,old.files);
  assert.deepEqual(readdirSync(join(root,'.kept')).map(n=>readFileSync(join(root,'.kept',n),'utf8')).sort(),['extra','late']);
  assert.equal(readFileSync(file('Room:/personal.dat'),'utf8'),'preserved');
  assert.ok(existsSync(file(source))&&!existsSync(file('Room:/key.obj')));
  assert.equal(readFileSync(file(note),'utf8'),'82460');
});
test('drawing keeps its text in memory, while the real picture reaches the other album, drawer and board',t=>{
  const {store,dir,file,disk,sync,cleanup}=setup();
  t.after(cleanup);
  const pictures=join(dir,'assets','puzzle');
  mkdirSync(pictures,{recursive:true});
  const bytes=Buffer.from('89504e470d0a1a0a','hex');
  writeFileSync(join(pictures,'dream_normal.png'),bytes);
  const fs=new RoomFiles(rooms,store);
  fs.put(easelPath,'hometown.png','drawing payload');
  const album=archive+'/sketchbook';
  for(const [from,to] of [[easelPath,folioPath],[album,linkRoom],[linkLab,board]]){
    const item=fs.lookup(from,'hometown.png');
    assert.ok(item);
    fs.move(item,to);
    assert.deepEqual(sync(),[]);
    assert.deepEqual(readFileSync(file(to+'/hometown.png')),bytes);
    assert.equal(fs.lookup(to,'hometown.png')?.text,'drawing payload');
  }
  assert.ok(!existsSync(file(linkRoom+'/hometown.png')));
  store.reset();
  disk.exchange({reset:true});
  assert.ok(!existsSync(file(board+'/hometown.png')));
  assert.deepEqual(sync(),[]);
});

test('upgrading an old GameFiles fills the missing prints once and preserves offline edits',t=>{
  const dir=mkdtempSync(join(tmpdir(),'album-upgrade-'));
  const root=join(dir,'GameFiles'),album=archive+'/sketchbook';
  const store=new MemoryRoomStorage(rooms);
  const files=store.snapshot.files;
  const seed={files,links:{},mirrors:{[folioPath]:album}};
  const packaged=roomPackage();
  const path=(folder:string)=>folder.replace(':/','/');
  const copy=(name:string)=>join(root,path(album),name);
  const image=(name:string)=>packaged.get(path(folioPath)+'/'+name) as Buffer;
  let disk:InstanceType<typeof Mirror>|undefined;
  t.after(()=>{disk?.close();rmSync(dir,{recursive:true,force:true,maxRetries:4})});
  for(const folder of [folioPath,album]){
    mkdirSync(join(dir,path(folder)),{recursive:true});
    for(const name of puzzle.portfolio)writeFileSync(join(dir,path(folder),name),image(name));
  }
  const entry=(date:string)=>join(root,path(diaryPath),date+'.txt');
  const [forest,road,tree]=puzzle.portfolio;
  const legacy={...files,[album]:{},[diaryPath]:{'06.txt':'earlier draft'},
    [folioPath]:{[forest]:'',[tree]:'','street.png':''}};
  disk=new Mirror(root,dir,{files:legacy,links:{}});
  disk.close();
  writeFileSync(entry('020808'),'edited journal');
  writeFileSync(copy(forest),'edited by player');
  writeFileSync(join(root,'Lab','note.txt'),'keep note');
  disk=new Mirror(root,dir,seed);
  assert.equal(readFileSync(copy(forest),'utf8'),'edited by player');
  assert.equal(readFileSync(join(root,'Lab','note.txt'),'utf8'),'keep note');
  for(const name of [road,tree])assert.deepEqual(readFileSync(copy(name)),image(name));
  assert.deepEqual(readFileSync(join(root,path(folioPath),road)),image(road));
  assert.equal(readFileSync(entry('06'),'utf8'),'earlier draft');
  assert.equal(readFileSync(entry('020808'),'utf8'),'edited journal');
  assert.equal(readFileSync(entry('061231'),'utf8'),files[diaryPath]['061231.txt']);
  disk.close();
  renameSync(copy(road),join(root,path(linkRoom),road));
  renameSync(entry('061231'),entry('other'));
  disk=new Mirror(root,dir,seed);
  assert.ok(!existsSync(copy(road)));
  assert.ok(!existsSync(entry('061231')));
  assert.ok(disk.exchange({}).some((edit:RoomEdit)=>edit.type==='remove'&&edit.path===album+'/'+road));
  disk.exchange({reset:true});
  for(const name of puzzle.portfolio)assert.deepEqual(readFileSync(copy(name)),image(name));
  assert.ok(!existsSync(join(root,path(linkRoom),road)));
  assert.equal(readFileSync(entry('061231'),'utf8'),files[diaryPath]['061231.txt']);
  assert.ok(readdirSync(join(root,'.kept')).some(name=>name.endsWith(forest)));
});

test('external player and DVD moves change occupancy without importing external audio or video',t=>{
  const {store,file,disk,sync,cleanup}=setup();
  t.after(cleanup);
  for(const slot of ['player','dvd'] as const){
    const name=rooms.media[slot][0];
    const from=rack+'/'+name,to=slots[slot]+'/'+name;
    renameSync(file(from),file(to));
    sync();
    assert.equal(loadedName(store.snapshot,slot),name);
    store.commit([{type:'move',path:to,to:from}]);
    sync();
    assert.equal(loadedName(store.snapshot,slot),undefined);
    assert.ok(existsSync(file(from))&&!existsSync(file(to)));
  }
  const custom=file('Lab:/workbench/DVD/extra.mp4');
  writeFileSync(custom,'not a catalogue entry');
  assert.deepEqual(sync(),[]);
  store.reset();disk.exchange({reset:true});
  assert.equal(readFileSync(custom,'utf8'),'not a catalogue entry');
});

test('desktop paths reject Windows device names, traversal, links, and unowned directories',t=>{
  const {store,file,disk,dir,cleanup}=setup();t.after(cleanup);
  for(const name of ['../x.txt','..\\outside.txt','C:tmp.txt','lpt1.txt','a.txt:zone','NUL.txt','_index.json','x.exe']){
    const files={...store.snapshot.files,'Lab:/':{...store.snapshot.files['Lab:/'],[name]:'bad'}};
    assert.throws(()=>disk.exchange({files}));
  }
  const unrelated=join(dir,'unrelated');
  mkdirSync(unrelated);
  assert.throws(()=>new Mirror(unrelated,dir,{files:store.snapshot.files,links:{}}),/Unmanaged/);
  const target=file('Studio:/diary');
  renameSync(target,target+'-saved');
  symlinkSync(unrelated,target,'junction');
  assert.throws(()=>disk.exchange({reset:true}),/Unsafe/);
  assert.deepEqual(readdirSync(unrelated),[]);
});
test('a delayed scan cannot reinstate a previous round or overwrite a newer command',async t=>{
  const store=new MemoryRoomStorage(rooms);
  const original=store.snapshot.files;
  let unblock!:(edits:RoomEdit[])=>void;
  const sent:unknown[]=[];
  const client=attachDesktop(store,{exchange(msg){
    sent.push(msg);
    if(sent.length===1)return new Promise(resolve=>{unblock=resolve});
    return Promise.resolve([]);
  }});
  t.after(()=>client.close());
  await Promise.resolve();
  store.commit([{type:'write',path:'Lab:/note.txt',text:'first'}]);
  store.reset();
  unblock([{type:'write',path:'Lab:/note.txt',text:'late'}]);
  await client.flush();
  assert.deepEqual(sent,[{},{reset:true}]);
  assert.deepEqual(store.snapshot.files,original);
});
