import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { PlayClock } from '../desk3d/play-clock.ts';
import { glance,glanceAxis,outwardGlance } from '../desk3d/cursor-glance.ts';
import { Countdown } from '../desk3d/countdown.ts';
import { SceneCommandBus,type SceneKey,type TerminalFrame } from '../desk3d/scene-command-bus.ts';
import { MemoryRoomStorage } from '../desk3d/room-storage.ts';
import rooms from '#rooms';

function game(onForever?:()=>void,remainingSeconds?:()=>number){
  let scene:SceneKey='Room',pauses=0;
  const storage=new MemoryRoomStorage(rooms);
  const frames:TerminalFrame[]=[];
  const bus=new SceneCommandBus({
    storage,ids:{room:0,cabinet:1,lab:2,workbench:3,bookshelf:4,studio:5},
    getScene:()=>scene,select:id=>{scene=id<2?'Room':id<5?'Lab':'Studio'},
    onForever,remainingSeconds,onSleep:()=>{pauses++},present:frame=>frames.push(frame)
  });
  const send=(...lines:string[])=>{
    for(const line of lines)assert.ok(bus.handle(line),line);
    return frames.at(-1)!;
  };
  return {bus,frames,send,storage,get pauses(){return pauses}};
}

test('sleep is a global command and cannot answer a device, replace the page or issue a move',()=>{
  const app=game();
  const {send,bus,frames,storage}=app;
  assert.ok(bus.suggestions().includes('sleep'));
  assert.equal(send('help').description,'');
  const current=send('run phone'),before=storage.snapshot;
  assert.equal(send('  SLeeP '),current);
  assert.equal(app.pauses,1);
  assert.ok(bus.awaitingAnswer);
  assert.equal(send('11098').cwd,'Lab:/');
  send('run radio','sleep','fm97.5','run mic','sleep');
  assert.ok(bus.microphoneActive);
  assert.equal(send('draw ur dream').cwd,'Studio:/');
  assert.equal(app.pauses,3);
  assert.equal(storage.snapshot,before);
  assert.ok(!frames.some(frame=>frame.command.toLowerCase()==='sleep'));
});

test('sleep preserves external text binding and one-shot expiry',t=>{
  let clock=0;
  t.mock.method(performance,'now',()=>clock);
  const {send,bus,storage,frames}=game();
  send('run phone','11098','cat photo3','sleep');
  storage.importExternal(storage.snapshot.revision,[{type:'write',path:'Lab:/photo3.png',text:'482'}]);
  assert.equal(frames.at(-1)?.description,'482');
  send('run computer');
  clock=2800;
  send('sleep');
  bus.update(2999);
  assert.equal(frames.at(-1)?.command,'run computer');
  bus.update(3000);
  assert.equal(frames.at(-1)?.command,'');
});

test('forever leaves the document, pending responses, scenes, and animation clock intact',()=>{
  let now=0;
  const timer=new Countdown(420,()=>now),motion=new PlayClock(()=>now);
  timer.start();
  const {send,bus,frames,storage}=game(()=>timer.toggleFreeze(),()=>timer.remaining);
  const seed=storage.snapshot;
  now=61300;
  const clock=send('run clock');
  assert.match(clock.description,/05min,59s/);
  assert.equal(send('  FoREVER  '),clock);
  now+=600000;
  assert.equal(send('run clock').description,clock.description);
  assert.ok(!timer.running&&!motion.paused);
  assert.equal(motion.now(),now);
  const page=send('cd fileroom/cb2-2','cat card');
  assert.equal(send('forever'),page);
  assert.equal(timer.running,true);
  now+=2000;
  const dial=send('q','cd /','run phone');
  assert.equal(send('forever'),dial);
  assert.equal(timer.remaining,357);
  assert.equal(send('11098').cwd,'Lab:/');
  const tune=send('cd workbench','cd /bookshelf','cd /','run radio');
  assert.equal(send('forever'),tune);
  assert.equal(timer.running,true);
  send('fm 97.5','run mic','forever');
  assert.ok(bus.microphoneActive);
  assert.equal(send('draw ur dream').cwd,'Studio:/');
  const diary=send('cd diary','cat 061225');
  assert.equal(send('forever'),diary);
  assert.ok(timer.running);
  assert.equal(storage.snapshot,seed);
  assert.ok(!frames.some(frame=>frame.command.trim().toLowerCase()==='forever'));
  send('q','forever off');
  assert.ok(timer.running,'only a standalone forever can toggle the timer');
});

