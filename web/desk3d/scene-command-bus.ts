import { playNow } from './play-clock.ts';
import { RoomFiles, archive, archiveDiaryPath, bench, board, fileRoom, cabinetAt, linkRoom, lockDrawer, rack, roots as SCENE_ROOT, type SceneKey } from './room-files.ts';
import { bookKind } from './room-package.ts';
import room from './room-script.json' with {type:'json'};
import lab from './lab-script.json' with {type:'json'};
import studio from './studio-script.json' with {type:'json'};
import { timecode } from './countdown.ts';
export type { SceneKey } from './room-files.ts';
import { bayIn, binderPath, bookshelf, onBookshelf, shelfDrawer, shelfHint, shelfNote } from './shelf-path.ts';
import { loadedName, slots, validName, type RoomStorage, type RoomChange } from './room-storage.ts';
import { caseIndex, mediaDevice, type MediaMove, type Slot } from './media-slot.ts';
import { directoryCols, directoryRows, pagingHelp, type CompletionMode } from './directory-index.ts';
import { sudoReply } from '../src/tok/sudo.ts';
import { noteCapacity, noteText } from './lab-note.ts';
import { studioFiles, diaryPath, easelPath, folioPath, isPicture, diaryOperand, pictureForEntry, paintingCaption, type Paper } from './studio-files.ts';
import { INITIAL_CHANNEL, TUNING_MS, type RadioBand, type Reception } from './radio-signal.ts';
import { isBroadcast, tuneChannel, type Station, type Transmission } from './mainline.ts';
import radio from './radio-script.json' with {type:'json'};
import controller from './controller-script.json' with {type:'json'};
import { recordMode } from './record-mode.ts';
import { PUZZLE_CONFIG as puzzle } from './puzzleConfig.ts';
export const callbackLines=[lab.receivedCall,room.returnCall].join('\n');
const isLink=(path:string)=>path===shelfDrawer||path===linkRoom;
const isDrawing=(name:string)=>name==='drafting1'||isPicture(name);
const [deletePrefix,deleteVerb,deleteScope]=puzzle.finalDeleteCommand.trim().toLowerCase().split(/\s+/);

export type SceneActionKind =
  | 'run'
  | 'read'
  | 'quit'
  | 'move'
  | 'mount' | 'unmount'
  | 'change-directory'
  | 'phone'
  | 'radio'
  | 'mic'
  | 'delete';

export interface SceneAction {
  kind: SceneActionKind;
  band?:RadioBand;
  media?: MediaMove;
  paper?:Paper;
  loosePrint?:boolean;
  bookPage?:number;
  placingDrawing?:boolean;
  target?: string;
  args?: string[];
  description?: string;
  scene: SceneKey;
  cwd: string;
}

export interface SceneActionResult {
  reply?: string;
  description?: string;
  handled?: boolean;
}

export interface TerminalFrame {
  listing?:string;
  lockedBy?:string;
  quiet?:boolean;
  scene: SceneKey;
  cwd: string;
  entries: string[];
  command: string;
  reply: string;
  description: string;
}

export type SceneTransition='broadcast'|'painting'|'phone';
export interface SceneCommandBusOptions {
  ids: {
    room: number;
    cabinet: number;
    lab: number;
    workbench: number;
    bookshelf: number;
    studio: number;
  };
  getScene: () => SceneKey;
  select: (id: number, transition?: SceneTransition) => void;
  onSleep?:()=>void;
  onReset?:()=>void;
  action?: (action: SceneAction) => void | SceneActionResult;
  onLocked?: () => void;
  deferLockFeedback?: boolean;
  onCommandSuccess?:(cmd:string,target:string,emptyDirectory?:string)=>void;
  onCommandError?:()=>void;
  viewing?: () => boolean;
  remainingSeconds?: () => number;
  lampOff?: () => boolean | undefined;
  playerRunning?: () => boolean;
  dvdPlaying?: () => boolean;
  onDvdReady?: () => void;
  openBook?: () => string|undefined;
  holdingStudioBook?: () => boolean;
  present: (frame: TerminalFrame) => void;
  storage?: RoomStorage;
  onFilesReset?:()=>void;
  onExternalMedia?:(slot:Slot,occupied:boolean)=>void;
  initialNote?: string;
  writeNote?: (value: string,origin:RoomChange['origin']) => void;
  onDelete?: (address: string) => void;
  /** Optional author-filled answers for the puzzle lock. */
  expectedRadioFrequency?: string;
  expectedMicContent?: string;
  expectedPhysicalAddress?: string;
}

type Pending =
  | { kind: 'phone-number' }
  | { kind: 'radio-frequency' }
  | { kind: 'mic-content' }
  | { kind: 'controller-choice' }
  | { kind: 'easel-choice' }
  | { kind: 'easel-return';paper?:Paper }
  | { kind: 'board-choice' };

