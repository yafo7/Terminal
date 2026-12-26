import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { ScenePropController } from '../desk3d/scene-props.ts';
import type { Stage } from '../desk3d/stage.ts';

const room = {scene:'Room',cwd:'Room:/'} as const;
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

test('card faces the centre of a cropped view and retraces its path only on quit',t=>{
  let now=0;
  t.mock.method(performance,'now',()=>now);
  const {controller,card,camera,state}=desk();
  const start=card.position.clone(),q=card.quaternion.clone();
  controller.handleAction({...room,kind:'read',target:'card'});
  controller.update(134);
  const slowStart=card.position.distanceTo(start);
  controller.update(536);
  const beforeMiddle=card.position.clone();
  controller.update(670);
  const fastMiddle=card.position.distanceTo(beforeMiddle);
  assert.ok(fastMiddle>slowStart);
  const middle=card.position.clone();
  controller.update(1206);
  const beforeEnd=card.position.clone();
  controller.update(1340);
  assert.ok(card.position.distanceTo(beforeEnd)<fastMiddle);
  const ndc=card.position.clone().project(camera);
  assert.ok(Math.hypot(ndc.x,ndc.y)<1e-6);
  const normal=new T.Vector3(0,1,0).applyQuaternion(card.quaternion);
  assert.ok(normal.z>.98&&normal.z<.999);
  controller.update(now=60000);
  assert.ok(controller.viewing&&state.live&&!controller.autoReturning);
  controller.handleAction({...room,kind:'quit'});
  controller.update(now+670);
  assert.ok(card.position.distanceTo(middle)<1e-6);
  controller.update(now+1340);
  assert.ok(!state.live&&!controller.viewing);
  assert.ok(card.position.equals(start)&&card.quaternion.equals(q));
});

test('cup tilts at the rim, holds for three seconds and returns along its approach',t=>{
  t.mock.method(performance,'now',()=>0);
  const {controller,cup,tea,state}=desk();
  const start=cup.position.clone();
  controller.handleAction({...room,kind:'run',target:'cup'});
  controller.update(1010);
  const middle=cup.position.clone();
  controller.update(2020);
  assert.ok(cup.rotation.x>.3&&cup.position.z>1.4);
  assert.ok(tea.getWorldQuaternion(new T.Quaternion()).angleTo(new T.Quaternion())<.001);
  controller.update(5019);
  assert.ok(controller.viewing&&!controller.returning&&controller.autoReturning);
  controller.update(5020);
  assert.ok(controller.returning);
  controller.update(5020+1010);
  assert.ok(cup.position.distanceTo(middle)<1e-6);
  controller.update(7040);
  assert.ok(cup.position.equals(start)&&cup.rotation.x===0);
  assert.ok(tea.scale.z===1&&tea.position.y===.206&&!controller.autoReturning);
  assert.ok(!state.live&&!controller.viewing);
});

test('the handset stays up until dial or hangup, even during long calls',t=>{
  let now=0;
  t.mock.method(performance,'now',()=>now);
  const {controller,state}=desk();
  for(const incoming of [false,true]){
    controller.handleAction({...room,kind:'phone',target:'phone',args:incoming?['incoming']:[]});
    controller.update(now+=1000);
    controller.update(now+=60000);
    assert.equal(state.receiver,1);
    assert.ok(!controller.autoReturning&&state.live);
    if(incoming)controller.handleAction({...room,kind:'quit',target:'phone'});
    else controller.handleAction({...room,kind:'phone',target:'11098',args:['connected']});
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
  dvd.add(tray);
  const stage = {
    camera: new T.PerspectiveCamera(32, 1, .01, 65),
    interactive: new Map([['M-075', [dvd]]]),
    setInteractiveLive() {},
  } as unknown as Stage;
  return { stage, tray, motor, disc };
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

test('DVD keeps the disc on its authored spindle while the tray opens and spins', () => {
  const { stage, tray, motor, disc } = dvdStage();
  const controller = new ScenePropController();
  controller.attach(stage);

  const started = controller.handleAction({
    kind: 'run',
    target: 'dvd',
    args: [],
    scene: 'Lab',
    cwd: 'Lab:/Workbench/DVD',
  });
  assert.equal(started?.reply, '[ok] DVD 播放开始');
  controller.update(performance.now() + 120);
  assert.notEqual(motor.rotation.y, 0);

  const moved = controller.handleAction({
    kind: 'move',
    target: 'clip.mp4',
    args: ['dvd'],
    scene: 'Lab',
    cwd: 'Lab:/Workbench/DVD',
  });
  assert.equal(moved?.reply, '[ok] 已放入 DVD');
  controller.update(performance.now() + 1200);
  assert.ok(tray.position.z > .3);
  assert.equal(disc.parent, motor);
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
