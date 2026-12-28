import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import script from '../desk3d/workshop-script.json' with {type:'json'};
import lengths from '../desk3d/workshop-tracks.json' with {type:'json'};
import {Countdown} from '../desk3d/countdown.ts';
import {Opening,lessons,nextOpeningCall,returningPlayer,type IntroFrame} from '../desk3d/opening.ts';
import {clearProgress} from '../desk3d/postgame.ts';
import {PUZZLE_CONFIG as puzzle} from '../desk3d/puzzleConfig.ts';
import {SceneCommandBus,type SceneAction} from '../desk3d/scene-command-bus.ts';
import {SceneSound} from '../desk3d/scene-sound.ts';
import {mix} from '../desk3d/sound-mix.ts';

function completionEvent(){
  let resolve!:()=>void;
  const promise=new Promise<void>(done=>{resolve=done});
  return {promise,resolve};
}

function harness(nextCall=()=>0,returning=false){
  const completion=completionEvent();
  let now=0,lights=0,rings=0,calls=0,starts=0,blocked=false;
  const timer=new Countdown(420,()=>now);
  const frames:IntroFrame[]=[],actions:SceneAction[]=[],selected:number[]=[],takes:number[]=[];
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
    nextCall,
    show:frame=>frames.push(frame),execute:line=>bus.practice(line),
    ring:()=>{rings++},answer:index=>{calls++;takes.push(index);return completion.promise},
    begin:()=>{starts++;timer.reset(420);timer.start()}
  });
  intro.start(returning);
  return {timer,intro,bus,actions,selected,frames,completion,takes,
    settle:()=>{intro.returned(now);now+=3000;intro.returned(now)},
    time:(ms:number)=>{now+=ms},block:(b:boolean)=>{blocked=b},
    counts:()=>({lights,rings,calls,starts})};
}

test('a return visit skips practice, waits for pickup and starts at 07:00 after the next take',async()=>{
  const values=new Map<string,string>();
  const storage={getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>values.set(k,v),
    removeItem:(k:string)=>values.delete(k)};
  const open=()=>harness(()=>nextOpeningCall(storage),returningPlayer(storage));
  const first=open();
  assert.equal(first.intro.expected,'run computer');
  assert.equal(values.get(puzzle.openingCallKey),'0');
  // Leaving early skips replaying lessons but never consumes an unheard take.
  for(let i=0;i<3;i++){
    const h=open();
    assert.equal(h.intro.phase,'returning');
    assert.equal(h.frames[0].description,'');
    assert.equal(h.frames[0].hint,undefined);
    assert.ok(h.intro.locked);
    h.intro.returned(420);
    h.intro.returned(3419);
    h.intro.handle('run phone');
    assert.equal(h.counts().rings,0);
    h.intro.returned(3420);
    assert.equal(h.counts().rings,1);
    assert.equal(h.frames.at(-1)?.command,'');
    assert.equal(h.intro.expected,'run phone');
    h.intro.handle('run computer');
    assert.equal(h.actions.length,0);
    assert.equal(h.timer.running,false);
    assert.equal(values.get(puzzle.openingCallKey),String(i));
    h.intro.handle('run phone');
    assert.deepEqual(h.takes,[i]);
    assert.equal(h.timer.running,false);
    h.completion.resolve();
    await h.completion.promise;
    assert.equal(h.timer.running,true);
    assert.equal(h.timer.remaining,420);
    h.time(420000);
    assert.ok(h.timer.checkElapsed());
    assert.equal(values.get(puzzle.openingCallKey),String(i+1));
  }
  clearProgress(storage);
  assert.equal(open().intro.phase,'tutorial');
});

test('old positive call counts skip the guide and invalid records start clean',()=>{
  for(const raw of ['1','2','3','','-1','NaN','1.5']){
    let saved=raw;
    const storage={getItem:()=>saved,setItem:(_key:string,v:string)=>{saved=v}};
    const valid=['1','2','3'].includes(raw);
    assert.equal(returningPlayer(storage),valid);
    assert.equal(saved,valid?raw:'0');
  }
});

