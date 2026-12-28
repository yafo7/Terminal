import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { LOAD_MS, DVD_PREVIEW_SECONDS } from '../desk3d/optical-drive.ts';
import { propSurface } from '../desk3d/prop-surface.ts';
import { ScenePropController } from '../desk3d/scene-props.ts';
import { cardTiming } from '../desk3d/prop-motion.ts';
import type { Stage } from '../desk3d/stage.ts';

const room = {scene:'Room',cwd:'Room:/'} as const;
test('game materials exclude physical surfaces from CRT grading and leave the catalogue opaque',()=>{
  const m=propSurface(new T.MeshStandardMaterial());
  function compile(target:object|null){
    const shader={fragmentShader:'#include <opaque_fragment>'} as Parameters<typeof m.onBeforeCompile>[0];
    m.onBeforeCompile(shader,{getRenderTarget:()=>target} as T.WebGLRenderer);
    return shader.fragmentShader;
  }
  assert.match(compile({}),/gl_FragColor.a=0/);
  assert.doesNotMatch(compile(null),/gl_FragColor.a=0/);
});

function desk(){
  const camera=new T.PerspectiveCamera(25,2.25,.14,16);
  camera.position.set(0,.435,2.6);
  camera.setViewOffset(2880,1282,190,82,2400,1068);
  camera.updateMatrixWorld(true);
  const card=new T.Mesh(new T.PlaneGeometry(.30,.17).rotateX(-Math.PI/2));
  card.position.set(-.077,.001,.220);
  card.rotation.y=.13;
  const cup=new T.Group(),tea=new T.Group();
  tea.name='Tea';
  tea.position.y=.206;
  cup.add(tea);
  cup.position.set(.583,0,-.435);
  new T.Group().add(cup,card);
  const controller=new ScenePropController();
  const state={receiver:0,sweep:-1,live:false};
  const deskLamp={off:false,adaptation:1};
  controller.attach({
    camera,deskLamp,
    interactive:new Map<string,T.Object3D[]>([['cup',[cup]],['card',[card]]]),
    setInteractiveLive(active:boolean){state.live=active},
    setReceiverMotion(t:number){state.receiver=t},
    refreshScreen(t:number){state.sweep=t},
  } as unknown as Stage);
  return {controller,state,cup,tea,card,camera,deskLamp};
}

test('reading consecutive shelf books returns the old binding before the next sound and lets quit cancel the handoff',t=>{
  let now=0;
  t.mock.method(performance,'now',()=>now);
  const controller=new ScenePropController();
  const events:string[]=[];
  controller.onVolumeLift=action=>events.push('cue '+action.target);
  controller.attach({
    camera:new T.PerspectiveCamera(),interactive:new Map(),setInteractiveLive(){},
    shelf:{readingPosition:.4},
    volumes:{take(key:string){
      events.push('lift '+key);
      return {motion(){},restore:()=>events.push('return '+key)};
    }},
  } as unknown as Stage);
  const lab={scene:'Lab',cwd:'Lab:/bookshelf/x07-y03'} as const;
  const read=(n:number)=>controller.handleAction({...lab,kind:'read',target:'x07-y03-'+n});
  const finish=()=>controller.update(now+=1600);
  read(1);finish();read(1);
  assert.equal(controller.volumeDir,lab.cwd);
  assert.ok(!controller.executing);
  assert.equal(controller.handleAction({...lab,cwd:'Lab:/bookshelf/x06-y03',kind:'read',target:'x06-y03-1'})?.handled,false);
  read(2);
  assert.ok(controller.returning);
  assert.deepEqual(events,['lift x07-y03-1']);
  finish();
  assert.deepEqual(events,['lift x07-y03-1','return x07-y03-1','lift x07-y03-2','cue x07-y03-2']);
  finish();
  read(4);
  controller.handleAction({...lab,kind:'quit'});
  finish();finish();
  assert.deepEqual(events.slice(4),['return x07-y03-2']);
  assert.ok(!controller.executing&&!controller.viewing);
  assert.equal(controller.volumeDir,undefined);
});

