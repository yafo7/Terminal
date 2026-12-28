import script from './workshop-script.json' with {type:'json'};
import {PUZZLE_CONFIG as puzzle,bookLocation} from './puzzleConfig.ts';
import {playNow} from './play-clock.ts';
import {archive,archiveDiaryPath,bench,board,fileRoom,linkRoom,roots} from './room-files.ts';
import {binderPath,bookshelf,shelfDrawer} from './shelf-path.ts';
import {diaryPath} from './studio-files.ts';

export type LineId=keyof typeof script.lines;
export type Hint=keyof typeof script.hints;

// Only completed recordings are durable. A round's inventory, puzzles and
// opening call order have separate lifetimes. The gallery uses memory only.
type VoiceStorage=Pick<Storage,'getItem'|'setItem'>;
export class HeardLines {
  private readonly ids=new Set<LineId>();
  private readonly storage?:VoiceStorage;
  constructor(storage?:VoiceStorage){
    this.storage=storage;
    try{
      const saved=JSON.parse(storage?.getItem(puzzle.heardLinesKey)??'[]');
      if(Array.isArray(saved))for(const id of saved){
        if(typeof id==='string'&&Object.hasOwn(script.lines,id))this.ids.add(id as LineId);
      }
    }catch{/* An unreadable save must not suppress a new player's dialogue. */}
  }
  static player(){
    try{return new HeardLines(localStorage)}catch{return new HeardLines()}
  }
  remaining(lines:readonly LineId[]){return lines.filter(id=>!this.ids.has(id))}
  complete(id:LineId){
    if(id.startsWith('opening')||this.ids.has(id))return;
    this.ids.add(id);
    try{this.storage?.setItem(puzzle.heardLinesKey,JSON.stringify([...this.ids]))}
    catch{/* Keep the current session playable when storage is disabled. */}
  }
}
export type Guidance={
  heard?:HeardLines;
  speaking?:()=>boolean;
  speak?:(lines:readonly LineId[],mode:'voice'|'help'|'incoming')=>void;
  ring?:(active:boolean)=>void;
};
type Conversation={before:LineId[],after:LineId[],hint?:Hint,final?:boolean,short?:boolean};
const calls:Record<'key'|'returnKey'|'radio'|'picture'|'answer'|'early',Conversation>={
  key:{before:['hello','otherSide','seven','askKey','agree'],after:['whereKey']},
  returnKey:{before:['done','thanks'],after:['hurry']},
  radio:{before:['askRadio','haveRadio','request','whatFor','urgent'],after:['tune'],hint:'tune'},
  picture:{before:['sent','okay'],after:['fetch']},
  answer:{before:['virtual','knew','paper'],after:[],final:true},
  early:{before:[],after:[]}
};
export const firstCall=(index:number):LineId=>(['opening1','opening2','opening3'] as const)[index]??'opening1';
export const addressBook=bookshelf+'/'+bookLocation(puzzle.qrDecodeText);
const album=archive+'/sketchbook';
const mainArt=puzzle.dreamPaintingFile;

