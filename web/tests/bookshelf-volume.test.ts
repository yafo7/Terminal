import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bookParts} from '../desk3d/prop-motion.ts';
import {Object3D} from 'three';
import {DirectoryIndex,directoryCols,pageStep} from '../desk3d/directory-index.ts';
import {lastPageStart,pageStart,panelProse,proofLayout,prosePage} from '../desk3d/panel-layout.ts';
import {loadPublishedRooms,loadRooms,isVolumeFile,roomBundle,shelfBundle} from '../desk3d/room-package.ts';
import {MemoryRoomStorage} from '../desk3d/room-storage.ts';
import {SceneCommandBus,type SceneAction,type TerminalFrame} from '../desk3d/scene-command-bus.ts';
import {PUZZLE_CONFIG as puzzle} from '../desk3d/puzzleConfig.ts';
import {roomPackage} from '../scripts/room-index.ts';

const pack=roomPackage();
async function read(path:string){
  const value=pack.get(path);
  if(typeof value!=='string')throw Error('Missing room file: '+path);
  return value;
}
test('published shelf pack reads all numbered texts once, exactly like individual room files',async ()=>{
  const calls:string[]=[];
  const data=await loadPublishedRooms(path=>{calls.push(path);return read(path)});
  assert.deepEqual(calls.sort(),[shelfBundle,roomBundle].sort());
  assert.equal(calls.filter(isVolumeFile).length,0);
  assert.deepEqual(data,await loadRooms(read));
  const delayed=await loadPublishedRooms(async path=>{
    if(path===shelfBundle)await new Promise(resolve=>setTimeout(resolve,5));
    return read(path);
  });
  assert.deepEqual(delayed,data);
  const rest=JSON.parse(await read(roomBundle));
  assert.equal(Object.keys(rest).some(isVolumeFile),false);
  assert.ok(Object.values(rest).every(v=>typeof v==='string'));
  delete rest['Room/fileroom/cb3-2/diary/061231.txt'];
  await assert.rejects(loadPublishedRooms(async path=>path===roomBundle?JSON.stringify(rest):read(path)),/Missing room file .*061231\.txt/);
  const merged=JSON.parse(await read(shelfBundle));
  assert.equal(Object.keys(merged).length,1336);
  delete merged['Lab/bookshelf/x07-y03/4.txt'];
  await assert.rejects(loadPublishedRooms(async path=>path===shelfBundle?JSON.stringify(merged):read(path)),/Missing volume .*x07-y03\/4\.txt/);
});

type Node={name:string;extras?:{column:number;row:number};translation:number[]};
function shelfLabels(){
  const glb=readFileSync('desk3d/public/sets/15/stage.glb');
  const nodes:Node[]=JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12))).nodes;
  const volumes=nodes.filter(n=>n.name?.startsWith('Volume')&&n.extras?.column&&n.extras?.row);
  const labels=bookParts(volumes.map(n=>{
    const obj=new Object3D();
    obj.userData=n.extras!;
    obj.position.fromArray(n.translation);
    return obj;
  })).map(b=>b.label);
  assert.equal(new Set(labels).size,1336);
  return labels;
}

const down=pageStep('d',true),up=pageStep('u',true);
function verifyProse(dir:string,body:string){
  const {rows}=panelProse('Lab',body,'',true);
  const {capacity,overflow}=proofLayout('Lab',dir,body);
  assert.deepEqual(overflow,[]);
  const end=lastPageStart(rows.length,capacity);
  let at=0,printed='';
  for(;;){
    const page=rows.slice(at,at+capacity);
    printed+=page.flatMap(row=>row.cells.map(c=>c.char)).join('');
    if(end)assert.equal(prosePage(rows.length,capacity,at),(1+at/capacity)+'/'+Math.ceil(rows.length/capacity));
    if(at===end)break;
    const next=pageStart(at,capacity,down,end);
    assert.equal(next,at+capacity);
    assert.equal(pageStart(next,capacity,up,end),at);
    at=next;
  }
  assert.equal(printed,body.replace(/\n/g,''));
  return 1+end/capacity;
}