test('file reset interrupts a mid-air read or phone pickup at its original transform',t=>{
  let now=0;t.mock.method(performance,'now',()=>now);
  const {controller,state,card}=desk();
  const start=card.position.clone();
  controller.handleAction({...room,kind:'read',target:'card'});
  controller.update(now=810);
  assert.ok(card.position.distanceTo(start)>.01);
  controller.resetFiles();
  controller.update(now=1600);
  assert.ok(card.position.distanceTo(start)<1e-8);
  assert.ok(!controller.viewing&&!controller.executing&&!state.live);
  controller.handleAction({...room,kind:'phone',target:'phone'});
  controller.update(now=2200);
  assert.ok(state.receiver>0);
  controller.resetFiles();
  assert.equal(state.receiver,0);
  assert.equal(controller.receiverOut,false);
});

test('lifting the closed Lab binder or the stack of folders shares one return hint',()=>{
  for(const target of ['box','papers']){
    const controller=new ScenePropController();
    const camera=new T.PerspectiveCamera(25,2.25,.14,16);
    camera.position.z=2.6;
    camera.updateMatrixWorld(true);
    const prop=new T.Mesh(new T.BoxGeometry(.3,.1,.2));
    new T.Group().add(prop);
    controller.attach({camera,interactive:new Map([[target,[prop]]]),setInteractiveLive(){}} as unknown as Stage);
    const result=controller.handleAction({scene:'Lab',cwd:'Lab:/bookshelf/x02-y02',kind:'read',target});
    assert.equal(result?.description,'输入 q、quit 或按 Esc 放回。');
    assert.equal(controller.viewing,true);
    controller.resetFiles();
  }
});

test('player and controller share a reversible arm and only sound the record at contact',t=>{
  let now=0;
  t.mock.method(performance,'now',()=>now);
  const props=new ScenePropController();
  const mount=()=>{
    const root=new T.Group(),arm=new T.Group(),disc=new T.Group(),motor=new T.Group();
    arm.userData={interaction:'tonearm',open_radians:.55,cue_lift:.145};
    disc.userData.part='vinyl';
    motor.userData={interaction:'spin',rpm:100/3};
    root.add(arm,motor);motor.add(disc);
    props.attach({interactive:new Map([['M-089',[root]]]),setInteractiveLive(){}} as unknown as Stage);
    return {arm,motor};
  };
  const run=(target:string,...args:string[])=>props.handleAction({
    scene:'Lab',cwd:'Lab:/Workbench',kind:'run',target,args
  });
  const events:(string|number)[]=[];
  props.turntable.onMotor=on=>events.push(on?'start':'stop');
  props.turntable.onContact=(down,offset)=>events.push(down?'down':'up',offset);
  const a=mount(),rest=a.arm.quaternion.clone();
  run('player');
  props.update(now=720);
  const partial=a.arm.quaternion.clone();
  run('controller','stop');
  assert.ok(a.arm.quaternion.angleTo(partial)<1e-6);
  props.update(now=1600);
  assert.ok(a.arm.quaternion.angleTo(rest)<1e-6);
  assert.deepEqual(events,['start','stop']);
  run('controller','play');
  props.update(now=2800);
  const b=mount();
  assert.ok(b.arm.quaternion.angleTo(a.arm.quaternion)<1e-6);
  assert.equal(b.motor.rotation.y,a.motor.rotation.y);
  run('player');
  props.update(now=3699);
  assert.deepEqual(events,['start','stop','start']);
  props.update(now=3700);
  props.update(now=4100);
  assert.ok(b.arm.quaternion.angleTo(new T.Quaternion())<1e-6);
  assert.deepEqual(events.slice(3),['down',0]);
  run('controller','stop');
  props.update(now=4500);
  assert.deepEqual(events.slice(-3),['stop','up',.4]);
  run('player');
  props.update(now=5600);
  assert.deepEqual(events.slice(-3),['start','down',.4]);
  run('controller','stop');
  props.update(now=7300);
  assert.equal(props.update(now=7310),false);
  assert.ok(b.arm.quaternion.angleTo(rest)<1e-6);
});

