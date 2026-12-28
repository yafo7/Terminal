import script from './workshop-script.json' with {type:'json'};
import lengths from './workshop-tracks.json' with {type:'json'};
import { firstCall, HeardLines, type LineId } from './workshop.ts';
import { mix } from './sound-mix.ts';
import { playNow } from './play-clock.ts';
import { cardTiming } from './prop-motion.ts';
import { silentDuration, subtitleAt, type SpokenTrack } from './voice-subtitles.ts';
import type { PhoneRole } from './phone-handoff.ts';
import { PUZZLE_CONFIG as puzzle } from './puzzleConfig.ts';
import { book, clockBeep, drawer, effect, floating, motorClick, playRecord, recordContact, recordMotor } from './prop-sound.ts';
import type { Cue } from './sound-cues.ts';
import type { SceneAction } from './scene-command-bus.ts';
import { setNumber } from './shots.ts';
import type { ArchiveCue } from './archive-transfer.ts';
import { TURN_MS, TUNE_RATE } from './radio-tuning.ts';
import { recordMode } from './record-mode.ts';
import { isBroadcast, type Transmission } from './mainline.ts';
import { readLocally } from './live-broadcast.ts';

// Split at a spoken pause instead of covering the keyboard with three
// lines. Command names, addresses and quoted titles stay intact.
export function dialogueSubtitle(id:LineId,elapsed:number){
  if(elapsed<0)return '';
  const words=script.lines[id].zh;
  if(words.length<32)return words;
  const breaks=[...words.matchAll(/[，。！？，；]/g)].map(m=>m.index!+1)
    .filter(at=>at>=words.length*.27&&at<=words.length*.73)
    .sort((a,b)=>Math.abs(words.length/2-a)-Math.abs(words.length/2-b));
  const cut=breaks[0];
  if(!cut)return words;
  return elapsed<lengths[id]*cut/words.length?words.slice(0,cut):words.slice(cut);
}

export function soundView(id:number) {
  const set=setNumber(id);
  if(set===1||set===12)return {score:'room',air:'flat',music:set===12 ? .26 : .39,space:set===12 ? .21 : .31} as const;
  if(set===16||set===11)return {score:'studio',air:'rain',music:.28,space:.38} as const;
  if(set===8||set===2)return {score:'room',air:'hum',music:.23,space:.27} as const;
  // One uninterrupted score across the desk, workbench and bookshelves.
  return {score:'lab',air:'hum',music:set===15 ? .44 : .51,space:set===14 ? .36 : set===15 ? .18 : .29} as const;
}

/** Derive each audible edge from remaining time. No piled-up ticks after a slow frame. */
export function clockCue(previous:number,current:number,running:boolean){
  if(previous===current||previous<0||current>previous)return;
  if(current===0)return 'long';
  if(current<=120&&running)return 'tick';
}

export class SceneSound {
  readonly heard:HeardLines;
  constructor(heard=new HeardLines()){this.heard=heard}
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
  private caption?:{part:SpokenTrack;silentAt?:number};
  private live?:ReturnType<typeof readLocally>;
  private relaying=false;
  private silentLine='';
  private revision=0;
  private inDialogue=false;
  get speaking(){return this.inDialogue}
  private line?:{id:LineId;silentAt?:number};
  private ended=false;

  get subtitle(){
    if(this.line){
      const {id,silentAt}=this.line,at=this.speech?.startedAt;
      if(silentAt===undefined&&at===undefined)return '';
      const elapsed=silentAt===undefined?(mix.now-at!)*1000:playNow()-silentAt;
      return dialogueSubtitle(id,elapsed);
    }
    if(this.silentLine)return this.silentLine;
    if(this.live)return this.live.subtitle;
    if(!this.caption)return '';
    const {part,silentAt}=this.caption;
    if(silentAt!==undefined)return subtitleAt(part,playNow()-silentAt);
    const at=this.speech?.startedAt;
    return at===undefined?'':subtitleAt(part,(mix.now-at)*1000);
  }

