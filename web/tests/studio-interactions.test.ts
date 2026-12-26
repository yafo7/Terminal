import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { SceneCommandBus,type SceneAction } from '../desk3d/scene-command-bus.ts';
import { SceneSound } from '../desk3d/scene-sound.ts';
import { mix } from '../desk3d/sound-mix.ts';
import { rememberDrawing,clearDrawings,drawing } from '../desk3d/artwork.ts';
import { studioDesk } from '../desk3d/studio-desk.ts';
import { studioRadio,tuningMark } from '../desk3d/studio-radio.ts';
import { TURN_MS,LOCK_MS } from '../desk3d/radio-tuning.ts';
import { diaryPath,easelPath,folioPath } from '../desk3d/studio-files.ts';
import { ScenePropController } from '../desk3d/scene-props.ts';
import type { Stage } from '../desk3d/stage.ts';
import type { ArchiveCue } from '../desk3d/archive-transfer.ts';
import { archiveAlbum,DISSOLVE_MS,SETTLE_MS } from '../desk3d/archive-painting.ts';
import { timed,type StudioCue } from '../desk3d/studio-motion.ts';
import { roomPackage } from '../scripts/room-index.ts';
import { PUZZLE_CONFIG as puzzle } from '../desk3d/puzzleConfig.ts';

function session(){
  const actions:SceneAction[]=[];
  const visits:unknown[]=[];
  const bus=new SceneCommandBus({
    ids:{room:0,cabinet:1,lab:2,workbench:3,bookshelf:4,studio:5},
    getScene:()=> 'Studio',select:(id,mode)=>visits.push([id,mode]),
    action:a=>{actions.push(a)},present:()=>{}
  });
  function send(...lines:string[]){
    for(const line of lines)bus.handle(line);
    return actions.at(-1)!;
  }
  return {bus,send,visits};
}

test('Studio uses resolved paper paths, previews the filed drawing, and clears it on reset',()=>{
  const {bus,send,visits}=session();
  assert.equal(bus.studioFiles.canvas,undefined);
  assert.equal(bus.studioFiles.folio,puzzle.portfolio.at(-1));
  assert.equal(bus.studioFiles.diary[0].date,'2026-12-25');
  const diary=send('cat diary/2026-12-25');
  assert.equal(diary.cwd,diaryPath);
  assert.equal(diary.description,bus.studioFiles.diary[0].text);
  send('q','run easel','missing');
  assert.equal(bus.awaitingAnswer,true);
  assert.equal(bus.studioFiles.canvas,undefined);
  send('draw diary/2026-12-25.txt');
  assert.equal(bus.studioFiles.canvas,'dream.png');
  assert.deepEqual(send('cd easel','mv dream.png ../sketchbook').paper,
    {name:'dream.png',from:easelPath,to:folioPath});
  assert.equal(bus.studioFiles.canvas,undefined);
  assert.deepEqual(send('cat easel').paper,{name:'dream.png',from:folioPath});
  bus.update(performance.now()+99999);
  assert.equal(bus.awaitingAnswer,true);
  send('n');
  assert.deepEqual(visits,[]);
  assert.equal(send('cat ../sketchbook/forest.png').paper?.name,'forest.png');
  assert.equal(bus.awaitingAnswer,false);
  assert.deepEqual(send('q','mv /sketchbook/forest.png .').paper,
    {name:'forest.png',from:folioPath,to:easelPath});
  assert.equal(send('cat easel').paper?.name,'forest.png');
  send('quit','mv forest.png sketchbook','cat easel','yes');
  assert.deepEqual(visits,[[1,'painting']]);
  bus.resetFiles();
  assert.equal(bus.studioFiles.preview,undefined);
  assert.equal(bus.studioFiles.canvas,undefined);
  assert.equal(bus.studioFiles.folio,puzzle.portfolio.at(-1));
});

