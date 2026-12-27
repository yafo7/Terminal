import { playNow } from './play-clock.ts';
import { RoomFiles, archive, archiveDiaryPath, bench, board, fileRoom, cabinetAt, linkRoom, rack, roots as SCENE_ROOT, type SceneKey } from './room-files.ts';
export type { SceneKey } from './room-files.ts';
import { binderPath, bookshelf, onBookshelf, shelfHint, shelfNote } from './shelf-path.ts';
import { loadedName, slots, validName, type RoomStorage, type RoomChange } from './room-storage.ts';
import { caseIndex, mediaDevice, type MediaMove, type Slot } from './media-slot.ts';
import { directoryCols, directoryRows, pagingHelp, type CompletionMode } from './directory-index.ts';
import { sudoReply } from '../src/tok/sudo.ts';
import { noteText } from './lab-note.ts';
import { studioFiles, diaryPath, easelPath, folioPath, isPicture, type Paper } from './studio-files.ts';
import type { Reception } from './radio-signal.ts';
import { isBroadcast, tuneChannel } from './mainline.ts';
import { PUZZLE_CONFIG as puzzle } from './puzzleConfig.ts';
const deleteParts=puzzle.finalDeleteCommand.trim().toLowerCase().split(/\s+/);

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
  media?: MediaMove;
  paper?:Paper;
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
  onCommandSuccess?:(cmd:string,target:string,emptyDirectory?:string)=>void;
  onCommandError?:()=>void;
  recordPlaying?: () => boolean;
  viewing?: () => boolean;
  openBook?: () => string|undefined;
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
  | { kind: 'controller-choice'; playing: boolean }
  | { kind: 'easel-choice' }
  | { kind: 'easel-return';paper?:Paper }
  | { kind: 'board-choice' }
  | { kind: 'delete-address' };