  enter(id:number){
    if(this.ended)return;
    const before=this.id;
    this.id=id;
    const changed=before!==-1&&before!==id;
    // A camera turn inside the same room must not cut off its observation.
    if(changed&&!this.inDialogue)this.stopVoice();
    if(!mix.active)return;
    const view=soundView(id);
    if(changed){
      this.reading=undefined;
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
    if(setNumber(id)===1)void mix.prepare('workshop/opening1','workshop/opening2','workshop/opening3','workshop/drawer');
    if([13,14,15].includes(setNumber(id)))void mix.prepare('send','receive','station',
      'workshop/done','workshop/thanks','workshop/echo','workshop/puzzled');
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
      mix.level('disc',audible ? level*(this.speech ? .09 : 1) : 0,.32);
    }
    if(this.station)mix.bed('station','station',this.speech ? .06 : .62,'effects',.21);
  }
  private stopRelay(){
    if(!this.relaying)return;
    this.relaying=false;
    mix.stop('relay',.055);
  }
  stopVoice(){
    this.revision++;
    this.inDialogue=false;
    this.line=undefined;
    this.caption=undefined;
    this.silentLine='';
    this.stopRelay();
    this.live?.stop();
    this.live=undefined;
    for(const sound of this.pickup)sound?.stop(.035);
    this.pickup=[];
    this.speech?.stop(.07);
    this.speech=undefined;
    this.duck();
  }
  private async say(part:SpokenTrack,delay=0,play=true){
    this.stopVoice();
    const revision=this.revision;
    this.caption={part};
    const voice=this.speech=play?mix.play(part,{bus:'speech',level:.94,delay,pan:part==='receive' ? .28 : part==='send'?0:-.09}):undefined;
    if(voice){
      this.duck();
      await voice.finished;
      if(revision!==this.revision)return;
      this.speech=undefined;
      this.duck();
    }
    if(!voice?.completed){
      this.caption.silentAt=playNow()+delay*1000;
      await this.wait(delay*1000+silentDuration(part),revision);
    }
    if(revision===this.revision)this.caption=undefined;
  }
  // Missing audio still observes the subtitle timings on the game's clock.
  private wait(ms:number,revision:number){
    const end=playNow()+ms;
    return new Promise<void>(resolve=>{
      const check=()=>{
        const remaining=end-playNow();
        if(revision!==this.revision||remaining<=0)resolve();
        else setTimeout(check,Math.min(250,Math.ceil(remaining)));
      };
      check();
    });
  }
  async dialogue(lines:readonly LineId[],delay=0){
    if(!lines.length||this.ended)return;
    this.stopVoice();
    const version=this.revision;
    this.inDialogue=true;
    const tracks:Record<LineId,number>=lengths;
    if(mix.active)void mix.prepare(...lines.filter(id=>tracks[id]).map(id=>`workshop/${id}` as const));
    if(delay)await this.wait(delay,version);
    for(const id of lines){
      if(version!==this.revision||this.ended)return;
      const row=script.lines[id];
      this.line={id};
      const voice=this.speech=tracks[id]&&mix.clockRunning?
        mix.play(`workshop/${id}`,{bus:'speech',level:.96,pan:row.role==='r'?.09:row.role==='p'?.18:-.08}):undefined;
      this.duck();
      if(voice)await voice.finished;
      if(version!==this.revision)return;
      if(!voice?.completed){
        this.line={id,silentAt:playNow()};
        await this.wait(tracks[id],version);
        if(version!==this.revision)return;
      }
      this.heard.complete(id);
      this.speech=undefined;
      this.line=undefined;
      this.duck();
      if(lines.length>1)await this.wait(115,version);
    }
    if(version===this.revision)this.inDialogue=false;
  }
  caller(lines:readonly LineId[],replay=false){
    mix.stop('incoming',.035);
    const done=this.dialogue(lines,replay?620:450);
    if(replay)this.pickup=[effect('bell',.19,.3,0,.9)];
    return done;
  }
  stopRing(){mix.stop('incoming',.035)}
  phoneLine(role:PhoneRole){
    if(!this.ended)return this.say(role,0,mix.clockRunning);
  }
  ring(){
    this.stopVoice();
    mix.bed('incoming','bell',.21,'effects',.012,.34)?.pitch(.9);
  }
  async answer(index=0){
    // The settings audition cannot acknowledge this call. The first ring is
    // already playing, so only the pickup and the spoken take belong here.
    mix.stop('incoming',.035);
    effect('lift',.33,.24);
    return this.dialogue([firstCall(index)],750);
  }
  call(){
    if(this.ended)return;
    const done=this.dialogue([firstCall(0)],1080);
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
  private async freeLine(text:string,receiver:boolean){
    this.stopVoice();
    const revision=this.revision;
    if(receiver){
      this.relaying=true;
      mix.bed('relay','static',.025,'effects',.06,.28);
    }
    const volume=mix.levels.speech*mix.levels.master*(receiver ? .72 : 1);
    const line=this.live=mix.clockRunning&&!mix.silent&&!document.hidden?readLocally(text,volume,receiver):undefined;
    await line?.finished;
    if(revision!==this.revision)return;
    this.live=undefined;
    if(!line?.started){
      this.silentLine=text;
      await new Promise(resolve=>setTimeout(resolve,puzzle.broadcastMs));
      if(revision!==this.revision)return;
      this.silentLine='';
    }
    if(receiver)this.stopRelay();
  }
  /** Keep the view through the entire take even when the user muted speech. */
  async send(message?:Transmission){
    if(this.ended)return;
    effect('switch',.15,-.2);
    if(message)await this.dialogue(this.heard.remaining(['ahem']));
    if(this.ended)return;
    const done=message&&!message.matched?this.freeLine(message.text,false):this.say('send',.12,mix.clockRunning);
    await Promise.all([done,new Promise(resolve=>window.setTimeout(resolve,puzzle.broadcastMs+120))]);
  }
  stopLive(){
    this.live?.stop();
    this.live=undefined;
  }
  receive(message?:Transmission,onPainter?:()=>void){
    effect('tune',.09,.34,0,1.45);
    const replay=message&&!message.matched?this.freeLine(message.text,true):this.say('receive',.018,mix.clockRunning);
    // The CRT is cleared at the end of the relay. The painter speaks in
    // the room, never through the receiver or on the terminal.
    const revision=this.revision;
    if(message)void replay.then(()=>{
      if(revision===this.revision&&!this.ended){
        onPainter?.();
        const lines=this.heard.remaining([message.matched?'echo':'puzzled','dream']);
        return lines.length?this.dialogue(lines,140):
          this.say(message.matched?'painter-echo':'painter-puzzled',.14,mix.clockRunning);
      }
    });
    return replay;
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
  needle(on:boolean,offset:number,reverse=false){
    if(this.ended)return;
    this.recordOn=on;
    recordContact(on,offset,reverse);
    this.duck();
  }
  changeDirection(offset:number,reverse:boolean){
    if(this.ended||!this.recordOn)return;
    playRecord(offset,reverse,.035);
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
    if(timeout){
      effect('long',.24,-.12);
      mix.bed('loss','static',.105,'effects',4.8);
    }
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
    if((kind==='mount'||kind==='unmount')&&key!=='computer'){
      floating(key==='key'||key==='lock'?'brass':key==='card'?'card':key==='cup'?'ceramic':'leaf',
        kind==='unmount',.32,key==='card'?(cardTiming.put-60)/1000:undefined);
      return;
    }
    if(kind==='phone'){
      if(key==='phone'){
        effect('lift',.33,.25);
      }else{
        this.stopVoice();
        const digits=target.slice(0,12);
        let last:ReturnType<typeof effect>;
        const interval=scene==='Room'&&target===puzzle.labPhone&&arg==='connected'
          ?puzzle.phoneDialMs/1000/digits.length:.108;
        for(let i=0;i<digits.length;i++){
          last=effect(('digit'+digits[i]) as Cue,.2,.16,i*interval);
          if(arg==='busy')this.pickup.push(last);
        }
        // A connected call owns the outgoing camera through the audio tail.
        // Any dialogue added to this cue can extend the same promise.
        if(arg==='connected')return mix.clockRunning?last?.finished:undefined;
        const delay=digits.length*.108;
        for(let i=0;i<3;i++)this.pickup.push(effect('busy',.21,.1,delay+i*.38));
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
        mix.bed('station','station',.62,'effects',.16,pan,0,TURN_MS/1000);
        mix.bed('radio','static',.018,'effects',.3,pan,0,TURN_MS/1000);
      }else if(arg==='noise'){
        // Only a valid empty station gets continuous static after the sweep.
        mix.bed('radio','static',.23,'effects',.16,pan,0,TURN_MS/1000);
      }
      this.duck();
      return;
    }
    if(kind==='mic'){
      this.offRadio();
      this.tuning=!arg||arg==='broadcast';
      this.duck();
      if(!arg){
        this.stopVoice();
        if(typeof speechSynthesis!=='undefined')speechSynthesis.getVoices();
      }
      if(arg!=='broadcast')effect('switch',.23,-.38,0,arg==='rejected' ? .7 : 1.12);
      if(arg==='rejected'&&isBroadcast(target))return this.say('send',.06,mix.clockRunning);
      if(arg==='rejected'&&mix.clockRunning&&!mix.silent&&mix.levels.speech&&!document.hidden){
        this.stopVoice();
        const line=this.live=readLocally(target,mix.levels.speech*mix.levels.master);
        if(line)void line.finished.then(()=>{if(this.live===line)this.live=undefined});
        return line?.finished;
      }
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
      const cue:Cue=key==='key'||key==='lock'?'brass':key.startsWith('photo')||key==='card'?'card':
        key==='easel'||/sketchbook/i.test(cwd)?'folio':key==='diary'||/diary/i.test(cwd)?'turn':
        key==='box'?'case':/^x\d\d-y\d\d-\d+$/.test(key)?'leather':'leaf';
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
      case 'controller':{
        const mode=recordMode(arg??'');
        if(!mode)break;
        motorClick(mode!=='stop');
        if(mode==='reverse')void mix.prepare('reverseRecord');
        if(mode!=='stop')this.offRadio();
        break;
      }
      case 'clock':clockBeep();break;
      case 'computer':effect('scan',.18,scene==='Studio' ? .33 : -.15);break;
      case 'cup':floating('ceramic');break;
      case 'light':effect('switch',.27,.24);break;
      case 'key':break; // Mechanical contacts are timed by the drawer motion.
      case 'board':
        if(arg==='off')effect('switch',.25,-.31);
        else if(placingDrawing)effect('card',.17,-.3);
        else{effect('switch',.25,-.31);effect('scan',.14,-.3,.09,1.35)}
        break;
      case 'easel':if(!arg)effect('leather',.13,-.3);break;
      case 'sketchbook':case 'diary':if(scene!=='Studio')book(true);break;
    }
  }
}