test('the three packaged prints are distinct from the easel painting',()=>{
  const archive=roomPackage();
  const images=[readFileSync(new URL('../desk3d/public'+puzzle.dreamNormalTexture,import.meta.url))];
  assert.equal(puzzle.portfolio.length,3);
  for(const name of puzzle.portfolio){
    const image=readFileSync(new URL('../desk3d/public/assets/puzzle/'+name,import.meta.url));
    assert.ok(image.equals(archive.get('Studio/sketchbook/'+name) as Buffer));
    assert.ok(!images.some(other=>image.equals(other)),name);
    images.push(image);
  }
});

type Node={name:string;extras?:Record<string,unknown>;mesh?:number;children?:number[];
  translation?:number[];rotation?:number[];scale?:number[]};
const buffer=readFileSync(new URL('../desk3d/public/sets/16/stage.glb',import.meta.url));
const model=JSON.parse(buffer.toString('utf8',20,20+buffer.readUInt32LE(12)));
const nodes:Node[]=model.nodes;
// Use the exported pivots, local bases and scales without decoding textures in Node.
function make(n:Node,tree=nodes):T.Object3D{
  const obj=n.mesh===undefined?new T.Group():new T.Mesh(new T.BoxGeometry(.05,.05,.05),new T.MeshStandardMaterial({map:new T.Texture()}));
  obj.name=n.name.replaceAll(' ','_');
  obj.userData=n.extras??{};
  if(n.translation)obj.position.fromArray(n.translation);
  if(n.rotation)obj.quaternion.fromArray(n.rotation);
  if(n.scale)obj.scale.fromArray(n.scale);
  for(const child of n.children??[])obj.add(make(tree[child],tree));
  return obj;
}
const prop=(id:string)=>make(nodes.find(n=>n.extras?.library_id===id)!);
const match=(a:T.Matrix4,b:T.Matrix4)=>assert.ok(a.elements.every((x,i)=>Math.abs(x-b.elements[i])<.000001));
function fixture(){
  const scene=new T.Scene();
  const camera=new T.PerspectiveCamera(43.4,16/9,.14,16);
  camera.position.set(0,1.08,3.6);
  camera.rotation.x=.08865;
  camera.updateMatrixWorld();
  const book=prop('M-096'),easel=prop('M-092'),diary=prop('M-102');
  scene.add(book,easel,diary);
  scene.updateMatrixWorld(true);
  const objects=new Map([['diary',[diary]],['sketchbook',[book]],['easel',[easel]]]);
  const desk=studioDesk(objects,camera,new Set(),{} as HTMLCanvasElement);
  const sheet=easel.getObjectByName('Easel_print')!;
  const insert=book.getObjectByName('Portfolio_print')!;
  const home=sheet.matrix.clone(),shelf=book.matrix.clone();
  return {desk,scene,book,diary,easel,sheet,insert,home,shelf,camera};
}

test('cd centres each closed book, cat opens it, quit closes in place and cd .. reverses the pickup',()=>{
  for(const name of ['diary','sketchbook'] as const){
    const {desk,scene,book,diary,camera}=fixture();
    const root=name==='diary'?diary:book;
    const objects:T.Object3D[]=[];
    root.traverse(o=>objects.push(o));
    const cover=objects.find(o=>o.userData.book_part==='cover')!;
    const fastening=objects.find(o=>o.userData.book_part==='fastening')!;
    const rest=root.matrix.clone();
    const up=desk.directory(name==='diary'?diaryPath:folioPath)!;
    up.step(.64);scene.updateMatrixWorld();const middle=root.matrix.clone();
    up.step(1);scene.updateMatrixWorld();const closed=root.matrix.clone();
    const pivot=name==='diary'?new T.Vector3(0,.025,0):new T.Vector3(0,.562,0);
    const projected=root.localToWorld(pivot).project(camera);
    assert.ok(Math.abs(projected.x)+Math.abs(projected.y)<1e-5);
    assert.ok(fastening.visible);
    assert.equal(cover.rotation.z,0);
    assert.ok(!closed.equals(rest));
    const guard=objects.find(o=>o.name==='Drawing_paper.013');
    const parent=guard?.parent;
    const read=desk.readBook(name,name==='diary'?'2026-12-25.txt':'coast_v03.png');
    read.step(.58);scene.updateMatrixWorld();const mid=root.matrix.clone();
    read.step(1);scene.updateMatrixWorld();
    assert.ok(!fastening.visible&&cover.rotation.z>3);
    if(guard)assert.ok(guard.parent!.rotation.z>3);
    read.step(.58);scene.updateMatrixWorld();match(root.matrix,mid);
    read.step(0);read.finish?.();scene.updateMatrixWorld();
    match(root.matrix,closed);
    assert.ok(fastening.visible);
    assert.equal(cover.rotation.z,0);
    assert.equal(guard?.parent,parent);
    const down=desk.directory('Studio:/')!;
    down.step(1-.64);scene.updateMatrixWorld();match(root.matrix,middle);
    down.step(1);scene.updateMatrixWorld();match(root.matrix,rest);
    assert.ok(!desk.holding);
  }
});

