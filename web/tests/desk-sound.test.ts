import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Countdown } from '../desk3d/countdown.ts';
import { cues } from '../desk3d/sound-cues.ts';
import { introTiming } from '../desk3d/title/intro.ts';
import { loopOffset, mix, reverseRecord, SoundMix } from '../desk3d/sound-mix.ts';
import { SceneSound, soundView, clockCue } from '../desk3d/scene-sound.ts';
import { shots } from '../desk3d/shots.ts';
import { caseSound, driveSound, previewSound, tunePreview } from '../desk3d/prop-sound.ts';
import { BUTTON_MS, CONTACT, RELEASE } from '../desk3d/motor-controller.ts';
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
  for(const [name,lo,hi] of [['call',7,8],['call2',6,7],['call3',5,6],['investigator',2.58,2.60],
    ['researcher',1.61,1.62],['researcher-return',1.38,1.40],['painter-echo',1.53,1.55],
    ['painter-puzzled',1.62,1.64],['investigator-return',1.52,1.54],['send',1.5,1.51],['receive',1.5,1.51]] as const){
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
  assert.ok(views.slice(2,5).every(v=>v.music>=.4));
  const files=new Set(['title','station','record',...views.flatMap(v=>[v.score,v.air])]);
  for(const name of files)assert.ok(asset(name+'.mp3').length>350000,name);
});

