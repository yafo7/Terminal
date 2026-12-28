import { assetRoot } from './asset-root.ts';
import type {LineId} from './workshop.ts';
import type {PawClip} from './cat-play.ts';
import { cues, type Cue } from './sound-cues.ts';
import { PUZZLE_CONFIG as puzzle } from './puzzleConfig.ts';

export const defaults = { master: .68, music: .65, space: .75, effects: .7, speech: .95 };
export type Bus = keyof typeof defaults;
export type CallTrack = typeof puzzle.openingAudio[number]['file']|keyof typeof puzzle.phoneLineMs;
export type PainterTrack=keyof typeof puzzle.painterLineMs;
type Track = 'title'|'approach'|'room'|'lab'|'studio'|'flat'|'hum'|'rain'|'station'|'record'|'reverseRecord'|CallTrack|PainterTrack|'send'|'receive'|'cats'|PawClip|`workshop/${LineId}`;
type Clip = Track|Cue;
type Voice = {
  clip: Clip;
  stop: (fade?: number)=>void;
  level: (level:number, seconds:number)=>void;
  pitch: (value:number)=>void;
  finished: Promise<void>;
  readonly startedAt:number|undefined;
  readonly completed:boolean;
};
type Options = {
  level: number;
  bus?: Exclude<Bus,'master'>;
  pan?: number;
  delay?: number;
  pitch?: number;
  fade?: number;
  loop?: boolean;
  offset?: number;
};
const storageKey = 'terminal-ok.desk3d.audio.v1';
export const busLabels:Record<Bus,string>={master:'总音量',music:'配乐',space:'环境',effects:'音效',speech:'人声'};
function initialMute(){
  if(typeof location!=='undefined'&&new URLSearchParams(location.search).has('mute'))return true;
  try{return localStorage.getItem(storageKey+'.muted')==='true'}catch{return false}
}
function readSettings(){
  const settings = {...defaults};
  try {
    const data=JSON.parse(localStorage.getItem(storageKey)??'{}');
    for(const key of Object.keys(settings) as Bus[]){
      if(Number.isFinite(data[key]))settings[key]=Math.max(0,Math.min(1,data[key]));
    }
  } catch { /* Private browsing may disallow persistence. */ }
  return settings;
}
function ramp(param:AudioParam,target:number,duration:number,now:number){
  // Changing scenes during a fade must keep the gain already reached.
  if(param.cancelAndHoldAtTime)param.cancelAndHoldAtTime(now);
  else param.cancelScheduledValues(now);
  param.setTargetAtTime(target,now,Math.max(.003,duration/4));
}

// A negative AudioBufferSourceNode playbackRate is not portable. Copy each
// channel into an independent buffer, leaving the forward master untouched.
export function reverseRecord(ctx:Pick<BaseAudioContext,'createBuffer'>,source:AudioBuffer){
  const reversed=ctx.createBuffer(source.numberOfChannels,source.length,source.sampleRate);
  for(let channel=0;channel<source.numberOfChannels;channel++){
    const samples=reversed.getChannelData(channel);
    samples.set(source.getChannelData(channel));
    samples.reverse();
  }
  return reversed;
}

export function loopOffset(seconds:number,duration:number){
  const time=seconds%duration;
  return time<0?duration+time:time||0;
}

/** One graph per page. Fades and delayed cues run on the audio clock, independent of WebGL. */
export class SoundMix {
  readonly levels=readSettings();
  private ctx?:AudioContext;
  private channels?:Record<Bus,GainNode>;
  private buffers=new Map<string,Promise<AudioBuffer|undefined>>();
  private playing=new Set<Voice>();
  private beds=new Map<string,Voice>();
  private duck=1;
  private speaking=false;
  private muted=initialMute();
  private paused=false;
  private external?:HTMLMediaElement;