function archiveFixture(){
  const data=readFileSync(new URL('../desk3d/public/library/M-096.glb',import.meta.url));
  const tree:Node[]=JSON.parse(data.toString('utf8',20,20+data.readUInt32LE(12))).nodes;
  const book=make(tree.find(n=>n.extras?.library_id==='M-096')!,tree);
  const scene=new T.Scene(),drawer=new T.Group(),lens=new T.PerspectiveCamera(24.72,2.245,.14,16);
  drawer.userData.travel_local=.43;
  drawer.position.set(1.637,.662,-5.516);
  const link=new T.Group();
  link.userData.travel_local=.43;
  link.position.set(-.949,.297,-5.516);
  scene.add(drawer,link);
  const album=archiveAlbum(lens,drawer,book,new Set());
  const cues:ArchiveCue[]=[];
  album.onCue=cue=>cues.push(cue);
  const controller=new ScenePropController();
  controller.attach({scene,camera:lens,album,interactive:new Map([['drawer:cb4-1',[drawer]],['drawer:cb2-2',[link]]]),
    setInteractiveLive(){}} as unknown as Stage);
  const parts:T.Object3D[]=[];
  book.traverse(o=>parts.push(o));
  const cover=parts.find(o=>o.userData.book_part==='cover')!;
  const tie=parts.find(o=>o.userData.book_part==='fastening')!;
  const insert=parts.find(o=>o.userData.part==='folio_sheet')!;
  const guard=book.getObjectByName('Portfolio interleaf')!;
  const holder=book.parent!;
  scene.updateMatrixWorld();
  const home=holder.matrix.clone();
  const cwd='Room:/fileroom/cb4-1/sketchbook';
  const cmd=(kind:SceneAction['kind'],path=cwd)=>controller.handleAction({
    kind,scene:'Room',cwd:path,target:kind==='quit'?undefined:kind==='read'?'dream.png':'cb4-1',
    paper:kind==='read'?{name:'dream.png',from:cwd}:undefined
  });
  const move=(path=cwd)=>controller.handleAction({
    kind:'move',scene:'Room',cwd:path,target:'dream.png',args:['cb2-2'],
    paper:{name:'dream.png',from:cwd,to:'Room:/fileroom/cb2-2'}
  });
  return {album,scene,lens,book,insert,guard,cover,tie,holder,home,controller,cues,drawer,link,cmd,move};
}