test('current room name resolves at any depth without opening an unrelated root or a locked drawer',()=>{
  const {send}=game();
  for(const home of ['room','/ROOM','room/','/Room/','Room:/','/']){
    assert.equal(send('cd /fileroom/cb2-2','cd '+home).cwd,'Room:/');
  }
  assert.equal(send('cd /lab').cwd,'Room:/');
  assert.equal(send('cd /fileroom/cb3-2').reply,'permission denied');
  send('run phone','11098');
  for(const home of ['lab','/Lab','LAB/','Lab:/','/']){
    assert.equal(send('cd bookshelf/x02-y02/box','cd '+home).cwd,'Lab:/');
    assert.equal(send('cd workbench/DVD','cd '+home).cwd,'Lab:/');
  }
  assert.equal(send('cd room').cwd,'Lab:/');
  send('run radio','FM97.5','run mic','draw ur dream');
  for(const home of ['studio','/STUDIO','Studio:/','/']){
    assert.equal(send('cd diary','cat 061231','cd '+home).cwd,'Studio:/');
  }
});

test('file names are spoken literally and do not perform the painter’s matching response',()=>{
  const {send,storage,bus}=game();
  send('run phone','11098','run radio','FM97.5');
  storage.importExternal(storage.snapshot.revision,[{type:'write',path:'Lab:/script.txt',text:'draw ur dream'}]);
  assert.equal(send('cat script.txt').description,'draw ur dream');
  assert.equal(send('q','run mic','script.txt').cwd,'Studio:/');
  assert.deepEqual(bus.transmission,{text:'script.txt',matched:false});
});

test('paused animation time excludes multiple menus but still counts background tab time',()=>{
  let now=102;
  const clock=new PlayClock(()=>now);
  const timer=new Countdown(7,clock.now);
  timer.start();
  now=1500;
  clock.pause();
  timer.pause();
  now=4500;
  clock.pause();
  assert.equal(clock.frame(7400),1500);
  assert.equal(clock.now(),1500);
  now=6400;
  clock.resume();
  clock.resume();
  timer.start();
  assert.equal(clock.frame(now+16),1516);
  now+=1905;
  timer.pause();
  clock.pause();
  assert.equal(timer.remaining,4);
  now+=600000;
  timer.start();
  clock.resume();
  assert.equal(clock.now(),3405);
  assert.equal(clock.frame(now-2),3403);
  now+=3697;
  assert.ok(timer.checkElapsed());
});

test('only continued outward movement in the same edge strip can initiate a glance',()=>{
  for(const direction of [-1,1]){
    const near=.9*direction,far=.98*direction;
    assert.equal(glanceAxis(.85*direction),0);
    assert.equal(outwardGlance(undefined,near,0),0);
    assert.equal(outwardGlance(.5*direction,near,0),0);
    assert.equal(outwardGlance(near,near,0),0);
    assert.equal(outwardGlance(far,near,0),0);
    assert.equal(outwardGlance(-near,far,0),0);
    const held=outwardGlance(near,far,0);
    assert.ok(held*direction>0);
    assert.equal(outwardGlance(far,far,held),held);
    assert.ok(Math.abs(outwardGlance(far,near,held))<Math.abs(held));
    assert.equal(outwardGlance(far,.6*direction,held),0);
    assert.equal(outwardGlance(undefined,far,held),0);
  }
});

test('pointer glance is symmetric and bounded at every lens, with no orbit, zoom or accumulated drift',()=>{
  assert.equal(glanceAxis(.1),0);
  assert.equal(glanceAxis(-.1),0);
  assert.equal(glanceAxis(60),1);
  assert.equal(glanceAxis(-2),-1);
  for(let i=1;i<=20;i++){
    const a=glanceAxis(i/20);
    assert.ok(a>=glanceAxis((i-1)/20)&&a<=1);
    assert.ok(Math.abs(a+glanceAxis(-i/20))<1e-10);
  }
  for(const fov of [23,44,58]){
    const c=new T.PerspectiveCamera(fov,2.25);
    c.position.set(3,4,5);
    const eye=c.position.clone(),projection=c.projectionMatrix.clone();
    const centre=eye.clone().add(new T.Vector3(0,0,-1));
    for(let i=0;i<60;i++){
      c.quaternion.identity();
      glance(c,1,-1);
      const point=centre.clone().project(c);
      assert.ok(point.x<-.028&&point.x>-.030&&point.y<-.025&&point.y>-.027);
      assert.ok(eye.equals(c.position)&&projection.equals(c.projectionMatrix));
    }
  }
});
