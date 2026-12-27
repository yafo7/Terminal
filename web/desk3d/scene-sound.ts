import { mix } from './sound-mix.ts';
import { book, clockBeep, drawer, effect, floating, motorClick, recordContact, recordMotor } from './prop-sound.ts';
import type { Cue } from './sound-cues.ts';
import type { SceneAction } from './scene-command-bus.ts';
import { setNumber } from './shots.ts';
import type { ArchiveCue } from './archive-transfer.ts';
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
    if(setNumber(id)===16)void mix.prepare('station');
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
  motor(on:boolean){
    if(this.ended)return;
    if(on)this.offRadio();
    recordMotor(on);
  }
  needle(on:boolean,offset:number){
    if(this.ended)return;
    this.recordOn=on;
    recordContact(on,offset);
    this.duck();
  }
  stopRecord(){
    this.recordOn=false;
    mix.stop('motor');
    mix.stop('disc');
    this.duck();
  }
  resetFiles(){
    this.external=false;
    this.stopRecord();
    this.reading=undefined;
    this.stopVoice();
    this.offRadio();
    mix.stop('dvd');
  }
  end(timeout=false){
    this.ended=true;
    this.recordOn=this.tuning=this.station=false;
    this.stopVoice();
    mix.clear(.085);
    if(timeout)effect('long',.24,-.12);
    else effect('switch',.31,0,0,.61);
  }
  // These contacts follow the animation timeline, including a partial
  // reverse. The command only controls ambience and the reading mix.
  studioCue=(cue:ArchiveCue)=>{
    if(this.ended)return;
    switch(cue){
      case 'sourceOpen':drawer(true,.42);break;
      case 'sourceClose':drawer(false,.42);break;
      case 'extract':floating('folio',false,.46);break;
      case 'glide':effect('air',.085,-.08,0,.88);break;
      case 'linkOpen':drawer(true,-.18,true);break;
      case 'land':effect('leaf',.25,-.18,0,1.19);break;
      case 'linkClose':drawer(false,-.18,true);break;
      case 'tie':effect('peel',.15,.33,0,1.1);break;
      case 'hinge':effect('leather',.19,.28,0,1.47);break;
      case 'page':effect('turn',.19,.03,0,1.74);break;
      case 'pull':floating('folio',false,-.08);break;
      case 'lift':floating('leaf',false,.23);break;
      case 'settle':effect('card',.16,.14,0,.89);break;
      case 'cover':effect('cover',.21,.28,0,1.42);break;
      case 'brush':effect('brush',.15,-.14,0,1.92);break;
      case 'paint':effect('brush',.18,-.24,0,1.59);break;
    }
  };
  // Trigger on actual rail motion, after the shelf camera and binder settle.
  shelfDrawer=(open:boolean)=>{
    if(!this.ended)drawer(open,.26,true);
  };
  action({kind,target='',args=[],scene,cwd,media,paper,placingDrawing,bookPage}:SceneAction){
    if(this.ended)return;
    const key=target.toLowerCase().replace(/\.(txt|device|obj)$/,'');
    const arg=args[0];
    if(kind==='phone'){
      if(key==='phone'){
        effect('lift',.33,.25);
      }else{
        this.stopVoice();
        const digits=target.slice(0,12);
        let last:ReturnType<typeof effect>;
        for(let i=0;i<digits.length;i++)last=effect(('digit'+digits[i]) as Cue,.2,.16,i*.108);
        // A connected call owns the outgoing camera through the audio tail.
        // Any dialogue added to this cue can extend the same promise.
        if(arg==='connected')return mix.clockRunning?last?.finished:undefined;
        const delay=digits.length*.108;
        for(let i=0;i<3;i++)effect('busy',.21,.1,delay+i*.38);
      }
      return;
    }
    if(kind==='radio'){
      this.offRadio();
      this.tuning=true;
      const pan=scene==='Studio' ? .28 : .39;
      const moving=arg==='noise'||arg==='tuned';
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
      if(this.reading){
        if(scene==='Studio'||key==='easel'||scene==='Room'&&(this.reading==='folio'||this.reading==='turn'))effect('air',.072,.08,0,1.12);
        else floating(this.reading,true);
      }
      this.reading=undefined;
      this.duck();
      return;
    }
    if(kind==='read'){
      if(key==='photo3'||key==='photo4'){effect('card',.11);return}
      const cue:Cue=key==='key'?'brass':key.startsWith('photo')||key==='card'?'card':
        key==='easel'||/sketchbook/i.test(cwd)?'folio':key==='diary'||/diary/i.test(cwd)?'turn':
        key==='box'?'case':key.startsWith('x07-y03')?'leather':'leaf';
      this.reading=cue;
      if(scene!=='Studio'&&!(scene==='Room'&&(paper||bookPage!==undefined)))floating(cue,false,key==='photo1' ? .26 : key==='photo2' ? .38 : 0);
      this.duck();
      return;
    }
    if(kind==='change-directory'){
      if(this.reading){
        this.reading=undefined;
        this.duck();
      }
      if(scene!=='Studio'&&(key==='diary'||key==='sketchbook'))book(true);
      if(scene==='Room'&&key!==arg){
        if(arg&&/^cb\d-\d$/.test(arg))drawer(false,(Number(arg[2])-2.5)*.28);
        if(/^cb\d-\d$/.test(key))drawer(true,(Number(key[2])-2.5)*.28);
      }
      if(key==='cd-rack')effect('sleeve',.23,.28);
      if(key==='drafting-board')effect('card',.14,-.3);
      if(key==='easel')effect('folio',.17,-.32);
      if(key.startsWith('x')&&key!=='x02-y02')effect('leather',.12);
      return;
    }
    if(kind==='move'){
      if(media||paper)return;
      const dest=arg?.toLowerCase().split(/[\\/]/).filter(Boolean).pop();
      if(dest==='player')return; // Sleeve sound follows the actual disc lift.
      else if(dest==='dvd'||dest==='cd-player'||dest==='cdplayer')return; // Timed by the tray.
      else if(key==='key')effect('brass',.35);
      else if(dest==='board'||dest==='easel')effect('folio',.28,-.33);
      else effect('leaf',.25);
      return;
    }
    if(kind!=='run')return;
    switch(key){
      case 'controller':if(arg)motorClick(arg==='yes');break;
      case 'clock':clockBeep();break;
      case 'computer':effect('scan',.18,scene==='Studio' ? .33 : -.15);break;
      case 'cup':floating('ceramic');break;
      case 'light':effect('switch',.27,.24);break;
      case 'key':effect('brass',.32);effect('lock',.25,.17,.59);break;
      case 'board':
        if(placingDrawing)effect('card',.17,-.3);
        else{effect('switch',.25,-.31);effect('scan',.14,-.3,.09,1.35)}
        break;
      case 'easel':if(!arg)effect('leather',.13,-.3);break;
      case 'sketchbook':case 'diary':if(scene!=='Studio')book(true);break;
    }
  }
}