test('a physical motor switch closes at the bottom of travel and a direct command bypasses it',t=>{
  let now=0;
  t.mock.method(performance,'now',()=>now);
  const props=new ScenePropController(),pressed:string[]=[],motor:boolean[]=[];
  props.attach({
    interactive:new Map(),setInteractiveLive(){},
    rack:{pressMotor(mode:string){pressed.push(mode);return true}}
  } as unknown as Stage);
  props.turntable.onMotor=on=>motor.push(on);
  const run=(target:string,...args:string[])=>props.handleAction({
    scene:'Lab',cwd:'Lab:/Workbench',kind:'run',target,args
  });
  run('controller');
  assert.deepEqual(pressed,[]);
  run('controller','play');
  assert.deepEqual(pressed,['play']);
  props.update(now=109);
  assert.deepEqual(motor,[]);
  props.update(now=110);
  assert.deepEqual(motor,[true]);
  props.update(now=2500);
  run('controller','stop');
  props.update(now=2609);
  assert.deepEqual(motor,[true]);
  props.update(now=2610);
  assert.deepEqual(pressed,['play','stop']);
  assert.deepEqual(motor,[true,false]);
  run('player');
  assert.deepEqual(motor,[true,false,true]);
  assert.deepEqual(pressed,['play','stop']);
  run('controller','stop');
  run('player');
  props.update(now=3100);
  assert.deepEqual(motor,[true,false,true]);
});

test('card faces the centre of a cropped view and retraces its path only on quit',t=>{
  let now=0;
  t.mock.method(performance,'now',()=>now);
  const {controller,card,camera,state}=desk();
  const start=card.position.clone(),q=card.quaternion.clone();
  controller.handleAction({...room,kind:'read',target:'card'});
  const duration=cardTiming.inspect;
  assert.ok(duration>1340);
  controller.update(duration*.1);
  const slowStart=card.position.distanceTo(start);
  controller.update(duration*.4);
  const beforeMiddle=card.position.clone();
  controller.update(duration*.5);
  const fastMiddle=card.position.distanceTo(beforeMiddle);
  assert.ok(fastMiddle>slowStart);
  const middle=card.position.clone();
  controller.update(duration*.9);
  const beforeEnd=card.position.clone();
  controller.update(duration);
  assert.ok(card.position.distanceTo(beforeEnd)<fastMiddle);
  const ndc=card.position.clone().project(camera);
  assert.ok(Math.hypot(ndc.x,ndc.y)<1e-6);
  const normal=new T.Vector3(0,1,0).applyQuaternion(card.quaternion);
  assert.ok(normal.z>.98&&normal.z<.999);
  controller.update(now=60000);
  assert.ok(controller.viewing&&state.live&&!controller.autoReturning);
  const tryCup=()=>controller.handleAction({...room,kind:'read',target:'cup'});
  const busy={handled:false,reply:'[busy]',description:'请放回当前物品'};
  assert.deepEqual(tryCup(),busy);
  controller.handleAction({...room,kind:'quit'});
  controller.update(now+duration*.5);
  assert.deepEqual(tryCup(),busy);
  assert.ok(card.position.distanceTo(middle)<1e-6);
  controller.update(now+duration);
  assert.ok(!state.live&&!controller.viewing);
  assert.ok(card.position.equals(start)&&card.quaternion.equals(q));
});

test('cup tilts at the rim, holds for two seconds and returns along its approach',t=>{
  t.mock.method(performance,'now',()=>0);
  const {controller,cup,tea,state}=desk();
  const start=cup.position.clone();
  controller.handleAction({...room,kind:'run',target:'cup'});
  controller.update(1010);
  const middle=cup.position.clone();
  controller.update(2020);
  assert.ok(cup.rotation.x>.3&&cup.position.z>1.4);
  assert.ok(tea.getWorldQuaternion(new T.Quaternion()).angleTo(new T.Quaternion())<.001);
  controller.update(4019);
  assert.ok(controller.viewing&&!controller.returning&&controller.autoReturning);
  controller.update(4020);
  assert.ok(controller.returning);
  controller.update(4020+1010);
  assert.ok(cup.position.distanceTo(middle)<1e-6);
  controller.update(6040);
  assert.ok(cup.position.equals(start)&&cup.rotation.x===0);
  assert.ok(tea.scale.z===1&&tea.position.y===.206&&!controller.autoReturning);
  assert.ok(!state.live&&!controller.viewing);
});

