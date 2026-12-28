import workshop from './workshop-script.json' with {type:'json'};
import {PUZZLE_CONFIG as puzzle} from './puzzleConfig.ts';
import script from './opening-script.json' with {type:'json'};

export const lessons=script.lessons;

// Missing = never entered Room. Zero = started, but the first recording has
// not been heard. Existing saves with a positive call count work as-is.
export function returningPlayer(storage:Pick<Storage,'getItem'|'setItem'>){
  const saved=storage.getItem(puzzle.openingCallKey);
  if(saved!==null&&saved.trim()!==''&&Number.isSafeInteger(+saved)&&+saved>=0)return true;
  storage.setItem(puzzle.openingCallKey,'0');
  return false;
}

/** Only picking up the incoming call advances the sequence, never a page load. */
export function nextOpeningCall(storage:Pick<Storage,'getItem'|'setItem'>,random=Math.random){
  const count=Number(storage.getItem(puzzle.openingCallKey));
  const heard=Number.isSafeInteger(count)&&count>0?count:0;
  if(heard>=puzzle.openingCalls.length)return Math.floor(random()*puzzle.openingCalls.length);
  storage.setItem(puzzle.openingCallKey,String(heard+1));
  return heard;
}
export type IntroPhase='tutorial'|'returning'|'ringing'|'listening'|'playing';
export type IntroFrame={
  command:string;
  reply:string;
  description:string;
  hint?:string;
  guide?:string;
};
type OpeningPort={
  nextCall:()=>number;
  show:(frame:IntroFrame)=>void;
  execute:(line:string)=>{reply:string;description:string;accepted:boolean};
  ring:()=>void;
  answer:(index:number)=>Promise<void>;
  begin:()=>void;
};

function normalized(line:string){
  return line.trim().toLowerCase().replace(/\s+/g,' ')
    .replace(/^q$/,'quit')
    .replace(/^(run (?:computer|phone|light))\.device$/,'$1')
    .replace(/^cat photo1(?:\.(?:txt|png))?$/,'cat photo1.png')
    .replace(/^cd (?:\/|\/?room\/?)$/,'cd ..')
    .replace(/^cd fileroom\/$/,'cd fileroom');
}

/** Only the guide's own natural end can hand control to the game clock.
 * No puzzle commands or phone-number prompts are entered during an incoming call. */
export class Opening {
  private step=0;
  private settledAt?:number;
  private port:OpeningPort;
  phase:IntroPhase='tutorial';
  constructor(port:OpeningPort){this.port=port}
  start(returning:boolean){
    if(!returning){this.showLesson();return}
    // Reuse the quiet interval before the bell. No fake practice commands,
    // outgoing phone prompt or timer while the player is waiting.
    this.phase='returning';
    this.port.show({command:'',reply:'',description:''});
  }
  get active(){return this.phase!=='playing'}
  get locked(){return this.phase==='returning'||this.phase==='listening'}
  get expected(){
    if(this.phase==='ringing')return script.phone.command;
    if(this.phase==='tutorial')return lessons[this.step].command;
    return '';
  }
  showLesson(command='',reply=''){
    const lesson=lessons[this.step];
    this.port.show({
      command,reply,description:lesson.info??'',
      hint:lesson.hint??lesson.command,guide:lesson.title
    });
  }
  handle(line:string){
    if(!this.active)return false;
    if(this.locked)return true;
    if(normalized(line)!==normalized(this.expected)){
      if(this.phase==='ringing')this.showRinging(line);
      else this.showLesson(line,'[?] '+this.expected);
      return true;
    }
    if(this.phase==='ringing'){
      this.phase='listening';
      const index=this.port.nextCall();
      this.port.show({command:line,reply:'[phone] 已接听',description:''});
      void this.listen(index);
      return true;
    }
    const result=this.port.execute(this.expected);
    if(!result.accepted){
      this.showLesson(line,result.reply);
      return true;
    }
    this.step++;
    if(this.step===lessons.length){
      // Wait for the actual return animation; do not ring on the Enter key.
      this.phase='returning';
      this.port.show({command:line,reply:result.reply,description:''});
    }else{
      this.showLesson(line,result.reply);
    }
    return true;
  }
  returned(now:number){
    if(this.phase!=='returning')return;
    this.settledAt??=now;
    if(now-this.settledAt<puzzle.openingRingDelayMs)return;
    this.phase='ringing';
    this.showRinging();
    this.port.ring();
  }
  private showRinging(command=this.step?'quit':''){
    this.port.show({command,reply:'[phone] 来电',description:'',hint:script.phone.command,guide:script.phone.title});
  }
  private async listen(index:number){
    await this.port.answer(index);
    this.phase='playing';
    this.port.begin();
    this.port.show({command:script.phone.command,reply:'[phone] 通话结束',description:workshop.intro});
  }
}
