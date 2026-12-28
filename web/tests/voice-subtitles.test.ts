import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SceneSound} from '../desk3d/scene-sound.ts';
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
  t.mock.method(mix,'play',(clip:string)=>clip==='call'?{
    get startedAt(){return startedAt},completed:true,finished:finish.promise
  }:undefined);
  const call=sound.answer();
  now+=3;
  assert.equal(sound.subtitle,'');
  startedAt=now+.85;
  assert.equal(sound.subtitle,'');
  now=startedAt;
  assert.equal(sound.subtitle,cues.call[0].text);
  now+=2.25;
  assert.equal(sound.subtitle,cues.call[1].text);
  now+=4;
  assert.equal(sound.subtitle,cues.call[2].text);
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
  now=850;
  assert.equal(sound.subtitle,cues.call2[0].text);
  now+=2640;
  assert.equal(sound.subtitle,cues.call2[1].text);
  t.mock.timers.tick(850+puzzle.openingAudio[1].ms);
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