test('the handset stays up on busy and through a connection, returning on cancel',t=>{
  let now=0;
  t.mock.method(performance,'now',()=>now);
  const {controller,state}=desk();
  for(const incoming of [false,true]){
    controller.handleAction({...room,kind:'phone',target:'phone',args:incoming?['incoming']:[]});
    controller.update(now+=1000);
    controller.update(now+=60000);
    assert.equal(state.receiver,1);
    assert.ok(!controller.autoReturning&&state.live);
    if(!incoming){
      controller.handleAction({...room,kind:'phone',target:'999',args:['busy']});
      controller.update(now+=3000);
      assert.ok(controller.receiverRaised&&state.live&&!controller.returning);
      controller.returnToRest(true);
      controller.handleAction({...room,kind:'phone',target:'11098',args:['connected']});
      controller.update(now+=9000);
      assert.equal(state.receiver,1);
      assert.ok(controller.receiverRaised&&state.live&&!controller.returning);
    }
    controller.handleAction({...room,kind:'quit',target:'phone'});
    controller.update(now+=500);
    assert.ok(controller.returning);
    assert.equal(state.receiver,.5);
    controller.update(now+=500);
    assert.ok(!controller.receiverOut&&!state.live);
  }
});

test('the Room side wall slides on its own rails and repeated cd cannot stack offsets',t=>{
  let now=0;
  t.mock.method(performance,'now',()=>now);
  const controller=new ScenePropController();
  const drawer=()=>{
    const obj=new T.Group();
    obj.userData={part:'drawer',travel_local:.43,travel_axis:'-Y'};
    obj.rotation.y=-Math.PI/2;
    obj.position.set(5.516,1,2);
    return obj;
  };
  const left=drawer(),right=drawer(),rest=left.position.clone();
  const stage={
    interactive:new Map([['drawer:cb1-2',[left]],['drawer:cb4-5',[right]]]),
    setInteractiveLive(){},
  } as unknown as Stage;
  const cd=(target:string)=>controller.handleAction({...room,kind:'change-directory',target});
  controller.attach(stage);
  cd('cb1-2');
  controller.update(now+=650);
  assert.ok(left.position.distanceTo(rest.clone().add(new T.Vector3(-.43,0,0)))<1e-6);
  assert.deepEqual(right.position,rest);
  const end=left.position.clone();
  cd('cb1-2');
  controller.update(now+=4000);
  assert.deepEqual(left.position,end);
  cd('cb4-5');
  controller.update(now+=325);
  assert.ok(left.position.distanceTo(right.position)<1e-6);
  controller.update(now+=325);
  assert.deepEqual(left.position,rest);
  assert.deepEqual(right.position,end);
  controller.attach(stage);
  controller.update(now+=650);
  assert.deepEqual(right.position,rest);
});

test('light switches off instantly, adapts in the dark and stays off until switched on',t=>{
  let now=0;
  t.mock.method(performance,'now',()=>now);
  const {controller,deskLamp}=desk();
  const toggle=()=>controller.handleAction({...room,kind:'run',target:'light'});
  toggle();
  controller.update(now=220);
  assert.ok(deskLamp.off&&deskLamp.adaptation===0);
  controller.update(now=2200);
  assert.ok(deskLamp.adaptation>0&&deskLamp.adaptation<1);
  controller.update(now=6000);
  assert.equal(deskLamp.adaptation,1);
  assert.ok(deskLamp.off);
  toggle();
  assert.ok(!deskLamp.off);
  toggle();
  controller.update(now+=800);
  toggle();
  controller.update(now+=1000);
  assert.equal(deskLamp.adaptation,1);
  assert.equal(deskLamp.off,false);
});