test('the guide shows one action with the author’s words, without step counters or manuscript markers',()=>{
  const h=harness();
  for(const [guide,hint,line,description=''] of [
    ['','run computer','run computer','你终于来到这个熟悉的房间，和往常一样坐下，在面前出现了一台电脑'],
    ['环顾四周','ls','ls','在这台电脑上，你打开了这款...游戏？'],
    ['去别处看看','cd fileroom','cd fileroom'],
    ['回到桌子前吧','cd / 或者 cd ..','cd /'],
    ['关闭台灯','run light','run light'],
    ['点亮台灯','run light','run light','灯光渐渐熄灭，房间只剩下电视机微弱的光'],
    ['查看合照','cat photo1.png','cat photo1.png'],
    ['放回合照','quit','quit','和最爱之人的合影']
  ]){
    h.intro.handle('wrong command');
    const frame=h.frames.at(-1)!;
    assert.equal(frame.guide,guide);
    assert.equal(frame.hint,hint);
    assert.equal(frame.description,description);
    assert.doesNotMatch(JSON.stringify(frame),/【|】|\/\/|\d\s*\/\s*\d|progress/);
    h.intro.handle(line);
  }
  assert.equal(h.intro.phase,'returning');
  assert.deepEqual(h.selected,[1,0]);
});

test('the opening description stays above the command on first display and retry',()=>{
  const h=harness();
  const first=h.frames[0];
  assert.equal(first.description,'你终于来到这个熟悉的房间，和往常一样坐下，在面前出现了一台电脑');
  assert.ok(!first.guide);
  assert.equal(first.hint,'run computer');
  h.intro.handle('ls');
  assert.equal(h.frames.at(-1)?.description,first.description);
  h.intro.handle('run computer');
  const next=h.frames.at(-1)!;
  assert.equal(next.description,'在这台电脑上，你打开了这款...游戏？');
  assert.equal(next.guide,'环顾四周');
  assert.equal(next.hint,'ls');
});

test('the three 1228 openings share an exact manuscript with the new voice subtitles',()=>{
  assert.deepEqual(puzzle.openingCalls,[script.lines.opening1.zh,script.lines.opening2.zh,script.lines.opening3.zh]);
  for(const key of Object.keys(script.lines)){
    const audio=readFileSync(new URL('../desk3d/public/audio/workshop/'+key+'.mp3',import.meta.url));
    assert.ok(audio.length>8000,key);
    assert.ok(lengths[key as keyof typeof lengths]>900,key);
  }
});

test('only answering advances 1, 2, 3, then a random take; the CRT explains ls and help only after the call',async()=>{
  let saved:string|null=null;
  const storage={getItem:()=>saved,setItem:(_key:string,v:string)=>{saved=v}};
  for(const [i,expected] of [0,1,2,2,0,1].entries()){
    const h=harness(()=>nextOpeningCall(storage,()=>[.99,.01,.5][i-3]));
    for(const step of lessons)h.intro.handle(step.command);
    h.settle();
    h.intro.handle('quit');
    assert.equal(Number(saved),Math.min(i,3));
    h.intro.handle('run phone');
    h.intro.handle('run phone');
    assert.deepEqual(h.takes,[expected]);
    assert.equal(h.frames.at(-1)?.description,'');
    h.completion.resolve();
    await h.completion.promise;
    assert.equal(h.frames.at(-1)?.description,script.intro);
  }
  assert.equal(puzzle.openingCalls.length,3);
  assert.equal(puzzle.openingAudio.length,puzzle.openingCalls.length);
});

test('practice drives the real shell and returns from the archive before reading the photo',()=>{
  const h=harness();
  for(const line of ['run phone','del all',puzzle.finalDeleteCommand+' '+puzzle.finalDeleteAddress,'cd file-cabinet','11098'])h.intro.handle(line);
  assert.ok(!h.actions.some(a=>a.kind==='delete'));
  assert.equal(h.intro.expected,'run computer');
  assert.equal(h.actions.length,0);
  assert.equal(h.timer.running,false);
  h.intro.handle('run computer.device');
  assert.equal(h.actions.at(-1)?.target,'computer');
  h.intro.handle('LS');
  assert.ok(h.bus.entries().includes('photo1.png'));
  h.intro.handle('cd fileroom/');
  assert.equal(h.bus.cwd,'Room:/fileroom');
  h.intro.handle('cd ..');
  assert.equal(h.bus.cwd,'Room:/');
  h.intro.handle('run light.device');
  h.intro.handle('  RUN  LIGHT ');
  h.intro.handle('photo1.png');
  assert.equal(h.intro.expected,'cat photo1.png');
  assert.equal(h.frames.at(-1)?.hint,'cat photo1.png');
  h.intro.handle('cat photo1.txt');
  assert.equal(h.actions.at(-1)?.target,'photo1');
  assert.equal(h.intro.expected,'quit');
  h.block(true);
  h.intro.handle('quit');
  h.intro.returned(0);
  assert.equal(h.intro.expected,'quit');
  assert.equal(h.counts().rings,0);
  h.block(false);
  h.intro.handle('quit');
  assert.equal(h.intro.phase,'returning');
  assert.equal(h.counts().lights,2);
  assert.equal(h.counts().rings,0);
  h.intro.returned(5000);
  h.intro.returned(7999);
  h.intro.handle('run phone');
  assert.ok(h.intro.locked);
  assert.equal(h.counts().rings,0);
  h.intro.returned(8000);
  h.intro.returned(8001);
  assert.equal(h.intro.phase,'ringing');
  assert.equal(h.counts().rings,1);
  assert.equal(h.intro.expected,'run phone');
});

