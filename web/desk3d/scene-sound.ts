import { mix } from './sound-mix.ts';
import { book, clockBeep, drawer, effect, floating, paint, record, swap, tray } from './prop-sound.ts';
import type { Cue } from './sound-cues.ts';
import type { SceneAction } from './scene-command-bus.ts';
import { setNumber } from './shots.ts';
import { LOCK_MS, TUNE_RATE } from './radio-tuning.ts';

export function soundView(id:number) {
  const set=setNumber(id);
  if(set===1||set===12)return {score:'room',air:'flat',music:set===12 ? .26 : .39,space:set===12 ? .21 : .31} as const;
  if(set===16||set===11)return {score:'studio',air:'rain',music:.28,space:.38} as const;
  if(set===8||set===2)return {score:'room',air:'hum',music:.23,space:.27} as const;
  return {score:'lab',air:'hum',music:set===15 ? .22 : .31,space:set===14 ? .36 : set===15 ? .18 : .29} as const;
}

/** Derive each audible edge from remaining time. No piled-up ticks after a slow frame. */
export function clockCue(previous:number,current:number,running:boolean){
  if(previous===current||previous<0||current>previous)return;
  if(current===0)return 'long';
  if(current<=120&&running)return 'tick';
}

export class SceneSound {
  private id=-1;
  get viewId(){return this.id}
  private lastHalf=-1;
  private station=false;
  private tuning=false;
  private sweep?:ReturnType<typeof effect>;
  private pickup:ReturnType<typeof effect>[]=[];
  private recordOn=false;
  private external=false;
  private reading?:Cue;
  private speech?:ReturnType<typeof mix.play>;
  private revision=0;
  private ended=false;

  enter(id:number){
    if(this.ended)return;
    const before=this.id;
    this.id=id;
    if(!mix.active)return;
    const view=soundView(id);
    const changed=before!==-1&&before!==id;
    if(changed){
      this.reading=undefined;
      this.stopVoice();
      if(![13,14,15].includes(setNumber(id))||![13,14,15].includes(setNumber(before))){
        this.offRadio();
        mix.stop('dvd');
        mix.stop('disc');
        mix.stop('motor');
        this.recordOn=false;
      }
      effect('air',.057,id>before ? .29 : -.29,0,.86);
    }
    mix.bed('score',view.score,view.music,'music',1.45);
    mix.bed('space',view.air,view.space,'space',1.05,view.air==='rain'?-.19:0);
    if(setNumber(id)===1)void mix.prepare('call');
    if([13,14,15].includes(setNumber(id)))void mix.prepare('send','receive','station');
    if(setNumber(id)===14)void mix.prepare('record');
    if(setNumber(id)===16)mix.bed('curtain','cloth',.036,'space',1,-.35);
    else mix.stop('curtain',.55);

    this.duck();
  }