test('run computer drives one visible retrace then stops',t=>{
  t.mock.method(performance,'now',()=>0);
  const {controller,state}=desk();
  controller.handleAction({...room,kind:'run',target:'computer'});
  controller.update(525);
  assert.equal(state.sweep,.5);
  controller.update(1050);
  assert.equal(state.sweep,1);
  assert.equal(controller.update(1200),false);
});

function dvdStage() {
  const dvd = new T.Group();
  const tray = new T.Group();
  tray.userData = { interaction: 'slide', travel_local: .313 };
  const motor = new T.Group();
  motor.userData = { part: 'cd_motor', preview_rpm: 34 };
  const disc = new T.Group();
  disc.userData = { part: 'cd_disc' };
  motor.add(disc);
  tray.add(motor);
  const key=new T.Group(),mark=new T.Group();
  key.name='Transport_key006';mark.name='Transport_marks012';
  key.position.set(.176,.084,.054);mark.position.set(.176,.084,.0616);
  disc.position.y=.006;
  dvd.add(tray,key,mark);
  const stage = {
    camera: new T.PerspectiveCamera(32, 1, .01, 65),
    interactive: new Map([['M-075', [dvd]]]),
    setInteractiveLive() {},
  } as unknown as Stage;
  return { stage, tray, motor, disc, key, mark };
}

function sketchbookStage() {
  const scene = new T.Group();
  const sketchbook = new T.Group();
  sketchbook.add(new T.Mesh(new T.BoxGeometry(.3, .22, .04)));
  scene.add(sketchbook);
  const stage = {
    camera: new T.PerspectiveCamera(32, 1, .01, 65),
    interactive: new Map([['sketchbook', [sketchbook]]]),
    setInteractiveLive() {},
  } as unknown as Stage;
  return { stage };
}

test('DVD opens empty, settles the disc on the hub and closes before queued playback',t=>{
  let now=0;
  t.mock.method(performance,'now',()=>now);
  const {stage,tray,motor,disc,key,mark}=dvdStage();
  const props=new ScenePropController(),cues:string[]=[];
  props.dvd.onCue=cue=>cues.push(cue);
  props.attach(stage);
  const lab={scene:'Lab',cwd:'Lab:/Workbench/DVD'} as const;
  const moved=props.handleAction({...lab,kind:'move',target:'clip.mp4',args:['dvd']});
  assert.equal(moved?.reply,'[ok] 已放入 DVD');
  const frame=(ms:number)=>props.update(now=ms);
  frame(400);
  assert.ok(!disc.visible&&tray.position.z>0&&tray.position.z<.313);
  frame(LOAD_MS.extended);
  assert.equal(tray.position.z,.313);
  assert.equal(disc.visible,false);
  const run=()=>props.handleAction({...lab,kind:'run',target:'dvd'});
  assert.equal(run()?.reply,'[ok] DVD 播放开始');
  frame(1270);
  assert.ok(disc.visible&&disc.position.y>.15&&disc.rotation.x>.1);
  frame(1760);
  assert.ok(disc.position.y>.006);
  assert.equal(disc.position.x,0);assert.equal(disc.position.z,0);
  assert.ok(disc.quaternion.angleTo(new T.Quaternion())<1e-7);
  frame(LOAD_MS.seated);
  assert.deepEqual(disc.position.toArray(),[0,.006,0]);
  assert.equal(disc.parent,motor);
  assert.equal(tray.position.z,.313);
  frame(LOAD_MS.retract);
  frame(2580);
  assert.ok(tray.position.z>0&&tray.position.z<.313);
  assert.equal(motor.rotation.y,0);
  assert.equal(props.dvd.seconds,0);
  assert.deepEqual(cues,['open','seat','close']);
  frame(LOAD_MS.closed);
  assert.equal(tray.position.z,0);
  assert.equal(props.dvd.playing,false);
  frame(LOAD_MS.closed+110);
  assert.deepEqual(cues,['open','seat','close','press','spin']);
  assert.equal(props.dvd.seconds,DVD_PREVIEW_SECONDS);
  assert.ok(Math.abs(key.position.z-.048)<1e-7);
  assert.ok(Math.abs(mark.position.z-key.position.z-.0076)<1e-7);
  frame(LOAD_MS.closed+480);
  assert.equal(key.position.z,.054);assert.equal(mark.position.z,.0616);
  assert.notEqual(motor.rotation.y,0);
  frame(LOAD_MS.closed+1110);
  assert.equal(props.dvd.seconds,DVD_PREVIEW_SECONDS-1);
  run();frame(LOAD_MS.closed+2110);
  assert.equal(props.dvd.seconds,DVD_PREVIEW_SECONDS-2);
  assert.equal(cues.filter(c=>c==='spin').length,1);
  frame(LOAD_MS.closed+110+DVD_PREVIEW_SECONDS*1000);
  assert.equal(props.dvd.seconds,0);assert.equal(props.dvd.playing,false);
  assert.equal(cues.at(-1),'stop');
  const final=motor.rotation.y;
  frame(now+1200);assert.equal(motor.rotation.y,final);
});

