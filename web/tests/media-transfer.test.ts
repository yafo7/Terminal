import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import * as T from 'three';
import { cases, CASE_MS, MediaCase } from '../desk3d/media-case.ts';
import { rackFiles } from '../desk3d/media-slot.ts';
import { SceneCommandBus } from '../desk3d/scene-command-bus.ts';
import { ScenePropController } from '../desk3d/scene-props.ts';
import { OpticalDrive, LOAD_MS } from '../desk3d/optical-drive.ts';
import { Turntable } from '../desk3d/turntable.ts';
import type { Stage } from '../desk3d/stage.ts';

type Part={name:string,extras?:Record<string,string|number>,children?:number[],mesh?:number,
  translation?:number[],rotation?:number[],scale?:number[]};

// Rebuild the actual exported pivots and mesh bounds. No WebGL or DOM needed.
function assets(file:string){
  const b=readFileSync(new URL('../desk3d/public/'+file+'.glb',import.meta.url));
  const glb=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));
  const nodes:Part[]=glb.nodes;
  function build(part:Part){
    let obj:T.Object3D=new T.Group();
    if(part.mesh!==undefined){
      const p=glb.meshes[part.mesh].primitives[0];
      const a=glb.accessors[p.attributes.POSITION];
      const low=new T.Vector3().fromArray(a.min),high=new T.Vector3().fromArray(a.max);
      const size=high.clone().sub(low),mid=low.lerp(high,.5);
      const g=new T.BoxGeometry(size.x,size.y,size.z).translate(mid.x,mid.y,mid.z);
      obj=new T.Mesh(g,new T.MeshStandardMaterial());
    }
    obj.name=T.PropertyBinding.sanitizeNodeName(part.name);
    obj.userData={...part.extras};
    if(part.translation)obj.position.fromArray(part.translation);
    if(part.rotation)obj.quaternion.fromArray(part.rotation);
    if(part.scale)obj.scale.fromArray(part.scale);
    for(const id of part.children??[])obj.add(build(nodes[id]));
    return obj;
  }
  return (id:string)=>build(nodes.find(n=>n.extras?.library_id===id)!);
}
const prop=assets('sets/13/stage');
function lab(){
  const rack=prop('M-091'),dvd=prop('M-075'),deck=prop('M-089');
  const stage={interactive:new Map([['M-075',[dvd]],['M-089',[deck]],['M-091',[rack]]]),setInteractiveLive(){}} as unknown as Stage;
  const props=new ScenePropController();
  props.attach(stage);
  let reply='';
  const bus=new SceneCommandBus({
    ids:{room:1,cabinet:2,lab:3,workbench:4,bookshelf:5,studio:6},
    getScene:()=>'Lab',select(){},
    action:a=>props.handleAction(a),present:frame=>{reply=frame.reply}
  });
  bus.visit(4);
  const cmd=(s:string)=>{bus.handle(s);return reply};
  return {props,rack,dvd,deck,cmd,stage};
}
function part(obj:T.Object3D,name:string){
  return obj.getObjectByProperty('name',name)!;
}
function snapshot(obj:T.Object3D){
  obj.updateMatrixWorld(true);
  return obj.children.map(o=>[o.name,o.position.toArray(),o.quaternion.toArray(),o.children.map(n=>[n.name,n.visible])]);
}
const xyz=(o:T.Object3D)=>o.getWorldPosition(new T.Vector3());
test('the three cases and seven sleeves open, exchange their own disc and reseat exactly in both GLBs',t=>{
  let now=0;
  t.mock.method(performance,'now',()=>now);
  const {props,rack,dvd,deck,cmd}=lab();
  const catalogue=assets('library/M-091')('M-091');
  const camera=new T.PerspectiveCamera(32,2,.01,65);
  camera.position.set(1,.7,3);camera.lookAt(0,0,0);
  const rest=snapshot(rack),original=snapshot(catalogue);
  const frame=(start:number,ms:number)=>props.update(now=start+ms);
  for(const device of ['dvd','player'] as const){
    const all=cases(rack,device),separate=cases(catalogue,device);
    assert.equal(all.length,rackFiles[device].length);
    const disc=device==='dvd'?part(dvd,'Removable_CD'):part(deck,'Removable_vinyl');
    const home=disc.position.clone();
    for(const [index,file] of rackFiles[device].entries()){
      const item=all[index],base=item.position.clone();
      const preview=new MediaCase(separate[index],camera);
      preview.pose(1720);
      const sample=separate[index].children.at(-1)!;
      const start=sample.position.clone();
      preview.pose(2360);
      assert.ok(sample.position.distanceTo(start)>.17);
      preview.pose(0);preview.dispose();
      assert.deepEqual(snapshot(catalogue),original);
      let from=now;
      assert.match(cmd('mv cd-rack/'+file+' '+device),/已放入/);
      frame(from,590);
      assert.ok(item.position.z>base.z+.2);
      assert.ok(Math.abs(item.position.x-base.x)<1e-6);
      assert.ok(all.every((o,i)=>i===index||o.position.distanceTo(separate[i].position)<.0001));
      const samples=[1250,1680,2030,2310,2500,2710,2980,3200,3360,3690];
      const track=samples.map(ms=>{
        frame(from,ms);
        assert.ok(disc.visible);
        const pos=xyz(disc);
        assert.ok(pos.toArray().every(Number.isFinite));
        return pos;
      });
      assert.ok(track[1].distanceTo(track[3])>.2);
      frame(from,CASE_MS.closed);
      assert.ok(disc.visible);
      assert.deepEqual(disc.position,home);
      assert.deepEqual(disc.scale.toArray(),[1,1,1]);
      assert.deepEqual(snapshot(rack),rest);
      from=now;
      assert.match(cmd('mv '+device+'/'+file+' Lab:/Workbench/cd-rack/'),/已移出/);
      for(let i=samples.length-1;i>=0;i--){
        frame(from,CASE_MS.closed-samples[i]);
        assert.ok(xyz(disc).distanceTo(track[i])<1e-6,file+' at '+samples[i]);
      }
      frame(from,CASE_MS.closed);
      assert.equal(disc.visible,true,'the default medium is back after the return animation');
      assert.deepEqual(snapshot(rack),rest);
      assert.deepEqual(disc.position,home);
    }
  }
});
test('a playing DVD stops before opening and retracts completely empty even across a camera remount',()=>{
  const drive=new OpticalDrive(),a=prop('M-075'),b=prop('M-075');
  const tray=a.children.find(o=>o.userData.interaction==='slide')!;
  const closed=tray.position.clone();
  const audio:string[]=[];
  drive.onCue=c=>audio.push(c);
  drive.bind(a,true);drive.play(0);drive.update(999);
  assert.ok(drive.playing);
  assert.ok(drive.eject(1000));
  assert.equal(drive.seconds,0);
  const tick=(ms:number)=>drive.update(ms+1000);
  tick(LOAD_MS.extended);
  const disc=part(a,'Removable_CD');
  assert.ok(disc.visible&&Math.abs(disc.position.y-.006)<1e-6);
  assert.equal(drive.extension,1);
  tick(1280);assert.ok(disc.position.y>.025);
  drive.bind(b,true);tick(1630);
  assert.ok(part(b,'Removable_CD').position.y>.14);
  tick(2100);assert.equal(part(b,'Removable_CD').visible,false);
  tick(2240);assert.ok(drive.extension<1);
  tick(3000);
  assert.deepEqual(audio,['press','spin','stop','open','lift','close']);
  assert.ok(drive.ejected&&!drive.playing);
  assert.equal(drive.extension,0);
  drive.bind(a,true);
  assert.equal(disc.visible,false);
  assert.ok(tray.position.equals(closed));
  assert.equal(drive.eject(5000),false);
  assert.ok(drive.load(5000));
  drive.update(8000);assert.ok(disc.visible&&!drive.ejected);
});
test('returning from the wall reuses the original pickup calibration across multiple visits',()=>{
  const deck=new Turntable(),root=prop('M-089');
  const arm=part(root,'Pickup_arm');
  const contact=arm.quaternion.clone();
  deck.bind(root);
  const parked=arm.quaternion.clone();
  for(let i=0;i<3;i++){
    deck.bind();
    deck.bind(root);
    assert.ok(arm.quaternion.angleTo(parked)<1e-6);
  }
  deck.setPlaying(true,0);
  deck.update(3000);
  assert.ok(arm.quaternion.angleTo(contact)<1e-6);
});
test('reversing at switch contact keeps the arm down and follows the same groove through a pause and a camera change',()=>{
  const deck=new Turntable(),root=prop('M-089');
  const arm=part(root,'Pickup_arm'),rest=arm.quaternion.clone();
  const platter=part(root,'Removable_vinyl').parent!;
  const contacts:[boolean,number,boolean][]=[],turns:[number,boolean][]=[];
  deck.onContact=(on,seconds,reverse)=>contacts.push([on,seconds,reverse]);
  deck.onDirection=(seconds,reverse)=>turns.push([seconds,reverse]);
  deck.bind(root);
  deck.setMode('play',0);
  deck.update(2100);
  deck.update(2990);
  deck.setMode('reverse',2990,110);
  deck.update(3099);
  assert.equal(turns.length,0);
  deck.update(3100);
  const angle=platter.rotation.y;
  deck.update(3200);
  assert.ok(platter.rotation.y>angle);
  assert.ok(arm.quaternion.angleTo(rest)<1e-6);
  assert.deepEqual(turns,[[1,true]]);
  assert.deepEqual(contacts,[[true,0,false]]);
  deck.bind();
  deck.update(4450);
  deck.bind(root);
  assert.equal(deck.mode,'reverse');
  assert.equal(deck.motorTime(4450),1750);
  deck.setMode('stop',4600);
  deck.update(6800);
  assert.equal(deck.motorTime(6800),1600);
  assert.deepEqual(contacts.at(-1),[false,-.5,true]);
  deck.setMode('reverse',6800);
  deck.update(8900);
  assert.deepEqual(contacts.at(-1),[true,-.5,true]);
  deck.setMode('play',9400);
  assert.deepEqual(turns.at(-1),[-1,false]);
  assert.equal(contacts.length,3);
  deck.setMode('reverse',9500,110);
  deck.setMode('play',9520);
  deck.update(9900);
  assert.equal(deck.mode,'play');
  assert.equal(turns.length,2);
});