function clean(value: string): string {
  return value.trim().replace(/^['"]|['"]$/g, '');
}

function basename(value: string): string {
  const parts = value.replace(/\\/g, '/').split('/');
  return parts.at(-1) ?? value;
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

  /** Only transient device feedback expires. Never clear a subsequent
   * command, a held inspection, an input draft or an active media device. */
  update(now:number){
    if(this.boardUntil&&now>=this.boardUntil)this.boardUntil=0;
    if(now<this.resetAt||this.pending||this.options.viewing?.())return;
    this.resetAt=Infinity;
    this.present();
  }
  private lastResult={command:'',reply:'',description:'',accepted:false,typo:false};
  private unlockedCb32 = false;
  private tunedFrequency = '';
  private radioTuned = false;
  private boardItem = '';
  // Drawing selection holds the light. A preloaded sheet uses the one-shot
  // duration, independently of subsequent terminal commands.
  private boardUntil=0;
  get boardActive(){return this.pending?.kind==='board-choice'||this.boardUntil>0}
  get boardDrawing(){return this.boardItem&&isPicture(this.boardItem)?this.boardItem:undefined}
  get revealingCode(){return this.boardUntil>0&&this.boardDrawing===puzzle.dreamPaintingFile}
  get viewingBoard(){return this.pending?.kind==='board-choice'||(!this.pending&&this.boardUntil>0)}
  private readonly files:RoomFiles;
  private readonly unsubscribe:()=>void;
  private current?:TerminalFrame;
  private readingFile?:{dir:string,name:string};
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
      const path=edit.type==='move'?edit.to:edit.type==='write'?edit.path:'';
      if(path.startsWith(easelPath+'/')&&isPicture(path))this.easelItem=basename(path);
    }
    if(origin==='game')return;
    if(origin==='reset'){
      const old=this.cwd;
      Object.assign(this.paths,SCENE_ROOT);
      // Retain the current camera but leave any now closed drawer or book.
      for(const path of [fileRoom,bench,bookshelf]){
        if(old===path||old.startsWith(path+'/'))this.paths[this.scene()]=path;
      }
      this.pending=this.readingFile=undefined;
      this.resetAt=Infinity;
      this.lastResult={command:'',reply:'',description:'',accepted:false,typo:false};
      this.ejected.clear();
      this.unlockedCb32=this.radioTuned=false;
      this.boardUntil=0;
      this.boardItem=this.easelItem=this.tunedFrequency='';
      this.options.onFilesReset?.();
      this.present();
      return;
    }
    for(const scene of Object.keys(SCENE_ROOT) as SceneKey[]){
      if(!this.files.exists(this.paths[scene]))this.paths[scene]=SCENE_ROOT[scene];
    }
    for(const slot of ['dvd','player'] as const){
      const name=loadedName(after,slot);
      if(name===loadedName(before,slot))continue;
      if(name)this.ejected.delete(slot);
      else this.ejected.add(slot);
      this.options.onExternalMedia?.(slot,!!name);
    }
    if(this.boardItem&&!this.files.lookup(board,this.boardItem)){
      this.boardItem='';
      this.boardUntil=0;
    }
    if(this.easelItem&&!this.files.lookup('Studio:/easel',this.easelItem)&&
       !this.files.lookup('Studio:/sketchbook',this.easelItem))this.easelItem='';
    const frame=this.current;
    if(!frame||frame.cwd!==this.cwd){this.readingFile=undefined;this.present();return}
    const entries=this.entries();
    const changed=entries.length!==frame.entries.length||entries.some((name,i)=>name!==frame.entries[i]);
    const {command}=frame;
    let {reply,description}=frame;
    if(/^ls(?:\s|$)/i.test(command))reply=this.listing(entries);
    if(this.readingFile){
      const {dir,name}=this.readingFile;
      const file=this.files.lookup(dir,name);
      description=file?this.body(file):'';
    }
    if(!changed&&description===frame.description)return;
    // No action dispatch here: an external edit must not replay an animation
    // or consume an answer currently being typed at a two-step prompt.
    this.present({command,reply,description});
  }

  private body(file:{dir:string,name:string,text:string}){
    return file.dir===SCENE_ROOT.Lab&&file.name==='note.txt'&&!file.text
      ?'用 echo <内容> > note 记录便签内容，长度不超过 15 字。':file.text;
  }

  get studioFiles(){return studioFiles(this.files.storage.snapshot,this.easelItem)}
  get dvdDisc(){return this.files.dvdDisc()}
  get radioChannel(){return this.tunedFrequency}
  get reception(): Reception {
    if (this.pending?.kind === 'radio-frequency') return 'search';
    if (!this.tunedFrequency) return 'idle';
    return this.radioTuned ? 'tuned' : 'noise';
  }

  get awaitingAnswer(){return !!this.pending}
  get microphoneActive(){return this.pending?.kind==='mic-content'}
  get controllerActive(){return this.pending?.kind==='controller-choice'}

  get cwd(): string {
    return this.paths[this.options.getScene()];
  }

  setNote(value: string) {
    const text=Array.from(value).slice(0,15).join('');
    this.files.put(SCENE_ROOT.Lab,'note.txt',text);
    return text;
  }

  unlockCb32() {
    this.unlockedCb32 = true;
  }

  /** Reset transient input state after a user changes the catalogue camera. */
  visit(id: number) {
    this.boardUntil=0;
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
    const names=['ls', 'pwd', 'cd', 'cat', 'quit', 'run', 'mv', 'echo', deleteParts[0], 'help', 'sleep', 'reset'];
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
    if (!line) return false;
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

    // A move can still change a directory after its animation is accepted.
    // Publish only the final state, including the target location of a call.
    this.resetAt=Infinity;
    this.readingFile=undefined;
    const handled=this.dispatch(line);
    if(handled)this.present(this.lastResult);
    return handled;
  }

  private dispatch(line:string):boolean {
    const exit = /^(?:q|quit)$/i.test(line);
    if (this.pending && exit) {
      const pending = this.pending.kind;
      if (pending === 'easel-return'||pending==='board-choice'||pending==='delete-address'||pending==='easel-choice') return this.quit(line);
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
    const raw = tokens[0] ?? '';
    const cmd = raw.toLowerCase();
    const args = tokens.slice(1);
    if(this.options.viewing?.()&&!this.browsing(cmd,args)){
      return this.emit(line, '[busy]', '输入 q、quit 或按 Esc 放回。');
    }

    const handled=this.execute(line,cmd,raw,args);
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
        (target!=='computer'&&(target!==''||cmd==='mount'&&this.cwd!==bookshelf))){
        return this.typo(line,cmd+': No such device',cmd+': No such device');
      }
      const kind=cmd==='mount'?'mount':'unmount';
      return this.emit(line,'[ok] '+kind+' computer','',this.action(kind,'computer'));
    }
    if (cmd === 'cd') return this.cd(line, args.join(' '));
    if (cmd === 'ls') return this.ls(line);
    if (cmd === 'pwd') return this.pwd(line);
    if (cmd === 'cat') return this.cat(line, args.join(' '));
    if (cmd === 'quit') return this.quit(line);
    if (cmd === 'run') return this.run(line, args);
    if (cmd === 'mv') return this.mv(line, args);
    if (cmd === 'echo') return this.echo(line);
    if (cmd === deleteParts[0]) return this.del(line, args);

    return this.typo(line, `bash: ${raw}: command not found`, `未知命令：${raw}`);
  }

  private scene(): SceneKey {
    return this.options.getScene();
  }

  private present({command,reply,description}={command:'',reply:'',description:''}){
    const scene=this.scene();
    const cwd=this.paths[scene];
    if(!command)this.readingFile=undefined;
    this.current={scene,cwd,entries:this.entries(cwd),command,reply,description};
    this.options.present(this.current);
  }

  private typo(line:string,reply:string,description:string){
    return this.emit(line,reply,description,undefined,true);
  }

  private emit(command: string, reply: string, description: string, action?: SceneAction,typo=false): boolean {
    let nextReply = reply;
    let accepted = true;
    let nextDescription = action?.description ?? description;
    if (action) {
      const result = this.options.action?.(action);
      accepted = result?.handled !== false;
      if (result?.reply) nextReply = result.reply;
      if (result?.description && action.description===undefined) nextDescription = result.description;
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
    return this.emit(line,'permission denied','该柜格处于锁定状态。');
  }

  private cd(line:string,target:string){
    const value=clean(target);
    const old=this.cwd;
    const home=value.replace(/\\/g,'/').replace(/^\/+|\/+$/g,'').toLowerCase()===this.scene().toLowerCase();
    const next=this.files.directory(old,home?'/':old===fileRoom&&value==='.'?'..':value);
    if(!next)return this.typo(line,'cd: '+value+': No such file or directory','路径不存在：'+value);
    if(this.locked(next))return this.denied(line);
    if(old===next)return this.pwd(line);
    const {ids}=this.options;
    const camera=(path:string)=>path.startsWith(fileRoom)?ids.cabinet:
      path.startsWith(bench)?ids.workbench:onBookshelf(path)?ids.bookshelf:
      path.startsWith('Lab:/')?ids.lab:path.startsWith('Studio:/')?ids.studio:ids.room;
    if(old===board||camera(next)!==camera(old))this.boardUntil=0;
    this.paths[this.scene()]=next;
    if(camera(next)!==camera(old))this.options.select(camera(next));
    const leaf=basename(next).toLowerCase()||'/';
    const previous=cabinetAt(old);
    const action=this.action('change-directory',cabinetAt(next)??leaf,previous?[previous]:[]);
    return this.emit(line,'[ok] '+(leaf==='/'?next:leaf),'',action);
  }

  completionEntries(scope:string,mode:CompletionMode='local'){
    if(this.pending){
      if(this.pending.kind==='easel-choice'&&(!scope||scope.toLowerCase()==='diary/'))
        return this.entries(diaryPath).filter(name=>/\.txt$/i.test(name));
      if(this.pending.kind==='board-choice'&&!scope)return this.entries(board).filter(name=>name!=='board');
      return [];
    }
    if(scope){
      const path=this.files.directory(this.cwd,scope,false);
      return path?this.entries(path):[];
    }
    const names=this.entries();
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
    return this.files.names(path);
  }

  private pwd(line:string){return this.emit(line,this.cwd,this.cwd)}

  private listing(names:string[]){
    return directoryRows(names,directoryCols(this.scene())).join('\n')||'(empty)';
  }

  private ls(line:string){
    if(this.locked(this.cwd))return this.denied(line);
    return this.emit(line,this.listing(this.entries()),this.files.describe(this.cwd));
  }

  private cat(line:string,target:string){
    if(!target)return this.typo(line,'cat: missing file operand','cat 需要一个文件名。');
    const raw=clean(target);
    const key=commandName(basename(raw));
    const scene=this.scene();
    const coordinate=/^x(\d{2})-y(\d{2})-(\d+)$/.exec(key);
    const value=coordinate?'/bookshelf/x'+coordinate[1]+'-y'+coordinate[2]+'/'+coordinate[3]+'.txt':raw;
    const hit=this.files.lookup(this.cwd,value)??(!raw.includes('/')?this.files.lookup(SCENE_ROOT[scene],raw):undefined);
    if(hit&&this.locked(hit.dir))return this.denied(line);
    const notebook=hit?.dir===bookshelf?shelfNote(hit.name):undefined;
    if(hit&&notebook){
      this.readingFile=hit;
      const read=onBookshelf(this.cwd)?this.action('read',notebook,[],hit.text):undefined;
      return this.emit(line,'[ok] 已读取文件',hit.text,read);
    }
    if(hit?.dir===SCENE_ROOT.Lab&&hit.name==='note.txt'){
      this.readingFile=hit;
      return this.emit(line,'[ok] 已读取文件',this.body(hit));
    }
    if(scene==='Studio'&&hit?.name==='easel.device'){
      const paper=this.studioFiles.preview;
      this.pending={kind:'easel-return',paper};
      const painting=paper&&this.files.lookup(paper.from,paper.name);
      const body=[painting?.text||paper?.name,'may u want back to room？y/n'].filter(Boolean).join('\n');
      return this.emit(line,'[ok] 已读取画架',body,{...this.action('read','easel',[],body),paper});
    }
    if(!hit||/\.device$/i.test(hit.name)){
      const prop=!/[\\/:]/.test(raw)&&((scene==='Room'&&key==='cup')||(scene==='Lab'&&['box','papers'].includes(key))||
        (scene==='Studio'&&['diary','sketchbook'].includes(key)));
      if(prop)return this.emit(line,'[ok] 已读取文件','',this.action('read',key));
      return this.typo(line,'cat: '+raw+': No such file or directory','文件不存在：'+raw);
    }
    const book=hit.dir.match(/\/(x\d{2}-y\d{2})$/);
    let name=hit.name;
    if(book&&/^\d+\.txt$/i.test(name))name=book[1]+'-'+commandName(name);
    if(/^(card|photo1|photo2|key)$/i.test(commandName(name)))name=commandName(name);
    const action=this.action('read',name,[],hit.text);
    this.readingFile=hit;
    action.cwd=hit.dir;
    if(hit.dir===this.cwd&&this.isBookPage(hit.dir,hit.name)){
      action.bookPage=this.entries(hit.dir).indexOf(hit.name);
    }
    if(scene==='Room'&&hit.dir===this.album&&isPicture(hit.name)){
      action.paper={name:hit.name,from:hit.dir};
    }
    if(scene==='Studio'&&isPicture(hit.name)&&(hit.dir===folioPath||hit.dir===easelPath)){
      action.paper={name:hit.name,from:hit.dir};
    }
    return this.emit(line,'[ok] 已读取文件',hit.text,action);
  }

  private quit(line: string): boolean {
    this.boardUntil=0;
    this.pending = undefined;
    return this.emit(line, '[ok] 已退出阅读', '', this.action('quit'));
  }

  private run(line: string, args: string[]): boolean {
    const target = clean(args[0] ?? '').toLowerCase();
    if (!target) return this.typo(line, 'run: missing operand', 'run 需要一个对象名。');
    const folder=this.files.directory(this.cwd,target);
    const normalized=folder===slots.dvd?'dvd':commandName(basename(target)).replace(/^keyboar$/,'keyboard');
    const scene=this.scene();
    const local=/[\\/:]/.test(target);
    const entry=local?this.files.lookup(this.cwd,target):undefined;
    const device=folder===slots.dvd?this.files.canRun(scene,'dvd',folder):
      (!local||!!entry?.name.endsWith('.device'))&&this.files.canRun(scene,normalized,entry?.dir);
    if(!device&&normalized!=='key')return this.typo(line,'run: '+target+': No such device','设备不存在：'+target);

    // Only a one-step command can arm the timer. A reply to a prompt may
    // also trigger a 'run' action, but never goes through this helper.
    const singleRun = (reply: string, description: string, params: string[] = []) => {
      const handled = this.emit(line, reply, description, this.action('run', normalized, params,normalized==='cup'?description:undefined));
      if (this.lastResult.accepted && !this.pending) {
        this.resetAt = playNow() + 3000;
      }
      return handled;
    };

    if (normalized === 'phone') {
      this.pending = { kind: 'phone-number' };
      return this.emit(line, '[ok] 听筒已拿起 /', '请输入电话号码后回车。', this.action('phone', 'phone'));
    }
    if (normalized === 'radio') {
      if (this.scene() !== 'Lab' && this.scene() !== 'Studio') {
        return this.emit(line, '[error] 当前场景没有收音机', '请在 Lab 或 Studio 使用 radio。');
      }
      this.pending = { kind: 'radio-frequency' };
      return this.emit(line, '[ok] 收音机已开启', 'FM', this.action('radio', 'radio'));
    }
    if (normalized === 'mic') {
      if (this.scene() !== 'Lab') {
        return this.emit(line, '[error] 麦克风只在 Lab 可用', '请先拨号回到 Lab。');
      }
      this.pending = { kind: 'mic-content' };
      return this.emit(line, '[ok] 麦克风已开启', '请输入播音内容。', this.action('mic', 'mic'));
    }
    if(normalized==='dvd'){
      const disc=this.dvdDisc;
      if(!disc)return this.emit(line,'[error] DVD','(empty)');
      return this.emit(line,'[ok] DVD',disc.name,this.action('run','dvd',[disc.name],disc.name));
    }
    if (normalized === 'player') {
      return this.emit(line,'[ok] 播放开始','唱片开始转动。',this.action('run','player'));
    }
    if (normalized === 'controller') {
      const playing = this.options.recordPlaying?.() ?? false;
      this.pending = { kind: 'controller-choice', playing };
      return this.emit(line, playing ? 'do u want to stop it？' : 'do u want to play it？',
        playing ? '输入 y/yes 停止播放，输入 n/no 取消。' : '输入 y/yes 开始播放，输入 n/no 取消。');
    }
    if (normalized === 'easel') {
      this.pending = { kind: 'easel-choice' };
      return this.emit(line, '[ok] 画架已准备', '你想要画下的内容是？请输入日记文件名。', this.action('run', 'easel'));
    }
    if (normalized === 'board') {
      const drawings=this.files.names(board).filter(name=>name!=='board');
      if (!this.boardItem||drawings.length>1) {
        this.boardUntil=0;
        this.pending = { kind: 'board-choice' };
        return this.emit(line, '[ok] 拓图板已点亮', '请输入图纸名。\n'+drawings.join('    '), this.action('run', 'board'));
      }
      const scan=this.boardItem===puzzle.dreamPaintingFile;
      const description=this.boardItem;
      const handled=singleRun('[ok] 拓图板已点亮',description,[this.boardItem]);
      if(this.lastResult.accepted)this.boardUntil=scan?Infinity:this.resetAt;
      return handled;
    }
    if (normalized === 'key') {
      if(scene!=='Room'||!(this.files.lookup(this.cwd,'key.obj')??this.files.lookup(linkRoom,'key.obj')))return this.denied(line);
      const handled=singleRun('[ok] 钥匙已使用', 'cb3-2 已解锁。');
      if(this.lastResult.accepted)this.unlockedCb32=true;
      return handled;
    }

    const descriptions: Record<string, string> = {
      light: '灯光状态已切换。',
      clock: '计时器发出一阵电子音。',
      computer: '电脑屏幕已刷新。',
      keyboard: '不是在你手中了吗？',
      cup: '杯壁还留着一点余温，水却早已凉透。\n\n现在时间比你更渴了。',
      easel: '画架已响应当前指令。',
      radio: '收音机已响应当前指令。',
    };
    return singleRun('[ok] 命令已执行', descriptions[normalized] ?? '场景对象已响应当前指令。', args.slice(1));
  }

  private mv(line: string, args: string[]): boolean {
    if (args.length < 2) return this.typo(line, 'mv: missing destination file operand', 'mv 需要源文件和目标目录。');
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
    const disc=this.scene()==='Lab'&&!bareDevice
      ?named??(!scoped?this.files.media(operand,slot):undefined):undefined;
    const file=disc?.name??operand;
    const from=bareDevice??mediaDevice(parts.at(-2)??'');
    const rackTarget=leaf==='cd-rack'||leaf==='cdrack';
    const origin=from??(['player','dvd'] as const).find(s=>this.files.loaded(s)?.name.toLowerCase()===file.toLowerCase());
    if (slot === 'player' && !/\.mp3$/i.test(file)) {
      return this.emit(line, '[error] 格式不支持', 'player 只接受 .mp3 音频文件。');
    }
    if (slot === 'dvd' && !/\.mp4$/i.test(file)) {
      return this.emit(line, '[error] 格式不支持', 'DVD 只接受 .mp4 视频文件。');
    }
    if (slot && this.files.loaded(slot)) {
      return this.emit(line, '[error] 设备已占用', `${slot} 已经放入 ${this.files.loaded(slot)?.name}。`);
    }
    const action=this.action('move',source,[target]);
    const mediaType=/\.mp4$/i.test(file)?'dvd':/\.mp3$/i.test(file)?'player':undefined;
    const onRack=parts.at(-2)??basename(this.cwd.toLowerCase());
    const caseOnly=!slot&&!origin&&mediaType&&(rackTarget||onRack==='cd-rack'||onRack==='cdrack');
    const device=slot??origin??(caseOnly?mediaType:undefined);
    if(device){
      if(!location||this.scene()!=='Lab'||!validName(file))return this.typo(line,'mv: No such file or directory','路径不存在：'+target);
      const loaded=this.files.loaded(device);
      // Short names may address the rack from the workbench. An explicit
      // path must identify that exact file, including during an eject.
      const item=slot||caseOnly?disc:loaded;
      if((scoped&&(!named||named.dir!==item?.dir))||
          (bareDevice&&this.files.directory(this.cwd,source)!==slots[device])||
          (device==='dvd'&&(!item||item.dir===location))){
        return this.typo(line,'mv: No such file or directory',source);
      }
      if(item&&!bareDevice)action.target=source.slice(0,source.length-operand.length)+item.name;
      const loose=item&&item.dir!==rack;
      const known=caseIndex(device,item?.name??file);
      if(!item&&known!==undefined&&!bareDevice)return this.typo(line,'mv: No such file or directory',source);
      const index=known??0;
      // A bare drive can still eject the GLB's unnamed demonstration disc.
      if((!rackTarget&&caseOnly&&loose)||(!slot&&!caseOnly&&
        (this.ejected.has(device)||(!bareDevice&&file.toLowerCase()!==loaded?.name.toLowerCase())))){
        return this.typo(line,'[error] No such file or directory',source);
      }
      action.media=caseOnly?{device,index,remove:!rackTarget,caseOnly:true}
        :{device,remove:!slot,index:(slot&&!loose)||rackTarget?index:undefined};
      const result=this.emit(line,'[ok] 已移动对象',source+' → '+target,action);
      if(this.lastResult.accepted){
        if(item)this.files.move(item,location);
        else if(slot||caseOnly)this.files.put(location,file);
        if(slot)this.ejected.delete(device);
        else if(!caseOnly)this.ejected.add(device);
      }
      return result;
    }
    const scene=this.scene();
    const dest=location&&this.files.transfer(location);
    if(!dest||!this.files.exists(dest))return this.typo(line,'mv: No such file or directory','路径不存在：'+target);
    if(this.locked(dest))return this.denied(line);
    const key=commandName(file)==='key';
    const fallback=key&&scene==='Lab'?binderPath:scene==='Studio'?'Studio:/easel':
      scene==='Room'?archive+'/sketchbook':undefined;
    const sourceFile=named??
      (fallback&&file===source?this.files.lookup(fallback,file):undefined);
    if(sourceFile&&this.locked(sourceFile.dir))return this.denied(line);
    if(!sourceFile||/\.device$/i.test(sourceFile.name))return this.typo(line,'mv: No such file or directory','文件不存在：'+source);
    const name=sourceFile.name;
    if((sourceFile.dir===bookshelf||dest===bookshelf)&&name.toLowerCase()===shelfHint){
      return this.emit(line,'permission denied','note67: read-only');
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
      if(sourceFile.dir===board&&this.boardItem===name&&dest!==board){
        this.boardItem='';
        this.boardUntil=0;
      }
      if(dest===board&&sourceFile.dir!==board){
        this.boardItem=name;
        this.boardUntil=0;
      }
    }
    return result;
  }

  private echo(line: string): boolean {
    const literal = noteText(line);
    if (literal === undefined) return this.typo(line, 'echo: unsupported target', '仅支持 echo <内容> > note。');
    if (this.scene() !== 'Lab') {
      return this.emit(line, 'echo: note: No such file or directory', '便签只存在于 Lab 场景。');
    }
    const text=this.setNote(literal);
    return this.emit(line, '[ok] note 已写入', text || '便签为空。');
  }

  private del(line: string, args: string[]): boolean {
    if(this.scene()!=='Room')return this.emit(line,'permission denied','del: permission denied');
    const words=deleteParts.slice(1);
    if (args.length>words.length+1||words.some((word,i)=>args[i]?.toLowerCase()!==word)) {
      return this.typo(line, 'del: unsupported target', puzzle.finalDeleteCommand);
    }
    if(args.length>words.length)return this.checkAddress(line,args[words.length]);
    this.pending = { kind: 'delete-address' };
    return this.emit(line, '[ok] 删除范围已确认', '请输入物理地址。', this.action('delete', words.join(' ')));
  }

  private checkAddress(line:string,answer:string){
    const expected=this.options.expectedPhysicalAddress?.trim()||puzzle.finalDeleteAddress;
    if(answer!==expected)return this.emit(line,'del: address mismatch','物理地址错误');
    this.pending=undefined;
    this.options.onDelete?.(answer);
    return this.emit(line,'[ok] 404 Not Found','',this.action('delete',answer));
  }

  private handlePending(line: string): boolean {
    const pending = this.pending;
    this.pending = undefined;
    if (!pending) return false;
    const answer = clean(line);

    if (pending.kind === 'phone-number') {
      if (!/^\d+$/.test(answer)) {
        this.pending = pending;
        return this.emit(line, 'phone: invalid number', '请输入数字电话号码。');
      }
      if (answer === puzzle.labPhone) {
        this.boardUntil=0;
        this.paths.Lab = SCENE_ROOT.Lab;
        this.options.select(this.options.ids.lab,'phone');
        return this.emit(line, '[ok] 已接通研究员', 'Lab:/ · 调查员号码：'+puzzle.roomPhone, this.action('phone', answer, ['connected']));
      }
      if (answer === puzzle.roomPhone) {
        this.boardUntil=0;
        this.paths.Room = SCENE_ROOT.Room;
        this.options.select(this.options.ids.room,'phone');
        return this.emit(line, '[ok] 已接通调查员', 'Room:/', this.action('phone', answer, ['connected']));
      }
      return this.emit(line, '[error] 无法接通', '未找到对应的电话号码。', this.action('phone', answer, ['busy']));
    }

    if (pending.kind === 'radio-frequency') {
      const station=tuneChannel(answer,this.tunedFrequency,this.options.expectedRadioFrequency);
      if (!station) {
        this.pending = pending;
        return this.emit(line, '[error] 频道格式错误', 'FM');
      }
      if(this.scene()==='Lab'){
        this.tunedFrequency = station.channel;
        this.radioTuned = station.tuned;
      }
      if (!station.tuned) {
        return this.emit(line, '[error] 频道错误', '我不知道自己在和谁对话。', this.action('radio', station.channel, ['noise']));
      }
      return this.emit(line, '[ok] 频道已调谐', `当前频道：${answer}`, this.action('radio', station.channel, ['tuned']));
    }

    if (pending.kind === 'mic-content') {
      if (!this.radioTuned) {
        return this.emit(line, '[error] 频道错误', '我不知道自己在和谁对话。', this.action('mic', answer, ['rejected']));
      }
      if (!isBroadcast(line,this.options.expectedMicContent)) {
        return this.emit(line, '[error] 内容错误', '我到底在说什么呢？这太蠢了！', this.action('mic', answer, ['rejected']));
      }
      this.radioTuned = false;
      this.tunedFrequency = '';
      this.boardUntil=0;
      this.paths.Studio=SCENE_ROOT.Studio;
      this.options.select(this.options.ids.studio, 'broadcast');
      return this.emit(
        line,
        '[ok] 播报内容已提交',
        '研究员说到一半，画室收音机接上了后半句。',
        this.action('mic', answer, ['broadcast']),
      );
    }

    if (pending.kind === 'controller-choice') {
      const yes = /^(y|yes)$/i.test(answer);
      if (!yes && !/^(n|no)$/i.test(answer)) {
        this.pending = pending;
        return this.emit(line, 'controller: expected y/n', '请输入 y/yes 或 n/no。');
      }
      if (!yes) return this.emit(line, '[ok] 已取消', pending.playing ? '唱片继续播放。' : '唱片未播放。');
      return this.emit(line, pending.playing ? '[ok] 播放停止' : '[ok] 播放开始',
        pending.playing ? '唱片停止旋转。' : '唱片开始转动。', this.action('run', 'controller', [pending.playing ? 'no' : 'yes']));
    }

    if (pending.kind === 'easel-choice') {
      if (!answer) {
        this.pending = pending;
        return this.emit(line, 'easel: missing diary file', '请输入日记文件名。');
      }
      const diary=this.files.lookup('Studio:/diary',answer.replace(/^draw\s+/i,'').replace(/^diary\//i,''));
      if(!this.files.exists('Studio:/easel')||!diary||diary.dir!=='Studio:/diary'||!diary.name.endsWith('.txt')){
        this.pending=pending;
        return this.emit(line,'easel: missing diary file','请输入日记文件名。');
      }
      const output=commandName(diary.name)===commandName(puzzle.dreamDiaryName)?puzzle.dreamPaintingFile:commandName(diary.name)+'.png';
      this.files.put(easelPath,output,diary.text);
      return this.emit(line, '[ok] 作画开始',diary.text||`正在绘制：${answer}`, this.action('run', 'easel', [answer],diary.text));
    }

    if (pending.kind === 'board-choice') {
      if (!answer) {
        this.pending = pending;
        return this.emit(line, 'board: missing drawing', '请输入要查看的图纸名。');
      }
      const drawing=this.files.lookup(board,answer);
      if(!drawing||drawing.dir!==board||/\.device$/i.test(drawing.name)){
        this.pending=pending;
        return this.emit(line,'board: No such file or directory','文件不存在：'+answer);
      }
      this.boardItem = drawing.name;
      this.boardUntil=Infinity;
      return this.emit(
        line,
        '[ok] 图纸已放置',
        drawing.name,
        {...this.action('run', 'board', [drawing.name]),placingDrawing:true},
      );
    }

    if (pending.kind === 'easel-return') {
      const yes = /^(y|yes)$/i.test(answer);
      if (!yes && !/^(n|no)$/i.test(answer)) {
        this.pending = pending;
        return this.emit(line, 'expected y/n', '请输入 y/yes 或 n/no。');
      }
      if (yes) {
        // Looking at an unfiled work must not copy it to the mirrored inventory.
        this.paths.Room=this.album;
        this.options.select(this.options.ids.cabinet,'painting');
      }
      const body=yes?'这是刚才的画，但是好像已经过去，很多年了':'道具已回到原位。';
      return this.emit(line,yes?'[ok] 返回调查员房间':'[ok] 阅读结束',body,
        this.action('read','easel',[yes?'return-room':'close'],yes?body:undefined));
    }

    if (pending.kind === 'delete-address') {
      if (!answer) {
        this.pending = pending;
        return this.emit(line, 'del: missing physical address', '请输入物理地址。');
      }
      this.pending=pending;
      return this.checkAddress(line,answer);
    }

    return false;
  }
}
