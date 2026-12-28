import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {DirectoryIndex,directoryCols,pageStep} from '../desk3d/directory-index.ts';
import {lastPageStart,pageStart,panelProse,proofLayout} from '../desk3d/panel-layout.ts';
import {loadPublishedRooms} from '../desk3d/room-package.ts';
import {MemoryRoomStorage} from '../desk3d/room-storage.ts';
import {SceneCommandBus,type SceneKey,type TerminalFrame} from '../desk3d/scene-command-bus.ts';
import {roomPackage} from '../scripts/room-index.ts';

const base='Room:/fileroom/';
const down=pageStep('d',true),up=pageStep('u',true);
const source=(path:string)=>readFileSync('../docs/'+path,'utf8').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();
function verifyPages(dir:string,body:string){
  const {rows}=panelProse('Room',body,'',true);
  const {capacity,overflow}=proofLayout('Room',dir,body);
  assert.deepEqual(overflow,[]);
  const end=lastPageStart(rows.length,capacity);
  let at=0,printed='';
  for(;;){
    printed+=rows.slice(at,at+capacity).flatMap(row=>row.cells.map(c=>c.char)).join('');
    if(at===end)break;
    const next=pageStart(at,capacity,down,end);
    assert.equal(next,at+capacity);
    assert.equal(pageStart(next,capacity,up,end),at);
    at=next;
  }
  assert.equal(printed,body.replace(/\n/g,''));
  return 1+end/capacity;
}

test('1228: all 20 drawers and both levels of the locked diary open, paginate and print the full manuscripts',async t=>{
  const pack=roomPackage();
  const rooms=await loadPublishedRooms(async path=>{
    const value=pack.get(path);
    if(typeof value!=='string')throw Error(path);
    return value;
  });
  const storage=new MemoryRoomStorage(rooms);
  const expected=new Map<string,string>();
  for(const rel of readdirSync('../docs/fileroom_delivery',{recursive:true,encoding:'utf8'})){
    if(!rel.endsWith('.txt'))continue;
    expected.set(base+rel.replaceAll('\\','/'),source('fileroom_delivery/'+rel));
  }
  assert.equal(expected.size,118);
  for(const number of ['02','03','05','08']){
    const path='cb2-5/'+number+'.txt';
    expected.set(base+path,source('example/Room/fileroom/'+path));
    assert.ok(!Object.hasOwn(rooms.files[base+'cb2-1'],number+'.txt'));
  }
  assert.equal(rooms.files['Lab:/bookshelf/x02-y02/folder1']['lab_log_01.txt'],
    source('fileroom_delivery_extras/lab_log_01.txt'));
  let scene:SceneKey='Room',frame:TerminalFrame;
  const bus=new SceneCommandBus({
    storage,ids:{room:0,cabinet:1,lab:2,workbench:3,bookshelf:4,studio:5},
    getScene:()=>scene,select:id=>{scene=id<2?'Room':id<5?'Lab':'Studio'},present:f=>{frame=f},action:()=>{}
  });
  function send(...lines:string[]){
    for(const line of lines)assert.ok(bus.handle(line),line);
    return frame!;
  }
  assert.deepEqual(send('ls fileroom/cb2-2').entries,['card.txt']);
  send('cd cb2-2','mount card.txt','cd /','umount card.txt');
  assert.equal(send('cd fileroom/cb3-2/diary').reply,'permission denied');
  send('run phone','11098','cd bookshelf','mount computer','cd x02-y02/box','mv key ../cb2-2',
    'run phone','82460','cd fileroom/cb2-2','run key','cd ..');
  const drawers=send('ls').entries.filter(n=>/^cb[1-4]-[1-5]\/$/.test(n)).map(n=>n.slice(0,-1));
  assert.equal(new Set(drawers).size,20);
  const index=new DirectoryIndex(directoryCols('Room'));
  let read=0,indexPages=0,bodyPages=0;
  for(const path of [...drawers,'cb3-2/diary']){
    const dir=base+path;
    assert.equal(send('cd /fileroom/'+path).cwd,dir);
    const names=send('ls').entries;
    index.set(dir,names);
    const first=index.visible,visible=[...first];
    indexPages+=index.total;
    for(let n=1;n<index.total;n++){
      assert.ok(index.turn(down));
      visible.push(...index.visible);
    }
    assert.deepEqual(visible.join(' ').trim().split(/\s+/).filter(Boolean),names);
    for(let n=1;n<index.total;n++)assert.ok(index.turn(up));
    assert.deepEqual(first,index.visible);
    for(const name of names.filter(s=>s.endsWith('.txt'))){
      const key=dir+'/'+name,body=expected.get(key);
      assert.ok(body,key);
      for(const arg of [name,name.slice(0,-4)]){
        assert.equal(send('cat '+arg).description,body,key);
        send('q');
      }
      bodyPages+=verifyPages(dir,body);
      read++;
      expected.delete(key);
    }
    send('cd ..');
  }
  assert.equal(read,122);
  assert.equal(expected.size,0);
  t.diagnostic(JSON.stringify({read,indexPages,bodyPages}));
});
