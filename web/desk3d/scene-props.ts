import { playNow } from './play-clock.ts';
import { PUZZLE_CONFIG as puzzle } from './puzzleConfig.ts';
import room from './room-script.json' with {type:'json'};
import lab from './lab-script.json' with {type:'json'};
import * as T from 'three';
import { BUTTON_MS, CONTACT } from './motor-controller.ts';
import { recordMode } from './record-mode.ts';
import { CASE_MS, CaseTransfer, cases } from './media-case.ts';
import { mediaDevice } from './media-slot.ts';
import { OpticalDrive } from './optical-drive.ts';
import { Turntable } from './turntable.ts';
import { shelfDrawer, shelfNotes } from './shelf-path.ts';
import { drink } from './desk-motion.ts';
import { DISSOLVE_MS,SETTLE_MS,type CarriedPainting } from './archive-painting.ts';
import { archive,archiveDiaryPath,linkRoom,cabinetAt } from './room-files.ts';
import { fileDrawing } from './archive-transfer.ts';
import type { LockCue } from './archive-lock.ts';
import { drawing } from './artwork.ts';
import { loosePrint } from './loose-print.ts';
import { shotIndex } from './shots.ts';
import type { StudioSequence,TurnPage } from './studio-motion.ts';
import type { BookReading } from './book-binding.ts';
import { diaryPath,easelPath,folioPath } from './studio-files.ts';
import type { Stage } from './stage';
import type { SceneAction, SceneActionResult } from './scene-command-bus';
import {
  angle,
  cardTiming,
  present,
  ramp,
  slide,
  type Motion,
} from './prop-motion.ts';

type Animation = {
  start: number;
  duration: number;
  step: Motion;
  done?: (now:number) => void;
};

type ActiveRead = {
  key: string;
  motion: Motion;
  progress: number;
  frame?:()=>void;
  returning: boolean;
  auto: boolean;
  duration:number;
  returnAt:number;
  finish?:()=>void;
  onDock?:()=>void;
  volumeDir?:string;
  book?:{dir:string;page:number;name:string;turn:TurnPage;close?:()=>StudioSequence};
  rest?:number;
};

function firstObject(stage: Stage, key: string, index = 0): T.Object3D | undefined {
  return stage.interactive.get(key)?.[index];
}

function cabinetKey(target?: string): string | undefined {
  const match = /^cb[1-4]-[1-5]$/i.exec(target ?? '');
  return match ? `drawer:${match[0].toLowerCase()}` : undefined;
}

/**
 * Runtime animation adapter for the scene hierarchy retained by stage.ts.
 * It deliberately owns transforms only while an item is being inspected.
 */
export class ScenePropController {
  private stage?: Stage;
  private animation?: Animation;
  private activeRead?: ActiveRead;
  private pageTurn?:{sequence:StudioSequence;closeAfter?:()=>void};
  private drawers = new Map<T.Object3D,{motion:Motion,amount:number,time:number}>();
  private selectedDrawer?:T.Object3D;
  private unlocking=false;
  readonly turntable = new Turntable();
  private receiver = 0;
  private receiverTarget = 0;
  private receiverTime = 0;
  private darkSince?:number;
  private refreshStart?:number;
  onReturn?:(key:string)=>void;
  onVolumeLift?:(action:SceneAction)=>void;
  onLockCue?:(cue:LockCue)=>void;
  onDrawerOpened?:()=>void;

  get viewing(){return !!this.activeRead}
  get openBook(){return this.activeRead?.book?.dir}
  get volumeDir(){return this.activeRead?.volumeDir}
  get holdingStudioBook(){
    const key=this.activeRead?.key;
    return !!this.stage?.studio&&(key==='diary'||key==='sketchbook');
  }
  get receiverOut(){return !!(this.receiver||this.receiverTarget)}
  get receiverRaised(){return this.receiver===1&&this.receiverTarget===1}
  get returning(){return !!this.filing?.leaving||!!this.activeRead?.returning || (this.receiver>0&&!this.receiverTarget)}
  // Continuous playback and a held inspection leave the prompt available.
  get executing(){
    return !!this.animation||this.awaitingPaintingKey||this.returning||this.refreshStart!==undefined||
      this.dvd.busy||this.turntable.swapping||!!this.shelf;
  }
  get autoReturning(){return this.returning||!!this.activeRead?.auto}

  // Finish any remaining lift before moving the eye toward the held sheet.
  leaveWithPainting():CarriedPainting|undefined{
    const read=this.activeRead;
    const exit=this.stage?.studio?.depart();
    if(!read||!exit)return;
    read.returning=true;
    const from=read.progress,remaining=(1-from)*read.duration;
    const push=2720;
    let raised=false;
    this.animate(remaining+push,t=>{
      const ms=t*(remaining+push);
      if(ms<remaining)read.motion(from+ms/read.duration);
      else{
        if(!raised){read.motion(1);raised=true}
        exit.step((ms-remaining)/push);
      }
    },()=>{this.activeRead=undefined});
    return {canvas:exit.canvas,pigment:exit.pigment};
  }

