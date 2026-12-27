import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Countdown} from '../desk3d/countdown.ts';
import {Opening,lessons,transcript,type IntroFrame} from '../desk3d/opening.ts';
import {SceneCommandBus,type SceneAction} from '../desk3d/scene-command-bus.ts';
import {SceneSound} from '../desk3d/scene-sound.ts';
import {mix} from '../desk3d/sound-mix.ts';

function completionEvent(){
  let resolve!:()=>void;
  const promise=new Promise<void>(done=>{resolve=done});
  return {promise,resolve};
}

function harness(callText?:string){
  const completion=completionEvent();
  let now=0,lights=0,rings=0,calls=0,starts=0,blocked=false;
  const timer=new Countdown(420,()=>now);
  const frames:IntroFrame[]=[],actions:SceneAction[]=[],selected:number[]=[];
  const bus=new SceneCommandBus({
    ids:{room:0,cabinet:1,lab:2,workbench:3,bookshelf:4,studio:5},
    getScene:()=>'Room',
    select:id=>selected.push(id),
    present:()=>{},
    action:a=>{
      actions.push(a);
      if(blocked)return {reply:'[busy]',handled:false};
      if(a.kind==='run'&&a.target==='light')lights++;
    }
  });
  const intro=new Opening({
    callText,
    show:frame=>frames.push(frame),execute:line=>bus.practice(line),
    ring:()=>{rings++},answer:()=>{calls++;return completion.promise},
    begin:()=>{starts++;timer.reset(420);timer.start()}
  });
  intro.showLesson();
  return {timer,intro,bus,actions,selected,frames,completion,
    time:(ms:number)=>{now+=ms},block:(b:boolean)=>{blocked=b},
    counts:()=>({lights,rings,calls,starts})};
}

test('the selected call stays on the CRT when the countdown starts',async()=>{
  const h=harness('alternate-call');
  for(const step of lessons)h.intro.handle(step.command);
  h.intro.returned();
  h.intro.handle('run phone');
  assert.equal(h.frames.at(-1)?.description,'alternate-call');
  h.completion.resolve();
  await h.completion.promise;
  assert.equal(h.frames.at(-1)?.description,'alternate-call');
});

test('practice drives the real shell and returns from the archive before reading the photo',()=>{
  const h=harness();
  for(const line of ['run phone','del all','cd file-cabinet','11098'])h.intro.handle(line);
  assert.equal(h.intro.expected,'ls');
  assert.equal(h.actions.length,0);
  assert.equal(h.timer.running,false);
  h.intro.handle('LS');
  assert.ok(h.bus.entries().includes('photo1.png'));
  h.intro.handle('cd fileroom/');
  assert.equal(h.bus.cwd,'Room:/fileroom');
  h.intro.handle('cd ..');
  assert.equal(h.bus.cwd,'Room:/');
  h.intro.handle('run light.device');
  h.intro.handle('  RUN  LIGHT ');
  h.intro.handle('cat photo1.txt');
  assert.equal(h.actions.at(-1)?.target,'photo1');
  assert.equal(h.intro.expected,'quit');
  h.block(true);
  h.intro.handle('quit');
  h.intro.returned();
  assert.equal(h.intro.expected,'quit');
  assert.equal(h.counts().rings,0);
  h.block(false);
  h.intro.handle('quit');
  assert.equal(h.intro.phase,'returning');
  assert.equal(h.counts().lights,2);
  assert.equal(h.counts().rings,0);
  h.intro.returned();
  h.intro.returned();
  assert.equal(h.intro.phase,'ringing');
  assert.equal(h.counts().rings,1);
  assert.equal(h.intro.expected,'run phone');
});

test('only the incoming call completion starts 420 seconds, and outgoing calls are available afterwards',async()=>{
  const h=harness();
  for(const step of lessons)h.intro.handle(step.command);
  h.intro.returned();
  h.time(800000);
  h.intro.handle('quit');
  h.intro.handle('11098');
  assert.equal(h.timer.remaining,420);
  assert.equal(h.timer.running,false);
  h.intro.handle('RUN phone.device');
  assert.equal(h.frames.at(-1)?.description,transcript);
  assert.equal(h.intro.locked,true);
  for(const line of ['quit','run phone','11098','del all'])assert.ok(h.intro.handle(line));
  h.time(500000);
  assert.equal(h.timer.running,false);
  assert.deepEqual(h.counts(),{lights:2,rings:1,calls:1,starts:0});
  assert.deepEqual(h.selected,[1,0]);
  h.completion.resolve();
  await h.completion.promise;
  assert.equal(h.intro.active,false);
  assert.equal(h.timer.running,true);
  assert.equal(h.timer.remaining,420);
  h.time(1000);
  assert.equal(h.timer.remaining,419);
  h.intro.returned();
  assert.equal(h.intro.handle('run phone'),false);
  h.bus.handle('run phone');
  h.bus.handle('11098');
  assert.deepEqual(h.selected,[1,0,2]);
  assert.equal(h.counts().starts,1);
  assert.equal(h.timer.remaining,419);
});

test('incoming loop stops before lift and ends only when the actual audio source finishes',async t=>{
  const events:string[]=[];
  const clip=completionEvent();
  t.mock.method(mix,'bed',(slot:string,name:string)=>{events.push(slot+' '+name)});
  t.mock.method(mix,'stop',(slot:string)=>{events.push('stop '+slot)});
  t.mock.method(mix,'play',(name:string)=>{
    events.push(name);
    if(name==='call')return {completed:true,finished:clip.promise,stop:()=>{}};
  });
  const sound=new SceneSound();
  sound.ring();
  assert.deepEqual(events,['incoming bell']);
  let ended=false;
  const answer=sound.answer().then(()=>{ended=true});
  await Promise.resolve();
  assert.deepEqual(events,['incoming bell','stop incoming','lift','call']);
  assert.equal(ended,false);
  clip.resolve();
  await answer;
  assert.ok(ended);
});

test('the no-audio fallback covers the entire shipped phone take',async t=>{
  const file=readFileSync(new URL('../desk3d/public/audio/call.wav',import.meta.url));
  const ms=1000*file.readUInt32LE(40)/file.readUInt32LE(28);
  const sound=new SceneSound();
  t.mock.timers.enable({apis:['setTimeout']});
  let ready=false;
  const answer=sound.answer().then(()=>{ready=true});
  t.mock.timers.tick(850+ms-1);
  await Promise.resolve();
  assert.equal(ready,false);
  t.mock.timers.tick(1);
  await answer;
  assert.equal(ready,true);
});

