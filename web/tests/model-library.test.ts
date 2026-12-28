import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { type Model, compareSceneOrder, matches, modelURL, two } from '../desk3d/catalog.ts';
import { cabinetId, root as setRoot, setNumber, shotIndex, shots } from '../desk3d/shots.ts';
import { sceneLibrary } from '../desk3d/scene-library.ts';
import { startMode } from '../desk3d/postgame.ts';

const root = new URL('../desk3d/public/', import.meta.url);
const library = new URL('library/', root);
const items:Model[] = JSON.parse(readFileSync(new URL('index.json', library), 'utf8'));
const ids = items.map(m=>m.id);

test('room views lead the gallery without renumbering the Blender sets',()=>{
  assert.deepEqual(shots.slice(0,6),['家用电脑桌','调查员 · 档案柜','无线电台','工作台','图书墙','画室']);
  assert.deepEqual([...shots.keys()].map(setNumber),[1,12,13,14,15,16,7,8,9,10,11,2,3,4,5,6]);
  assert.equal(cabinetId,1);
  assert.equal(setRoot(cabinetId),'./sets/12/');
  assert.equal(setRoot(11),'./sets/02/');
  assert.equal(shots[11],'录像带与盒套');
  for(const i of shots.keys()){
    assert.equal(shotIndex(setNumber(i)),i);
  }
  const links=(id:string)=>items.find(m=>m.id===id)!.scenes.map(n=>shotIndex(n)+1);
  assert.deepEqual(links('M-072'),[2]);
  assert.deepEqual(links('M-104'),[2]);
  assert.deepEqual(links('M-076'),[]);
  for(const id of ['M-084','M-087'])assert.deepEqual(links(id),[]);
  for(const id of ['M-078','M-085','M-086'])assert.deepEqual(links(id),[5]);
  for(const id of ['M-075','M-088','M-089','M-090','M-091'])assert.deepEqual(links(id),[4]);
  for(const id of ['M-064','M-065','M-066'])assert.deepEqual(links(id),[7,3]);
  assert.deepEqual(links('M-083'),[5]);
  assert.deepEqual(links('M-028'),[12]);
});

test('the cat room has its own interactive card without shifting 3D links or stars',()=>{
  const ids=(query:string)=>sceneLibrary.filter(item=>matches(item,query)).map(item=>item.id);
  assert.deepEqual(ids('可交互场景'),['S-01','S-02','S-03','S-04','S-05','S-06','S-17']);
  assert.deepEqual(ids('美术参考'),shots.slice(6).map((_,i)=>'S-'+two(i+7)));
  assert.deepEqual(ids('Studio'),['S-06']);
  assert.deepEqual(ids('Lab radio'),['S-03']);
  for(const query of ['猫猫','cats','Room cat','颜文字','S17','17'])
    assert.deepEqual(ids(query),['S-17'],query);
  assert.equal(new Set(sceneLibrary.map(s=>s.favoriteKey)).size,sceneLibrary.length);
  const cat=sceneLibrary[6];
  assert.equal(cat.shot,null);
  assert.equal(cat.name,'猫猫房间');
  assert.equal(sceneLibrary[7].shot,6);
  const storage={getItem:()=>null,removeItem:()=>assert.fail('preview erased progress')};
  const href=new URL(cat.href,'http://localhost/library.html#scenes');
  assert.equal(startMode(href,storage,false),'cats');
  assert.equal(startMode(href,storage,true),'game');
  const thumb=readFileSync(new URL(cat.thumbnail,root));
  assert.equal(thumb.toString('ascii',8,12),'WEBP');
  assert.equal(thumb.readUInt32LE(4)+8,thumb.length);
  const cameras=sceneLibrary.filter(item=>item.shot!==null);
  assert.deepEqual(cameras.map(c=>c.shot),[...shots.keys()]);
  for(const [i,entry] of cameras.entries()){
    assert.equal(entry.href,'./index.html?preview=1#'+two(i+1));
    assert.equal(entry.thumbnail,setRoot(i)+'thumb.webp');
    assert.equal(entry.favoriteKey,'S-'+two(setNumber(i)));
  }
});