  private albumRead(album:NonNullable<Stage['album']>,page?:number,name=''):ActiveRead{
    const {step,duration}=album.route();
    const turn:TurnPage=(file,backwards)=>{
      const bitmap=drawing(file);
      if(bitmap)return album.turn(bitmap,backwards);
    };
    return {key:'archive',motion:step,progress:album.progress,returning:false,
      book:page===undefined?undefined:{dir:archive+'/sketchbook',page,name,turn},
      rest:page===undefined?0:album.raised,
      auto:false,duration,returnAt:Infinity,finish:()=>album.holding?album.display():album.reset()};
  }

  private drawerWait(drawer:T.Object3D){
    this.selectDrawer(drawer);
    // Do not lift through the cabinet roof on a nested cd or a quick cat.
    return (1-this.drawers.get(drawer)!.amount)*650;
  }

  private liftAlbum(album:NonNullable<Stage['album']>,picture?:string,page?:number){
    const wait=this.drawerWait(album.drawer);
    const from=album.progress,to=picture?1:album.raised;
    if(to===from)return;
    const read=this.albumRead(album,page,picture);
    if(picture){
      const canvas=drawing(picture);
      album.display(canvas?{canvas,pigment:1}:undefined);
      this.activeRead=read;
    }
    const duration=(to-from)*album.total;
    this.animate(wait+duration,t=>{
      const ms=Math.max(0,t*(wait+duration)-wait);
      read.progress=T.MathUtils.lerp(from,to,Math.min(1,ms/duration));
      read.motion(read.progress);
    });
  }

  private stowAlbum(onDock?:()=>void){
    const album=this.stage?.album;
    if(!album?.holding||this.activeRead&&this.activeRead.key!=='archive')return;
    const read=this.activeRead??=this.albumRead(album);
    read.rest=0;
    read.onDock=onDock;
    this.closeRead();
  }

  private stowDiary(onDock?:()=>void){
    const diary=this.stage?.journal;
    if(!diary?.holding)return;
    // Shut the current spread first. A directory exit then reverses the
    // pickup, even when the caller is already waiting for a camera change.
    if(this.activeRead){
      this.activeRead.onDock=()=>this.stowDiary(onDock);
    }else{
      const {step,duration}=diary.route();
      this.activeRead={key:'diary',motion:step,progress:diary.progress,returning:false,
        auto:false,duration,returnAt:Infinity,onDock};
    }
    this.closeRead();
  }

  private cabinetDirectory(stage:Stage,action:SceneAction):SceneActionResult|undefined{
    const album=stage.album,diary=stage.journal;
    const toAlbum=action.cwd===archive+'/sketchbook';
    if(album?.holding&&!toAlbum){
      this.stowAlbum(()=>this.cabinetDirectory(stage,action));
    }else if(diary?.holding&&action.cwd!==archiveDiaryPath){
      this.stowDiary(()=>this.cabinetDirectory(stage,action));
    }else if(album&&toAlbum){
      this.liftAlbum(album);
    }else if(diary&&action.cwd===archiveDiaryPath){
      const wait=this.drawerWait(diary.drawer);
      const {step,duration}=diary.route();
      this.animate(wait+duration,t=>step(T.MathUtils.clamp((t*(wait+duration)-wait)/duration,0,1)));
    }else return this.moveDrawer(action.target);
  }

  private resumeArrival?:()=>void;
  private cancelArrival?:()=>void;
  get awaitingPaintingKey(){return !!this.resumeArrival}
  advancePainting(){
    const advance=this.resumeArrival;
    if(!advance)return false;
    this.resumeArrival=undefined;
    advance();
    return true;
  }
  private centrePainting(blend:Motion,pose:Motion,finish:()=>void,reset:()=>void){
    pose(0);
    this.animate(DISSOLVE_MS,t=>blend(ramp(t)),()=>{
      // Remain at the outgoing Studio framing until a fresh keypress.
      this.resumeArrival=()=>this.animate(SETTLE_MS,pose,()=>{
        this.cancelArrival=undefined;
        finish();
      });
    });
    this.cancelArrival=()=>{
      this.resumeArrival=undefined;
      blend(1);
      reset();
    };
  }

