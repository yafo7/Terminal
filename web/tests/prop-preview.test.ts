import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { BUTTON_MS, CONTACT, RELEASE, controllerKeys, motorPanel } from '../desk3d/motor-controller.ts';
import { OpticalDrive, LOAD_MS } from '../desk3d/optical-drive.ts';
import { Turntable } from '../desk3d/turntable.ts';
import { PropPreview } from '../desk3d/prop-preview.ts';
import { dialRotor } from '../desk3d/radio-tuning.ts';
import { microphone, MicrophoneSwitch, MIC_PRESS_MS, MIC_TRAVEL } from '../desk3d/microphone.ts';
import { deskReceiver } from '../desk3d/desk-motion.ts';
import { diaryLeaf,liftCD,receiver,releaseBinding,slide,spinRadians } from '../desk3d/prop-motion.ts';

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
  const root=new T.Group(),rotor=node(platter);
  root.add(arm,rotor);rotor.add(record);
  const deck=new Turntable(),p=record.position.clone(),pose=arm.quaternion.clone();
  deck.bind(root);
  const rest=arm.quaternion.clone();
  const contacts:boolean[]=[];
  deck.onContact=down=>contacts.push(down);
  deck.setPlaying(true,0);
  deck.update(2200);
  assert.ok(arm.quaternion.angleTo(pose)<.001);
  deck.exchange(1000,2200);
  deck.update(3400);
  assert.deepEqual(record.position,p);
  deck.update(4220);
  assert.ok(arm.quaternion.angleTo(rest)<.001);
  assert.ok(record.position.y>p.y+.1);
  deck.update(4360);
  assert.equal(record.visible,false);
  deck.update(4860);
  assert.deepEqual(record.position,p);assert.ok(record.visible);
  assert.deepEqual(contacts,[true,false]);
  deck.update(7000);
  assert.deepEqual(contacts,[true,false,true]);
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
    const motion=new Turntable();
    motion.bind(deck);
    const sample=(ms:number)=>{
      motion.update(ms);
      deck.updateWorldMatrix(true,true);
      const v=points(/^Diamond stylus/).sort((a,b)=>a.y-b.y)[0];
      assert.ok(v.y>=record.max.y-.00001,f+' stylus under vinyl');
      return v;
    };
    const parked=sample(0);
    assert.ok(parked.x>record.max.x+.04&&parked.y>tip.y,f);
    motion.setPlaying(true,0);
    const high=sample(390),middle=sample(795),over=sample(1200);
    assert.ok(high.y>parked.y+.025&&Math.abs(high.x-parked.x)<.004,f);
    assert.ok(high.x>middle.x&&middle.x>over.x,f);
    for(const v of [middle,over])assert.ok(Math.abs(v.y-high.y)<.00001,f);
    assert.ok(Math.abs(over.x-tip.x)<.005,f);
    const easing=sample(1650);
    assert.ok(easing.y>tip.y+.015&&easing.y<over.y-.015,f);
    assert.ok(sample(2100).distanceTo(tip)<.00001,f);
    motion.setPlaying(false,2300);
    assert.ok(sample(2710).distanceTo(over)<.00001,f);
    assert.ok(sample(3115).distanceTo(middle)<.00001,f);
    assert.ok(sample(3520).distanceTo(high)<.00001,f);
    assert.ok(sample(3960).distanceTo(parked)<.00001,f);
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
test('the ochre DVD key and its printed mark travel together in the library and workbench exports',()=>{
  for(const file of ['library/M-075.glb','sets/13/stage.glb']){
    const b=readFileSync(new URL('../desk3d/public/'+file,import.meta.url));
    const doc=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));
    const nodes:Node[]=doc.nodes;
    const build=(part:Node):T.Object3D=>{
      const item=node(part);
      let o:T.Object3D=item;
      if(part.mesh!==undefined){
        const prim=doc.meshes[part.mesh].primitives[0];
        const bounds=doc.accessors[prim.attributes.POSITION];
        const geometry=new T.BufferGeometry();
        geometry.boundingBox=new T.Box3(new T.Vector3().fromArray(bounds.min),new T.Vector3().fromArray(bounds.max));
        const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial());
        mesh.material.name=doc.materials[prim.material].name;
        mesh.position.copy(item.position);
        mesh.userData=item.userData;
        o=mesh;
      }
      o.name=T.PropertyBinding.sanitizeNodeName(part.name);
      for(const i of part.children??[])o.add(build(nodes[i]));
      return o;
    };
    const root=build(nodes.find(n=>n.extras?.library_id==='M-075')!);
    const keys=root.children.filter(k=>/^Transport_key/.test(k.name)) as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[];
    const button=keys.find(k=>k.material.name.startsWith('Accent ochre'))!;
    const drive=new OpticalDrive();
    drive.bind(root,file.startsWith('sets'));
    assert.ok(drive.isPlayKey(button));
    const mark=root.children.find(o=>/^Transport_marks/.test(o.name)&&drive.isPlayKey(o))!;
    const starts=keys.map(k=>k.position.z),line=mark.position.z;
    drive.load(0);drive.play(200);
    drive.update(LOAD_MS.closed);
    drive.update(LOAD_MS.closed+BUTTON_MS*CONTACT);
    keys.forEach((key,i)=>assert.ok(Math.abs(key.position.z-starts[i]+(key===button ? .006 : 0))<1e-6));
    assert.ok(Math.abs(mark.position.z-line+.006)<1e-6);
    drive.update(LOAD_MS.closed+BUTTON_MS);
    assert.deepEqual(keys.map(k=>k.position.z),starts);
    assert.equal(mark.position.z,line);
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
test('M-090 depresses one twin key, changes the pilot on contact and fully rebounds in both GLBs',()=>{
  for(const file of ['sets/13/stage.glb','library/M-090.glb']){
    const b=readFileSync(new URL('../desk3d/public/'+file,import.meta.url));
    const {nodes}:Model=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));
    const build=(n:Node)=>{
      const obj=node(n);
      for(const i of n.children??[])obj.add(build(nodes[i]));
      return obj;
    };
    const root=build(nodes.find(n=>n.extras?.library_id==='M-090')!);
    const keys=controllerKeys(root),rest=keys.map(k=>k.position.clone());
    assert.equal(keys.length,11);
    for(const k of keys.slice(0,2))assert.match(k.name,/^Rectangular key/);
    const lamp=new T.Color(),panel=motorPanel(root,lamp);
    for(const on of [true,false]){
      const start=on?0:2000;
      panel.update(start,!on,true);
      const prior=lamp.clone(),i=on?0:1;
      assert.ok(panel.press(on,start));
      const frame=(t:number)=>panel.update(start+t*BUTTON_MS,on,false);
      frame(.12);
      assert.ok(keys[i].position.z<rest[i].z&&keys[i].position.z>rest[i].z-.0035);
      assert.ok(lamp.equals(prior));
      frame(CONTACT+.05);
      assert.ok(Math.abs(keys[i].position.z-rest[i].z+.0035)<1e-8);
      assert.equal(lamp.g>lamp.r,on);
      keys.forEach((k,j)=>{if(j!==i)assert.deepEqual(k.position,rest[j])});
      frame(RELEASE-.07);
      assert.ok(keys[i].position.z>rest[i].z-.001);
      frame(1);
      assert.equal(lamp.g>lamp.r,on);
      assert.deepEqual(keys.map(k=>k.position),rest);
      assert.equal(frame(2),false);
    }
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