test('after yes the lens approaches a stationary print, then the archive holds the same framing',t=>{
  const {desk,scene,sheet,camera}=fixture();
  const read=desk.readPaper({name:'coast_v03.png',from:easelPath});
  read.step(1);scene.updateMatrixWorld();
  const held=sheet.matrixWorld.clone(),origin=camera.position.clone();
  class Canvas{}
  const old=Object.getOwnPropertyDescriptor(globalThis,'HTMLCanvasElement');
  Object.defineProperty(globalThis,'HTMLCanvasElement',{configurable:true,value:Canvas});
  t.after(()=>{if(old)Object.defineProperty(globalThis,'HTMLCanvasElement',old);else Reflect.deleteProperty(globalThis,'HTMLCanvasElement')});
  const material=(sheet.children[0] as T.Mesh).material as T.MeshBasicMaterial;
  material.map!.image=new Canvas();
  const exit=desk.depart()!;
  for(const n of [0,.23,.51,1]){
    exit.step(n);desk.frame();scene.updateMatrixWorld();
    match(held,sheet.matrixWorld);
  }
  assert.ok(origin.distanceTo(camera.position)>.16);
  const a=sheet.localToWorld(new T.Vector3(0,.54,0)).project(camera);
  assert.ok(Math.abs(a.x)<1e-5&&Math.abs(a.y-.8)<1e-5);
  const {album,lens,insert,holder,cover,guard}=archiveFixture();
  album.display(exit);
  album.arrive(0);
  const b=insert.localToWorld(new T.Vector3(0,0,-.547)).project(lens);
  assert.ok(Math.abs(a.y-b.y)<.001&&Math.abs(b.x)<.001);
  assert.ok(cover.rotation.z>3&&guard.rotation.z>3);
  album.arrive(DISSOLVE_MS+SETTLE_MS);
  holder.updateMatrixWorld();
  const still=holder.matrixWorld.clone();
  album.route().step(1);holder.updateMatrixWorld();match(holder.matrixWorld,still);
  for(const x of [-1.16,.39])for(const y of [-.562,.562]){
    const p=holder.localToWorld(new T.Vector3(x,y,0)).project(lens);
    assert.ok(p.x>.14&&p.x<1&&Math.abs(p.y)<1);
  }
});

test('archive cd waits for the drawer, lifts the closed binding, cat opens and q closes before docking',t=>{
  let now=0;
  t.mock.method(performance,'now',()=>now);
  const {album,scene,controller,holder,home,cmd,cover,tie,guard,cues}=archiveFixture();
  const step=(ms:number)=>{
    for(let i=0;i<ms;i+=10)controller.update(now+=Math.min(10,ms-i));
    scene.updateMatrixWorld();
  };
  cmd('change-directory');
  step(600);
  assert.equal(album.progress,0);
  step(1680);
  assert.ok(album.holding&&!controller.executing&&!controller.viewing&&tie.visible);
  assert.equal(cover.rotation.z,0);
  assert.equal(guard.rotation.z,0);
  const held=holder.matrix.clone();
  assert.ok(!held.equals(home));
  cmd('read');
  step(1800);
  assert.ok(controller.viewing&&!tie.visible&&cover.rotation.z>3&&guard.rotation.z>3);
  cmd('quit');
  step(1730);
  assert.ok(controller.returning&&tie.visible&&!cover.rotation.z&&!guard.rotation.z);
  match(holder.matrix,held);
  step(1700);
  assert.ok(!controller.viewing&&!album.holding);
  match(holder.matrix,home);
  assert.deepEqual(cues,['lift','tie','hinge','page','page','cover','settle']);
  cmd('change-directory');step(1800);
  cmd('change-directory','Room:/fileroom/cb4-1');step(1800);
  match(holder.matrix,home);
});