  private showPrint(stage:Stage,art:CarriedPainting,blend?:Motion,settled?:()=>void){
    const x=stage.shelf?.readingPosition??(stage.id===shotIndex(14)?-.49:.55);
    const print=loosePrint(stage.scene,stage.camera,art,x);
    if(!blend){
      const result=this.sequence(print,'print');
      this.activeRead!.frame=print.frame;
      return result;
    }
    this.centrePainting(blend,t=>print.arrive(ramp(t)),()=>{
      this.activeRead={key:'print',motion:print.step,progress:1,returning:false,auto:false,
        duration:print.duration,returnAt:Infinity,finish:print.finish,frame:print.frame};
      settled?.();
    },print.finish);
  }

  arriveWithPainting(art:CarriedPainting,blend:Motion,page=0,name='',settled?:()=>void){
    const stage=this.stage,album=stage?.album;
    if(!stage||!album){blend(1);settled?.();return}
    this.selectDrawer(album.drawer);
    if(page<0){
      this.showPrint(stage,art,blend,settled);
      return;
    }
    album.display(art);
    this.centrePainting(blend,t=>album.arrive(DISSOLVE_MS+t*SETTLE_MS),()=>{
      this.activeRead=this.albumRead(album,page,name);
      settled?.();
    },album.reset);
  }

  private filing?:{cancel:()=>void;leaving:boolean};
  private filePicture(stage:Stage,album:NonNullable<Stage['album']>,action:SceneAction){
    const target=firstObject(stage,'drawer:'+cabinetAt(linkRoom));
    if(!target||this.animation||this.activeRead)return {handled:false,reply:'[busy]'};
    // Borrow the exact drawer tracks, including any partial extension from a
    // quick cd. No second slide can overwrite the choreography in update().
    const borrow=(node:T.Object3D)=>{
      const track=this.drawers.get(node)??{motion:slide(node),amount:0,time:0};
      this.drawers.delete(node);
      if(this.selectedDrawer===node)this.selectedDrawer=undefined;
      return track;
    };
    const source=borrow(album.drawer);
    const destination=borrow(target);
    const keepBook=action.cwd===action.paper!.from;
    const keepSource=keepBook||action.cwd===archive;
    const canvas=drawing(action.paper!.name);
    album.display(canvas?{canvas,pigment:1}:undefined);
    const seq=fileDrawing(stage.camera,album,target,source,destination,keepBook,keepSource);
    this.filing={cancel:seq.cancel,leaving:false};
    this.animate(seq.duration,seq.step,now=>{
      const leaving=this.filing?.leaving;
      this.filing=undefined;
      if(keepSource){
        source.amount=1;
        source.time=now;
        this.drawers.set(album.drawer,source);
        this.selectedDrawer=album.drawer;
      }
      if(leaving)this.stowAlbum();
    });
  }
  private cancelFiling(){
    if(!this.filing)return;
    this.filing.cancel();
    this.filing=undefined;
    this.animation=undefined;
  }

  returnToRest(keepReceiver=false){
    if(this.filing){this.filing.leaving=true;return}
    if(!this.cancelArrival)this.stowAlbum();
    this.stowDiary();
    if(this.activeRead&&!this.activeRead.returning)this.closeRead();
    if(!keepReceiver&&this.receiverTarget)this.hang();
  }
  private hang(){
    this.receiverTarget=0;
    this.receiverTime=playNow();
    if(!this.receiver&&!this.activeRead)this.stage?.setInteractiveLive(false);
  }
  readonly dvd = new OpticalDrive();
  private shelf?:{route:CaseTransfer,start:number};

  resetFiles(){
    this.unlocking=false;
    this.endTurn();
    this.cancelFiling();
    if(this.cancelArrival){this.cancelArrival();this.animation=undefined}
    this.cancelArrival=undefined;
    if(this.activeRead){
      this.activeRead.motion(0);
      this.activeRead.finish?.();
    }else if(this.animation){
      if(this.stage?.studio){
        this.animation.step(1);
        this.animation.done?.(playNow());
      }else this.animation.step(0);
    }
    this.stage?.album?.reset();
    this.stage?.journal?.reset();
    this.stage?.padlock?.settle();
    this.stage?.studio?.reset();
    this.stage?.portableRadio?.reset();
    this.activeRead=this.animation=undefined;
    for(const {motion} of this.drawers.values())motion(0);
    this.drawers.clear();
    this.selectedDrawer=undefined;
    this.shelf?.route.dispose();
    this.shelf=undefined;
    this.dvd.reset();
    this.turntable.reset();
    this.receiverTarget=this.receiver=0;
    this.stage?.setReceiverMotion?.(0);
    if(this.refreshStart!==undefined)this.stage?.refreshScreen(1);
    this.refreshStart=undefined;
    this.stage?.exposeRack?.(false);
    this.stage?.setInteractiveLive(false);
  }