test('only the incoming call completion starts 420 seconds, and outgoing calls are available afterwards',async()=>{
  const h=harness();
  for(const step of lessons)h.intro.handle(step.command);
  h.settle();
  h.time(800000);
  h.intro.handle('quit');
  h.intro.handle('11098');
  assert.equal(h.timer.remaining,420);
  assert.equal(h.timer.running,false);
  h.intro.handle('RUN phone.device');
  assert.equal(h.frames.at(-1)?.description,'');
  assert.equal(h.intro.locked,true);
  for(const line of ['quit','run phone','11098','del all',puzzle.finalDeleteCommand+' '+puzzle.finalDeleteAddress])assert.ok(h.intro.handle(line));
  assert.ok(!h.actions.some(a=>a.kind==='delete'));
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
  h.intro.returned(900000);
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
  let now=0;
  t.mock.method(performance,'now',()=>now);
  t.mock.timers.enable({apis:['setTimeout']});
  t.mock.getter(mix,'clockRunning',()=>true);
  t.mock.method(mix,'bed',(slot:string,name:string)=>{events.push(slot+' '+name)});
  t.mock.method(mix,'stop',(slot:string)=>{events.push('stop '+slot)});
  t.mock.method(mix,'play',(name:string)=>{
    events.push(name);
    if(name==='workshop/opening3')return {completed:true,finished:clip.promise,stop:()=>{}};
  });
  const sound=new SceneSound();
  sound.ring();
  assert.deepEqual(events,['incoming bell']);
  let ended=false;
  const answer=sound.answer(2).then(()=>{ended=true});
  now=750;t.mock.timers.tick(now);
  await Promise.resolve();
  assert.deepEqual(events,['incoming bell','stop incoming','lift','workshop/opening3']);
  assert.equal(ended,false);
  clip.resolve();
  await answer;
  assert.ok(ended);
});

test('interrupting a free-form replay clears only its own static, exactly once',async t=>{
  const events:string[]=[];
  t.mock.method(mix,'bed',(slot:string)=>{events.push(slot)});
  t.mock.method(mix,'stop',(slot:string)=>{events.push('stop '+slot)});
  t.mock.timers.enable({apis:['setTimeout']});
  const sound=new SceneSound();
  const replay=sound.receive({text:'test',matched:false});
  await Promise.resolve();
  assert.equal(sound.subtitle,'test');
  sound.stopVoice();
  sound.stopVoice();
  assert.equal(sound.subtitle,'');
  t.mock.timers.tick(puzzle.broadcastMs);
  await replay;
  assert.deepEqual(events,['relay','stop relay']);
});

for(const [index,id] of (['opening1','opening2','opening3'] as const).entries())test('no-audio fallback matches '+id,async t=>{
  let now=0;
  t.mock.method(performance,'now',()=>now);
  t.mock.timers.enable({apis:['setTimeout']});
  const sound=new SceneSound();
  let ready=false;
  const answer=sound.answer(index).then(()=>{ready=true});
  now=750;t.mock.timers.tick(750);await Promise.resolve();
  assert.ok(sound.subtitle);
  now+=lengths[id]-1;t.mock.timers.tick(lengths[id]-1);await Promise.resolve();
  assert.equal(ready,false);
  now++;t.mock.timers.tick(1);await answer;
  assert.equal(ready,true);
  assert.equal(sound.subtitle,'');
});