test('filing a drawing clears the cover and CRT, seats the print before closing and leaves a closed book',t=>{
  let now=0;
  t.mock.method(performance,'now',()=>now);
  const {album,scene,lens,insert,cover,guard,tie,holder,controller,cues,drawer,link,cmd,move}=archiveFixture();
  const bitmap={} as HTMLCanvasElement;
  rememberDrawing('dream.png',bitmap);
  t.after(clearDrawings);
  const step=(ms:number)=>{
    for(let i=0;i<ms;i+=10)controller.update(now+=Math.min(10,ms-i));
    scene.updateMatrixWorld();
  };
  const z=link.position.z;
  cmd('change-directory');step(2400);
  const held=holder.matrix.clone(),inBook=insert.matrix.clone();
  cues.length=0;
  move();
  step(1770);
  assert.ok(controller.executing&&cover.rotation.z>3&&guard.rotation.z>3);
  assert.equal(((insert.children[0] as T.Mesh).material as T.MeshBasicMaterial).map?.image,bitmap);
  match(insert.matrix,inBook);
  for(let elapsed=1780;elapsed<=4490;elapsed+=10){
    step(10);
    if(elapsed<=2550)assert.equal(link.position.z,z);
    if(elapsed>3250)assert.equal(link.position.z,z+.43);
    if(elapsed===2290)assert.ok(!insert.matrix.equals(inBook));
    for(const x of [-.368,.368])for(const depth of [-.547,.547]){
      const p=insert.localToWorld(new T.Vector3(x,0,depth)).project(lens);
      assert.ok(Math.abs(p.y)<1&&Math.abs(p.x)<1,'clipping at '+elapsed);
      if(Math.abs(p.x)<.16)assert.ok(p.y>.29,'CRT obstructed at '+elapsed);
    }
  }
  const seated=link.worldToLocal(insert.getWorldPosition(new T.Vector3()));
  assert.ok(Math.abs(seated.x)<.001&&seated.y<-.1&&Math.abs(seated.z+.208)<.001);
  step(390);
  assert.ok(!insert.visible&&link.position.z<z+.43&&link.position.z>z);
  step(1800);
  assert.ok(insert.visible);
  assert.ok(!controller.executing&&cover.rotation.z===0&&tie.visible);
  assert.equal(link.position.z,z);
  assert.equal(drawer.position.z,z+.43);
  match(insert.matrix,inBook);match(holder.matrix,held);
  assert.deepEqual(cues,['tie','hinge','page','extract','linkOpen','glide','land','linkClose','page','cover']);
  assert.equal(album.progress,album.raised);
  cmd('change-directory','Room:/fileroom/cb4-1');step(1700);
  assert.ok(!album.holding);
});

test('filing after quit borrows the stowed book, then returns it and releases the drawer rails',t=>{
  let now=0;
  t.mock.method(performance,'now',()=>now);
  const {controller,album,drawer,link,cues,cmd,move}=archiveFixture();
  const z=link.position.z;
  const path='Room:/fileroom/cb4-1';
  cmd('change-directory',path);
  controller.update(now+=320);
  move(path);
  for(let i=0;i<550;i++)controller.update(now+=20);
  assert.ok(!controller.executing&&!album.holding);
  assert.equal(drawer.position.z,z+.43);
  assert.equal(link.position.z,z);
  assert.deepEqual(cues,['lift','tie','hinge','page','extract','linkOpen','glide','land','linkClose','page','cover','settle']);
  controller.handleAction({scene:'Room',kind:'change-directory',target:'cb2-2',cwd:'Room:/fileroom/cb2-2'});
  controller.update(now+=700);
  assert.equal(drawer.position.z,z);
  assert.equal(link.position.z,z+.43);
});

test('paper and drawer sounds follow the page, rail and drop, with no generic mv sound or double contact',t=>{
  let now=0;
  t.mock.method(performance,'now',()=>now);
  const {controller,album,cmd,move}=archiveFixture();
  const sound=new SceneSound();
  const heard:{name:string;pan:number;at:number}[]=[];
  t.mock.method(mix,'play',(name:string,options:{pan:number;delay:number})=>{
    heard.push({name,pan:options.pan,at:now+options.delay*1000});
    return {clip:name,level:()=>{},stop:()=>{}};
  });
  cmd('change-directory');
  controller.update(now+=2400);
  album.onCue=sound.studioCue;
  const cwd='Room:/fileroom/cb4-1/sketchbook';
  sound.action({kind:'move',scene:'Room',cwd,target:'dream.png',args:['cb2-2'],
    paper:{name:'dream.png',from:cwd,to:'Room:/fileroom/cb2-2'}});
  assert.equal(heard.length,0);
  move();
  for(let i=0;i<350;i++)controller.update(now+=20);
  assert.deepEqual(heard.map(x=>x.name),['peel','leather','turn','air','folio','switch','drawer','air','leaf','air','shut','turn','cover']);
  const at=(name:string)=>heard.find(x=>x.name===name)!;
  assert.ok(at('folio').pan>0&&at('drawer').pan<0&&at('leaf').pan<0);
  assert.ok(at('drawer').at<at('leaf').at&&at('leaf').at<at('shut').at&&at('shut').at<at('cover').at);
});