  get silent(){return this.muted||this.levels.master===0}
  get isMuted(){return this.muted}
  get active(){return !!this.ctx}
  get clockRunning(){return this.ctx?.state==='running'}
  get now(){return this.ctx?.currentTime??0}
  private syncContext(){
    const c=this.ctx;
    if(!c)return;
    this.gains();
    if(document.hidden||this.paused)void c.suspend().catch(()=>{});
    else void c.resume().catch(()=>{});
  }
  pause(on:boolean){
    this.paused=on;
    this.syncContext();
  }
  start(){
    if(typeof window==='undefined'||!window.AudioContext)return false;
    if(!this.ctx){
      try {
        const c=this.ctx=new AudioContext();
        const limiter=c.createDynamicsCompressor();
        limiter.threshold.value=-6;
        limiter.ratio.value=12;
        limiter.knee.value=5;
        limiter.attack.value=.003;
        limiter.release.value=.16;
        limiter.connect(c.destination);
        const master=c.createGain();
        master.gain.value=0;
        master.connect(limiter);
        const bus=()=>{const g=c.createGain();g.connect(master);return g};
        this.channels={master,music:bus(),space:bus(),effects:bus(),speech:bus()};
        this.gains();
        void this.load('foley');
        document.addEventListener('visibilitychange',()=>this.syncContext());
        if(this.paused||document.hidden)this.syncContext();
      } catch { this.ctx=undefined;return false }
    }
    if(this.ctx.state==='suspended'&&!document.hidden&&!this.paused)void this.ctx.resume().catch(()=>{});
    return true;
  }
  private gains(){
    if(!this.channels)return;
    const gain=this.silent||this.paused||document.hidden?0:this.levels.master;
    for(const bus of Object.keys(this.levels) as Bus[]){
      const factor=bus==='music' ? this.duck : bus==='space'&&this.speaking ? .65 : 1;
      const level=bus==='master' ? gain : this.levels[bus]*factor;
      const fade=bus==='master' ? .03 : bus==='music'&&factor===1 ? .85 : .19;
      ramp(this.channels[bus].gain,level,fade,this.now);
    }
    if(this.external)this.external.volume=gain*this.levels.effects*(this.speaking ? .1 : 1);
  }
  media(el:HTMLMediaElement){this.external=el;this.gains()}
  set(bus:Bus,value:number){
    this.levels[bus]=Math.max(0,Math.min(1,value));
    if(bus==='master')this.mute(false);
    else this.gains();
    try {localStorage.setItem(storageKey,JSON.stringify(this.levels))} catch {}
  }
  mute(on:boolean){
    this.muted=on;
    this.gains();
    try{localStorage.setItem(storageKey+'.muted',String(on))}catch{}
  }
  duckMusic(amount:number,speaking=false){this.duck=amount;this.speaking=speaking;this.gains()}
  private load(file:Track|'foley'):Promise<AudioBuffer|undefined>{
    const old=this.buffers.get(file);
    if(old)return old;
    if(file==='reverseRecord'){
      const pending=this.load('record').then(source=>{
        if(source)return reverseRecord(this.ctx!,source);
        this.buffers.delete(file);
      });
      this.buffers.set(file,pending);
      return pending;
    }
    const wav=['foley','approach','send','receive'].includes(file)||file.startsWith('cats-')||Object.hasOwn(puzzle.phoneLineMs,file)||
      Object.hasOwn(puzzle.painterLineMs,file)||puzzle.openingAudio.some(t=>t.file===file);
    const ext=wav?'wav':'mp3';
    const pending=fetch(assetRoot+'audio/'+file+'.'+ext).then(r=>{
      if(!r.ok)throw new Error(file);
      return r.arrayBuffer();
    }).then(bytes=>this.ctx!.decodeAudioData(bytes)).catch(()=>{
      console.warn('Could not decode desk audio:',file);
      this.buffers.delete(file);
      return undefined;
    });
    this.buffers.set(file,pending);
    return pending;
  }
  async prepare(...names:Track[]){if(this.ctx)await Promise.all(names.map(name=>this.load(name)))}
  // Already-playing sources own their buffers through the end of the fade.
  // Dropping the cache here avoids pinning an entire decoded title loop.
  release(...names:Track[]){for(const name of names)this.buffers.delete(name)}
  play(clip:Clip,options:Options):Voice|undefined{
    if(!this.start())return;
    const c=this.ctx!, channel=this.channels![options.bus??'effects'];
    const source=c.createBufferSource(), gain=c.createGain(), pan=c.createStereoPanner();
    const when=c.currentTime+(options.delay??0);
    pan.pan.value=options.pan??0;
    source.playbackRate.value=options.pitch??1;
    source.connect(pan).connect(gain).connect(channel);
    let finished!:()=>void;
    let startedAt:number|undefined,stopped=false,volume=options.level;
    const clean=()=>{
      source.disconnect();pan.disconnect();gain.disconnect();
      this.playing.delete(voice);
      finished();
    };
    const voice:Voice={
      clip,
      get startedAt(){return startedAt},
      get completed(){return startedAt!==undefined&&!stopped},
      finished:new Promise<void>(resolve=>{finished=resolve}),
      stop:(fade=.04)=>{
        if(stopped)return;
        stopped=true;
        if(startedAt===undefined){clean();return}
        ramp(gain.gain,0,fade,c.currentTime);
        source.stop(c.currentTime+fade+.016);
      },
      level:(value,duration)=>{
        volume=value;
        if(startedAt!==undefined&&!stopped)ramp(gain.gain,value,duration,c.currentTime);
      },
      pitch:value=>ramp(source.playbackRate,value,.08,c.currentTime)
    };
    this.playing.add(voice);
    source.onended=clean;
    const region=cues[clip as Cue];
    void this.load(region?'foley':clip as Track).then(buffer=>{
      if(stopped)return;
      if(!buffer){
        for(const [slot,current] of this.beds)if(current===voice)this.beds.delete(slot);
        clean();return;
      }
      const [offset,duration]=region??[0,buffer.duration];
      source.buffer=buffer;
      const at=Math.max(when,c.currentTime);
      gain.gain.setValueAtTime(0,at);
      gain.gain.linearRampToValueAtTime(volume,at+(options.fade??.003));
      if(options.loop){
        source.loop=true;
        source.loopStart=offset;
        source.loopEnd=offset+duration;
        source.start(at,offset+loopOffset(options.offset??0,duration));
      }else source.start(at,offset,duration);
      startedAt=at;
    });
    return voice;
  }
  /** Keep a single copy across camera changes. Cancel stale fetches before they can start. */
  bed(slot:string,clip:Clip,level:number,bus:Options['bus'],fade=.7,pan=0,offset=0,delay=0){
    const previous=this.beds.get(slot);
    if(previous?.clip===clip){previous.level(level,fade);return previous}
    this.stop(slot,fade);
    const v=this.play(clip,{level,loop:true,bus,fade,pan,offset,delay});
    if(v)this.beds.set(slot,v);
    return v;
  }
  stop(slot:string,fade=.12){
    this.beds.get(slot)?.stop(fade);
    this.beds.delete(slot);
  }
  level(slot:string,level:number,fade:number){
    this.beds.get(slot)?.level(level,fade);
  }
  clear(fade=.06){
    for(const v of this.playing)v.stop(fade);
    this.beds.clear();
    this.duckMusic(1);
  }
  effect(cue:Cue,level=.27,pan=0,delay=0,pitch=1){
    return this.play(cue,{level,pan,delay,pitch});
  }
}

export const mix=new SoundMix();