// Facts come from successful actions, never from how many times a number was
// dialled. Going back early, skipping a clue or repeating a command is safe.
export class Workshop {
  private readonly seen=new Set<LineId>();
  private last:readonly LineId[]=['opening1'];
  private queued?:{at:number;lines:LineId[];ringing:boolean};
  private keySent=false;
  private pictureSent=false;
  private readArchive=false;
  private readStudio=false;
  private finishedDiary=false;
  private revisiting=false;
  private readonly reviewed=new Set<string>();
  private checkingAlbum=false;
  private readonly viewed=new Set<string>();
  private readonly observations:{at:number;lines:LineId[]}[]=[];
  private quietUntil=0;
  private finishedStudio=false;
  private foundAddress=false;
  private prompt?:Hint;
  conversation:Conversation=calls.early;
  private readonly port:Guidance;
  private readonly heard:HeardLines;
  constructor(port:Guidance={}){
    this.port=port;
    this.heard=port.heard??new HeardLines();
  }
  get hint(){return this.prompt?script.hints[this.prompt]:''}
  get ringing(){return !!this.queued?.ringing}
  opening(index:number){this.last=[firstCall(index)]}
  private once(lines:LineId[],hint?:Hint){
    if(hint)this.prompt=hint;
    if(this.seen.has(lines[0]))return;
    this.seen.add(lines[0]);
    const remaining=this.heard.remaining(lines);
    if(remaining.length)this.port.speak?.(remaining,'voice');
  }
  private afterRead(lines:LineId[],delay:number=puzzle.readVoiceDelayMs,hint?:Hint){
    if(hint)this.prompt=hint;
    if(this.seen.has(lines[0])||this.observations.some(item=>item.lines[0]===lines[0])||!this.heard.remaining(lines).length)return;
    this.observations.push({at:playNow()+delay,lines});
    this.observations.sort((a,b)=>a.at-b.at);
  }
  private cancel(...ids:LineId[]){
    for(let i=this.observations.length-1;i>=0;i--)
      if(ids.includes(this.observations[i].lines[0]))this.observations.splice(i,1);
  }
  get thinking(){return this.observations.length>0}
  private incoming(lines:LineId[],delay:number){
    if(this.seen.has(lines[0]))return;
    this.seen.add(lines[0]);
    // A returning player can still ask for this exact call with help.
    if(!this.heard.remaining(lines).length){
      this.last=lines;
      return;
    }
    this.queued={at:playNow()+delay,lines,ringing:false};
  }
  update(time:number){
    const next=this.observations[0];
    if(next&&time>=next.at&&!this.port.speaking?.()&&!this.ringing){
      this.observations.shift();
      this.once(next.lines);
    }
    const call=this.queued;
    if(!call||call.ringing||time<call.at||this.port.speaking?.())return;
    call.ringing=true;
    this.port.ring?.(true);
  }
  clearCall(){
    if(this.ringing)this.port.ring?.(false);
    this.queued=undefined;
  }
  answer(replay=false){
    if(!this.queued?.ringing)return;
    this.last=this.queued.lines;
    this.clearCall();
    this.port.speak?.(replay?this.last:this.heard.remaining(this.last),'incoming');
  }
  help(){
    if(this.ringing)this.answer(true);
    else this.port.speak?.(this.last,'help');
  }
  dial(outbound:boolean,unlocked:boolean){
    this.clearCall();
    this.observations.length=0;
    this.prompt=undefined;
    const plan=outbound?
      this.pictureSent?calls.picture:unlocked||this.finishedDiary?calls.radio:calls.key:
      this.foundAddress?calls.answer:this.keySent?calls.returnKey:calls.early;
    // Choose the take once, before the cut. Hearing the outgoing half must
    // never turn the other half into the old response mid-conversation.
    const before=this.heard.remaining(plan.before),after=this.heard.remaining(plan.after);
    this.conversation={...plan,before,after,short:plan!==calls.early&&!before.length&&!after.length};
  }
  arrive(){
    this.prompt=this.conversation.hint;
    if(this.conversation.final)this.incoming(['finish','act'],450);
  }
  enter(path:string,has:(name:string)=>boolean,carried?:string){
    // Do not tell the player to take something which isn't in this directory.
    // Re-entering the correct directory restores the cue without replaying speech.
    if(this.prompt==='takeCard'&&path!==linkRoom||this.prompt==='placeCard'&&path!==roots.Room||
       this.prompt==='inBox'&&path!==binderPath||this.prompt==='lift'&&path!==shelfDrawer||
       this.prompt==='dream'&&path===diaryPath)this.prompt=undefined;
    if(path!==fileRoom)this.cancel('drawer');
    if(path!==linkRoom)this.cancel('useKey','foundCard');
    if(path!==binderPath)this.cancel('inBox');
    if(path!==shelfDrawer)this.cancel('lift');
    if(path===fileRoom&&!this.keySent&&!this.pictureSent)this.afterRead(['drawer']);
    if(path===linkRoom){
      if(has('key.obj'))this.afterRead(['useKey'],undefined,'useKey');
      else if(has('card.txt'))this.afterRead(['foundCard','takeCard'],undefined,'takeCard');
    }
    if(path===roots.Room&&carried==='card.txt')this.prompt='placeCard';
    if(path===binderPath&&has('key.obj'))this.afterRead(['inBox'],undefined,'inBox');
    if(path===archiveDiaryPath&&this.finishedDiary)this.revisiting=true;
    if(path===album)this.checkingAlbum=!has(mainArt)&&!this.pictureSent;
    if(path===shelfDrawer&&has(mainArt))this.afterRead(['lift'],undefined,'lift');
    if(carried===mainArt&&path.startsWith(roots.Lab))this.prompt=path===bench||path===board?'placePaper':'board';
  }
  pickup(name:string,dir:string){
    if(name==='card.txt'){
      this.cancel('foundCard');
      this.prompt=dir===roots.Room?'placeCard':undefined;
    }
    if(name===mainArt&&dir.startsWith(roots.Lab)){
      this.cancel('lift');
      this.afterRead(['board'],undefined,'board');
    }
  }
  move(name:string,dest:string,boardLit=false){
    if(name==='card.txt')this.prompt=dest===linkRoom?'takeCard':undefined;
    if(name===mainArt&&(this.prompt==='placePaper'||this.prompt==='board'))this.prompt=undefined;
    if(name==='key.obj'&&dest===linkRoom){
      this.cancel('inBox');
      this.prompt=undefined;
      this.keySent=true;
      this.once(['keySent']);
    }
    if(name===mainArt&&dest===shelfDrawer){
      this.cancel('marks');
      this.prompt=undefined;
      this.pictureSent=true;
      this.once(['tell']);
    }
    if(dest===board&&name===mainArt){
      this.cancel('board','lift');
      if(boardLit)this.backlit();
      else this.once(['light'],'light');
    }
  }
  unlock(){this.cancel('useKey');this.prompt=undefined}
  tuned(){this.once(['microphone'],'microphone')}
  onAir(){this.prompt=undefined}
  studio(){this.prompt='dream'}
  painting(){this.prompt=undefined}
  painted(){this.once(['finished'],'finished')}
  returned(name:string){
    this.prompt=undefined;
    if(name===mainArt){
      this.prompt='marks';
      this.afterRead(['marks']);
    }
  }
  backlit(){
    this.prompt=undefined;
    if(this.foundAddress)return;
    this.afterRead(['pattern'],puzzle.boardVoiceDelayMs);
    this.incoming(['scan'],puzzle.boardVoiceDelayMs+puzzle.scanCallDelayMs);
  }
  read(dir:string,name:string,current=true){
    if(current&&(dir===archiveDiaryPath||dir===diaryPath))this.quietUntil=playNow()+puzzle.readVoiceDelayMs;
    if(current&&dir===album&&this.checkingAlbum&&puzzle.portfolio.some(file=>file===name)){
      this.viewed.add(name);
      if(puzzle.portfolio.every(file=>this.viewed.has(file)))this.afterRead(['missing','readAgain']);
    }
    if(dir===archiveDiaryPath){
      if(name==='061231.txt')this.readArchive=true;
      if(current&&this.revisiting&&!this.reviewed.has(name)){
        if(name==='061223.txt')this.afterRead(['fm',this.reviewed.has('061231.txt')?'callBack':'delivery']);
        if(name==='061231.txt')this.afterRead(this.reviewed.has('061223.txt')?['stranger','callBack']:['radioFirst']);
        this.reviewed.add(name);
      }
    }
    if(dir===diaryPath&&/^(061225|061231)\.txt$/.test(name))this.readStudio=true;
    if(dir+'/'+name===addressBook){
      this.foundAddress=true;
      this.cancel('pattern','board','lift');
      if(this.queued?.lines[0]==='scan')this.clearCall();
      this.afterRead(['address','really'],puzzle.boardVoiceDelayMs);
    }
  }
  // Only require works still present. A moved or externally removed page
  // must not leave the reader locked inside an empty folder.
  canLeaveBook(dir:string,entries:string[]){
    if(dir===album&&this.checkingAlbum&&!entries.includes(mainArt)&&
       puzzle.portfolio.some(file=>entries.includes(file)&&!this.viewed.has(file))){
      this.once(['keepAlbum']);
      return false;
    }
    if(dir===archiveDiaryPath&&this.revisiting&&
       ['061223.txt','061231.txt'].some(file=>entries.includes(file)&&!this.reviewed.has(file))){
      this.once(['keepJournal']);
      return false;
    }
    if(dir===archiveDiaryPath&&!this.finishedDiary){
      if(!this.readArchive&&entries.includes('061231.txt')){
        this.once(['keepReading']);
        return false;
      }
      this.finishedDiary=true;
      const remaining=Math.max(0,this.quietUntil-playNow());
      this.afterRead(['memoir'],remaining);
      this.incoming(['folio','broadcast'],remaining+3800);
    }
    if(dir===diaryPath&&!this.finishedStudio){
      if(!this.readStudio&&entries.some(n=>/^(061225|061231)\.txt$/.test(n))){
        this.once(['diary']);
        return false;
      }
      this.finishedStudio=true;
      this.afterRead(['paint'],Math.max(0,this.quietUntil-playNow()),'paint');
    }
    return true;
  }
}