test('reset mid-flight restores both metal drawers and the actual portfolio sheet without a delayed thud',t=>{
  let now=0;
  t.mock.method(performance,'now',()=>now);
  const {controller,drawer,link,album,insert,cues,move,scene}=archiveFixture();
  const z=link.position.z,home=insert.matrix.clone();
  move('Room:/fileroom');
  for(let i=0;i<290;i++)controller.update(now+=20);
  scene.updateMatrixWorld();
  assert.ok(link.position.z>z&&!insert.matrix.equals(home));
  const before=[...cues];
  controller.resetFiles();
  controller.update(now+=9000);scene.updateMatrixWorld();
  assert.ok(!controller.executing&&!album.holding);
  assert.equal(drawer.position.z,z);assert.equal(link.position.z,z);
  match(insert.matrix,home);
  assert.deepEqual(cues,before);
});

test('archive arrival holds open until quit, lands once and cancels cleanly on reset',t=>{
  let now=0;
  t.mock.method(performance,'now',()=>now);
  const {album,controller,cues,cmd,cover,drawer}=archiveFixture();
  const art={canvas:{} as HTMLCanvasElement,pigment:1};
  const blend:number[]=[];
  const start=()=>controller.arriveWithPainting(art,value=>blend.push(value));
  start();
  controller.update(now+=600);
  assert.ok(blend[0]>0&&blend[0]<1&&cover.rotation.z>3);
  controller.update(now+=3000);
  controller.update(now+=30000);
  assert.ok(controller.viewing&&!controller.executing&&album.progress===1);
  assert.equal(cues.length,0);
  cmd('quit');
  for(let i=0;i<180;i++)controller.update(now+=20);
  assert.deepEqual(cues,['page','cover','settle']);
  assert.ok(!controller.viewing&&!album.holding);
  start();
  controller.update(now+=550);
  controller.resetFiles();
  assert.equal(blend.at(-1),1);
  assert.ok(!controller.viewing&&!album.holding&&!cover.rotation.z);
  assert.equal(drawer.position.z,-5.516);
  assert.deepEqual(cues,['page','cover','settle']);
});

test('only the portrait sheet moves on cat easel, including reversal during lift',()=>{
  const {desk,scene,easel,sheet,home,camera}=fixture();
  const stand=easel.matrix.clone();
  const read=desk.readPaper({name:'dream.png',from:easelPath});
  read.step(.42);scene.updateMatrixWorld();const mid=sheet.matrixWorld.clone();
  read.step(1);scene.updateMatrixWorld();
  const pt=sheet.getWorldPosition(new T.Vector3()).project(camera);
  assert.ok(Math.abs(pt.x)+Math.abs(pt.y)<.00001);
  match(easel.matrix,stand);
  read.step(.42);scene.updateMatrixWorld();match(sheet.matrixWorld,mid);
  read.step(0);read.finish?.();scene.updateMatrixWorld();match(sheet.matrix,home);
});

test('the print clears the left cover, docks in both directions and survives reset',()=>{
  const {desk,scene,book,sheet,insert,home,shelf}=fixture();
  desk.directory(folioPath)!.step(1);
  scene.updateMatrixWorld();
  const world=new T.Vector3();
  const trip=desk.transfer({name:'dream.png',from:easelPath,to:folioPath});
  const poses:T.Matrix4[]=[];
  for(let i=0;i<=100;i++){
    trip.step(i/100);scene.updateMatrixWorld();
    sheet.getWorldPosition(world);
    if(world.x>=-.19&&world.x<.67)assert.ok(world.z>1.03,'clear open cover at '+i);
    poses.push(sheet.matrixWorld.clone());
  }
  trip.finish?.();
  const reverse=desk.transfer({name:'dream.png',from:folioPath,to:easelPath});
  for(let i=0;i<=100;i++){
    reverse.step(i/100);scene.updateMatrixWorld();
    match(sheet.matrixWorld,poses[100-i]);
  }
  reverse.finish?.();
  desk.directory('Studio:/')!.step(1);
  const read=desk.readPaper({name:'coast_v03.png',from:folioPath});
  read.step(.68);read.step(0);read.finish?.();
  desk.reset();scene.updateMatrixWorld();
  match(book.matrix,shelf);
  match(sheet.matrix,home);
  assert.equal(insert.visible,true);
});