test('reverse from rest is cancelled by removal, and the next disc starts at its own origin',()=>{
  const deck=new Turntable(),root=prop('M-089');
  const contacts:[boolean,number,boolean][]=[];
  deck.onContact=(on,seconds,reverse)=>contacts.push([on,seconds,reverse]);
  deck.bind(root);
  deck.setMode('reverse',0);
  deck.update(2100);
  assert.equal(deck.motorTime(2100),-2100);
  assert.deepEqual(contacts.at(-1),[true,0,true]);
  assert.ok(deck.transfer(true,3100));
  deck.update(6500);
  assert.equal(deck.mode,'stop');
  assert.deepEqual(contacts.at(-1),[false,-1,true]);
  deck.setMode('reverse',6600);
  assert.equal(deck.mode,'stop');
  assert.ok(deck.transfer(false,6700));
  deck.update(8500);
  deck.setMode('play',8600);
  deck.update(10700);
  assert.deepEqual(contacts.at(-1),[true,0,false]);
  deck.reset();
  assert.equal(deck.mode,'stop');
  assert.equal(deck.motorTime(12000),0);
});

test('a moving stylus clears the record before removal and stays parked on an empty platter',()=>{
  const deck=new Turntable(),root=prop('M-089');
  const disc=part(root,'Removable_vinyl'),arm=part(root,'Pickup_arm');
  const home=disc.position.clone(),sounds:string[]=[];
  deck.onMotor=on=>sounds.push(on?'motor':'stop');
  deck.onContact=on=>sounds.push(on?'lower':'lift');
  deck.bind(root);
  const parked=arm.quaternion.clone();
  deck.setPlaying(true,0);deck.update(3000);
  assert.ok(deck.transfer(true,3000));
  deck.update(4590);assert.deepEqual(disc.position,home);
  deck.update(5240);assert.ok(disc.position.y>home.y+.01);
  assert.ok(arm.quaternion.angleTo(parked)<1e-6);
  deck.update(6310);
  assert.deepEqual(sounds,['motor','lower','lift','stop']);
  assert.ok(!disc.visible&&!deck.playing&&deck.ejected);
  deck.setPlaying(true,6500);assert.equal(deck.playing,false);
  assert.ok(deck.transfer(false,6600));
  deck.update(7450);assert.ok(disc.visible&&disc.position.y>home.y+.01);
  deck.update(8250);assert.deepEqual(disc.position,home);
});
test('a busy transfer cannot lose a slot, mismatched names cannot eject it, and ls follows the disc',t=>{
  let now=0;
  t.mock.method(performance,'now',()=>now);
  const {props,cmd}=lab();
  cmd('cd cd-rack');assert.match(cmd('ls'),/rain_window.mp4/);
  cmd('mv rain_window.mp4 dvd');
  assert.doesNotMatch(cmd('ls'),/rain_window.mp4/);
  assert.equal(cmd('mv dvd cd-rack'),'[busy]');
  assert.equal(cmd('mv lp1.mp3 player'),'[busy]');
  props.update(now=4500);
  cmd('cd dvd');
  assert.match(cmd('ls'),/rain_window.mp4/);
  assert.match(cmd('mv dvd/wrong.mp4 cd-rack'),/No such/);
  assert.match(cmd('mv rain_window.mp4 ../cd-rack'),/已移出/);
  props.update(now=9000);
  cmd('cd cd-rack');assert.match(cmd('ls'),/rain_window.mp4/);
  assert.match(cmd('mv lp1.mp3 player'),/已放入/);
});
test('reset during a case transfer releases the temporary disc and restores all ten cases',t=>{
  let now=0;t.mock.method(performance,'now',()=>now);
  const {cmd,props,rack}=lab();
  const home=snapshot(rack);
  cmd('cd cd-rack');
  cmd('mv rain_window.mp4 dvd');
  props.update(now=1300);
  assert.equal(props.executing,true);
  props.resetFiles();
  props.update(now=9200);
  assert.equal(props.executing,false);
  assert.equal(props.dvd.ejected,false);
  assert.deepEqual(snapshot(rack),home);
});
test('a case can be emptied and refilled without touching either transport',t=>{
  let now=0;
  t.mock.method(performance,'now',()=>now);
  const {cmd,props,rack}=lab();
  const rest=snapshot(rack);
  cmd('cd cd-rack');
  const item=cases(rack,'dvd')[2],base=item.position.clone();
  for(const line of ['mv test_pattern.mp4 ..','mv ../test_pattern.mp4 .']){
    const from=now;
    cmd(line);props.update(now=from+1540);
    assert.ok(item.position.distanceTo(base)>.22);
    assert.ok(!props.dvd.busy&&!props.turntable.swapping);
    props.update(now=from+4400);
    assert.deepEqual(snapshot(rack),rest);
    assert.equal(cmd('ls').includes('test_pattern.mp4'),line.endsWith(' .'));
  }
});
