import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { PropPreview } from '../desk3d/prop-preview.ts';
import { dialRotor } from '../desk3d/radio-tuning.ts';
import { microphone, MicrophoneSwitch, MIC_PRESS_MS, MIC_TRAVEL } from '../desk3d/microphone.ts';
import { deskReceiver } from '../desk3d/desk-motion.ts';
import { diaryLeaf,liftCD,receiver,releaseBinding,slide,spinRadians,swapDisc } from '../desk3d/prop-motion.ts';

type Node={name:string;extras?:Record<string,string|number>;children?:number[];mesh?:number;
  translation?:number[];scale?:number[];rotation?:number[]};
type Model={nodes:Node[];meshes:{weights?:number[];extras?:{targetNames?:string[]}}[]};
function data(id:number):Model{
  const file=new URL(`../desk3d/public/library/M-${String(id).padStart(3,'0')}.glb`,import.meta.url);
  const b=readFileSync(file);
  return JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));
}
function node(o:Node){
  const n=new T.Group();
  n.name=o.name;
  n.userData={...o.extras};
  if(o.translation)n.position.fromArray(o.translation);
  if(o.scale)n.scale.fromArray(o.scale);
  if(o.rotation)n.quaternion.fromArray(o.rotation);
  return n;
}
test('Room matches the Lab pickup while its shorter spring clears both picture frames',()=>{
  const bytes=readFileSync(new URL('../desk3d/public/desk.glb',import.meta.url));
  const {nodes}:Model=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
  const mount=node(nodes.find(n=>n.extras?.library_id==='M-008')!);
  const hand=node(nodes.find(n=>n.extras?.part==='receiver')!);
  const cord=new T.Mesh();
  mount.add(hand,cord);
  mount.updateMatrixWorld();
  const labBytes=readFileSync(new URL('../desk3d/public/sets/13/stage.glb',import.meta.url));
  const lab:Model=JSON.parse(labBytes.toString('utf8',20,20+labBytes.readUInt32LE(12)));
  const reference=node(lab.nodes.find(n=>n.extras?.part==='receiver')!);
  const labStart=reference.position.clone(),labLift=receiver(reference,new T.Mesh());
  const start=hand.position.clone(),lift=deskReceiver(hand,cord);
  lift(0);
  const points=cord.geometry.getAttribute('position');
  const initial=points.array.slice(),v=new T.Vector3();
  const anchor=new T.Vector3().fromArray(hand.userData.cord_anchor);
  for(let i=0;i<=60;i++){
    lift(i/60);
    labLift(i/60);
    assert.ok(hand.position.clone().sub(start).distanceTo(reference.position.clone().sub(labStart))<1e-6);
    assert.ok(hand.quaternion.angleTo(reference.quaternion)<1e-6);
    const tip=anchor.clone().applyQuaternion(hand.quaternion).add(hand.position);
    assert.ok(v.fromBufferAttribute(points,0).distanceTo(tip)<.004);
    for(let j=0;j<points.count;j++){
      v.fromBufferAttribute(points,j).applyMatrix4(mount.matrixWorld);
      // Union of the two frames in desk.glb, plus a small clearance.
      if(v.x>=.78)assert.ok(v.y>.41);
    }
  }
  assert.ok(hand.position.distanceTo(start)>.15);
  lift(0);
  assert.ok(hand.position.equals(start));
  assert.deepEqual(points.array,initial);
});
test('handset carries both cups and blends the cord from its resting shape',()=>{
  const {nodes,meshes}=data(8);
  const handle=nodes.find(n=>n.extras?.part==='receiver')!;
  assert.equal(handle.children?.length,3);
  assert.equal(handle.children!.filter(i=>nodes[i].name.startsWith('Receiver cup')).length,2);
  const mesh=meshes[nodes.find(n=>n.extras?.part==='cord')!.mesh!];
  assert.deepEqual(mesh.extras?.targetNames,['Off hook','Clear cradle']);
  assert.deepEqual(mesh.weights,[0,0]);
  for(const f of ['desk.glb','sets/13/stage.glb']){
    const b=readFileSync(new URL('../desk3d/public/'+f,import.meta.url));
    const scene:Model=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));
    assert.deepEqual(scene.nodes.find(n=>n.extras?.part==='receiver')!.extras,handle.extras);
    const coil=scene.nodes.find(n=>n.extras?.part==='cord')!;
    assert.deepEqual(scene.meshes[coil.mesh!].extras?.targetNames,mesh.extras?.targetNames);
  }
  const h=node(handle),p=h.position.clone(),c=new T.Mesh();
  c.morphTargetInfluences=[0,0];
  const lift=receiver(h,c);
  const anchor=new T.Vector3().fromArray(h.userData.cord_anchor);
  for(const t of [.12,.5,.85,1]){
    lift(t);
    const [off,clear]=c.morphTargetInfluences;
    const end=p.clone().add(anchor).addScaledVector(new T.Vector3(-.118,.068,.212),off)
      .addScaledVector(new T.Vector3(0,.034,.055),clear);
    assert.ok(h.localToWorld(anchor.clone()).distanceTo(end)<1e-6);
  }
  assert.equal(c.morphTargetInfluences[0],1);
  lift(0);assert.deepEqual(h.position,p);assert.deepEqual(c.morphTargetInfluences,[0,0]);
});
test('drawer and disc sled move towards the viewer, applying the parent scale once',()=>{
  for(const id of [72,75,83]){
    const {nodes}=data(id);
    const parts=nodes.filter(n=>n.extras?.travel_axis==='-Y');
    assert.equal(parts.length,id===72?5:1);
    if(id===72)assert.deepEqual(parts.map(o=>o.extras!.slot).sort(),[1,2,3,4,5]);
    for(const part of parts){
      const parent=node(nodes.find(o=>o.children?.includes(nodes.indexOf(part)))!);
      const moving=node(part);parent.add(moving);
      const start=moving.position.clone(),motion=slide(moving);
      motion(1);
      assert.ok(Math.abs((moving.position.z-start.z)*parent.scale.z-(id===72?.43:id===75?.253217:.2088))<1e-5);
      motion(0);assert.deepEqual(moving.position,start);
      if(id!==83)assert.ok(part.children?.some(i=>/Drawer basket|Optical sled/.test(nodes[i].name)));
    }
  }
});
test('vinyl lifts independently after cueing, and playback speed is frame-independent',()=>{
  const {nodes}=data(89);
  const disc=nodes.find(n=>n.extras?.part==='vinyl')!;
  const platter=nodes.find(n=>n.extras?.interaction==='spin')!;
  assert.ok(platter.children?.includes(nodes.indexOf(disc)));
  assert.equal(disc.children?.length,14);
  assert.ok(disc.children?.every(i=>/^(Record|Label|Groove)/.test(nodes[i].name)));
  assert.ok(Math.abs(spinRadians(1800,Number(platter.extras!.rpm))+Math.PI*2)<1e-6);
  const arm=node(nodes.find(n=>n.extras?.interaction==='tonearm')!),record=node(disc);
  const pose=arm.quaternion.clone(),p=record.position.clone(),swap=swapDisc(arm,record);
  swap(.22);assert.ok(arm.rotation.y>.1);assert.deepEqual(record.position,p);
  swap(.42);assert.ok(record.position.y>p.y+.1);
  swap(1);assert.deepEqual(record.position,p);assert.ok(record.visible);
  assert.ok(arm.quaternion.angleTo(pose)<.001);
});
test('workbench and library both seat the record on the low platter and the needle on its grooves',()=>{
  for(const f of ['library/M-089.glb','sets/13/stage.glb']){
    const b=readFileSync(new URL('../desk3d/public/'+f,import.meta.url));
    const end=20+b.readUInt32LE(12),doc=JSON.parse(b.toString('utf8',20,end));
    const parts:Node[]=doc.nodes,objects=parts.map(node);
    parts.forEach((n,i)=>n.children?.forEach(j=>objects[i].add(objects[j])));
    const deck=objects.find(n=>n.userData.library_id==='M-089')!;
    deck.updateWorldMatrix(true,true);
    const local=deck.matrixWorld.clone().invert();
    const points=(pattern:RegExp)=>{
      const i=parts.findIndex(n=>pattern.test(n.name));
      const mesh=doc.meshes[parts[i].mesh!],a=doc.accessors[mesh.primitives[0].attributes.POSITION];
      const view=doc.bufferViews[a.bufferView],matrix=local.clone().multiply(objects[i].matrixWorld);
      return Array.from({length:a.count},(_,j)=>{
        const off=end+8+(view.byteOffset??0)+(a.byteOffset??0)+j*(view.byteStride??12);
        return new T.Vector3(b.readFloatLE(off),b.readFloatLE(off+4),b.readFloatLE(off+8)).applyMatrix4(matrix);
      });
    };
    const base=new T.Box3().setFromPoints(points(/^Motor plate/));
    const platter=new T.Box3().setFromPoints(points(/^Low platter/));
    const record=new T.Box3().setFromPoints(points(/^Record(?:\.|$)/));
    const tip=points(/^Diamond stylus/).sort((a,b)=>a.y-b.y)[0];
    assert.ok(Math.abs(platter.min.y-base.max.y)<.00001,f);
    assert.ok(Math.abs(platter.max.y-platter.min.y-.010)<.00001,f);
    assert.ok(Math.abs(record.min.y-platter.max.y)<.00001,f);
    assert.ok(Math.abs(tip.y-record.max.y)<.00001,f);
    const center=record.getCenter(new T.Vector3());
    assert.ok(Math.abs(Math.hypot(tip.x-center.x,tip.z-center.z)-.169815)<.0002,f);
    deck.traverse(o=>{
      assert.doesNotMatch(o.name,/^(Beaded rim|Flywheel|Rubber mat|Label bar|Strobe markings|Spindle cap|Cartridge)(\.|$)/);
    });
  }
});
test('CD clears its hub before moving sideways and seats on the spindle at any spin angle',()=>{
  for(const f of ['library/M-075.glb','sets/13/stage.glb']){
    const b=readFileSync(new URL('../desk3d/public/'+f,import.meta.url));
    const {nodes}:Model=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));
    const parts=nodes.map(node);
    nodes.forEach((n,i)=>n.children?.forEach(j=>parts[i].add(parts[j])));
    const find=(part:string)=>parts.find(n=>n.userData.part===part)!;
    const motor=find('cd_motor'),disc=find('cd_disc'),well=find('cd_well');
    const tray=motor.parent!;
    assert.equal(well.parent,tray);assert.equal(disc.parent,motor);
    assert.ok(motor.position.distanceTo(well.position)<1e-5);
    assert.ok(well.children.some(o=>o.name.startsWith('Recessed CD surround')));
    assert.equal(motor.children.filter(o=>o.name.startsWith('Retaining tooth')).length,6);
    assert.ok(motor.position.z+.313-.145>.053);
    const start=disc.position.clone();
    for(const t of [0,178,491,873]){
      motor.rotation.y=spinRadians(t,motor.userData.preview_rpm);
      const lift=liftCD(disc);
      lift(.26);assert.ok(disc.position.y>.019&&Math.abs(disc.position.x)<1e-6);
      lift(1);
      const p=disc.position.clone().applyQuaternion(motor.quaternion);
      assert.ok(p.x>.30&&Math.abs(p.z)<1e-5);
      lift(0);assert.deepEqual(disc.position,start);
    }
  }
});
test('the Studio releases each strap before opening, and each dated leaf has a separate hinge',()=>{
  for(const id of [96,102]){
    const parts=data(id).nodes.map(node);
    const cover=parts.find(p=>p.userData.book_part==='cover')!;
    const band=parts.find(p=>p.userData.book_part==='fastening')!;
    const start=band.position.clone(),open=releaseBinding(cover,band);
    open(.2);assert.ok(band.position.distanceTo(start)>.05);assert.equal(cover.rotation.z,0);
    open(1);assert.ok(!band.visible);assert.equal(cover.rotation.z,Math.PI);
    open(0);assert.ok(band.visible);assert.deepEqual(band.position,start);
  }
  const entries=JSON.parse(readFileSync(new URL('../desk3d/public/library/diary.json',import.meta.url),'utf8'));
  const leaves=data(102).nodes.filter(o=>o.extras?.part==='diary_page').map(node);
  assert.equal(entries.length,leaves.length);
  assert.deepEqual(leaves.map(l=>l.userData.slot).sort(),[0,1,2]);
  for(const leaf of leaves){
    const p=leaf.position.clone(),turn=diaryLeaf(leaf);
    turn(1);assert.ok(leaf.position.y>.052);assert.equal(leaf.rotation.z,Math.PI);
    turn(0);assert.deepEqual(leaf.position,p);
  }
});
test('every selectable prop keeps its independent moving parts',()=>{
  const {nodes}=data(79);
  const books=nodes.filter(n=>n.extras?.part==='volume');
  assert.equal(books.length,1336);
  assert.ok(books.every(n=>n.children?.some(i=>nodes[i].extras?.part==='volume_lid')));
  assert.ok(books.filter(n=>n.extras?.column===7&&n.extras.row===3).length>=4);
  assert.equal(data(86).nodes.filter(n=>n.extras?.part==='folder_lid').length,5);
  assert.equal(data(90).nodes.filter(n=>n.extras?.interaction==='press').length,11);
  for(const [role,count] of [['cd',3],['lp',7]] as const)
    assert.equal(data(91).nodes.filter(n=>n.extras?.part===role).length,count);
  assert.ok(data(67).nodes.some(n=>n.extras?.surface==='lab_note'));
  assert.ok(data(7).nodes.some(n=>n.extras?.part==='tuning'));
});
test('the Lab VFO uses the GLB spindle, turns its finger grip, and leaves the scale on the case',()=>{
  const bytes=readFileSync(new URL('../desk3d/public/sets/13/stage.glb',import.meta.url));
  const {nodes}:Model=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
  const build=(item:Node):T.Group=>{
    const o=node(item);
    o.name=T.PropertyBinding.sanitizeNodeName(item.name);
    for(const i of item.children??[])o.add(build(nodes[i]));
    return o;
  };
  const unit=build(nodes.find(o=>o.extras?.library_id==='M-007')!);
  const scene=new T.Group().add(unit);
  scene.updateMatrixWorld(true);
  const dial=dialRotor(scene)!;
  assert.ok(dial.capFill);
  const vfo=unit.children.find(o=>o.userData.part==='tuning')!;
  const finger=vfo.children.find(o=>dial.part(o)==='finger')!;
  assert.equal(vfo.children.filter(o=>dial.part(o)==='cap').length,1);
  assert.equal(vfo.children.filter(o=>dial.part(o)==='rim').length,76);
  assert.ok(unit.children.every(o=>dial.part(o)===undefined));
  const origin=vfo.getWorldPosition(new T.Vector3());
  const point=()=>dial.rotor.localToWorld(finger.position.clone());
  const start=point();
  assert.ok(start.distanceTo(dial.capFill.recess)<1e-6);
  dial.turn(2.2);
  assert.ok(point().distanceTo(start)>.09);
  assert.ok(Math.abs(point().distanceTo(origin)-start.distanceTo(origin))<1e-6);
  assert.ok(dial.rotor.position.distanceTo(origin)<1e-6);
  assert.equal(dial.turn(2.2),false);
  dial.turn(0);
  assert.ok(point().distanceTo(start)<1e-6);
});