test('the M-101 needle follows the printed FM range and the knob settles with the tuning audio',()=>{
  const radio=prop('M-101');
  const pointer=radio.children.find(o=>o.userData.part==='tuner_pointer')!;
  const dial=radio.children.find(o=>o.userData.part==='tuning')!;
  const strip=radio.children.find(o=>o.userData.surface==='studio_tuner') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
  const home=pointer.position.x;
  const rec=studioRadio(radio);
  const idle=strip.material.emissiveIntensity;
  rec.update(0,true,false,false);
  assert.ok(strip.material.emissiveIntensity>idle);
  assert.equal(tuningMark('670,980',false),.5);
  rec.submit(0,'670,90',false);
  rec.update(LOCK_MS/2,false,false,false);
  assert.ok(pointer.position.x<home&&dial.rotation.z>0);
  rec.update(TURN_MS,false,false,false);
  assert.ok(Math.abs(pointer.position.x+.116)<1e-5);
  rec.submit(1000,'xxx,yyy',true);
  rec.update(1001,false,false,true);
  assert.ok(Math.abs(pointer.position.x)<1e-5);
  assert.ok(strip.material.emissiveIntensity>idle);
  rec.reset();
  assert.equal(pointer.position.x,home);
  assert.equal(dial.rotation.z,0);
});

test('the animation starts the brush, bindings and paper sounds exactly once per contact',t=>{
  const {desk}=fixture();
  const scene=new SceneSound();
  desk.onCue=scene.studioCue;
  const heard:string[]=[];
  let startsAt=-1;
  t.mock.method(mix,'play',(name:string,options:{delay?:number})=>{
    heard.push(name);
    if(name==='station')startsAt=options.delay??0;
    return {clip:name,level:()=>{},stop:()=>{}};
  });
  const noise=(seq:ReturnType<typeof desk.paint>)=>{
    for(let i=0;i<=100;i++)seq.step(i/100);
    seq.finish?.();
    return heard.splice(0);
  };
  assert.deepEqual(noise(desk.paint()),['brush','brush','brush','brush','brush']);
  assert.deepEqual(noise(desk.transfer({from:easelPath,name:'dream.png',to:folioPath})),
    ['air','leaf','peel','leather','air','folio','card','cover']);
  const start={kind:'radio',target:'radio',scene:'Studio',cwd:'Studio:/'} as const;
  scene.action({...start,target:'xxx,yyy',args:['tuned']});
  assert.deepEqual(heard,['tune','station','static']);
  assert.equal(startsAt*1000,LOCK_MS);
  scene.resetFiles();
});

test('replacing one painting is isolated from other files and reset clears all images',()=>{
  const {desk}=fixture();
  const first={} as HTMLCanvasElement,second={} as HTMLCanvasElement;
  const empty={canvas:undefined,folio:'coast_v03.png',preview:undefined,diary:[]};
  desk.sync(empty);
  desk.replace(first);
  desk.sync({...empty,canvas:'dream.png'});
  assert.equal(drawing('dream.png'),first);
  assert.equal(drawing(''),undefined);
  rememberDrawing('2026-12-24.png',second);
  desk.sync({...empty,canvas:'2026-12-24.png'});
  assert.equal(drawing('dream.png'),first);
  assert.equal(drawing('2026-12-24.png'),second);
  clearDrawings();desk.reset();desk.sync(empty);
  assert.equal(drawing('dream.png'),undefined);
  assert.equal(drawing('2026-12-24.png'),undefined);
});

test('contact cues reverse once, with no delayed sounds from a cancelled lift',()=>{
  const cues:StudioCue[]=[];
  const sequence=timed({duration:1000,step(){}},c=>cues.push(c),[[0,'lift','settle'],[.3,'hinge','cover'],[.8,'page']]);
  for(const t of [0,.02,.26,.31,.59,.59,.43,.29,.04,0,0])sequence.step(t);
  assert.deepEqual(cues,['lift','hinge','cover','settle']);
});
