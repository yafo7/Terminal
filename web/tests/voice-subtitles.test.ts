import {test} from 'node:test';
import assert from 'node:assert/strict';
import script from '../desk3d/workshop-script.json' with {type:'json'};
import lengths from '../desk3d/workshop-tracks.json' with {type:'json'};
import {SceneSound,dialogueSubtitle} from '../desk3d/scene-sound.ts';
import {HeardLines} from '../desk3d/workshop.ts';
import {mix} from '../desk3d/sound-mix.ts';
import {PUZZLE_CONFIG as puzzle} from '../desk3d/puzzleConfig.ts';
import {silentDuration,subtitleAt,type SpokenTrack} from '../desk3d/voice-subtitles.ts';
import cues from '../desk3d/voice-subtitles.json' with {type:'json'};

function completion(){
  let resolve!:()=>void;
  const promise=new Promise<void>(done=>{resolve=done});
  return {promise,resolve};
}

test('all phone and radio takes have timed Chinese subtitles, with identical words on each end',()=>{
  const tracks=[...puzzle.openingAudio.map(t=>t.file),...Object.keys(puzzle.phoneLineMs),...Object.keys(puzzle.painterLineMs),'send','receive'];
  assert.deepEqual(Object.keys(cues).sort(),tracks.sort());
  for(const track of Object.keys(cues) as SpokenTrack[]){
    assert.equal(subtitleAt(track,-1),'');
    assert.equal(cues[track][0].ms,0);
    let previous='';
    for(const {ms,text} of cues[track]){
      assert.equal(subtitleAt(track,ms-1),previous);
      assert.equal(subtitleAt(track,ms),text);
      assert.match(text,/\p{Script=Han}/u);
      assert.ok(ms<silentDuration(track));
      previous=text;
    }
  }
  assert.deepEqual(cues.send,cues.receive);
  assert.ok(!Object.hasOwn(cues,'researcher-received'));
  assert.deepEqual(cues['painter-echo'],cues.receive);
  assert.notDeepEqual(cues['painter-echo'],cues['painter-puzzled']);
});

test('subtitle clock waits for decoding and pickup, follows the actual source and clears on end',async t=>{
  const sound=new SceneSound();
  let now=10,startedAt:number|undefined;
  const finish=completion();
  t.mock.getter(mix,'now',()=>now);
  t.mock.getter(mix,'clockRunning',()=>true);
  t.mock.method(mix,'play',(clip:string)=>clip==='workshop/opening1'?{
    get startedAt(){return startedAt},completed:true,finished:finish.promise
  }:undefined);
  const call=sound.dialogue(['opening1']);
  now+=3;
  assert.equal(sound.subtitle,'');
  startedAt=now+.85;
  assert.equal(sound.subtitle,'');
  now=startedAt;
  const first=sound.subtitle;
  assert.equal(first,dialogueSubtitle('opening1',0));
  now+=8;
  assert.equal(first+sound.subtitle,script.lines.opening1.zh);
  finish.resolve();
  await call;
  assert.equal(sound.subtitle,'');
});

test('an old onended event cannot clear a replacement, and a round reset cancels speech',async t=>{
  const sound=new SceneSound();
  const old=completion(),next=completion();
  t.mock.getter(mix,'clockRunning',()=>true);
  t.mock.method(mix,'play',(part:string)=>({
    startedAt:0,completed:true,stop(){},finished:(part==='investigator'?old:next).promise
  }));
  const first=sound.phoneLine('investigator');
  assert.equal(sound.subtitle,cues.investigator[0].text);
  const second=sound.phoneLine('researcher');
  old.resolve();
  await first;
  assert.equal(sound.subtitle,cues.researcher[0].text);
  sound.resetFiles();
  assert.equal(sound.subtitle,'');
  next.resolve();
  await second;
  assert.equal(sound.subtitle,'');
});

test('an unavailable recording still gets the timed translation with no overlap',async t=>{
  let now=0;
  t.mock.method(performance,'now',()=>now);
  t.mock.timers.enable({apis:['setTimeout']});
  const sound=new SceneSound();
  const done=sound.answer(1);
  assert.equal(sound.subtitle,'');
  now=750;t.mock.timers.tick(now);await Promise.resolve();
  assert.equal(sound.subtitle,script.lines.opening2.zh);
  now+=lengths.opening2;t.mock.timers.tick(lengths.opening2);
  await done;
  assert.equal(sound.subtitle,'');
});