function clean(value: string): string {
  return value.trim().replace(/^['"]|['"]$/g, '');
}

function basename(value: string): string {
  const parts = value.replace(/\\/g, '/').split('/');
  return parts.at(-1) ?? value;
}

// Describe the physical destination before RoomFiles.transfer redirects a
// linked drawer to its other end. Never print a bare "." in the receipt.
function moved(source:string,target:string,location:string){
  const name=basename(source.replace(/[\\/]+$/,''));
  const path=/(?:^|[\\/])\.{1,2}(?:[\\/]|$)/.test(target)?location:target;
  return room.move.replace(/xx|yy/g,part=>part==='xx'?name:path);
}

function commandName(value: string): string {
  return value.toLowerCase().replace(/\.(txt|obj|png|mp3|mp4|device)$/i, '');
}

/**
 * Runtime command routing for the three authored rooms.
 *
 * The bus owns only command state and path labels. Mesh animation and scene
 * layout remain in the stage-side action handler supplied by main.ts.
 */
export class SceneCommandBus {
  private readonly options: SceneCommandBusOptions;
  private readonly paths: Record<SceneKey, string> = {
    Room: SCENE_ROOT.Room,
    Lab: SCENE_ROOT.Lab,
    Studio: SCENE_ROOT.Studio,
  };
  private pending?: Pending;
  private resetAt=Infinity;
  private lampOff=false;
  private cupLine?:{at:number;afterReturn:boolean};
  private micAt=Infinity;
  private playingRecord=false;
  private dvdRead?:{name:string;start:number;ready:boolean};
  get readingDvd(){return !!this.dvdRead}
  cancelDvdRead(){
    if(!this.dvdRead)return;
    this.dvdRead=undefined;
    this.present();
  }
  private listedPath?:string;
  private lastPage?:{dir:string;name:string};
  private beat?:{start:number;parts:string[];shown:number};
  private work?:{name:string;finishAt:number};
  private relay?:Transmission;
  // The two directories share a disk inventory. Track which side sent each
  // object so only the receiver can list, read, use or forward it.
  private sent=new Map<string,string>();
  get transmission(){return this.relay}
  get painting(){return !!this.work}

  private presentResult(){
    const result=this.lastResult;
    if(this.scene()==='Studio'&&result.accepted){
      const text=result.description;
      const diary=this.readingFile?.dir===diaryPath;
      const picture=this.readingFile&&isPicture(this.readingFile.name);
      const separator=text.indexOf('\n');
      const staged=diary||picture||this.painting||this.pending?.kind==='easel-return'||this.choosingDiary||
        /^ls(?:\s|$)/i.test(result.command);
      if(staged&&separator>=0){
        // The diary itself is a single manuscript, including all paragraphs.
        const parts=diary?[text.slice(0,separator),text.slice(separator+1)]:text.split('\n');
        this.beat={start:playNow(),parts,shown:1};
        return this.present({...result,description:parts[0]});
      }
    }
    this.present(result);
  }

  private clearStudio(){
    this.lastPage=this.beat=this.relay=undefined;
    this.work=undefined;
  }

  /** Only transient device feedback expires. Never clear a subsequent
   * command, a held inspection, an input draft or an active media device. */
  update(now:number){
    const beat=this.beat;
    if(beat){
      const shown=Math.min(beat.parts.length,1+Math.floor((now-beat.start)/puzzle.studioBeatMs));
      if(shown>beat.shown){
        beat.shown=shown;
        this.present({...this.lastResult,description:beat.parts.slice(0,shown).join('\n')});
        if(shown===beat.parts.length)this.beat=undefined;
      }
    }
    if(this.work&&now>=this.work.finishAt){
      const {name}=this.work;
      this.work=undefined;
      this.beat=undefined;
      // A partial painting must not survive a reset in memory or on disk.
      if(this.scene()==='Studio'&&this.files.exists(easelPath)){
        this.files.put(easelPath,name,paintingCaption(name));
        this.present({...this.lastResult,description:studio.finished});
      }
    }
    const read=this.dvdRead;
    if(read){
      if(this.scene()!=='Lab'||read.name!==this.dvdDisc?.name)this.dvdRead=undefined;
      else if(now-read.start>=puzzle.dvdReadMs+puzzle.dvdReadyMs){
        this.dvdRead=undefined;
        this.present();
        this.options.onDvdReady?.();
      }else if(!read.ready&&now-read.start>=puzzle.dvdReadMs){
        read.ready=true;
        this.present({...this.lastResult,description:lab.dvdReady});
      }
    }
    if(now>=this.radioAt){
      this.radioAt=Infinity;
      this.present({...this.lastResult,description:radio.playing});
    }
    if(now>=this.micAt){
      this.micAt=Infinity;
      if(this.microphoneActive&&this.scene()==='Lab'){
        this.present({...this.lastResult,description:this.lastResult.description+'\n'+lab.micPrompt});
      }
    }
    const cup=this.cupLine;
    if(cup&&now>=cup.at&&(!cup.afterReturn||!this.options.viewing?.())){
      this.cupLine=undefined;
      if(this.scene()==='Room'){
        this.present({...this.lastResult,description:cup.afterReturn?room.cupReturn:room.cupThought});
        this.resetAt=cup.afterReturn?now+3000:Infinity;
      }
    }
    if(now<this.resetAt||this.pending||this.options.viewing?.())return;
    this.resetAt=Infinity;
    this.present();
  }
  private lastResult:Pick<TerminalFrame,'command'|'reply'|'description'|'lockedBy'>&{accepted:boolean,typo:boolean}=
    {command:'',reply:'',description:'',accepted:false,typo:false};
  private unlockedCb32 = false;
  private awaitingRelease=false;
  private stations:Partial<Record<SceneKey,Station>>={};
  private radioAt=Infinity;
  private boardItem = '';
  // The chooser accepts a file in the dark. Only a confirmed sheet gets light.
  private boardLit=false;
  get boardActive(){return this.boardLit}
  get boardDrawing(){return this.boardItem&&isPicture(this.boardItem)?this.boardItem:undefined}
  get revealingCode(){return this.boardLit&&this.boardDrawing===puzzle.dreamPaintingFile}
  get viewingBoard(){return this.pending?.kind==='board-choice'||(!this.pending&&this.boardLit)}
  private readonly files:RoomFiles;
  private readonly unsubscribe:()=>void;
  private current?:TerminalFrame;
  private readingFile?:{dir:string,name:string};
  // A physical card is stored as a .txt and the cup has no file at all.
  // Keep the exit caption for the actual inspection, including a busy retry.
  private roomClose?:string;
  private easelItem='';
  private get album(){return this.files.mirror(folioPath)??archive+'/sketchbook'}
  private ejected=new Set<Slot>();

  constructor(options: SceneCommandBusOptions) {
    this.options = options;
    this.files=new RoomFiles(undefined,options.storage);
    if(options.initialNote!==undefined&&options.initialNote!==this.files.lookup(SCENE_ROOT.Lab,'note.txt')?.text){
      this.files.put(SCENE_ROOT.Lab,'note.txt',options.initialNote);
    }
    this.unsubscribe=this.files.storage.subscribe(change=>this.filesChanged(change));
    this.present();
  }

  dispose(){this.unsubscribe()}
  resetFiles(){this.files.storage.reset()}

  private filesChanged({origin,before,after,edits}:RoomChange){
    const note=(snapshot:typeof before)=>snapshot.files[SCENE_ROOT.Lab]?.['note.txt'];
    if(origin==='reset'||note(before)!==note(after)){
      this.options.writeNote?.(note(after)??'',origin);
    }
    for(const edit of edits){
      if(edit.type==='move'||edit.type==='remove'){
        const dir=edit.path.slice(0,edit.path.lastIndexOf('/'));
        if(isLink(dir))this.sent.delete(basename(edit.path));
      }
      if(edit.type==='move'&&origin==='game'){
        const destination=edit.to.slice(0,edit.to.lastIndexOf('/'));
        if(isLink(destination))this.sent.set(basename(edit.to),edit.path.startsWith(SCENE_ROOT.Lab)?shelfDrawer:linkRoom);
      }
      const path=edit.type==='move'?edit.to:edit.type==='write'?edit.path:'';
      if(path.startsWith(easelPath+'/')&&isPicture(path))this.easelItem=basename(path);
      if(edit.type==='move'&&edit.path.startsWith(easelPath+'/')&&path.startsWith(folioPath+'/')&&isPicture(path))
        this.easelItem=basename(path);
    }
    if(origin==='game')return;
    if(origin==='reset'){
      const old=this.cwd;
      this.sent.clear();
      this.clearStudio();
      Object.assign(this.paths,SCENE_ROOT);
      // Retain the current camera but leave any now closed drawer or book.
      for(const path of [fileRoom,bench,bookshelf]){
        if(old===path||old.startsWith(path+'/'))this.paths[this.scene()]=path;
      }
      this.pending=this.readingFile=undefined;
      this.cupLine=undefined;
      this.lampOff=false;
      this.resetAt=Infinity;
      this.lastResult={command:'',reply:'',description:'',accepted:false,typo:false};
      this.ejected.clear();
      this.playingRecord=false;
      this.dvdRead=undefined;
      this.listedPath=undefined;
      this.micAt=Infinity;
      this.unlockedCb32=this.awaitingRelease=false;
      this.radioAt=Infinity;
      this.stations={};
      this.boardLit=false;
      this.boardItem=this.easelItem='';
      this.options.onFilesReset?.();
      this.present();
      return;
    }
    // A disk move is reported as remove + write in one revision. Only losing
    // the final key, never a transfer between drawers, releases the latch.
    if(!this.unlockedCb32 && edits.some(e=>e.type==='remove' && /\/key\.obj$/i.test(e.path))){
      const hasKey=(s:typeof before)=>Object.values(s.files).some(files=>
        Object.keys(files).some(name=>name.toLowerCase()==='key.obj'));
      if(hasKey(before)&&!hasKey(after))this.unlockCb32();
    }
    for(const scene of Object.keys(SCENE_ROOT) as SceneKey[]){
      if(!this.files.exists(this.paths[scene]))this.paths[scene]=SCENE_ROOT[scene];
    }
    for(const slot of ['dvd','player'] as const){
      const name=loadedName(after,slot);
      if(name===loadedName(before,slot))continue;
      if(name)this.ejected.delete(slot);
      else this.ejected.add(slot);
      if(slot==='dvd')this.dvdRead=undefined;
      else this.playingRecord=false;
      this.options.onExternalMedia?.(slot,true);
    }
    if(this.boardItem&&!this.files.lookup(board,this.boardItem)){
      this.boardItem='';
      this.boardLit=false;
    }
    if(this.easelItem&&!this.files.lookup('Studio:/easel',this.easelItem)&&
       !this.files.lookup('Studio:/sketchbook',this.easelItem))this.easelItem='';
    const frame=this.current;
    if(frame?.lockedBy&&this.cabinetUnlocked){this.present();return}
    if(!frame||frame.cwd!==this.cwd){this.readingFile=undefined;this.present();return}
    if(this.listedPath&&!this.files.exists(this.listedPath))this.listedPath=undefined;
    const entries=this.displayEntries();
    const changed=entries.length!==frame.entries.length||entries.some((name,i)=>name!==frame.entries[i]);
    const {command}=frame;
    let {reply,description}=frame;
    if(/^ls(?:\s|$)/i.test(command)){
      reply=this.listing(entries);
      description=this.locationText(this.listedPath??this.cwd);
    }else if(/^cd\s/i.test(command)&&(this.cwd===binderPath||isLink(this.cwd))){
      description=isLink(this.cwd)?this.drawerArrival(this.cwd):this.labArrival(this.cwd);
    }
    if(this.readingFile){
      const {dir,name}=this.readingFile;
      const file=this.files.lookup(dir,name);
      description=file&&!this.hidden(file)?this.body(file):'';
      this.beat=undefined;
    }
    if(!changed&&description===frame.description)return;
    // No action dispatch here: an external edit must not replay an animation
    // or consume an answer currently being typed at a two-step prompt.
    this.present({command,reply,description,lockedBy:frame.lockedBy});
  }

  private hidden(file:{dir:string;name:string}){
    return isLink(file.dir)&&this.sent.get(file.name)===file.dir;
  }

  private body(file:{dir:string,name:string,text:string}){
    const caption=paintingCaption(file.name);
    if(caption)return caption;
    if((isLink(file.dir)||file.dir===board||file.dir===this.album)&&isPicture(file.name)&&
      file.text&&this.studioFiles.diary.some(entry=>entry.text===file.text))return '';
    if(file.name.toLowerCase()==='key.obj')return file.dir.startsWith(SCENE_ROOT.Room)?room.inspectKey:lab.inspectKey;
    return file.text;
  }

  private drawerArrival(path:string){
    const visible=this.entries(path);
    if(visible.length)return lab.openDrawerWithFiles.replace('xxx',()=>visible.join('、'));
    const gone=[...this.sent].filter(([,sender])=>sender===path).map(([name])=>name);
    return gone.length?lab.openDrawerSent.replace('xxx',()=>gone.join('、')):lab.openDrawer;
  }

  get studioFiles(){return studioFiles(this.files.storage.snapshot,this.easelItem)}
  get dvdDisc(){return this.files.dvdDisc()??{name:'',path:undefined}}
  get labStation(){return this.stations.Lab}
  get radioChannel(){return this.stations[this.scene()]?.channel??''}
  get radioBand():RadioBand{return this.stations[this.scene()]?.band??'FM'}
  get reception(): Reception {
    if (this.pending?.kind === 'radio-frequency') return 'search';
    const station=this.stations[this.scene()];
    return station?(station.tuned?'tuned':'noise'):'idle';
  }

  get awaitingAnswer(){return !!this.pending}
  get choosingDiary(){return this.pending?.kind==='easel-choice'}
  get microphoneActive(){return this.pending?.kind==='mic-content'}
  get controllerActive(){return this.pending?.kind==='controller-choice'}

  get cwd(): string {
    return this.paths[this.options.getScene()];
  }

  unlockCb32() {
    this.unlockedCb32 = true;
  }
  get cabinetUnlocked(){return this.unlockedCb32}
  lockReleased(){
    if(!this.awaitingRelease)return;
    this.awaitingRelease=false;
    this.lastResult.description=room.key;
    this.present(this.lastResult);
  }

  /** Reset transient input state after a user changes the catalogue camera. */
  visit(id: number) {
    this.awaitingRelease=false;
    this.clearStudio();
    this.dvdRead=undefined;
    this.listedPath=undefined;
    this.radioAt=Infinity;
    this.micAt=Infinity;
    this.cupLine=undefined;
    this.boardLit=false;
    this.resetAt=Infinity;
    this.pending = undefined;
    if (id === this.options.ids.room) this.paths.Room = SCENE_ROOT.Room;
    else if (id === this.options.ids.cabinet) this.paths.Room = fileRoom;
    else if (id === this.options.ids.lab) this.paths.Lab = SCENE_ROOT.Lab;
    else if (id === this.options.ids.workbench) this.paths.Lab = bench;
    else if (id === this.options.ids.bookshelf) this.paths.Lab = bookshelf;
    else if (id === this.options.ids.studio) this.paths.Studio = SCENE_ROOT.Studio;
    this.present();
  }

  suggestions(): string[] {
    const names=['ls', 'pwd', 'cd', 'cat', 'quit', 'run', 'mv', 'echo', deletePrefix, 'help', 'sleep', 'reset'];
    if(onBookshelf(this.cwd))names.push('mount','umount','unmount');
    return names;
  }

  /** Tutorial commands use the regular parser, path and scene actions. */
  practice(line:string){
    this.handle(line);
    return this.lastResult;
  }

  handle(rawLine: string): boolean {
    const line = rawLine.trim();
    if (!line&&this.pending?.kind!=='board-choice'&&this.pending?.kind!=='controller-choice'&&this.pending?.kind!=='easel-choice') return false;
    // Pausing must not consume an answer, replace a page or cancel its timer.
    if (line.toLowerCase()==='sleep') {
      this.options.onSleep?.();
      return true;
    }
    // Unlike expiry or returning to the title, this explicit command also
    // forgets progress. It must not become a phone number or a mic answer.
    if (line.toLowerCase()==='reset') {
      this.resetFiles();
      this.options.onReset?.();
      return true;
    }

    if(this.painting)return false;
    // A move can still change a directory after its animation is accepted.
    // Publish only the final state, including the target location of a call.
    this.dvdRead=undefined;
    this.listedPath=undefined;
    this.radioAt=Infinity;
    this.micAt=Infinity;
    this.cupLine=undefined;
    this.resetAt=Infinity;
    this.readingFile=undefined;
    this.awaitingRelease=false;
    this.beat=this.relay=undefined;
    const handled=this.dispatch(line);
    if(handled)this.presentResult();
    return handled;
  }

  private dispatch(line:string):boolean {
    const exit = /^(?:q|quit)$/i.test(line);
    if (this.pending && exit) {
      const pending = this.pending.kind;
      if(pending==='board-choice'){
        this.pending=undefined;
        this.boardLit=false;
        if(this.cwd!==board)return this.cd(line,board);
        return this.emit(line,'',this.locationText(board));
      }
      if (pending === 'easel-return'||pending==='easel-choice') return this.quit(line);
      const device = pending === 'phone-number' ? 'phone' : pending === 'radio-frequency' ? 'radio' : pending === 'mic-content' ? 'mic' : '';
      if (device) {
        this.pending = undefined;
        return this.emit(line, '[ok] ' + device, '', this.action('quit', device));
      }
    }
    if (this.pending) return this.handlePending(line);
    if (exit) {
      this.options.onCommandSuccess?.('quit','');
      return this.quit(line);
    }
    const tokens = line.split(/\s+/).filter(Boolean);
    // Recognise only the authored sudo subcommand. Other sudo inputs keep
    // the Easter egg. A partial deletion never consumes the next line.
    const privilegedDelete=tokens[0]?.toLowerCase()===deletePrefix&&tokens[1]?.toLowerCase()===deleteVerb;
    if(privilegedDelete)tokens.shift();
    const raw = tokens[0] ?? '';
    const cmd = raw.toLowerCase();
    const args = tokens.slice(1);
    if(this.options.viewing?.()&&!this.browsing(cmd,args)){
      return this.emit(line, '[busy]', room.putBackFirst);
    }

    const handled=privilegedDelete&&args.length===2&&args[0].toLowerCase()===deleteScope
      ?this.checkAddress(line,args[1])
      :this.execute(line,cmd,raw,args);
    if(this.lastResult.typo)this.options.onCommandError?.();
    else if(this.lastResult.accepted){
      const empty=(cmd==='cd'||cmd==='ls')&&!this.entries().length?this.cwd:undefined;
      this.options.onCommandSuccess?.(cmd,commandName(basename(clean(args[0]??''))).replace(/^keyboar$/,'keyboard'),empty);
    }
    return handled;
  }

  private isBookPage(dir:string,name:string){
    return dir===diaryPath||dir===archiveDiaryPath?/\.txt$/i.test(name):
      (dir===folioPath||dir===this.album)&&isPicture(name);
  }

  // Only an open directory book can accept another page. Ordinary floating
  // objects, including a loose print from the easel, keep their inspection lock.
  private browsing(cmd:string,args:string[]){
    if(cmd==='run'&&this.scene()==='Studio'&&commandName(basename(clean(args[0]??'').toLowerCase()))==='easel'
      &&(this.options.holdingStudioBook?.()||[diaryPath,folioPath].includes(this.options.openBook?.()??'')))return true;
    if(this.options.openBook?.()!==this.cwd)return false;
    if(cmd!=='cat')return ['cd','ls','pwd','help'].includes(cmd);
    const text=clean(args.join(' '));
    const hit=this.files.lookup(this.cwd,text);
    if(!hit)return !this.files.lookup(SCENE_ROOT[this.scene()],text)&&!['diary','sketchbook','cup'].includes(text.toLowerCase());
    return hit.dir===this.cwd&&this.isBookPage(hit.dir,hit.name);
  }

  private execute(line:string,cmd:string,raw:string,args:string[]){
    if (cmd === 'help'){
      const commands=this.suggestions();
      const rows=[];
      for(let i=0;i<commands.length;i+=5)rows.push(commands.slice(i,i+5).join('   '));
      const help=[...rows,pagingHelp].join('\n');
      return this.emit(line,help,help);
    }
    if (cmd === 'sudo') return this.emit(line,'',sudoReply);
    if (cmd==='mount'||cmd==='umount'||cmd==='unmount'){
      const target=clean(args.join(' ')).toLowerCase();
      if(!onBookshelf(this.cwd)||!this.files.lookup(bookshelf,'computer.device')||
        (target!=='computer'&&target!=='')){
        return this.typo(line,cmd+': No such device',cmd+': No such device');
      }
      const kind=cmd==='mount'?'mount':'unmount';
      return this.emit(line,'[ok] '+kind+' computer',lab[kind],this.action(kind,'computer',[],lab[kind]));
    }
    if (cmd === 'cd') return this.cd(line, args.join(' '));
    if (cmd === 'ls') return this.ls(line,args.join(' '));
    if (cmd === 'pwd') return this.pwd(line);
    if (cmd === 'cat') return this.cat(line, args.join(' '));
    if (cmd === 'quit') return this.quit(line);
    if (cmd === 'run') return this.run(line, args);
    if (cmd === 'mv') return this.mv(line, args);
    if (cmd === 'echo') return this.echo(line,raw);

    return this.shellError(line,'unknown',raw);
  }

  private scene(): SceneKey {
    return this.options.getScene();
  }

  private present({command,reply,description,lockedBy,quiet}:Pick<TerminalFrame,'command'|'reply'|'description'|'lockedBy'|'quiet'>={command:'',reply:'',description:''}){
    const scene=this.scene();
    const cwd=this.paths[scene];
    if(!command){
      this.readingFile=undefined;
      this.roomClose=undefined;
    }
    this.current={scene,cwd,entries:this.displayEntries(),command,reply,description};
    if(this.choosingDiary)this.current.listing=diaryPath+'#select';
    else if(this.listedPath)this.current.listing=this.listedPath+(this.pending?.kind==='board-choice'?'#select':'');
    if(quiet)this.current.quiet=true;
    if(lockedBy)this.current.lockedBy=lockedBy;
    this.options.present(this.current);
  }

  private typo(line:string,reply:string,description:string){
    return this.emit(line,reply,description,undefined,true);
  }

  private shellError(line:string,kind:keyof typeof room.errors,operand:string,destination?:string){
    const message=room.errors[kind].replace(/<(?:command|directory|file|device)>/g,
      token=>token==='<directory>'&&destination!==undefined?destination:operand);
    if(kind==='lockedDirectory'||kind==='lockedFile'){
      this.options.onLocked?.();
      const handled=this.emit(line,'permission denied',message);
      this.lastResult.lockedBy='lock.obj';
      return handled;
    }
    return this.typo(line,message,message);
  }

  private emit(command: string, reply: string, description: string, action?: SceneAction,typo=false): boolean {
    let nextReply = reply;
    let accepted = true;
    let nextDescription = action?.description ?? description;
    if (action) {
      const result = this.options.action?.(action);
      accepted = result?.handled !== false;
      if (result?.reply) nextReply = result.reply;
      // A busy hand blocks inspection. A missing mesh alone must not hide readable text.
      const busyHand=!accepted&&result?.reply==='[busy]'&&(action.kind==='read'||action.kind==='run');
      if(busyHand)this.readingFile=undefined;
      if (result?.description && (busyHand||action.description===undefined||!accepted&&action.kind==='run')) nextDescription = result.description;
    }
    if(accepted&&action?.kind==='read'){
      const object=['card','photo1','photo2','photo3','photo4','cup','key','lock','box','papers','easel','diary','sketchbook'].includes(commandName(action.target??''))||
        !!shelfNote(action.target??'');
      this.roomClose=object||!!action.paper?room.putBack:room.closeFile;
    }else if(accepted&&action?.kind==='change-directory'){
      this.roomClose=bookKind(action.cwd)?room.closeFile:undefined;
    }else if(action?.kind==='quit'||!this.options.viewing?.()){
      this.roomClose=undefined;
    }
    this.lastResult={command,reply:nextReply,description:nextDescription,accepted,typo};
    return true;
  }

  private action(kind: SceneActionKind, target?: string, args: string[] = [], description?: string): SceneAction {
    return { kind, target, args, description, scene: this.scene(), cwd: this.cwd };
  }


  private locked(path:string){
    return !this.unlockedCb32&&this.files.lock(path)==='key.obj';
  }

  private denied(line:string){
    this.options.onLocked?.();
    return this.emit(line,'permission denied',room.errors.lockedDirectory);
  }

  private cd(line:string,target:string){
    const value=clean(target);
    if(!value)return this.shellError(line,'missingOperand','cd');
    const old=this.cwd;
    const home=value.replace(/\\/g,'/').replace(/^\/+|\/+$/g,'').toLowerCase()===this.scene().toLowerCase();
    const next=this.files.directory(old,home?'/':old===fileRoom&&value==='.'?'..':value);
    if(!next){
      const file=this.files.lookup(old,value.replace(/\/+$/,''));
      if(file&&this.locked(file.dir))return this.shellError(line,'lockedDirectory',value);
      return this.shellError(line,file?'notDirectory':'missingDirectory',value);
    }
    if(this.locked(next))return this.shellError(line,'lockedDirectory',value);
    if(old===next)return isLink(next)?this.emit(line,'[ok] cb2-2',this.drawerArrival(next)):this.pwd(line);
    this.lastPage=undefined;
    const {ids}=this.options;
    const camera=(path:string)=>path.startsWith(fileRoom)?ids.cabinet:
      path.startsWith(bench)?ids.workbench:onBookshelf(path)?ids.bookshelf:
      path.startsWith('Lab:/')?ids.lab:path.startsWith('Studio:/')?ids.studio:ids.room;
    if(old===board||camera(next)!==camera(old))this.boardLit=false;
    this.paths[this.scene()]=next;
    if(camera(next)!==camera(old))this.options.select(camera(next));
    const leaf=basename(next).toLowerCase()||'/';
    const previous=cabinetAt(old);
    const action=this.action('change-directory',cabinetAt(next)??leaf,previous?[previous]:[]);
    if(next===fileRoom&&!old.startsWith(fileRoom+'/'))action.description=room.fileRoom;
    else if(isLink(next))action.description=this.drawerArrival(next);
    else if(next===diaryPath)action.description=studio.openDiary;
    else if(next===folioPath)action.description=studio.openFolio;
    else if(next===easelPath)action.description=studio.easel;
    else if(old===diaryPath&&next===SCENE_ROOT.Studio)action.description=studio.closeDiary;
    else if(old===folioPath&&next===SCENE_ROOT.Studio)action.description=studio.closeFolio;
    else if(bookKind(next))action.description=room.book;
    else if(cabinetAt(next)&&previous!==cabinetAt(next))action.description=room.drawer;
    else if(next.startsWith(SCENE_ROOT.Lab)){
      const returning=(next===bench||next===bookshelf)&&old.startsWith(next+'/');
      action.description=returning?this.locationText(next):this.labArrival(next);
    }
    return this.emit(line,'[ok] '+(leaf==='/'?next:leaf),'',action);
  }

  completionEntries(scope:string,mode:CompletionMode='local'){
    if(this.pending){
      if(this.choosingDiary&&!diaryOperand(scope))return this.displayEntries();
      if(this.pending.kind==='board-choice'&&!scope)return this.displayEntries();
      return [];
    }
    if(scope){
      const path=this.files.directory(this.cwd,scope,false);
      return path?this.entries(path):[];
    }
    const names=this.entries();
    if(this.scene()==='Studio'){
      if(mode==='move-source')return [...new Set([...names,...this.entries(easelPath).filter(isPicture),
        ...this.entries(folioPath).filter(isPicture)])];
      if(mode==='move-target')return [...new Set([...names,'sketchbook/','easel/'])];
    }
    // The command parser accepts short drive and disc names at the bench.
    // Explicit paths above always stay inside the named directory.
    if(this.cwd===bench&&mode==='move-source'){
      return [...new Set([...names,...this.entries(rack),...this.entries(slots.player),...this.entries(slots.dvd)])];
    }
    if(this.cwd.startsWith(bench+'/')&&mode==='move-target'){
      return [...new Set([...names,...this.entries(bench).filter(name=>/^(player|dvd|cd-rack)\/$/i.test(name))])];
    }
    return names;
  }

  entries(path=this.cwd){
    if(this.locked(path))return [];
    const names=this.files.names(path);
    return isLink(path)?names.filter(name=>this.sent.get(name)!==path):names;
  }

  private displayEntries(){
    // Keep the working directory and its page intact. The chooser lists the
    // entire diary, without disclosing which dates are paintable.
    if(this.choosingDiary)return this.entries(diaryPath).filter(name=>/\.txt$/i.test(name));
    const names=this.entries(this.listedPath);
    return this.pending?.kind==='board-choice'?names.filter(isDrawing):names;
  }

  private pwd(line:string){return this.emit(line,this.cwd,this.cwd)}

  private listing(names:string[]){
    return directoryRows(names,directoryCols(this.scene())).join('\n');
  }

  private labArrival(path:string){
    if(path===SCENE_ROOT.Lab)return lab.toDesk;
    if(path===bench)return lab.toWorkbench;
    if(path===bookshelf)return lab.toShelf;
    if(path===binderPath)return this.files.lookup(path,'key.obj')?lab.openBox:lab.openBoxNoKey;
    const bay=bayIn(path);
    if(bay&&path===bookshelf+'/'+bay)return lab.toBay.replace('x01-y01',bay);
    return this.locationText(path);
  }

  private locationText(path:string){
    if((path===this.album||path===folioPath)&&!this.entries(path).some(isPicture))return '';
    if(path===binderPath&&!this.files.lookup(path,'key.obj'))return lab.boxNoKey;
    if(isLink(path))return this.entries(path).length?'':this.files.describe(shelfDrawer);
    if(path===slots.dvd)return lab.dvdLoaded;
    if(path===slots.player)return lab.playerLoaded;
    return this.files.describe(path);
  }

  private ls(line:string,target:string){
    if(this.locked(this.cwd))return this.denied(line);
    const operand=clean(target);
    const path=operand?this.files.directory(this.cwd,operand):this.cwd;
    if(!path){
      const error=room.errors.missingFile.replace('cat:','ls:').replace('<file>',()=>operand);
      return this.typo(line,error,error);
    }
    if(this.locked(path))return this.denied(line);
    if(path!==this.cwd)this.listedPath=path;
    return this.emit(line,this.listing(this.entries(path)),this.locationText(path));
  }

  private cat(line:string,target:string){
    const raw=clean(target);
    if(!raw)return this.shellError(line,'missingOperand','cat');
    const key=commandName(basename(raw));
    const scene=this.scene();
    const coordinate=/^x(\d{2})-y(\d{2})-(\d+)$/.exec(key);
    const value=coordinate?'/bookshelf/x'+coordinate[1]+'-y'+coordinate[2]+'/'+coordinate[3]+'.txt':raw;
    const hit=this.files.lookup(this.cwd,value)??(!raw.includes('/')?this.files.lookup(SCENE_ROOT[scene],raw):undefined);
    if(hit&&this.hidden(hit))return this.shellError(line,'missingFile',raw);
    if(hit?.dir===SCENE_ROOT.Lab&&hit.name==='note.txt'){
      const denied=room.errors.lockedFile.replace('<file>',()=>raw);
      return this.typo(line,denied,denied);
    }
    if(hit&&this.locked(hit.dir))return this.shellError(line,'lockedFile',raw);
    const notebook=hit?.dir===bookshelf?shelfNote(hit.name):undefined;
    if(hit&&notebook){
      this.readingFile=hit;
      const read=onBookshelf(this.cwd)?this.action('read',notebook,[],hit.text):undefined;
      return this.emit(line,'[ok] 已读取文件',hit.text,read);
    }
    if(scene==='Studio'&&hit?.name==='easel.device'){
      const paper=this.studioFiles.preview;
      this.pending={kind:'easel-return',paper};
      const [observe,question]=studio.touch.split('\n');
      const body=[observe,paintingCaption(paper?.name??puzzle.dreamPaintingFile),question].filter(Boolean).join('\n');
      return this.emit(line,'[ok] 已读取画架',body,{...this.action('read','easel',[],body),paper});
    }
    if(!hit||/\.device$/i.test(hit.name)){
      const prop=!/[\\/:]/.test(raw)&&((scene==='Room'&&key==='cup')||(scene==='Lab'&&['box','papers'].includes(key))||
        (scene==='Studio'&&['diary','sketchbook'].includes(key)));
      if(prop){
        const isCup=scene==='Room'&&key==='cup';
        const handled=this.emit(line,'[ok] 已读取文件','',this.action('read',key,[],isCup?room.cupInspect:scene==='Lab'?lab.heldArchive:undefined));
        if(isCup&&this.lastResult.accepted)this.cupLine={at:playNow()+puzzle.cupInspectMs,afterReturn:false};
        return handled;
      }
      const folder=this.files.directory(this.cwd,raw);
      if(folder&&this.locked(folder))return this.shellError(line,'lockedFile',raw);
      return this.shellError(line,folder?'isDirectory':'missingFile',raw);
    }
    const book=hit.dir.match(/\/(x\d{2}-y\d{2})$/);
    let name=hit.name;
    if(book&&/^\d+\.txt$/i.test(name))name=book[1]+'-'+commandName(name);
    if(/^(card|photo[1-4]|key)$/i.test(commandName(name)))name=commandName(name);
    let body=this.body(hit);
    const page=scene==='Studio'&&this.isBookPage(hit.dir,hit.name);
    if(page){
      const another=this.lastPage?.dir===hit.dir&&this.lastPage.name!==hit.name;
      if(hit.dir===diaryPath){
        const heading=(another?studio.nextPage:studio.page).replace('xxx',()=>hit.name.replace(/\.txt$/i,''));
        body=[heading,body].filter(Boolean).join('\n');
      }else body=[another?studio.nextPicture:studio.picture,body].filter(Boolean).join('\n');
    }
    const action=this.action('read',name,[],body);
    this.readingFile=hit;
    action.cwd=hit.dir;
    if(hit.dir===this.cwd&&this.isBookPage(hit.dir,hit.name)){
      action.bookPage=this.entries(hit.dir).indexOf(hit.name);
    }
    if(isPicture(hit.name)&&(isLink(hit.dir)||hit.dir===board)){
      action.paper={name:hit.name,from:hit.dir};
      action.loosePrint=true;
    }else if(scene==='Room'&&hit.dir===this.album&&isPicture(hit.name)){
      action.paper={name:hit.name,from:hit.dir};
    }
    if(scene==='Studio'&&isPicture(hit.name)&&(hit.dir===folioPath||hit.dir===easelPath)){
      action.paper={name:hit.name,from:hit.dir};
    }
    const handled=this.emit(line,'[ok] 已读取文件',body,action);
    if(page&&this.lastResult.accepted)this.lastPage={dir:hit.dir,name:hit.name};
    return handled;
  }

  private quit(line: string): boolean {
    this.lastPage=undefined;
    const restore=this.choosingDiary;
    const caption=this.pending?.kind==='easel-return'?studio.stay:!this.pending?this.roomClose:undefined;
    this.boardLit=false;
    this.pending = undefined;
    return this.emit(line, '[ok] 已退出阅读', '', this.action('quit',restore?'easel':undefined,[],caption));
  }

  private run(line: string, args: string[]): boolean {
    const entered = clean(args[0] ?? '');
    const target = entered.toLowerCase();
    if (!target) return this.shellError(line,'missingOperand','run');
    const folder=this.files.directory(this.cwd,target);
    const normalized=folder===slots.dvd?'dvd':commandName(basename(target)).replace(/^keyboar$/,'keyboard');
    const scene=this.scene();
    const local=/[\\/:]/.test(target);
    const entry=local?this.files.lookup(this.cwd,target):undefined;
    const device=folder===slots.dvd?this.files.canRun(scene,'dvd',folder):
      (!local||!!entry?.name.endsWith('.device'))&&this.files.canRun(scene,normalized,entry?.dir);
    if(!device&&normalized!=='key')return this.shellError(line,'missingDevice',entered);

    // Only a one-step command can arm the timer. A reply to a prompt may
    // also trigger a 'run' action, but never goes through this helper.
    const singleRun = (reply: string, description: string, params: string[] = []) => {
      const handled = this.emit(line, reply, description, this.action('run', normalized, params,description));
      if (this.lastResult.accepted && !this.pending) {
        this.resetAt = playNow() + 3000;
        if(scene==='Room'&&normalized==='cup'){
          this.cupLine={at:playNow()+puzzle.cupHoldMs,afterReturn:true};
          this.resetAt=Infinity;
        }
      }
      return handled;
    };

    if (normalized === 'phone') {
      this.pending = { kind: 'phone-number' };
      return this.emit(line, '[ok] 听筒已拿起 /', room.phone, this.action('phone', 'phone',[],room.phone));
    }
    if (normalized === 'radio') {
      if (this.scene() !== 'Lab' && this.scene() !== 'Studio') {
        return this.emit(line, '[error] 当前场景没有收音机', '请在 Lab 或 Studio 使用 radio。');
      }
      this.pending = { kind: 'radio-frequency' };
      return this.emit(line, '[ok] 收音机已开启', radio.prompt, this.action('radio', 'radio'));
    }
    if (normalized === 'mic') {
      if (this.scene() !== 'Lab') {
        return this.emit(line, '[error] 麦克风只在 Lab 可用', '请先拨号回到 Lab。');
      }
      this.pending = { kind: 'mic-content' };
      const [am,fm]=(this.radioChannel||INITIAL_CHANNEL).split(',');
      const channel=this.radioBand==='AM'?'am'+am:'fm'+fm;
      this.micAt=playNow()+puzzle.micPromptMs;
      return this.emit(line, '[ok] 麦克风已开启', lab.micChannel.replace('fmxxx/amxxx',channel), this.action('mic', 'mic'));
    }
    if(normalized==='dvd'){
      const disc=this.dvdDisc;
      if(this.options.dvdPlaying?.())return this.emit(line,'[ok] DVD','');
      const handled=this.emit(line,'[ok] DVD',lab.dvdReading,this.action('run','dvd',[disc.name],lab.dvdReading));
      if(this.lastResult.accepted)this.dvdRead={name:disc.name,start:playNow(),ready:false};
      return handled;
    }
    if (normalized === 'player') {
      const stop=this.options.playerRunning?.()??this.playingRecord;
      const mode=stop?'stop':'play';
      const label=stop?lab.playerStop:lab.playerStart;
      const handled=this.emit(line,'[ok] '+controller[mode],label,this.action('run','player',[mode],label));
      if(this.lastResult.accepted)this.playingRecord=!stop;
      return handled;
    }
    if (normalized === 'controller') {
      this.pending = { kind: 'controller-choice' };
      return this.emit(line,'',controller.prompt);
    }
    if (normalized === 'easel') {
      this.lastPage=undefined;
      this.pending = { kind: 'easel-choice' };
      return this.emit(line, '[ok] 画架已准备', studio.prepare, this.action('run', 'easel',[],studio.prepare));
    }
    if (normalized === 'board') {
      this.boardLit=false;
      this.pending = {kind:'board-choice'};
      this.listedPath=board;
      return this.emit(line,'',lab.boardPrompt,this.action('run','board'));
    }
    if (normalized === 'key') {
      if(scene!=='Room')return this.denied(line);
      const key=this.files.lookup(this.cwd,'key.obj')??this.files.lookup(linkRoom,'key.obj');
      if(!key||this.hidden(key))return this.denied(line);
      if(this.cabinetUnlocked)return this.emit(line,'[ok]','');
      if(!this.files.exists(lockDrawer))return this.denied(line);
      const deferred=!!this.options.deferLockFeedback;
      const description=deferred?'':room.key;
      const handled=this.emit(line,'[ok] 钥匙已使用',description,this.action('run','key',[],description));
      if(this.lastResult.accepted){
        this.awaitingRelease=deferred;
        this.unlockCb32();
        this.files.move(key,lockDrawer);
      }
      return handled;
    }

    if(scene==='Room'&&normalized==='light'){
      const off=!(this.options.lampOff?.()??this.lampOff);
      const handled=singleRun('[ok] 命令已执行',off?room.lampOff:room.lampOn);
      if(this.lastResult.accepted)this.lampOff=off;
      return handled;
    }
    if(scene==='Room'&&normalized==='clock'){
      const [minutes,seconds]=timecode(this.options.remainingSeconds?.()??puzzle.durationSeconds).split(':');
      return singleRun('[ok] 命令已执行',room.clock.replace('<xx>',minutes).replace('<xx>',seconds));
    }
    const descriptions: Record<string, string> = {
      computer: room.computer,
      keyboard: room.keyboard,
      cup: room.cupLift,
      easel: '画架已响应当前指令。',
      radio: '收音机已响应当前指令。',
    };
    return singleRun('[ok] 命令已执行', descriptions[normalized] ?? '场景对象已响应当前指令。', args.slice(1));
  }

  private mv(line: string, args: string[]): boolean {
    if (!args.length) return this.shellError(line,'missingOperand','mv');
    if (args.length===1) return this.shellError(line,'missingDestination',clean(args[0]));
    const source = clean(args.slice(0,-1).join(' '));
    const target = clean(args.at(-1)!);
    const destination = target.toLowerCase().replace(/\\/g, '/').replace(/^\/+/, '');
    const directory=destination.replace(/\/+$/, '');
    const location=this.files.directory(this.cwd,target);
    const leaf=basename(location?.toLowerCase()??directory);
    const slot = mediaDevice(leaf);
    const parts=source.toLowerCase().split(/[\\/]/).filter(Boolean);
    const bareDevice=mediaDevice(parts.at(-1)??'');
    const operand=basename(bareDevice?source.replace(/[\\/]+$/,''):source);
    const scoped=/[\\/]/.test(source)&&!bareDevice;
    // Resolve the actual name before type checks, case selection and ejection.
    // A relative path never falls back to a different copy elsewhere in Lab.
    const named=bareDevice?undefined:this.files.lookup(this.cwd,source,slot);
    const base=this.scene();
    const anchored=!scoped&&!bareDevice?this.files.lookup(SCENE_ROOT[base],source):undefined;
    const fixed=named??anchored;
    if(named&&this.hidden(named))return this.shellError(line,'missingSource',source);
    if(named&&this.locked(named.dir))return this.denied(line);
    const prop=base==='Room'&&['cup','lock','lock.obj'].includes(source.toLowerCase())||
      base==='Lab'&&['papers','box'].includes(source.toLowerCase());
    if(!bareDevice&&(prop||fixed?.name.endsWith('.device')||
        fixed?.dir===SCENE_ROOT.Lab&&fixed.name==='note.txt'||
        fixed?.dir===bookshelf&&fixed.name.toLowerCase()===shelfHint||
        !!this.files.directory(this.cwd,source))){
      return this.emit(line,'permission denied',room.immovable);
    }
    const disc=this.scene()==='Lab'&&!bareDevice
      ?named??(!scoped?this.files.media(operand,slot):undefined):undefined;
    const file=disc?.name??operand;
    const from=bareDevice??mediaDevice(parts.at(-2)??'');
    const rackTarget=leaf==='cd-rack'||leaf==='cdrack';
    const origin=from??(['player','dvd'] as const).find(s=>this.files.loaded(s)?.name.toLowerCase()===file.toLowerCase());
    if (slot === 'player' && !/\.mp3$/i.test(file)) {
      return this.emit(line, '[error] 格式不支持', lab.playerFormat);
    }
    if (slot === 'dvd' && !/\.mp4$/i.test(file)) {
      return this.emit(line, '[error] 格式不支持', lab.dvdFormat);
    }
    const action=this.action('move',source,[target]);
    const mediaType=/\.mp4$/i.test(file)?'dvd':/\.mp3$/i.test(file)?'player':undefined;
    const onRack=parts.at(-2)??basename(this.cwd.toLowerCase());
    const caseOnly=!slot&&!origin&&mediaType&&(rackTarget||onRack==='cd-rack'||onRack==='cdrack');
    const device=slot??origin??(caseOnly?mediaType:undefined);
    if(device){
      if(!location||this.scene()!=='Lab'||!validName(file))return this.shellError(line,'missingTarget',source,target);
      const loaded=this.files.loaded(device);
      // Short names may address the rack from the workbench. An explicit
      // path must identify that exact file, including during an eject.
      const item=slot||caseOnly?disc:loaded;
      if((scoped&&(!named||named.dir!==item?.dir))||
          (bareDevice&&this.files.directory(this.cwd,source)!==slots[device])||
          (slot&&(!item||item.dir===location))||(!item&&device==='dvd')){
        return this.shellError(line,'missingSource',source);
      }
      if(item&&!bareDevice)action.target=source.slice(0,source.length-operand.length)+item.name;
      const loose=item&&item.dir!==rack;
      const known=caseIndex(device,item?.name??file);
      if(!item&&!bareDevice)return this.shellError(line,'missingSource',source);
      const index=known??0;
      // A bare drive can still eject the GLB's unnamed demonstration disc.
      if((!rackTarget&&caseOnly&&loose)||(!slot&&!caseOnly&&
        (this.ejected.has(device)||(!bareDevice&&file.toLowerCase()!==loaded?.name.toLowerCase())))){
        return this.shellError(line,'missingSource',source);
      }
      action.media=caseOnly?{device,index,remove:!rackTarget,caseOnly:true}
        :{device,remove:!slot,index:(slot&&!loose)||rackTarget?index:undefined};
      const result=this.emit(line,'[ok] 已移动对象',source+' → '+target,action);
      if(this.lastResult.accepted){
        if(item)this.files.move(item,location);
        if(slot)this.ejected.delete(device);
        else if(!caseOnly)this.ejected.add(device);
        if(device==='player'&&!caseOnly)this.playingRecord=false;
        this.lastResult.description=slot?(slot==='dvd'?lab.dvdInsert:lab.playerInsert):
          moved(source,target,location);
      }
      return result;
    }
    const scene=this.scene();
    const dest=location&&this.files.transfer(location);
    const key=commandName(file)==='key';
    const fallback=key&&scene==='Lab'?binderPath:scene==='Studio'?(dest===easelPath?folioPath:easelPath):
      scene==='Room'?archive+'/sketchbook':undefined;
    const alternate=fallback&&file===source?this.files.lookup(fallback,file):undefined;
    // A newly painted copy can share its name with an original print. A
    // short command filing it in the open album refers to the loose sheet.
    // Explicit paths always retain their usual meaning.
    const sourceFile=scene==='Studio'&&named?.dir===dest&&alternate&&isPicture(alternate.name)
      ?alternate:named??alternate;
    if(sourceFile&&this.hidden(sourceFile))return this.shellError(line,'missingSource',source);
    if(!sourceFile||/\.device$/i.test(sourceFile.name))return this.shellError(line,'missingSource',source);
    if(!dest||!this.files.exists(dest))return this.shellError(line,'missingTarget',source,target);
    if(this.locked(dest))return this.denied(line);
    const name=sourceFile.name;
    if((sourceFile.dir===bookshelf||dest===bookshelf)&&name.toLowerCase()===shelfHint){
      return this.emit(line,'permission denied',room.immovable);
    }
    if(scene==='Studio'&&isPicture(name)&&sourceFile.dir!==dest&&
       [sourceFile.dir,dest].every(path=>path===folioPath||path===easelPath)){
      action.paper={name,from:sourceFile.dir,to:dest};
    }
    // Animate the physical Room drawer. Storage still commits to the linked
    // Lab path immediately, independently of how long the shot takes.
    if(scene==='Room'&&this.cwd.startsWith(fileRoom)&&isPicture(name)&&
       sourceFile.dir===this.album&&location===linkRoom){
      action.paper={name,from:sourceFile.dir,to:location};
    }
    const result=this.emit(line,'[ok] 已移动对象',source+' → '+target,action);
    if(this.lastResult.accepted){
      this.files.move(sourceFile,dest);
      this.lastResult.description=scene==='Studio'&&isPicture(name)&&dest===folioPath?studio.filePicture:
        moved(source,target,location);
      if(sourceFile.dir===board&&this.boardItem===name&&dest!==board){
        this.boardItem='';
        this.boardLit=false;
      }
      if(dest===board&&sourceFile.dir!==board){
        this.boardItem=name;
        this.boardLit=false;
      }
    }
    return result;
  }

  private echo(line: string,command:string): boolean {
    const literal = noteText(line);
    if (literal === undefined) return this.shellError(line,'unknown',command);
    if (this.scene() !== 'Lab') {
      return this.emit(line, 'echo: note: No such file or directory', room.noNote);
    }
    if(!/^(?:\d+|0x[0-9a-f]+)$/i.test(literal))return this.shellError(line,'unknown',command);
    if(literal.length>noteCapacity){
      const size='note: '+literal.length+'/'+noteCapacity;
      return this.typo(line,size,size);
    }
    this.files.put(SCENE_ROOT.Lab,'note.txt',literal);
    return this.emit(line, '[ok] note 已写入',lab.note.replace('xxx',()=>literal));
  }

  private checkAddress(line:string,answer:string){
    if(this.scene()!=='Room')return this.emit(line,'permission denied','del: permission denied');
    const expected=this.options.expectedPhysicalAddress?.trim()||puzzle.finalDeleteAddress;
    if(answer!==expected)return this.emit(line,'del: address mismatch',room.wrongAddress);
    this.pending=undefined;
    this.options.onDelete?.(answer);
    return this.emit(line,'[ok] 404 Not Found','',this.action('delete',answer));
  }

  finishCallback(){
    if(this.scene()==='Room'&&this.current?.command===puzzle.roomPhone){
      this.present({...this.current,description:callbackLines});
    }
  }

  /** Only the Studio receiver prints the transmission. Never erase a later command. */
  async showBroadcastUntil(finished:Promise<void>){
    const frame=this.current;
    if(frame?.scene!=='Studio'||!this.relay||frame.command!==this.relay.text)return;
    await finished;
    if(this.current===frame){
      this.relay=undefined;
      this.present({command:'',reply:'',description:'',quiet:true});
    }
  }

  private handlePending(line: string): boolean {
    const pending = this.pending;
    this.pending = undefined;
    if (!pending) return false;
    const answer = clean(line);

    if (pending.kind === 'phone-number') {
      if (!/^\d+$/.test(answer)) {
        this.pending = pending;
        return this.emit(line, 'phone: invalid number', room.unanswered);
      }
      if (answer === puzzle.labPhone) {
        const call=this.action('phone',answer,['connected']);
        this.boardLit=false;
        this.paths.Lab = SCENE_ROOT.Lab;
        this.options.select(this.options.ids.lab,'phone');
        const number='Lab:/ · 调查员号码：'+puzzle.roomPhone;
        return this.emit(line, '[ok] 已接通研究员', number,call);
      }
      if (answer === puzzle.roomPhone) {
        const body=this.scene()==='Lab'?callbackLines:SCENE_ROOT.Room;
        const call=this.action('phone',answer,['connected'],body);
        this.boardLit=false;
        this.paths.Room = SCENE_ROOT.Room;
        this.options.select(this.options.ids.room,'phone');
        return this.emit(line, '[ok] 已接通调查员', body,call);
      }
      this.pending=pending;
      return this.emit(line, '[error] 无法接通', room.unanswered, this.action('phone', answer, ['busy']));
    }

    if (pending.kind === 'radio-frequency') {
      const station=tuneChannel(line,this.radioChannel,this.options.expectedRadioFrequency);
      if (!station) {
        this.pending = pending;
        return this.typo(line,'[error] 频道格式错误',radio.invalid);
      }
      this.stations[this.scene()]=station;
      this.radioAt=playNow()+TUNING_MS;
      const action=this.action('radio',station.channel,[station.tuned?'tuned':'noise']);
      action.band=station.band;
      return this.emit(line,'[ok] 频道已调谐',radio.switching,action);
    }

    if (pending.kind === 'mic-content') {
      if (!this.stations.Lab?.tuned) {
        return this.emit(line, '[error] 频道错误', lab.offChannel, this.action('mic', answer, ['rejected']));
      }
      this.relay={text:line,matched:isBroadcast(line,this.options.expectedMicContent)};
      delete this.stations.Lab;
      this.boardLit=false;
      this.paths.Studio=SCENE_ROOT.Studio;
      this.options.select(this.options.ids.studio, 'broadcast');
      return this.emit(
        line,
        '[ok] 播报内容已提交',
        line,
        this.action('mic', answer, ['broadcast']),
      );
    }

    if (pending.kind === 'controller-choice') {
      const mode=recordMode(line);
      if(!mode)return this.emit(line,'','');
      const handled=this.emit(line,'[ok] '+controller[mode],controller[mode],this.action('run','controller',[mode]));
      if(this.lastResult.accepted)this.playingRecord=mode!=='stop';
      return handled;
    }

    if (pending.kind === 'easel-choice') {
      const entry=this.files.lookup(diaryPath,diaryOperand(answer));
      const output=entry?.dir===diaryPath&&pictureForEntry(entry.name);
      if(!entry||!output||!this.files.exists(easelPath)){
        this.pending=pending;
        return this.emit(line,'easel: missing diary file',studio.noIdea);
      }
      const text=[studio.painting,paintingCaption(output)].join('\n');
      const action=this.action('run','easel',[entry.name],text);
      action.paper={name:output,from:easelPath};
      const result=this.emit(line,'[ok] 作画开始',text,action);
      if(this.lastResult.accepted)this.work={name:output,finishAt:playNow()+puzzle.paintMs};
      else this.pending=pending;
      return result;
    }

    if (pending.kind === 'board-choice') {
      this.listedPath=board;
      if (!answer) {
        this.pending = pending;
        return this.emit(line, 'board: missing drawing',lab.boardEmpty);
      }
      const drawing=this.files.lookup(board,answer);
      if(!drawing||drawing.dir!==board||!isDrawing(drawing.name)){
        this.pending=pending;
        return this.emit(line,'board: No such file or directory',lab.boardInvalid);
      }
      this.listedPath=undefined;
      this.boardItem = drawing.name;
      this.boardLit=true;
      return this.emit(
        line,
        '[ok] 图纸已放置',
        lab.boardPlaced,
        {...this.action('run', 'board', [drawing.name],lab.boardPlaced),placingDrawing:true},
      );
    }

    if (pending.kind === 'easel-return') {
      const yes = /^(y|yes)$/i.test(answer);
      if (!yes && !/^(n|no)$/i.test(answer)) {
        this.pending = pending;
        return this.emit(line, 'expected y/n',studio.invalidChoice);
      }
      if (yes) {
        // Looking at an unfiled work must not copy it to the mirrored inventory.
        this.paths.Room=this.album;
        this.options.select(this.options.ids.cabinet,'painting');
      }
      const body=yes?room.returnPainting:studio.stay;
      return this.emit(line,yes?'[ok] 返回调查员房间':'[ok] 阅读结束',body,
        this.action('read','easel',[yes?'return-room':'close'],body));
    }

    return false;
  }
}