  attach(stage: Stage) {
    this.unlocking=false;
    this.endTurn();
    this.cancelFiling();
    this.cancelArrival?.();
    this.cancelArrival=undefined;
    if (this.receiver) this.stage?.setReceiverMotion(0);
    if (this.activeRead) {
      this.activeRead.motion(0);
      this.finishRead();
    }
    if(this.refreshStart!==undefined)this.stage?.refreshScreen(1);
    this.refreshStart=undefined;
    this.stage?.album?.reset();
    this.stage?.journal?.reset();
    this.stage?.padlock?.settle();
    // The Room keeps its meshes when the camera turns back to the desk.
    this.selectDrawer();
    if(stage!==this.stage){
      for(const drawer of this.drawers.values())drawer.motion(0);
      this.drawers.clear();
      this.darkSince=undefined;
    }
    if(stage!==this.stage){
      const rack=firstObject(stage,'M-091');
      if(this.shelf){
        this.shelf.route.bind(rack);
        if(!rack)this.shelf=undefined;
      }
      this.dvd.bindRack(rack);
      this.turntable.bindRack(rack);
    }
    this.stage = stage;
    this.animation = undefined;
    this.activeRead = undefined;
    this.turntable.bind(firstObject(stage, 'M-089'));
    this.receiverTarget = this.receiver = 0;
    this.dvd.bind(firstObject(stage,'M-075'),true);
    stage.setInteractiveLive(false);
  }

  update(now: number): boolean {
    const lamp=this.stage?.deskLamp;
    const adapting=!!lamp?.off&&this.darkSince!==undefined;
    if(adapting&&lamp){
      lamp.adaptation=ramp(now-this.darkSince!,260,4450);
      if(lamp.adaptation>=1)this.darkSince=undefined;
    }
    const refreshing=this.refreshStart!==undefined;
    if(refreshing){
      const t=T.MathUtils.clamp((now-this.refreshStart!)/1050,0,1);
      this.stage?.refreshScreen(t);
      if(t>=1)this.refreshStart=undefined;
    }
    this.activeRead?.frame?.();
    if(this.activeRead&&now>=this.activeRead.returnAt){
      this.onReturn?.(this.activeRead.key);
      this.closeRead(now);
    }
    let sliding=false;
    for(const [node,drawer] of this.drawers){
      const lock=this.stage?.padlock;
      if(this.unlocking&&(node===lock?.source||node===lock?.drawer))continue;
      const target=node===this.selectedDrawer?1:0;
      if(target&&drawer.amount===1)continue;
      const step=Math.max(0,now-drawer.time)/650;
      drawer.time=Math.max(drawer.time,now);
      drawer.amount=target?Math.min(1,drawer.amount+step):Math.max(0,drawer.amount-step);
      drawer.motion(ramp(drawer.amount));
      const diary=this.stage?.journal;
      if(diary?.drawer===node)diary.reveal(drawer.amount>0);
      sliding=true;
      if(drawer.amount===0&&!target)this.drawers.delete(node);
    }
    const lifting = this.receiver !== this.receiverTarget;
    if (lifting && this.stage) {
      const step = Math.max(0, now - this.receiverTime) / 1000;
      this.receiverTime = Math.max(this.receiverTime, now);
      this.receiver = this.receiverTarget ? Math.min(1,this.receiver+step) : Math.max(0,this.receiver-step);
      this.stage.setReceiverMotion(this.receiver);
      if (!this.receiver && !this.activeRead) this.stage.setInteractiveLive(false);
    }
    const animation = this.animation;
    if (animation) {
      const t = T.MathUtils.clamp((now - animation.start) / animation.duration, 0, 1);
      animation.step(t);
      if (t >= 1) {
        this.animation = undefined;
        animation.done?.(now);
      }
    }
    const turning = this.turntable.update(now);
    if(this.turntable.ejected&&!this.turntable.swapping)this.turntable.syncSlot(true);
    // The spindle is hidden while playing. Only the tray and key need a full
    // frame rate. The rack invalidates the display on each second boundary.
    const optical = this.dvd.busy;
    this.dvd.update(now);
    if(this.dvd.ejected&&!this.dvd.busy)this.dvd.syncSlot(true);
    const shelf=this.shelf;
    if(shelf){
      const ms=Math.max(0,now-shelf.start);
      shelf.route.update(ms,undefined,true);
      if(ms>=CASE_MS.closed)this.shelf=undefined;
    }
    this.stage?.exposeRack?.(!!this.shelf||this.turntable.movingCase||this.dvd.movingCase);
    return adapting || refreshing || sliding || lifting || !!animation || turning || optical || !!shelf;
  }

  private animate(duration: number, step: Motion, done?: (now:number) => void) {
    this.animation = { start: playNow(), duration, step, done };
  }

  private finishRead() {
    this.activeRead?.finish?.();
    if(!this.receiverOut)this.stage?.setInteractiveLive(false);
    this.activeRead = undefined;
  }