test('the mic stays depressed during both parts of the broadcast, then releases on audio completion',async()=>{
  const mic=new MicrophoneSwitch();
  assert.equal(mic.update(0,true),0);
  assert.equal(mic.update(MIC_PRESS_MS/2,true),.5);
  assert.equal(mic.update(60000,true),1);
  let finish!:()=>void;
  const reception=new Promise<void>(resolve=>{finish=resolve});
  mic.holdThrough(reception);
  assert.equal(mic.update(61000,false),1);
  assert.equal(mic.update(90000,false),1);
  finish();
  await reception;
  assert.equal(mic.update(90001,false),1);
  assert.equal(mic.update(90001+MIC_PRESS_MS,false),0);
  assert.equal(mic.update(92000,true,true),1);
  assert.equal(mic.update(92001,false,true),0);
});

test('Lab and catalogue M-026 move the white key alone and light the lens after contact',()=>{
  const bytes=readFileSync(new URL('../desk3d/public/sets/13/stage.glb',import.meta.url));
  const {nodes}:Model=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
  const lab=nodes.find(o=>o.extras?.library_id==='M-026')!;
  for(const list of [lab.children!.map(i=>nodes[i]),data(26).nodes]){
    const root=new T.Group();
    for(const info of list.filter(n=>/^(PTT|Pilot jewel)/.test(n.name))){
      const mesh=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial());
      mesh.name=T.PropertyBinding.sanitizeNodeName(info.name);
      if(info.translation)mesh.position.fromArray(info.translation);
      root.add(mesh);
    }
    const base=root.children.find(o=>o.name.startsWith('PTT_base'))!;
    const fixed=base.position.clone();
    const mic=microphone(root)!;
    const rest=mic.key.position.clone();
    const dark=mic.lens.material.color.clone();
    mic.set(.45);
    assert.ok(mic.key.position.y<rest.y);
    assert.equal(mic.halo.visible,false);
    mic.set(1);
    assert.equal(mic.key.position.y,rest.y-MIC_TRAVEL);
    assert.deepEqual(base.position,fixed);
    assert.equal(mic.halo.visible,true);
    assert.ok(mic.lens.material.color.r>1);
    assert.equal(mic.set(1),false);
    mic.set(0);
    assert.deepEqual(mic.key.position,rest);
    assert.deepEqual(mic.lens.material.color,dark);
    assert.equal(mic.halo.visible,false);
    mic.dispose();
    assert.equal(mic.halo.parent,null);
  }
});