test('the model library follows gallery order, keeping shared props once and independent props last',()=>{
  const models=items.map(item=>({
    ...item,scenes:item.scenes.map(set=>shotIndex(set)+1).sort((a,b)=>a-b)
  })).reverse().sort(compareSceneOrder);
  const orderedIds=models.map(m=>m.id);
  const expected=new Set<string>();
  for(const i of shots.keys()){
    for(const item of items)if(item.scenes.includes(setNumber(i)))expected.add(item.id);
  }
  for(const item of items)if(!item.scenes.length)expected.add(item.id);
  assert.deepEqual(orderedIds,[...expected]);
  assert.deepEqual(models.find(m=>m.id==='M-064')!.scenes,[3,7]);
  assert.ok(orderedIds.indexOf('M-072')<orderedIds.indexOf('M-064'));
  assert.ok(orderedIds.indexOf('M-103')<orderedIds.indexOf('M-028'));
});

test('catalogue numbers identify one asset each and survive filtering', ()=>{
  assert.equal(new Set(ids).size, items.length);
  assert.ok(ids.length > 0);
  for(const m of items){
    assert.match(m.id, /^M-\d{3,}$/);
    assert.ok(m.name && m.category && m.triangles > 0, m.id);
    assert.ok(Number.isFinite(m.yaw) && Number.isFinite(m.rise));
    for(const n of m.scenes){
      assert.ok(Number.isInteger(n) && shots[shotIndex(n)], m.id);
    }
    assert.deepEqual(items.filter(o=>matches(o,m.id)),[m]);
  }
  for(const ext of ['glb','webp']){
    const files = readdirSync(library).filter(f=>f.endsWith('.'+ext)).sort();
    assert.deepEqual(files, ids.map(id=>id+'.'+ext).sort());
  }
  for(let n=1;n<=shots.length;n++){
    assert.ok(readFileSync(new URL('sets/'+two(n)+'/thumb.webp',root)).length > 32);
  }
});

test('ID shorthand does not match other numbers or unrelated names', ()=>{
  const results=(query:string)=>items.filter(m=>matches(m,query)).map(m=>m.id);
  for(const query of ['m2','002','2','M-002',' M002 '])assert.deepEqual(results(query),['M-002']);
  assert.ok(results('收音机').includes('M-002'));
  assert.ok(results('16 mm').includes('M-027'));
  assert.ok(results('电脑 crt').includes('M-005'));
  assert.deepEqual(results('S-02'),[]);
  assert.deepEqual(results('phone'),['M-008']);
  assert.ok(results('cd-rack').includes('M-091'));
  assert.deepEqual(results('key.obj'),['M-078']);
  const mapped=items.map(m=>({...m,scenes:m.scenes.map(n=>shotIndex(n)+1)}));
  const lab=mapped.filter(item=>matches(item,'lab'));
  assert.ok(lab.some(m=>m.id==='M-074')&&lab.every(m=>m.scenes.some(n=>n>=3&&n<=5)));
  assert.deepEqual(lab.filter(item=>matches(item,'Lab note')).map(m=>m.id),['M-067']);
});

test('each model is a self-contained binary glTF with a WebP still', ()=>{
  for(const m of items){
    const thumb=readFileSync(new URL(modelURL(m.id,'webp'),root));
    assert.equal(thumb.toString('ascii',0,4),'RIFF',m.id);
    assert.equal(thumb.toString('ascii',8,12),'WEBP',m.id);
    assert.equal(thumb.readUInt32LE(4)+8,thumb.length,m.id);
    const b=readFileSync(new URL(modelURL(m.id),root));
    assert.equal(b.length,m.bytes,m.id);
    assert.equal(b.toString('ascii',0,4),'glTF',m.id);
    assert.equal(b.readUInt32LE(4),2,m.id);
    assert.equal(b.readUInt32LE(8),b.length,m.id);
    assert.equal(b.toString('ascii',16,20),'JSON',m.id);
    const end=20+b.readUInt32LE(12);
    const doc=JSON.parse(b.toString('utf8',20,end));
    assert.equal(b.toString('ascii',end+4,end+7),'BIN',m.id);
    assert.equal(end+8+b.readUInt32LE(end),b.length,m.id);
    assert.equal(doc.buffers.length,1,m.id);
    assert.ok(!doc.buffers[0].uri && !doc.cameras?.length, m.id);
    for(const img of doc.images??[]){
      assert.ok(!img.uri && doc.bufferViews[img.bufferView].byteLength>0,m.id);
    }
    let triangles=0;
    for(const mesh of doc.meshes){
      for(const p of mesh.primitives){
        assert.ok(doc.accessors[p.attributes.POSITION].count>0,m.id);
        triangles+=doc.accessors[p.indices].count/3;
      }
    }
    assert.equal(triangles,m.triangles,m.id);
  }
});
