import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Countdown } from '../desk3d/countdown.ts';
import { cues } from '../desk3d/sound-cues.ts';
import { mix, SoundMix } from '../desk3d/sound-mix.ts';
import { SceneSound, soundView, clockCue } from '../desk3d/scene-sound.ts';
import { shots } from '../desk3d/shots.ts';
import { previewSound, tunePreview } from '../desk3d/prop-sound.ts';
import { LOCK_MS, TURN_MS } from '../desk3d/radio-tuning.ts';

const asset=(name:string)=>readFileSync(new URL('../desk3d/public/audio/'+name,import.meta.url));
function mono(name:string){
  const data=asset(name+'.wav');
  assert.equal(data.toString('ascii',8,12),'WAVE');
  assert.equal(data.readUInt16LE(22),1);
  assert.equal(data.readUInt32LE(24),48000);
  assert.equal(data.readUInt16LE(34),16);
  assert.equal(data.readUInt32LE(40),data.length-44);
  return new Int16Array(data.buffer,data.byteOffset+44,(data.length-44)/2);
}

test('every cut in the mechanical atlas is audible and has a silent guard interval',()=>{
  const atlas=mono('foley');
  let end=0;
  for(const [name,[at,length]] of Object.entries(cues)){
    const start=Math.round(at*48000);
    assert.ok(start>=end,name);
    assert.ok(atlas.subarray(end,start).every(v=>v===0),name);
    end=start+Math.round(length*48000);
    assert.ok(end<=atlas.length,name);
    assert.ok(atlas.subarray(start,end).some(v=>Math.abs(v)>800),name);
  }
  for(let i=0;i<=9;i++)assert.ok('digit'+i in cues);
});

test('spoken phrases have headroom and no silent replacement takes',()=>{
  for(const [name,lo,hi] of [['call',10,12],['send',.55,.77],['receive',.65,.9]] as const){
    const samples=mono(name);
    assert.ok(samples.length/48000>lo&&samples.length/48000<hi);
    const peak=samples.reduce((p,x)=>Math.max(p,Math.abs(x)),0);
    assert.ok(peak>5000&&peak<31500);
    assert.ok(Math.abs(samples[0])<10&&Math.abs(samples.at(-1)!)<10);
  }
});

test('all shots have packaged beds and camera changes retain the same score',()=>{
  const views=shots.map((_,id)=>soundView(id));
  assert.deepEqual(views.slice(0,6).map(v=>v.score),['room','room','lab','lab','lab','studio']);
  assert.deepEqual(views.slice(0,6).map(v=>v.air),['flat','flat','hum','hum','hum','rain']);
  assert.ok(views[4].space<views[3].space);
  const files=new Set(['station','record',...views.flatMap(v=>[v.score,v.air])]);
  for(const name of files)assert.ok(asset(name+'.mp3').length>350000,name);
});

test('last minute gives two ticks a second, one long tone, no catch-up bursts',()=>{
  let now=0;
  const timer=new Countdown(61,()=>now);
  timer.start();
  let prior=-1;
  const events=[];
  for(;now<=62000;now+=25){
    const value=timer.halfSeconds;
    const hit=clockCue(prior,value,timer.running);
    if(hit)events.push(hit);
    prior=value;
  }
  assert.equal(events.length,121);
  assert.ok(events.slice(0,-1).every(e=>e==='tick'));
  assert.equal(events.at(-1),'long');
  assert.equal(clockCue(120,112,true),'tick');
  assert.equal(clockCue(114,114,true),undefined);
  assert.equal(clockCue(87,86,false),undefined);
  assert.equal(clockCue(85,840,true),undefined);
  assert.equal(clockCue(-1,0,false),undefined);
});

test('scene and standalone models use the same paper, switch and transport sounds',t=>{
  const heard:string[]=[];
  t.mock.method(mix,'play',(name:string)=>{heard.push(name)});
  const scene=new SceneSound();
  const check=(code:number,target:string,kind:'run'|'read'|'change-directory')=>{
    heard.length=0;
    previewSound(code,true);
    const isolated=heard.splice(0);
    scene.action({kind,target,cwd:'Room:/',scene:'Room'});
    assert.ok(isolated.length>0);
    assert.deepEqual(heard,isolated);
  };
  check(49,'photo1.txt','read');
  check(71,'card','read');
  check(9,'clock','run');
  check(1,'computer','run');
  check(72,'cb2-2','change-directory');
  check(83,'x02-y02','change-directory');
  heard.length=0;
  tunePreview(.72);
  assert.deepEqual(heard,['static','station']);
});

test('outgoing Room calls only lift and dial, never trigger the opening guide',t=>{
  const heard:string[]=[];
  t.mock.method(mix,'play',(name:string)=>{heard.push(name)});
  const scene=new SceneSound();
  const phone={scene:'Room',kind:'phone',cwd:'Room:/',target:'phone'} as const;
  scene.action(phone);
  assert.deepEqual(heard.splice(0),['lift']);
  scene.action({...phone,target:'11098',args:['connected']});
  assert.deepEqual(heard.splice(0),['digit1','digit1','digit0','digit9','digit8','hang']);
  scene.action(phone);
  assert.deepEqual(heard.splice(0),['lift']);
  scene.action({...phone,target:'9',args:['busy']});
  assert.deepEqual(heard,['digit9','busy','busy','busy']);
});

test('a Lab sweep spans the turn and a new search cancels the scheduled station',t=>{
  const sounds:{clip:string;delay:number;pitch:number;stopped:boolean}[]=[];
  t.mock.method(mix,'play',(clip:string,options:{delay?:number;pitch?:number})=>{
    const item={clip,delay:options.delay??0,pitch:options.pitch??1,stopped:false};
    sounds.push(item);
    return {clip,level:()=>{},stop:()=>{item.stopped=true}};
  });
  const scene=new SceneSound();
  const radio={kind:'radio',target:'radio',scene:'Lab',cwd:'Lab:/'} as const;
  scene.action({...radio,target:'xxx,yyy',args:['tuned']});
  const sweep=sounds.find(s=>s.clip==='tune')!;
  const station=sounds.find(s=>s.clip==='station')!;
  assert.equal(cues.tune[1]*1000/sweep.pitch,TURN_MS);
  assert.equal(station.delay*1000,LOCK_MS);
  assert.ok(LOCK_MS<TURN_MS);
  scene.action(radio);
  assert.equal(sweep.stopped,true);
  assert.equal(station.stopped,true);
  scene.action({...radio,target:'0720,98.5',args:['noise']});
  assert.equal(sounds.filter(s=>s.clip==='station').length,1);
  scene.action({...radio,kind:'quit'});
});

test('changing cameras never duplicates a bed and changing rooms stops the old one',t=>{
  const output=new SoundMix();
  const played:string[]=[];
  t.mock.method(output,'play',(name:string)=>{
    played.push(name);
    return {clip:name,level:()=>played.push('fade'),stop:()=>played.push('stop')};
  });
  const first=output.bed('score','room',.39,'music');
  assert.equal(output.bed('score','room',.26,'music'),first);
  output.bed('score','lab',.31,'music');
  output.stop('score');
  assert.deepEqual(played,['room','fade','stop','lab','stop']);
});