  unlock(){
    if(!mix.active&&mix.start()&&this.id>=0)this.enter(this.id);
  }
  clock(half:number,running:boolean){
    if(!mix.active||this.ended||document.hidden)return;
    const cue=clockCue(this.lastHalf,half,running);
    this.lastHalf=half;
    if(cue)effect(cue,this.speech ? .09 : cue==='tick' ? .135 : .24,-.12);
  }
  private duck(){
    const media=this.station||this.recordOn||this.external;
    mix.duckMusic(this.speech ? .13 : media ? .055 : this.reading ? .63 : 1,!!this.speech);
    const audible=!this.tuning&&!this.external;
    if(this.recordOn){
      const level=setNumber(this.id)===14 ? .59 : .22;
      mix.bed('disc','record',audible ? level*(this.speech ? .09 : 1) : 0,'effects',.32,.24);
    }
    if(this.station)mix.bed('station','station',this.speech ? .06 : .62,'effects',.21);
  }
  stopVoice(){
    this.revision++;
    for(const sound of this.pickup)sound?.stop(.035);
    this.pickup=[];
    this.speech?.stop(.07);
    this.speech=undefined;
    this.duck();
  }
  private say(part:'call'|'send'|'receive',delay=0){
    this.stopVoice();
    const voice=this.speech=mix.play(part,{bus:'speech',level:.94,delay,pan:part==='receive' ? .28 : part==='call'?-.09:0});
    this.duck();
    if(voice)void voice.finished.then(()=>{
      if(this.speech===voice){this.speech=undefined;this.duck()}
    });
    return voice?.finished;
  }
  ring(){
    this.stopVoice();
    mix.bed('incoming','bell',.21,'effects',.012,.34)?.pitch(.9);
  }
  async answer(){
    // The settings audition cannot acknowledge this call. The first ring is
    // already playing, so only the pickup and the spoken take belong here.
    mix.stop('incoming',.035);
    effect('lift',.33,.24);
    const done=this.say('call',.85);
    const take=this.speech;
    if(done)await done;
    // The transcript stays on the CRT for the same duration when Web Audio or
    // the file is unavailable. A normal or muted take uses the actual onended.
    if(!take?.completed)await new Promise<void>(resolve=>setTimeout(resolve,850+10860));
  }
  call(){
    if(this.ended)return;
    const done=this.say('call',1.08);
    this.pickup=[effect('bell',.19,.32,0,.9),effect('lift',.3,.21,.62)];
    return done;
  }
  async previewBroadcast(){
    if(this.ended||!mix.start())return;
    this.stopVoice();
    const before=this.revision;
    await mix.prepare('send','receive');
    if(before!==this.revision)return;
    effect('switch',.15,-.2);
    const done=this.say('send',.12);
    const revision=this.revision;
    await done;
    if(revision===this.revision)return this.receive();
  }
  /** Wait only once the next GLB is ready, so decoding never splits the spoken word. */
  async send(){
    if(!mix.active||!mix.levels.speech||document.hidden)return;
    effect('switch',.15,-.2);
    const done=this.say('send',.12);
    await Promise.race([done,new Promise(resolve=>window.setTimeout(resolve,1300))]);
  }
  receive(){
    effect('tune',.09,.34,0,1.45);
    return this.say('receive',.018);
  }
  private offRadio(){
    this.sweep?.stop(.035);
    this.sweep=undefined;
    this.station=this.tuning=false;
    mix.stop('radio');mix.stop('station');
    this.duck();
  }
  externalMedia(playing:boolean){
    if(this.ended)return;
    this.external=playing;
    if(playing)this.offRadio();
    this.duck();
  }
  motor(on:boolean,offset=0){
    if(on)this.offRadio();
    this.recordOn=on;
    record(on,offset);
    this.duck();
  }
  end(){
    this.ended=true;
    this.recordOn=this.tuning=this.station=false;
    this.stopVoice();
    mix.clear(.085);
    effect('switch',.31,0,0,.61);
  }
  action({kind,target='',args=[],scene,cwd}:SceneAction){
    if(this.ended)return;
    const key=target.toLowerCase().replace(/\.(txt|device|obj)$/,'');
    const arg=args[0];
    if(kind==='phone'){
      if(key==='phone'){
        effect('lift',.33,.25);
      }else{
        this.stopVoice();
        const digits=target.slice(0,12);
        for(let i=0;i<digits.length;i++)effect(('digit'+digits[i]) as Cue,.2,.16,i*.108);
        const delay=digits.length*.108;
        if(arg==='connected')effect('hang',.24,.21,delay+.06);
        else for(let i=0;i<3;i++)effect('busy',.21,.1,delay+i*.38);
      }
      return;
    }
    if(kind==='radio'){
      this.offRadio();
      this.tuning=true;
      const pan=scene==='Studio' ? .28 : .39;
      const moving=scene==='Lab'&&(arg==='noise'||arg==='tuned');
      this.sweep=effect('tune',.16,pan,0,moving?TUNE_RATE:1);
      if(arg==='tuned'){
        this.station=true;
        // Schedule on the audio clock. Quitting or retuning cancels the bed
        // even if the station hasn't started playing yet.
        mix.bed('station','station',.62,'effects',moving?.16:.38,pan,0,moving?LOCK_MS/1000:0);
        mix.bed('radio','static',.018,'effects',.3,pan);
      }else mix.bed('radio','static',arg==='noise' ? .055 : .14,'effects',.23,pan);
      this.duck();
      return;
    }
    if(kind==='mic'){
      this.offRadio();
      this.tuning=key==='mic'||arg==='broadcast';
      this.duck();
      if(arg!=='broadcast')effect('switch',.23,-.38,0,arg==='rejected' ? .7 : 1.12);
      return;
    }
    if(kind==='quit'||(kind==='read'&&key==='easel'&&arg)){
      if(key==='phone'){this.stopVoice();effect('hang',.32,.22,.44);return}
      if(key==='radio'||key==='mic'||(!this.reading&&this.tuning)){
        this.offRadio();effect('switch',.22,-.2);return;
      }
      if(this.reading)floating(this.reading,true);
      this.reading=undefined;
      this.duck();
      return;
    }
    if(kind==='read'){
      if(/^world:/i.test(cwd))return;
      if(key==='photo3'||key==='photo4'){effect('card',.11);return}
      const cue:Cue=key==='key'?'brass':key.startsWith('photo')||key==='card'?'card':
        key==='easel'||/sketchbook/i.test(cwd)?'folio':key==='diary'||/diary/i.test(cwd)?'turn':
        key==='box'?'case':key.startsWith('x07-y03')?'leather':'leaf';
      this.reading=cue;
      floating(cue,false,key==='photo1' ? .26 : key==='photo2' ? .38 : 0);
      this.duck();
      return;
    }
    if(kind==='change-directory'){
      if(key==='diary'||key==='sketchbook')book(true);
      if(/^cb\d-\d$/.test(key)||key==='x02-y02')drawer(true,key.startsWith('cb')?(Number(key[2])-2.5)*.28:-.31,key==='x02-y02');
      if(key==='cd-rack')effect('sleeve',.23,.28);
      if(key==='drafting-board')effect('card',.14,-.3);
      if(key==='easel')effect('folio',.17,-.32);
      if(key.startsWith('x')&&key!=='x02-y02')effect('leather',.12);
      return;
    }
    if(kind==='move'){
      const dest=arg?.toLowerCase().split(/[\\/]/).pop();
      if(dest==='player')swap(.98);
      else if(dest==='dvd'){tray(true);mix.bed('dvd','motor',.054,'effects',.86,.28)?.pitch(1.3)}
      else if(key==='key')effect('brass',.35);
      else if(dest==='board'||dest==='easel')effect('folio',.28,-.33);
      else effect('leaf',.25);
      return;
    }
    if(kind!=='run')return;
    switch(key){
      case 'clock':clockBeep();break;
      case 'computer':effect('scan',.18,scene==='Studio' ? .33 : -.15);break;
      case 'cup':floating('ceramic');break;
      case 'light':effect('switch',.27,.24);break;
      case 'key':effect('brass',.32);effect('lock',.25,.17,.59);break;
      case 'board':effect('switch',.25,-.31);effect(arg?'card':'scan',.14,-.3,.09,1.35);break;
      case 'dvd':effect('switch',.19,.25);mix.bed('dvd','motor',.074,'effects',.38,.28)?.pitch(1.83);break;
      case 'easel':if(arg)paint();else effect('leather',.13,-.3);break;
      case 'sketchbook':case 'diary':book(true);break;
    }
  }
}