test('the library note is editable without a click-to-lift animation',()=>{
  const root=new T.Group(),paper=node(data(67).nodes.find(n=>n.extras?.surface==='lab_note')!);
  root.add(paper);
  const start=paper.position.clone();
  const preview=new PropPreview('M-067',root,new T.PerspectiveCamera(),()=>{});
  assert.equal(preview.label,'');
  preview.act(paper);
  assert.equal(preview.update(performance.now()+300),false);
  assert.equal(preview.on,false);
  assert.deepEqual(paper.position,start);
});
test('clicking a child selects just its own drawer and reset cancels motion',()=>{
  const camera=new T.PerspectiveCamera(32,1,.01,65);camera.position.z=3;
  const root=new T.Group(),parent=new T.Group();
  root.add(parent);
  const drawers=data(72).nodes.filter(n=>n.extras?.part==='drawer').map(node);
  parent.add(...drawers);
  const handle=new T.Mesh();drawers[2].add(handle);
  const start=drawers.map(d=>d.position.clone());
  const preview=new PropPreview('M-072',root,camera,()=>{});
  preview.act(handle);preview.update(performance.now()+800);
  assert.deepEqual(drawers.map((d,i)=>d.position.z>start[i].z),[false,false,true,false,false]);
  preview.act();preview.update(performance.now()+150);preview.reset();
  assert.deepEqual(drawers.map(d=>d.position),start);
  assert.deepEqual(root.scale,new T.Vector3(1,1,1));
  assert.equal(preview.update(performance.now()+1000),false);
});