test('the scripted mic take still has Chinese subtitles on an untuned channel with muted audio',async t=>{
  const finish=completion();
  t.mock.getter(mix,'silent',()=>true);
  t.mock.getter(mix,'clockRunning',()=>true);
  t.mock.method(mix,'play',(clip:string)=>clip==='send'?{
    startedAt:0,completed:true,finished:finish.promise
  }:undefined);
  const sound=new SceneSound();
  const spoken=sound.action({kind:'mic',scene:'Lab',cwd:'Lab:/',args:['rejected'],target:puzzle.targetMicPhrase});
  assert.equal(sound.subtitle,cues.send[0].text);
  finish.resolve();
  await spoken;
  assert.equal(sound.subtitle,'');
});

test('only a fully played line is saved if expiry interrupts the next sentence',async t=>{
  const first=completion(),second=completion();
  let saved:string|null=null,now=0;
  const storage={getItem:()=>saved,setItem:(_:string,text:string)=>{saved=text}};
  const sound=new SceneSound(new HeardLines(storage));
  t.mock.method(performance,'now',()=>now);
  t.mock.timers.enable({apis:['setTimeout']});
  t.mock.getter(mix,'clockRunning',()=>true);
  t.mock.method(mix,'play',(clip:string)=>({
    startedAt:0,completed:true,stop(){},finished:clip==='workshop/foundCard'?first.promise:second.promise
  }));
  const playback=sound.dialogue(['foundCard','takeCard']);
  assert.equal(saved,null);
  first.resolve();
  await Promise.resolve();
  assert.equal(saved,'["foundCard"]');
  now+=115;t.mock.timers.tick(115);
  await Promise.resolve();
  assert.equal(sound.subtitle,script.lines.takeCard.zh);
  sound.resetFiles();
  second.resolve();
  await playback;
  assert.deepEqual(new HeardLines(storage).remaining(['foundCard','takeCard']),['takeCard']);
});

test('fallback captions count only at the end of their full display interval',async t=>{
  const sound=new SceneSound();
  let now=0;
  t.mock.method(performance,'now',()=>now);
  t.mock.timers.enable({apis:['setTimeout']});
  const first=sound.dialogue(['drawer']);
  now+=lengths.drawer-1;t.mock.timers.tick(lengths.drawer-1);
  assert.deepEqual(sound.heard.remaining(['drawer']),['drawer']);
  sound.stopVoice();
  now++;t.mock.timers.tick(1);
  await first;
  assert.deepEqual(sound.heard.remaining(['drawer']),['drawer']);
  const retry=sound.dialogue(['drawer']);
  now+=lengths.drawer;t.mock.timers.tick(lengths.drawer);
  await retry;
  assert.deepEqual(sound.heard.remaining(['drawer']),[]);
});

test('Studio preserves the transmission, uses a short familiar reply and speaks a new response for the other input',async t=>{
  const sound=new SceneSound();
  const heard:string[]=[];
  let now=0,prompts=0;
  t.mock.method(performance,'now',()=>now);
  t.mock.timers.enable({apis:['setTimeout']});
  t.mock.getter(mix,'clockRunning',()=>true);
  t.mock.method(mix,'play',(name:string)=>{
    heard.push(name);
    return {startedAt:0,completed:true,stop(){},finished:Promise.resolve()};
  });
  sound.heard.complete('echo');
  sound.heard.complete('dream');
  await sound.receive({text:puzzle.targetMicPhrase,matched:true},()=>{prompts++});
  assert.deepEqual(heard.filter(id=>id!=='tune'),['receive','painter-echo']);
  assert.equal(prompts,1);
  heard.length=0;
  // No system voice in this test. Let the fallback relay finish normally.
  t.mock.getter(mix,'silent',()=>true);
  const other=sound.receive({text:'test',matched:false},()=>{prompts++});
  await Promise.resolve();
  now+=puzzle.broadcastMs;t.mock.timers.tick(puzzle.broadcastMs);
  await other;
  now+=140;t.mock.timers.tick(140);
  await Promise.resolve();
  assert.deepEqual(heard.filter(id=>id.startsWith('workshop/')),['workshop/puzzled']);
  assert.equal(prompts,2);
});
