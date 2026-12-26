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
import {folioPath,easelPath} from '../desk3d/studio-files.ts';

const {Mirror}=createRequire(import.meta.url)('../desktop/mirror.cjs');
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
  assert.equal(readFileSync(file(note),'utf8'),'');
});
test('drawing keeps its text in memory, while the real picture reaches the other album, drawer and board',t=>{
  const {store,dir,file,disk,sync,cleanup}=setup();
  t.after(cleanup);
  const pictures=join(dir,'assets','puzzle');
  mkdirSync(pictures,{recursive:true});
  const bytes=Buffer.from('89504e470d0a1a0a','hex');
  writeFileSync(join(pictures,'dream_normal.png'),bytes);
  const fs=new RoomFiles(rooms,store);
  fs.put(easelPath,'dream.png','drawing payload');
  const album=archive+'/sketchbook';
  for(const [from,to] of [[easelPath,folioPath],[album,linkRoom],[linkLab,board]]){
    const item=fs.lookup(from,'dream.png');
    assert.ok(item);
    fs.move(item,to);
    assert.deepEqual(sync(),[]);
    assert.deepEqual(readFileSync(file(to+'/dream.png')),bytes);
    assert.equal(fs.lookup(to,'dream.png')?.text,'drawing payload');
  }
  assert.ok(!existsSync(file(linkRoom+'/dream.png')));
  store.reset();
  disk.exchange({reset:true});
  assert.ok(!existsSync(file(board+'/dream.png')));
  assert.deepEqual(sync(),[]);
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