test('DVD playback survives a Lab camera change and resets cleanly during disc insertion',t=>{
  let now=0;
  t.mock.method(performance,'now',()=>now);
  const props=new ScenePropController(),a=dvdStage(),b=dvdStage();
  props.attach(a.stage);
  props.dvd.play(0,9.1);
  props.update(now=140);
  assert.equal(props.dvd.seconds,10);
  props.attach(b.stage);
  props.update(now=3110);
  assert.equal(props.dvd.seconds,7);
  assert.notEqual(b.motor.rotation.y,0);
  props.dvd.load();props.update(now+=1300);
  assert.ok(b.disc.position.y>.006);
  props.dvd.play();
  props.dvd.reset();
  props.update(now+=9000);
  assert.deepEqual(b.disc.position.toArray(),[0,.006,0]);
  assert.equal(b.tray.position.z,0);
  assert.ok(b.disc.visible&&!props.dvd.busy&&!props.dvd.playing);
  assert.equal(props.dvd.seconds,undefined);
});

test('cat in Studio sketchbook presents the selected picture at the camera', () => {
  const { stage } = sketchbookStage();
  const controller = new ScenePropController();
  controller.attach(stage);
  const result = controller.handleAction({
    kind: 'read',
    target: 'coast_v03.png',
    args: [],
    scene: 'Studio',
    cwd: 'Studio:/sketchbook',
  });
  assert.equal(result?.reply, '[ok] 对象已移至镜头前');
});

test('Room can reverse a photo mid-lift and finish the incoming handset motion', () => {
  const camera = new T.PerspectiveCamera(25, 2.25, .14, 16);
  camera.position.set(0, .435, 2.6);
  camera.updateMatrixWorld(true);
  const photo = new T.Mesh(new T.PlaneGeometry(.24, .18));
  new T.Group().add(photo);
  photo.position.set(.99, .17, -.6);
  const initial = photo.position.clone();
  let live = false;
  let receiver = 0;
  const stage = {
    camera,
    interactive: new Map([['photo1', [photo]]]),
    setInteractiveLive(value: boolean) { live = value; },
    setReceiverMotion(value: number) { receiver = value; },
  } as unknown as Stage;
  const controller = new ScenePropController();
  controller.attach(stage);
  const room = { scene: 'Room', cwd: 'Room:/' } as const;
  controller.handleAction({ ...room, kind: 'read', target: 'photo1' });
  controller.update(performance.now() + 350);
  assert.ok(!photo.position.equals(initial));
  const midway = photo.position.clone();
  const quit = controller.handleAction({ ...room, kind: 'quit' });
  assert.notEqual(quit?.handled, false);
  assert.ok(photo.position.equals(midway));
  controller.update(performance.now() + 1200);
  assert.ok(photo.position.distanceTo(initial) < 1e-6);
  assert.equal(live, false);
  assert.equal(controller.update(performance.now() + 1250), false);

  controller.handleAction({ ...room, kind: 'phone', target: 'phone' });
  controller.update(performance.now() + 1000);
  assert.equal(receiver, 1);
  controller.handleAction({ ...room, kind: 'quit', target: 'phone' });
  controller.update(performance.now() + 1100);
  assert.equal(receiver, 0);
  assert.equal(live, false);
});