test('the approach stays below clipping and the clock stops before the credit',()=>{
  const wav=asset('approach.wav');
  assert.equal(wav.readUInt32LE(24),48000);
  assert.equal(wav.readUInt16LE(22),2);
  const pcm=new Int16Array(wav.buffer,wav.byteOffset+44,(wav.length-44)/2);
  const peak=pcm.reduce((n,x)=>Math.max(n,Math.abs(x)),0);
  assert.ok(peak>4000&&peak<28000);
  assert.ok(pcm.slice(0,2).every(v=>!v)&&pcm.slice(-2).every(v=>!v));
  const full=introTiming(false),still=introTiming(true);
  assert.ok(full.dark+full.credit>pcm.length/96);
  assert.ok(still.dark<full.dark&&still.light<full.light);
  for(const {beeps,dark,credit} of [full,still]){
    assert.ok(beeps.length>=2&&credit>1000);
    assert.ok(beeps.every((t,i)=>t>(beeps[i-1]??-.25)+cues.beep[1]&&t+cues.beep[1]<dark/1000));
  }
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

test('the timeout takes over the mix once with the clock and static, independently of the 404 switch',t=>{
  const heard:string[]=[];
  t.mock.method(mix,'clear',()=>heard.push('clear'));
  t.mock.method(mix,'play',(name:string)=>{heard.push(name)});
  for(const expired of [true,false]){
    heard.length=0;
    const sound=new SceneSound();
    sound.end(expired);
    sound.enter(2);
    sound.clock(0,false);
    sound.phoneLine('researcher');
    sound.motor(true);
    assert.equal(sound.subtitle,'');
    assert.deepEqual(heard,expired?['clear','long','static']:['clear','switch']);
  }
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
  for(const open of [true,false]){
    heard.length=0;
    previewSound(83,open);
    const isolated=heard.splice(0);
    for(const target of ['x02-y02','cb2-2','box','folder1']){
      scene.action({kind:'change-directory',target,scene:'Lab',cwd:'Lab:/bookshelf/x02-y02'});
    }
    assert.deepEqual(heard,[]);
    scene.shelfDrawer(open);
    assert.deepEqual(heard,isolated);
  }
  heard.length=0;
  tunePreview(.72);
  assert.deepEqual(heard,['static','station']);
});

test('only confirmed motor presses sound the switch and a softer spring return',t=>{
  const clicks:{level:number,delay:number,pitch:number}[]=[];
  const [offset,duration]=cues.switch;
  const wave=mono('foley').subarray(Math.round(offset*48000),Math.round((offset+duration)*48000));
  const peak=wave.reduce((i,v,j)=>Math.abs(v)>Math.abs(wave[i])?j:i,0)/48;
  const impact=(click:typeof clicks[number])=>click.delay*1000+peak/click.pitch;
  t.mock.method(mix,'play',(name:string,options:typeof clicks[number])=>{
    if(name==='switch')clicks.push(options);
  });
  const scene=new SceneSound();
  const action={kind:'run',scene:'Lab',cwd:'Lab:/Workbench',target:'controller'} as const;
  scene.action(action);
  scene.action({...action,args:['yes']});
  scene.action({...action,target:'player'});
  assert.equal(clicks.length,0);
  for(const mode of ['play','stop','reverse']){
    scene.action({...action,args:[mode]});
    const pair=clicks.splice(0);
    assert.equal(pair.length,2);
    assert.ok(Math.abs(impact(pair[0])-BUTTON_MS*CONTACT)<2);
    assert.ok(Math.abs(impact(pair[1])-BUTTON_MS*RELEASE)<2);
    assert.ok(pair[0].level>pair[1].level);
    previewSound(90,mode!=='stop');
    assert.deepEqual(clicks.splice(0),pair);
  }
});

test('reversing the record mirrors every channel independently and preserves the original samples',()=>{
  const buffer=(numberOfChannels:number,length:number,sampleRate:number)=>{
    const data=Array.from({length:numberOfChannels},()=>new Float32Array(length));
    return {numberOfChannels,length,sampleRate,getChannelData:(n:number)=>data[n]} as AudioBuffer;
  };
  const master=buffer(2,5,44100);
  master.getChannelData(0).set([1,0,0,-1,.25]);
  master.getChannelData(1).set([.5,1,0,.25,-.5]);
  const original=[master.getChannelData(0).slice(),master.getChannelData(1).slice()];
  const reverse=reverseRecord({createBuffer:buffer},master);
  assert.equal(reverse.sampleRate,master.sampleRate);
  for(const i of [0,1]){
    assert.deepEqual(master.getChannelData(i),original[i]);
    assert.deepEqual(reverse.getChannelData(i),original[i].slice().reverse());
  }
  assert.equal(loopOffset(-11.25,5),3.75);
  assert.equal(loopOffset(-5,5),0);
  assert.equal(loopOffset(5.125,5),.125);
});

test('a direction change crossfades at the same groove without replaying the stylus or losing direction when ducked',t=>{
  const log:{clip:string,offset?:number,stopped:boolean}[]=[];
  t.mock.method(mix,'play',(clip:string,options:{offset?:number})=>{
    const cue={clip,offset:options.offset,stopped:false};
    log.push(cue);
    return {clip,level:()=>{},stop:()=>{cue.stopped=true}};
  });
  const scene=new SceneSound();
  scene.enter(3);
  scene.needle(true,0);
  scene.changeDirection(2.2,true);
  scene.externalMedia(true);
  scene.externalMedia(false);
  scene.changeDirection(-.1,false);
  const records=log.filter(v=>/record/i.test(v.clip));
  assert.deepEqual(records.map(v=>[v.clip,v.offset,v.stopped]),[
    ['record',0,true],['reverseRecord',-2.2,true],['record',-.1,false]
  ]);
  assert.equal(log.filter(v=>v.clip==='stylus').length,1);
  scene.needle(false,.3);
  assert.ok(records.every(v=>v.stopped));
});

test('the DVD servo, spindle lock, button and motor have separate cues',t=>{
  const heard:string[]=[];
  t.mock.method(mix,'play',(clip:string)=>{heard.push(clip)});
  t.mock.method(mix,'stop',(slot:string)=>{heard.push('stop '+slot)});
  driveSound('open');
  assert.deepEqual(heard.splice(0),['switch','tray','switch']);
  driveSound('seat');
  assert.deepEqual(heard.splice(0),['stylus','switch']);
  driveSound('lift');
  assert.deepEqual(heard.splice(0),['switch','air']);
  driveSound('close');
  assert.deepEqual(heard.splice(0),['switch','tray','switch']);
  driveSound('press');
  assert.deepEqual(heard.splice(0),['switch','switch']);
  driveSound('spin');
  assert.ok(heard.includes('motor'));
  driveSound('stop');assert.equal(heard.at(-1),'stop dvd');
});

test('rack cues distinguish a hard case from a paper sleeve and do not add a default page turn',t=>{
  const heard:string[]=[];
  t.mock.method(mix,'play',(clip:string)=>{heard.push(clip)});
  for(const cd of [true,false]){
    for(const cue of ['pull','lid','release','air','seat','shut','file'] as const)caseSound(cue,cd);
    assert.deepEqual(heard.splice(0),cd
      ?['slide','switch','case','switch','air','switch','switch','slide','switch']
      :['sleeve','sleeve','air','card','sleeve','card']);
  }
  new SceneSound().action({kind:'move',target:'film.mp4',args:['cd-rack'],scene:'Lab',
    cwd:'Lab:/Workbench',media:{device:'dvd',remove:true,index:1}});
  assert.deepEqual(heard,[]);
});

test('outgoing Room calls only lift and dial, never trigger the opening guide',t=>{
  const heard:string[]=[];
  t.mock.method(mix,'play',(name:string)=>{heard.push(name)});
  const scene=new SceneSound();
  const phone={scene:'Room',kind:'phone',cwd:'Room:/',target:'phone'} as const;
  scene.action(phone);
  assert.deepEqual(heard.splice(0),['lift']);
  scene.action({...phone,target:'11098',args:['connected']});
  assert.deepEqual(heard.splice(0),['digit1','digit1','digit0','digit9','digit8']);
  scene.action(phone);
  assert.deepEqual(heard.splice(0),['lift']);
  scene.action({...phone,target:'9',args:['busy']});
  assert.deepEqual(heard,['digit9','busy','busy','busy']);
});

test('redial cancels queued busy tones and spaces the five Room keys over two seconds',t=>{
  const heard:{name:string,delay:number,stopped:boolean}[]=[];
  t.mock.method(mix,'play',(name:string,options:{delay?:number})=>{
    const cue={name,delay:options.delay??0,stopped:false};
    heard.push(cue);
    return {stop:()=>{cue.stopped=true},finished:Promise.resolve()};
  });
  const scene=new SceneSound();
  const phone={scene:'Room',kind:'phone',cwd:'Room:/'} as const;
  scene.action({...phone,target:'999',args:['busy']});
  scene.action({...phone,target:'11098',args:['connected']});
  assert.ok(heard.slice(0,6).every(c=>c.stopped));
  assert.deepEqual(heard.slice(6).map(c=>Math.round(1000*c.delay)),[0,400,800,1200,1600]);
});

test('the handoff waits for the final dial cue only if the audio clock can advance',t=>{
  const tail=Promise.resolve();
  const scene=new SceneSound();
  const action={scene:'Lab' as const,kind:'phone' as const,cwd:'Lab:/',target:'82460',args:['connected']};
  let running=true;
  t.mock.getter(mix,'clockRunning',()=>running);
  t.mock.method(mix,'play',(name:string)=>({finished:name==='digit0'?tail:Promise.resolve()}));
  assert.equal(scene.action(action),tail);
  running=false;
  assert.equal(scene.action(action),undefined);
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
  assert.equal(station.delay*1000,TURN_MS);
  assert.equal(TURN_MS,1000);
  assert.ok(LOCK_MS<TURN_MS);
  scene.action(radio);
  assert.equal(sweep.stopped,true);
  assert.equal(station.stopped,true);
  scene.action({...radio,target:'0720,98.5',args:['noise']});
  assert.equal(sounds.filter(s=>s.clip==='station').length,1);
  scene.action({...radio,kind:'quit'});
});

test('empty channels have one continuous static bed in each room and no stale station after a rapid retune',t=>{
  const voices:{clip:string;loop:boolean;level:number;delay:number;stopped:boolean}[]=[];
  const live=()=>voices.filter(v=>v.loop&&!v.stopped);
  t.mock.method(mix,'play',(clip:string,options:{loop?:boolean;level:number;delay?:number})=>{
    const v={clip,loop:!!options.loop,level:options.level,delay:options.delay??0,stopped:false};
    voices.push(v);
    return {clip,level:()=>{},stop:()=>{v.stopped=true}};
  });
  for(const room of ['Lab','Studio'] as const){
    const sound=new SceneSound();
    const radio={kind:'radio',scene:room,cwd:room+':/',target:'radio'} as const;
    sound.action({...radio,target:'720,97.5',band:'FM',args:['tuned']});
    assert.ok(live().some(v=>v.clip==='station'));
    sound.action(radio);
    assert.deepEqual(live(),[]);
    sound.action({...radio,target:'720,97.5',band:'AM',args:['noise']});
    assert.deepEqual(live().map(v=>v.clip),['static']);
    assert.ok(live()[0].level>0);
    assert.equal(live()[0].delay*1000,TURN_MS);
    sound.action({...radio,kind:'quit'});
    assert.deepEqual(live(),[]);
    sound.action({...radio,target:'720,97.5',band:'AM',args:['noise']});
    sound.resetFiles();
    assert.deepEqual(live(),[]);
  }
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

