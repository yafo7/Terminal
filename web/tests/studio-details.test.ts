import test,{type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import rooms from '#rooms';
import {DirectoryIndex} from '../desk3d/directory-index.ts';
import {SceneCommandBus,type SceneAction,type SceneKey,type TerminalFrame} from '../desk3d/scene-command-bus.ts';
import {MemoryRoomStorage} from '../desk3d/room-storage.ts';
import {archive,linkLab,board} from '../desk3d/room-files.ts';
import {PUZZLE_CONFIG as p} from '../desk3d/puzzleConfig.ts';
import {diaryEntries,diaryPath,easelPath,folioPath,paintingCaption,pictureForEntry} from '../desk3d/studio-files.ts';
import studio from '../desk3d/studio-script.json' with {type:'json'};
import {roomPackage} from '../scripts/room-index.ts';

const album=archive+'/sketchbook';
const dates='010512 010914 020808 040508 040909 041225 051103 060327 061008 061220 061223 061225 061231'
  .split(' ').map(date=>date+'.txt');
const works:Record<string,string>={
  '020808.txt':'tree.png','041225.txt':'forest.png','051103.txt':'road.png',
  '061223.txt':'hometown.png','061225.txt':'hometown.png','061231.txt':'hometown.png',
};

function setup(t:TestContext){
  let now=0,scene:SceneKey='Studio',frame:TerminalFrame;
  t.mock.method(performance,'now',()=>now);
  const storage=new MemoryRoomStorage(rooms);
  const actions:SceneAction[]=[];
  const bus=new SceneCommandBus({storage,ids:{room:0,cabinet:1,lab:2,workbench:3,bookshelf:4,studio:5},
    getScene:()=>scene,select:id=>{scene=id<2?'Room':id<5?'Lab':'Studio'},
    action:a=>{actions.push(a)},present:f=>{frame=f}});
  t.after(()=>bus.dispose());
  function send(...cmds:string[]){
    for(const line of cmds)assert.ok(bus.handle(line),line);
    return frame;
  }
  function advance(ms:number){bus.update(now+=ms);return frame}
  return {bus,storage,send,advance,actions};
}

test('the library, packaged diary and terminal share every dated manuscript and both albums carry authored captions',t=>{
  const {send,advance}=setup(t);
  const source=rooms.files[diaryPath];
  const bundle=roomPackage();
  assert.deepEqual(Object.keys(source),dates);
  assert.deepEqual(diaryEntries(source),JSON.parse(readFileSync(new URL('../desk3d/public/library/diary.json',import.meta.url),'utf8')));
  assert.deepEqual(send('cd diary').entries,dates);
  for(const name of dates){
    const raw=readFileSync(new URL('../../docs/example/Studio/diary/'+name,import.meta.url),'utf8').replaceAll('\r\n','\n').trim();
    assert.equal(source[name],raw);
    assert.equal(String(bundle.get('Studio/diary/'+name)).trim(),raw);
    assert.equal(pictureForEntry(name),works[name]);
    const title=send('cat '+name).description;
    assert.equal(advance(p.studioBeatMs).description,title+'\n'+raw);
  }
  for(const name of p.portfolio){
    const caption=paintingCaption(name);
    assert.ok(caption);
    assert.equal(rooms.files[album][name],caption);
    assert.equal(rooms.files[folioPath][name],caption);
    const first=send('q','cd /sketchbook','cat '+name).description;
    assert.equal(advance(2000).description,first+'\n'+caption);
  }
});

test('run easel lists all dates in place, preserves the input page, retries and observes external edits',t=>{
  const {bus,send,advance,storage}=setup(t);
  const select=send('cd sketchbook','run easel');
  assert.equal(select.cwd,folioPath);
  assert.deepEqual(select.entries,dates);
  const list=new DirectoryIndex(37);
  list.set(select.cwd,select.entries,select.listing);
  const lookup=bus.completionEntries.bind(bus);
  assert.ok(list.total>1);
  assert.equal(list.complete('',0,lookup),undefined);
  for(const prefix of ['06123','draw diary/06123','/diary/06123','Studio:/diary/06123']){
    assert.equal(list.complete(prefix,prefix.length,lookup)?.value,prefix+'1.txt');
    list.cancelCompletion();
  }
  for(const name of [...dates.filter(n=>!works[n]),'06123','061231.png','/sketchbook/061231.txt','unknown']){
    send(name);
    assert.equal(advance(p.studioBeatMs).description,studio.noIdea);
    assert.ok(bus.choosingDiary&&!bus.painting);
    assert.equal(storage.snapshot.revision,0);
  }
  assert.ok(storage.importExternal(0,[{type:'remove',path:diaryPath+'/061231.txt'}]));
  assert.ok(!bus.completionEntries('').includes('061231.txt'));
  assert.ok(!send('061231').entries.includes('061231.txt'));
  assert.ok(bus.choosingDiary);
  assert.deepEqual(send('q').entries,p.portfolio);
  assert.equal(bus.cwd,folioPath);
  assert.ok(!bus.awaitingAnswer&&!bus.painting);
});

for(const [i,[date,name]] of Object.entries(works).entries()){
  test('easel: '+date+' yields '+name+' on the last stroke and travels intact to the board',t=>{
    const {bus,send,advance,storage,actions}=setup(t);
    const args=[date,date.slice(0,6),'draw diary/'+date,'Studio:/diary/'+date,'/diary/'+date.toUpperCase(),date.slice(0,6)];
    assert.equal(send('run easel',args[i]).description,studio.painting);
    assert.deepEqual(actions.at(-1)?.paper,{name,from:easelPath});
    assert.ok(bus.painting&&!bus.awaitingAnswer);
    assert.equal(bus.handle('mv '+name+' sketchbook'),false);
    const caption=paintingCaption(name);
    assert.ok(caption);
    assert.equal(advance(p.paintMs-1).description,studio.painting+'\n'+caption);
    assert.equal(storage.snapshot.revision,0);
    assert.equal(advance(1).description,studio.finished);
    assert.equal(storage.snapshot.files[easelPath][name],caption);
    assert.equal(storage.snapshot.revision,1);
    send('mv '+name+' sketchbook','cat easel');
    assert.ok(advance(2000).description.includes(caption));
    assert.notEqual(advance(p.observePaintingMs-2001).cwd,album);
    assert.equal(advance(1).cwd,album);
    assert.equal(send('q','cat '+name).description,caption);
    if(name===p.dreamPaintingFile){
      assert.equal(advance(999).description,caption);
      assert.equal(advance(1).description,caption+'\n《世界毁灭的纪念画》');
      send('cat '+name);
      const closed=send('q').description;
      assert.equal(advance(1200).description,closed);
    }
    send('q','mv '+name+' cb2-2','run phone',p.labPhone);
    assert.equal(storage.snapshot.files[linkLab][name],caption);
    assert.equal(send('cd '+linkLab,'mv '+name+' /workbench/drafting-board','cd '+board,'run board').cwd,board);
    assert.ok(bus.boardActive);
    assert.equal(bus.revealingCode,name===p.dreamPaintingFile);
  });
}

test('filing a newly painted duplicate from the open album takes the easel copy, with no refiling of earlier loose sheets',t=>{
  const {bus,send,advance,storage,actions}=setup(t);
  send('cd sketchbook','run easel','051103');
  advance(p.paintMs);
  send('run easel','020808');
  advance(p.paintMs);
  send('mv tree sketchbook');
  assert.deepEqual(actions.at(-1)?.paper,{name:'tree.png',from:easelPath,to:folioPath});
  assert.deepEqual(Object.keys(storage.snapshot.files[easelPath]),['road.png']);
  send('cat easel');
  assert.deepEqual(actions.at(-1)?.paper,{name:'tree.png',from:folioPath});
  send('q','run easel','061223');
  advance(2600);
  send('reset');
  advance(3000);
  assert.deepEqual(storage.snapshot.files[easelPath],{});
  assert.ok(!bus.painting&&!bus.studioFiles.preview);
});