test('all 54 occupied bays support cd, ls, Ctrl+D/U, numbered cat, coordinate cat and complete CRT pagination',async t=>{
  const storage=new MemoryRoomStorage(await loadPublishedRooms(read));
  let last:TerminalFrame,action:SceneAction|undefined;
  const bus=new SceneCommandBus({
    storage,ids:{room:0,cabinet:1,lab:2,workbench:3,bookshelf:4,studio:5},
    getScene:()=>'Lab',select:()=>{},present:f=>{last=f},action:a=>{action=a}
  });
  function send(line:string){
    action=undefined;
    assert.ok(bus.handle(line),line);
    return last;
  }
  const target=()=>action?.target;
  const labels=shelfLabels();
  const bays=[...new Set(labels.map(s=>s.slice(0,7)))];
  assert.equal(bays.length,54);
  const root=send('cd bookshelf');
  assert.deepEqual(root.entries.filter(s=>s.startsWith('note')),['note67.txt']);
  // The CRT still has a virtual camera coordinate, never a numbered book.
  for(const bay of ['x04-y01','x02-y02']){
    assert.ok(!bays.includes(bay));
    assert.ok(!Object.keys(storage.snapshot.files['Lab:/bookshelf/'+bay]??{}).some(n=>/^\d+\.txt$/.test(n)));
  }
  assert.ok(root.entries.includes('x02-y02/'));
  send('mount computer');
  const pages=new DirectoryIndex(directoryCols('Lab'));
  let total=0,textPages=0,indexPages=0;
  for(const bay of bays){
    const dir='Lab:/bookshelf/'+bay;
    const names=labels.filter(s=>s.startsWith(bay+'-')).map(s=>s.slice(8)+'.txt');
    assert.equal(send('cd '+bay).cwd,dir);
    const ls=send('ls');
    assert.deepEqual(ls.entries,names,bay);
    pages.set(dir,ls.entries);
    const all=[...pages.visible];
    const first=pages.visible;
    indexPages+=pages.total;
    for(let n=1;n<pages.total;n++){
      assert.ok(pages.turn(down));
      all.push(...pages.visible);
    }
    assert.deepEqual(all.join(' ').trim().split(/\s+/),names);
    assert.equal(pages.turn(down),false);
    for(let n=1;n<pages.total;n++)assert.ok(pages.turn(up));
    assert.deepEqual(pages.visible,first);
    for(const file of names){
      const path='Lab/bookshelf/'+bay+'/'+file;
      const source=readFileSync('../docs/example/'+path,'utf8').trim().replace(/\r\n?/g,'\n');
      // The archival copy of 瘟疫 has an extraction receipt after the manuscript.
      const body=path==='Lab/bookshelf/x06-y03/1.txt'?source.split('\n---\nAll 10 documents')[0].trimEnd():source;
      assert.ok(body,path);
      for(const arg of [file,file.slice(0,-4)]){
        const result=send('cat '+arg);
        assert.equal(result.description,body,path);
        assert.equal(target(),bay+'-'+file.slice(0,-4));
        send('q');
      }
      textPages+=verifyProse(dir,body);
      total++;
    }
    assert.equal(send('cd ..').cwd,'Lab:/bookshelf');
  }
  assert.equal(total,1336);
  for(const label of labels){
    const result=send('cat '+label);
    assert.equal(target(),label);
    assert.equal(result.description,storage.snapshot.files['Lab:/bookshelf/'+label.slice(0,7)][label.slice(8)+'.txt']);
    send('q');
  }
  const main=send('cat x07-y03-4').description;
  assert.equal(main.split('\n')[0],'noscience061225.txt');
  assert.match(main,/科学家fyy发表论文声称/);
  assert.ok(main.includes(puzzle.finalDeleteAddress));
  t.diagnostic(JSON.stringify({bays:bays.length,total,textPages,indexPages}));
});