  private endTurn(){
    this.pageTurn?.sequence.finish?.();
    this.pageTurn=undefined;
  }

  private turnPage(action:SceneAction,book:NonNullable<ActiveRead['book']>){
    const name=action.paper?.name??action.target!;
    const page=action.bookPage!;
    if(book.name===name)return;
    const sequence=book.turn(name,page<book.page);
    book.name=name;
    book.page=page;
    if(!sequence)return;
    this.pageTurn={sequence};
    this.animate(sequence.duration,sequence.step,()=>{
      const close=this.pageTurn?.closeAfter;
      this.endTurn();
      close?.();
    });
  }

  private present(key: string, index = 0, orientation = angle('x', 0), auto = false, body?:string): SceneActionResult {
    const stage = this.stage;
    const book=body!==undefined?stage?.notebook:undefined;
    const object = book?.root??(stage && firstObject(stage, key, index));
    if (!stage || !object) {
      return { handled: false, reply: '[error] 当前场景没有这个对象', description: `未找到可交互对象：${key}` };
    }
    if(this.animation||this.activeRead)return {handled:false,reply:'[busy]',description:room.putBackFirst};
    const isCup=key==='cup';
    // Lift the wide frame above the handle of the mug before moving left.
    const lift=key==='filed-card'?.24:key==='card'?.225:key==='photo1'?.286:key==='photo2'?.242:(key==='key'&&stage.album ? .31 : 0);
    const side=key==='photo2'||key==='card'?-1:1;
    const pose=angle('z',.027*side).multiply(angle('y',-.119*side))
      .multiply(angle('x',-.056)).multiply(orientation);
    book?.take(key,body??'');
    const offset=stage.album&&(key==='lock'||key==='key'||key==='filed-card')?.55:stage.shelf?.readingPosition;
    const motion=isCup&&auto?drink(object,stage.camera):present(object,stage.camera,pose,book?.open,true,.74,true,lift,offset,
      key==='key'&&(stage.shelf?.boxOpen||stage.album)?'key':undefined);
    if(!book&&key!=='filed-card')stage.setInteractiveLive(true,object);
    const duration=isCup&&auto?2020:book?1650:key==='card'||key==='filed-card'?cardTiming.inspect:1340;
    const read:ActiveRead={key,motion,progress:0,returning:false,auto,duration,returnAt:Infinity,finish:book?.restore};
    this.activeRead=read;
    this.animate(duration,t=>{read.progress=t;motion(t)},now=>{if(auto)read.returnAt=now+(isCup?puzzle.cupHoldMs:3000)});
    const hint=lab.heldArchive;
    return {reply:'[ok] 对象已移至镜头前',description:auto||isCup?'':hint};
  }

  private closeRead(now=playNow()):SceneActionResult{
    const active=this.activeRead;
    if(!active)return {reply:'[ok] 已退出阅读'};
    if(!active.returning){
      active.returning=true;
      active.returnAt=Infinity;
      if(this.pageTurn){
        this.pageTurn.closeAfter=()=>{active.returning=false;this.closeRead()};
        return {reply:'[ok] 已退出阅读'};
      }
      const from=active.progress;
      const to=Math.min(from,active.rest??0);
      const close=from===1?active.book?.close?.():undefined;
      this.animation={start:now,duration:close?.duration??Math.max(1,active.duration*(from-to)),
        step:close?.step??(t=>active.motion(T.MathUtils.lerp(from,to,t))),done:()=>{
          this.finishRead();
          active.onDock?.();
        }};
    }
    return {reply:'[ok] 已退出阅读',description:active.book?'':'道具正在沿原路径返回原位。'};
  }

  private selectDrawer(node?:T.Object3D){
    // One track per physical drawer. Reuse its closed pose when reversing
    // or re-entering a directory before the slide has finished.
    if(this.selectedDrawer===node)return;
    const time=playNow();
    if(this.selectedDrawer)this.drawers.get(this.selectedDrawer)!.time=time;
    this.selectedDrawer=node;
    if(!node)return;
    const current=this.drawers.get(node);
    if(current)current.time=time;
    else this.drawers.set(node,{motion:slide(node),amount:0,time});
  }

  private moveDrawer(target?: string): SceneActionResult | undefined {
    const stage = this.stage;
    const key = cabinetKey(target);
    // Room drawer roots are already the sliding nodes. Lab M-083 belongs
    // to BookshelfView so an open binder and the drawer cannot overlap.
    const drawer=stage&&key?firstObject(stage,key):undefined;
    this.selectDrawer(drawer);
    if(!drawer)return;
    return {
      reply: '[ok] 抽屉已打开',
      description: `${target} 抽屉沿滑轨拉出。`,
    };
  }

  private sequence(seq:StudioSequence,key?:string,auto=false){
    const {step,duration,finish}=seq;
    if(!key){
      this.animate(duration,step,finish);
      return;
    }
    const read:ActiveRead={key,motion:step,progress:0,returning:false,auto,duration,returnAt:Infinity,finish};
    this.activeRead=read;
    this.animate(duration,t=>{read.progress=t;step(t)},now=>{if(auto)read.returnAt=now+3000});
    return {reply:'[ok] 对象已移至镜头前'};
  }

  private openPage(action:SceneAction,key:string,seq:BookReading){
    const result=this.sequence(seq,key);
    this.activeRead!.book={dir:action.cwd,page:action.bookPage!,name:action.target!,turn:seq.turnTo,close:seq.close};
    return result;
  }

  private studioAction(action:SceneAction,studio:NonNullable<Stage['studio']>):SceneActionResult|undefined{
    const {kind,target='',args=[],paper,cwd}=action;
    const prepare=kind==='run'&&target==='easel'&&!args.length;
    if(kind==='change-directory'||prepare){
      if(this.activeRead?.book||(prepare&&this.holdingStudioBook)){
        if(!this.activeRead)return;
        this.activeRead.onDock=()=>this.studioAction(action,studio);
        this.closeRead();
        return;
      }
      // Clear the physical sightline without changing the shell's path.
      if(prepare)studio.preparePaper(true);
      const sequence=studio.directory(prepare?easelPath:cwd);
      if(sequence)this.sequence(sequence);
    }else if(kind==='move'&&paper){
      this.sequence(studio.transfer(paper));
    }else if(kind==='run'&&target==='easel'){
      if(args.length)this.sequence(studio.paint(paper?.name));
    }else if(kind==='read'){
      if(target==='easel'&&args.length)return args[0]==='close'?this.closeRead():undefined;
      if(action.bookPage!==undefined){
        const key=cwd===diaryPath?'diary':'sketchbook';
        return this.openPage(action,key,studio.readBook(key,target));
      }
      if(target!=='easel'&&paper?.from===folioPath)
        return this.sequence(studio.readBook('sketchbook',paper.name),'sketchbook');
      if(target==='easel'||paper)return this.sequence(studio.readPaper(paper),target);
      if(target==='diary'||cwd===diaryPath&&target.endsWith('.txt'))
        return this.sequence(studio.readBook('diary',target),'diary');
      if(target==='sketchbook')return this.sequence(studio.readBook('sketchbook',target),'sketchbook');
    }else if(kind==='run'&&(target==='diary'||target==='sketchbook')){
      return this.sequence(studio.readBook(target,target),target,true);
    }
  }

  releaseLock(withKey:boolean){
    const lock=this.stage?.padlock;
    if(!lock||this.executing||this.viewing||this.receiverOut)return false;
    const play=(cue:LockCue)=>this.onLockCue?.(cue);
    if(!withKey){
      const seq=lock.release(false,play);
      this.animate(seq.duration,seq.step,seq.finish);
      return true;
    }
    // Reuse the tracks' original closed transforms, even on a half-open
    // cb2-2. A reset can therefore rewind either rail at any point.
    const wait=this.drawerWait(lock.source);
    const source=this.drawers.get(lock.source)!;
    const initial=source.amount;
    this.selectDrawer(lock.drawer);
    const target=this.drawers.get(lock.drawer)!;
    this.unlocking=true;
    let entered=false,started=false;
    const seq=lock.release(true,play,(a,b)=>{
      source.motion(source.amount=a);
      target.motion(target.amount=b);
      this.stage?.journal?.reveal(b>0);
      // State changes must not depend on audio cues, which can be skipped.
      if(b===1&&!entered){
        entered=true;
        this.onDrawerOpened?.();
      }
    });
    const total=wait+seq.duration;
    this.animate(total,t=>{
      const elapsed=t*total;
      if(elapsed<wait){
        source.amount=initial+elapsed/650;
        source.motion(ramp(source.amount));
      }else{
        if(!started){source.motion(1);started=true}
        seq.step((elapsed-wait)/seq.duration);
      }
    },()=>{
      seq.finish?.();
      this.unlocking=false;
      this.drawers.delete(lock.source);
    });
    return true;
  }

  private run(target = '', args: string[] = []): SceneActionResult | undefined {
    const stage = this.stage;
    if (!stage) return undefined;
    const key = target.toLowerCase();
    if (key === 'light' && stage.deskLamp) {
      const lamp=stage.deskLamp;
      lamp.off=!lamp.off;
      lamp.adaptation=lamp.off?0:1;
      this.darkSince=lamp.off?playNow():undefined;
      return {reply:lamp.off?'[ok] 台灯已关闭':'[ok] 台灯已点亮'};
    }
    if(key==='cup'&&firstObject(stage,'cup'))return this.present('cup',0,angle('x',0),true);
    if(key==='key'&&stage.padlock)return {handled:this.releaseLock(true)};
    if (key === 'controller'||key==='player') {
      const mode=recordMode(args[0]??(key==='player'?'play':''));
      if(!mode)return;
      if(mode!=='stop'&&this.turntable.ejected&&!this.turntable.swapping)this.turntable.syncSlot(true);
      const now=playNow();
      const pressing=key==='controller'&&stage.rack?.pressMotor(mode,now);
      this.turntable.setMode(mode,now,pressing?BUTTON_MS*CONTACT:0);
      return {handled:true};
    }
    if (key === 'dvd') {
      if (!this.dvd.available) {
        return {
          handled: false, reply: '[error] 当前场景没有 DVD 播放机',
          description: lab.wrongView,
        };
      }
      if(this.dvd.ejected&&!this.dvd.busy)this.dvd.syncSlot(true);
      this.dvd.play();
      return {
        reply: '[ok] DVD 播放开始',
        description: '播放键按下，右侧数码屏显示剩余时长。',
      };
    }
    if (key === 'computer') {
      this.refreshStart=playNow();
      return { reply: '[ok] 屏幕已刷新', description: '电脑从上到下完成一次扫描刷新。' };
    }
    return undefined;
  }

  handleAction(action: SceneAction): SceneActionResult | void {
    const stage = this.stage;
    if (!stage) return;
    const book=this.activeRead?.book;
    if(action.kind==='read'&&book&&book.dir===action.cwd&&action.bookPage!==undefined){
      return this.turnPage(action,book);
    }
    if (action.kind === 'quit') {
      if(action.target==='easel'&&stage.studio){
        stage.studio.preparePaper(false);
        const restore=stage.studio.directory(action.cwd);
        if(restore)this.sequence(restore);
        return;
      }
      if (action.target === 'phone') {
        this.hang();
        return;
      }
      if (action.target) return;
      if(this.activeRead?.volumeDir)this.activeRead.onDock=undefined;
      return this.closeRead();
    }
    if(action.kind==='change-directory'&&action.args?.[0]==='reopen'){
      const reopen={...action,args:[]};
      if(stage.album?.holding&&action.cwd===archive+'/sketchbook'){
        this.stowAlbum(()=>this.cabinetDirectory(stage,reopen));
        return;
      }
      if(stage.journal?.holding){
        this.stowDiary(()=>this.cabinetDirectory(stage,reopen));
        return;
      }
      if(stage.studio&&this.activeRead?.book){
        this.activeRead.onDock=()=>this.studioAction(reopen,stage.studio!);
        this.closeRead();
        return;
      }
    }
    if(stage.studio&&action.scene==='Studio'&&(
      action.kind==='read'||action.kind==='move'||action.kind==='change-directory'||
      action.kind==='run'&&['easel','diary','sketchbook'].includes(action.target??''))){
      return this.studioAction(action,stage.studio);
    }
    if (action.kind === 'read') {
      const target = (action.target ?? '').toLowerCase();
      if(action.cwd===archiveDiaryPath&&action.bookPage!==undefined&&stage.journal){
        return this.openPage(action,'diary',stage.journal.read(action.target!));
      }
      if(action.loosePrint&&action.paper){
        const canvas=drawing(action.paper.name);
        if(canvas)return this.showPrint(stage,{canvas,pigment:1});
        return;
      }
      if(action.scene==='Room'&&action.paper&&stage.album){
        this.liftAlbum(stage.album,action.paper.name,action.bookPage);
        return;
      }
      if(stage.notebook&&shelfNotes.includes(target)){
        return this.present(target,0,angle('x',0),false,action.description??'');
      }
      if (/^photo1(?:\.(?:png|txt))?$/i.test(target)) return this.present('photo1');
      if (/^photo2(?:\.(?:png|txt))?$/i.test(target)) return this.present('photo2');
      if (target === 'card' || target === 'card.txt') return this.present(action.cwd===linkRoom?'filed-card':'card',0,angle('x',Math.PI/2));
      if(target==='cup')return this.present('cup');
      if (target === 'easel' && action.args?.[0]==='close') return this.closeRead();
      if(action.scene==='Studio'&&action.cwd===folioPath&&/\.(?:png|jpe?g|webp)$/i.test(target)){
        return this.present('sketchbook',0,angle('x',.18));
      }
      if(stage.volumes&&/^x\d\d-y\d\d-\d+$/i.test(target)){
        const previous=this.activeRead;
        if(previous&&previous.volumeDir===action.cwd&&!this.animation&&!previous.returning){
          // The batched shelf has only one vacant slot at a time. Fill the old
          // slot and release its geometry before lifting the next binding.
          if(previous.key!==target){
            previous.onDock=()=>{
              this.handleAction(action);
              if(this.activeRead?.key===target)this.onVolumeLift?.(action);
            };
            this.closeRead();
          }
          return {handled:true};
        }
        if(this.animation||this.activeRead)return {handled:false,reply:'[busy]',description:room.putBackFirst};
        const lifted=stage.volumes.take(target,stage.camera,stage.shelf!.readingPosition);
        if(!lifted)return; // An externally added text can lack a physical counterpart.
        const {motion,restore}=lifted,duration=1530;
        const read:ActiveRead={key:target,volumeDir:action.cwd,motion,progress:0,returning:false,auto:false,
          duration,returnAt:Infinity,finish:restore};
        this.activeRead=read;
        this.animate(duration,t=>{read.progress=t;motion(t)});
        return {description:lab.heldArchive};
      }
      if (target === 'key' || target === 'key.obj') return this.present('key', 0, angle('x', Math.PI / 2));
      if((target==='lock'||target==='lock.obj')&&stage.padlock?.lock.visible)return this.present('lock');
      if (target === 'box'&&!stage.shelf?.boxOpen) return this.present('box', 0, angle('x', Math.PI / 2));
      if (target === 'papers') return this.present('papers', 0, angle('x', Math.PI / 2));
      return;
    }
    if (action.kind === 'change-directory') {
      const target = action.target?.toLowerCase();
      if (target === 'dvd' || target === 'cd-player' || target === 'cdplayer') {
        return {
          reply: '[ok] 已打开 DVD 目录',
          description: 'DVD 托盘目录已打开，可使用 mv <文件>.mp4 dvd。',
        };
      }
      if(action.scene==='Room')return this.cabinetDirectory(stage,action);
      if(action.cwd===shelfDrawer)return {
        reply:'[ok] 抽屉已打开',description:'cb2-2 单层金属抽屉沿滑轨拉出。',
      };
      return;
    }
    if (action.kind === 'phone') {
      // The departing desk keeps the handset live until attach() retires it.
      // Do not restart a lift if the number was typed unusually quickly.
      if(action.args?.[0]==='connected'||action.args?.[0]==='busy')return;
      this.receiverTarget = action.target === 'phone' ? 1 : 0;
      this.receiverTime=playNow();
      if (this.receiverTarget) stage.setInteractiveLive(true);
      else if(!this.receiver&&!this.activeRead)stage.setInteractiveLive(false);
      return;
    }
    if (action.kind === 'run') {
      return this.run(action.target, action.args);
    }
    if (action.kind === 'move') {
      if(stage.album&&action.scene==='Room'&&action.paper?.to===linkRoom)
        return this.filePicture(stage,stage.album,action);
      const target = (action.args?.[0] ?? '').toLowerCase().split(/[\\/]/).filter(Boolean).at(-1) ?? '';
      const device=action.media?.device??mediaDevice(target);
      if(device){
        const dvd=device==='dvd',remove=!!action.media?.remove;
        const index=action.media?.index;
        const rack=firstObject(stage,'M-091');
        if(!(dvd?this.dvd.available:this.turntable.available))
          return {handled:false,reply:'[error] '+device,description:lab.wrongView};
        const blocked={handled:false,reply:'[busy]',description:device};
        if(this.dvd.busy||this.turntable.swapping||this.shelf)return blocked;
        const route=rack&&index!==undefined&&cases(rack,device)[index]
          ?new CaseTransfer(device,index,action.media?.caseOnly?!remove:remove,this.turntable.onCaseSound):undefined;
        route?.bind(rack);
        const now=playNow();
        if(action.media?.caseOnly){
          if(!route)return {handled:false,reply:'[error] cd-rack'};
          this.shelf={route,start:now};
          route.update(0,undefined,true);
          return {reply:'[ok] 已移动对象'};
        }
        const ok=dvd?(remove?this.dvd.eject(now,route):this.dvd.load(now,route))
          :this.turntable.transfer(remove,now,route);
        if(!ok)return blocked;
        if(remove)return {reply:'[ok] 已移出 '+(dvd?'DVD':'player'),description:action.target+' → '+action.args?.[0]};
        return dvd?{reply:'[ok] 已放入 DVD',description:'托盘弹出，光盘落入中心槽，托盘收回。'}
          :{reply:'[ok] 已放入 player',description:'唱臂让开后，黑胶沿中轴落到唱盘。'};
      }
      if (target.includes('sketchbook')) {
        return { reply: '[ok] 已放入 sketchbook', description: '画作已加入画册，可使用 cat easel 或 cat 画作阅读。' };
      }
      return { reply: '[ok] 已移动对象', description: `${action.target ?? ''} → ${action.args?.[0] ?? ''}` };
    }
    return;
  }
}
