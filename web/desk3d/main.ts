import { glance, outwardGlance } from './cursor-glance.ts';
import { playClock, playNow } from './play-clock.ts';
import { PhoneHandoff, type PhoneRole } from './phone-handoff.ts';
import roomScript from './room-script.json' with {type:'json'};
import { menuOpen, reduced, showPause, titleLoaded, titleTransition } from './game-menu.ts';
import * as T from 'three';
import { DvdScreen } from './dvd-screen';
import { loadStage, number, atelierId, studioId, type Stage } from './stage';
import { clearDrawings, loadPortfolio, selectPicture, rememberDrawing } from './artwork';
import { diaryEntries, folioPath, isPicture } from './studio-files';
import { finish } from './optics';
import { SceneSignal, holdFrame, type SignalLoss } from './scene-signal';
import { route, startWalk } from './walk';
import { TerminalScreen } from './terminal-screen';
import type { DirectoryLookup } from './directory-index';
import { TopBarCatState } from './topbar-cat';
import { topBarGlyphs } from './phosphor';
import { cabinetId, inRoom, labDesk, labTable, playableShot, root, setNumber, shotIndex, shots, galleryTitle } from './shots';
import { sceneLibrary } from './scene-library';
import { labNote } from './lab-note';
import { archiveBook, archiveDiaryPath, cabinetAt, initialNote, linkRoom, lockDrawer, parent as parentDirectory } from './room-files';
import { binderPath, bookshelf } from './shelf-path';
import { MemoryRoomStorage } from './room-storage';
import { attachDesktop } from './desktop-storage';
import rooms from '#rooms';
import { RadioTuning } from './radio-tuning';
import { MicrophoneSwitch } from './microphone';
import { labAudio } from './lab-audio';
import { cardEditor } from './card-editor';
import { Opening, nextOpeningCall, returningPlayer } from './opening';
import { PUZZLE_CONFIG as puzzle } from './puzzleConfig';
import { endingCommand, isPreview, recordFinish, restartClean } from './postgame';
import { Countdown, parseTimecode, timecode } from './countdown';
import { SceneCommandBus, type SceneAction, type SceneActionResult, type SceneKey, type SceneTransition } from './scene-command-bus';
import { HeldProp } from './held-prop.ts';
import { ScenePropController } from './scene-props';
import { SceneSound } from './scene-sound';
import { HeardLines } from './workshop';
import { mix } from './sound-mix';
import { caseSound, driveSound, effect, floating, lockSound, paint, swap, typing } from './prop-sound';
import { audioPanel } from './sound-settings';

// Imports can overlap the push towards the TV. Defer context allocation
// and scene construction until the screen has actually gone black.
await titleTransition()?.black;
const preview=isPreview(new URL(location.href));
document.body.classList.toggle('preview',preview);
if(preview)document.querySelector<HTMLAnchorElement>('.library-link')!.href='./library.html#scenes';
else document.querySelector('nav')!.hidden=true;
const canvas=document.querySelector('canvas')!;
const wrapper=document.querySelector('main')!;
const still=document.querySelector<HTMLImageElement>('#still')!;
const subtitle=document.querySelector<HTMLElement>('#voice-subtitle')!;
const direction=document.querySelector<HTMLElement>('#voice-direction')!;
const status=document.querySelector('output')!;
const button=(name:string)=>document.querySelector<HTMLButtonElement>('#'+name)!;
const gallery=document.querySelector<HTMLElement>('#gallery')!;
const galleryShots:HTMLButtonElement[]=[];
const curtain=document.querySelector<HTMLElement>('#curtain')!;
const clock={value:0};
let sceneBus:SceneCommandBus|undefined;
const sceneProps=new ScenePropController();
sceneProps.onLockCue=lockSound;
sceneProps.onDrawerOpened=()=>sceneBus?.lockReleased();
let keyOnArrival=false;
sceneProps.onReturn=key=>{
  if(key==='cup')effect('ceramic',.17,.24,1.27);
};
let waitingForProps=false;
let overviewSince:number|undefined;
const sound=new SceneSound(preview?undefined:HeardLines.player());
sceneProps.onVolumeLift=action=>{void sound.action(action)};
sceneProps.turntable.onMotor=on=>sound.motor(on);
sceneProps.turntable.onContact=(down,offset,reverse)=>sound.needle(down,offset,reverse);
sceneProps.turntable.onDirection=(offset,reverse)=>sound.changeDirection(offset,reverse);
sceneProps.turntable.onSwap=swap;
sceneProps.turntable.onCaseSound=caseSound;
let tuning=new RadioTuning();
const micSwitch=new MicrophoneSwitch();
const soundPanel=audioPanel(type=>type==='phone'?sound.call():sound.previewBroadcast(),()=>sound.stopVoice());
let broadcasting=false;
let receivingBroadcast=false;
let connectedCall:PhoneHandoff|undefined;
const hand=new HeldProp();
let takingCall=false;
function playPhoneLine(role:PhoneRole){
  if(role==='investigator'){
    deskTerminal.showOpening({command:puzzle.labPhone,reply:'',description:roomScript.connected},false);
    dirty=true;
  }
  const plan=sceneBus!.workshop.conversation;
  if(plan.short)return sound.phoneLine(role);
  const before=role==='investigator'||role==='researcher-return';
  return sound.dialogue(before?plan.before:plan.after);
}
let departingArt:ReturnType<ScenePropController['leaveWithPainting']>;
let ending=false;
let ended=false;
let loss:SignalLoss|undefined;
let deleted=false;
let opening:Opening|undefined;
// A fast second command can arrive while the previous object is descending.
// Wait for the original transform and its baked material before starting it.
let afterReturn:string|undefined;
function syncCommandLock(){
  terminal.setExecuting(ending||takingCall||keyOnArrival||hand.moving||!!connectedCall||receivingBroadcast||!!sceneBus?.readingDvd||!!sceneBus?.painting||!!afterReturn||stage?.id!==requested||!!walk||!!signal?.active||!!stage?.shelf?.moving||
    ((!sceneBus?.awaitingAnswer||sceneBus.choosingDiary)&&sceneProps.executing));
}
const sessionCommand=(line:string)=>/^(sleep|forever|reset)$/i.test(line.trim());
function submitScene(line:string){
  if(ending||menuOpen()||countdown?.checkElapsed())return true;
  if(sessionCommand(line))return sceneBus!.handle(line);
  const cmd=line.trim().split(/\s+/,1)[0].toLowerCase();
  if(takingCall)return true;
  if(cmd==='mv'&&sceneProps.openBook&&sceneProps.openBook.endsWith('/sketchbook')&&sceneKey(current)==='Room'){
    // Finish withdrawing the print before borrowing the drawer rails.
    sceneProps.handleAction({kind:'quit',scene:'Room',cwd:sceneBus!.cwd});
    afterReturn=line;
    syncCommandLock();
    return true;
  }
  if(cmd==='q'||cmd==='quit')afterReturn=undefined;
  else if(sceneProps.autoReturning&&!waitingForProps&&sceneBus?.suggestions().includes(cmd)){
    afterReturn=line;
    syncCommandLock();
    return true;
  }
  // An entered shell command owns its result. Do not let the next video
  // frame cover it after Enter clears the draft. Sleep remains resumable.
  if(movie.active&&terminal===labTerminal&&line.trim()&&!/^run\s+(?:dvd|cd-player)\/?$/i.test(line.trim()))closeDvd();
  const accepted=sceneBus?.handle(line)??false;
  if(stage&&sceneBus){
    hand.sync(sceneBus.carried,stage,playNow());
    if(hand.moving)syncShelfFiles();
  }
  // Enter can arrive twice before the next frame (especially on a cold
  // renderer). Publish the new animation lock before returning to the event
  // loop. Questions still accept their second line immediately.
  syncCommandLock();
  return accepted;
}
const cat=new TopBarCatState(topBarGlyphs());
const completeAt:DirectoryLookup=(scope,mode)=>sceneBus?.completionEntries(scope,mode)??[];
const deskTerminal=new TerminalScreen(line=>
  (!sessionCommand(line)&&opening?.handle(line))||submitScene(line),'Room',completeAt);
const atelierTerminal=new TerminalScreen(submitScene,'Studio',completeAt);
const note=labNote(initialNote);
const transport=labAudio(sceneProps.turntable,message=>{status.value=message},active=>sound.externalMedia(active));
mix.media(transport.audio);
const movie=new DvdScreen(document.createElement('video'));
sceneProps.dvd.mediaClock=()=>movie.clock;
function playDvd(){
  const disc=sceneBus?.dvdDisc;
  if(!sceneProps.dvd.playing)return;
  // A catalogue slot can be inserted and read before a film is delivered.
  // It must never claim the CRT, play a test pattern or start a fake movie.
  if(!disc?.path){sceneProps.dvd.stop();return}
  transport.audio.pause();
  movie.play(disc,playNow());
  mix.media(movie.video);
  sound.externalMedia(true);
}
function closeDvd(){
  sceneBus?.cancelDvdRead();
  sceneProps.dvd.stop();
  syncCommandLock();
  dirty=true;
}
sceneProps.dvd.onCue=cue=>{
  driveSound(cue);
  if(cue==='spin'&&!sceneBus?.readingDvd)playDvd();
  else if(cue==='stop'&&movie.active){
    movie.stop();
    mix.media(transport.audio);
    sound.externalMedia(!transport.audio.paused);
  }
};
const labTerminal=new TerminalScreen(submitScene,'Lab',completeAt);
const terminals={Room:deskTerminal,Lab:labTerminal,Studio:atelierTerminal};
let terminal=deskTerminal;
let tracing:HTMLCanvasElement|undefined;
const acceptsInput=playableShot;
document.querySelector('#total')!.textContent=String(shots.length);
const renderer=canvas.getContext('webgl2',{powerPreference:'high-performance',antialias:false})
  ?new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'}):null;
renderer?.setClearColor(0x000000,0);
const optics=renderer?finish(renderer,clock):undefined;
const signal=renderer?new SceneSignal(renderer):undefined;
let stage:Stage|undefined;
let requested=-1, current=-1, busy=false, dirty=true;
let aspect=2560/1140;
let pointer=-1,x=0,y=0;
const home=()=>({yaw:0,pitch:0,zoom:1,u:0,v:0});
const view=home(),target=home();
let lastPointer:{x:number;y:number}|undefined;
let heading=0;
let walk:ReturnType<typeof startWalk>|undefined;
const editor=cardEditor(bitmap=>{
  if(stage&&inRoom(stage.id)){stage.reprint(bitmap);dirty=true}
},preview);
const clockPanel=document.querySelector<HTMLFormElement>('#clock-panel')!;
const clockField=document.querySelector<HTMLInputElement>('#timecode')!;
let countdown:Countdown|undefined;
let mirror:ReturnType<typeof attachDesktop>|undefined;
function pauseGame(){
  if(ending||menuOpen()||!stage||countdown?.checkElapsed())return;
  centerGlance();
  const restart=countdown?.running;
  countdown?.pause();
  playClock.pause();
  sound.stopLive();
  mix.pause(true);
  const playing=[movie.video,transport.audio].filter(el=>!el.paused&&!el.ended);
  for(const media of playing)media.pause();
  showPause({
    resume(){
      playClock.resume();
      if(restart)countdown?.start();
      mix.pause(false);
      for(const media of playing){
        if(media.hasAttribute('src')&&!media.ended)void media.play().catch(()=>{});
      }
      fit();
      if(reduced.matches)reset(true);
      terminal.focus();
      dirty=true;
    },
    async home(){
      ending=true;
      if(mirror){
        storage.reset();
        await mirror.flush();
        mirror.close();
      }
      const url=new URL(location.href);
      url.searchParams.delete('preview');
      url.hash='';
      history.replaceState(null,'',url);
      location.reload();
    }
  });
}
let editingTime=false;
function showTime(){
  if(!countdown||editingTime)return;
  const remaining=countdown.remaining;
  clockField.value=timecode(remaining);
  button('clock-run').textContent=countdown.running?'暂停':remaining===countdown.initial?'开始':'继续';
  button('clock-run').disabled=remaining===0;
}
clockPanel.ontoggle=()=>{
  editingTime=false;
  showTime();
};
clockField.onfocus=()=>clockField.select();
clockField.oninput=()=>{
  editingTime=true;
  button('clock-run').textContent='开始';
  button('clock-run').disabled=false;
};
clockPanel.onsubmit=e=>{
  e.preventDefault();
  if(!preview||!countdown)return;
  if(editingTime){
    const seconds=parseTimecode(clockField.value);
    if(seconds===undefined)return;
    countdown.reset(seconds);
    cat.onLoopReset();
    editingTime=false;
  }
  if(countdown.running)countdown.pause();
  else countdown.start();
  showTime();
};
button('clock-reset').onclick=()=>{
  if(!preview)return;
  countdown?.reset();
  cat.onLoopReset();
  editingTime=false;
  showTime();
};
let timer=0;
function wake(){
  if(!preview||menuOpen())return;
  document.body.classList.add('awake');
  clearTimeout(timer);
  timer=window.setTimeout(()=>document.body.classList.remove('awake'),3100);
}
function galleryOpen(show:boolean){
  if(show&&!preview)return;
  if(show)document.body.classList.remove('clean');
  gallery.hidden=curtain.hidden=!show;
  button('index').setAttribute('aria-expanded',String(show));
  document.body.classList.toggle('browsing',show);
  if(show){
    terminal.release();
    const selected=galleryShots[Math.max(0,requested)];
    selected.focus({preventScroll:true});
    selected.scrollIntoView({block:'nearest'});
  }
  wake();
}
if(preview)for(const scene of sceneLibrary){
  const i=scene.shot;
  let el:HTMLAnchorElement|HTMLButtonElement;
  if(i===null){
    el=document.createElement('a');
    el.href=scene.href;el.target='_blank';el.rel='noopener';
  }else{
    el=document.createElement('button');
    el.onclick=()=>select(i);
    galleryShots[i]=el;
  }
  el.innerHTML=`<img src="${scene.thumbnail}" alt=""><span><b>${scene.id.slice(2)}</b>${i===null?scene.name:galleryTitle(i)}</span>`;
  gallery.append(el);
}
function fit(){
  if(playClock.paused||loss)return;
  centerGlance();
  const w=Math.min(innerWidth,innerHeight*aspect);
  const h=w/aspect;
  const letterbox=(innerHeight-h)/2;
  document.body.classList.toggle('compact',letterbox<48);
  document.documentElement.style.setProperty('--rail',T.MathUtils.clamp(letterbox,50,94)+'px');
  if(!renderer||!optics)return;
  canvas.style.width=w+'px';
  canvas.style.height=h+'px';
  const width=Math.max(2,Math.round(Math.min(w*Math.max(1,devicePixelRatio),3200,renderer.capabilities.maxTextureSize)));
  const height=Math.round(width/aspect);
  // Reassigning even the same canvas width resets its backing buffer.
  if(canvas.width!==width||canvas.height!==height){
    renderer.setSize(width,height,false);
    optics.setSize(width,height);
  }
  dirty=true;
}
function reset(snap=false){
  lastPointer=undefined;
  if(stage){
    stage.scene.overrideMaterial=null;
    stage.enabled.value=1;
  }
  Object.assign(target,home());
  if(snap)Object.assign(view,target);
  dirty=true;
}
function focusTerminal(){
  if(menuOpen()||!stage||stage.id!==requested||stage.shelf?.wide||!acceptsInput(requested)||!gallery.hidden)return;
  if(stage.shelf?.away){
    reset(true);
    stage.shelf.backToScreen();
    terminal.setExecuting(true);
  }
  terminal.focus();
  dirty=true;
}
function leaveScreen(){
  terminal.release();
  document.body.classList.remove('clean');
}
function label(id:number){
  document.querySelector('#number')!.textContent=number(id);
  document.querySelector('#title')!.textContent=galleryTitle(id);
  if(preview)document.title=`${number(id)} · ${galleryTitle(id)} — terminalOk`;
  for(const [n,el] of galleryShots.entries())el.setAttribute('aria-current',String(n===id));
  document.documentElement.style.setProperty('--accent',
    ['#efaa74','#dd9778','#a5cf82','#f59e6b','#aecf83','#c9dcad','#73d6e5','#e8a07e','#85cccf','#57d9e8','#98bce7','#91c8d8',
      '#73d6e5','#73d6e5','#95dce4','#a9c8df'][setNumber(id)-1]);
  button('turn').hidden=!preview||!inRoom(id);
  document.getElementById('picker')!.hidden=!preview;
  button('turn').textContent=id===0?'打开档案柜  →':'←  返回电脑桌';
  button('turn').setAttribute('aria-label',id===0?'打开档案柜':'返回电脑桌');
  button('card').hidden=!preview||id!==0||!renderer;
  button('clock').hidden=!preview||id!==0||!renderer;
  if(id!==0)clockPanel.hidePopover();
}
function select(i:number){
  if(ending)return;
  if(!preview&&current>=0)return;
  broadcasting=false;
  keyOnArrival=false;
  requested=(i+shots.length)%shots.length;
  sceneBus?.visit(requested);
  selectView(requested,undefined,true);
}
function stopWalk(){
  if(!walk)return;
  walk.dispose();
  walk=undefined;
  dirty=true;
}
function selectView(i:number,transition?:SceneTransition,fromGallery=false){
  if(ending)return;
  stopWalk();
  if(terminal.travelling)terminal.endTravel();
  if(!fromGallery&&!transition&&route(current,i))terminal.beginTravel();
  if(signal?.active)dirty=true;
  signal?.cancel();
  optics?.release();
  afterReturn=undefined;
  requested=i;
  broadcasting=transition==='broadcast';
  receivingBroadcast=false;
  if(connectedCall)sound.stopVoice();
  connectedCall=transition==='phone'&&current!==requested
    ?new PhoneHandoff(playNow(),inRoom(current)&&labDesk(requested)):undefined;
  if(transition==='phone'&&!connectedCall)sceneProps.returnToRest();
  // A cd within Room runs while the controller is busy handling Enter.
  // Blurring its shared input here would discard the next keystroke.
  if(terminal!==terminals[sceneKey(requested)])terminal.depart();
  else if(!(stage&&inRoom(stage.id)&&inRoom(requested)))terminal.release();
  canvas.classList.remove('over-crt','over-device');
  galleryOpen(false);
  if(transition!=='painting')label(requested);
  if(requested===current&&acceptsInput(requested)&&!stage?.shelf?.wide)terminal.focus();
  departingArt=transition==='painting'?sceneProps.leaveWithPainting():undefined;
  if(departingArt&&sceneBus?.studioFiles.preview){
    rememberDrawing(sceneBus.studioFiles.preview.name,departingArt.canvas);
  }
  if(requested!==current&&!departingArt)sceneProps.returnToRest(!!connectedCall);
  const leavingWall=requested!==current&&!!stage?.shelf;
  overviewSince=undefined;
  if(leavingWall)reset(reduced.matches);
  waitingForProps=!!connectedCall||sceneProps.returning||leavingWall||!!stage?.shelf?.moving;
  if(waitingForProps)return;
  // Finish the command's screen update before even a cached camera can draw.
  queueMicrotask(()=>{if(!busy&&!waitingForProps)void change()});
}

function sceneKey(id:number):SceneKey{
  if(id===atelierId)return 'Studio';
  if(inRoom(id)||labDesk(id))return labDesk(id)?'Lab':'Room';
  return 'Room';
}

function sceneAction(action:SceneAction):SceneActionResult|void{
  if(action.scene==='Room'&&action.kind==='run'&&action.target==='key'&&stage?.id===0){
    // Wait for the shared Room camera to face the drawers before the lift.
    keyOnArrival=!!stage.padlock&&!sceneProps.executing&&!sceneProps.viewing&&!sceneProps.receiverOut;
    if(keyOnArrival&&sceneBus?.carried?.name==='key.obj')hand.reset();
    return {handled:keyOnArrival};
  }
  const shelf=stage?.id===requested?stage.shelf:undefined;
  if(shelf&&(action.kind==='change-directory'||action.target==='computer'&&(action.kind==='mount'||action.kind==='unmount'))){
    reset(true);
    if(action.kind==='mount')shelf.mount(action.cwd);
    else if(action.kind==='unmount')shelf.putBack();
    else shelf.focus(action.cwd);
    if(shelf.moving)terminal.setExecuting(true);
  }
  // A direct Room cd can also start a camera turn. Apply its destination
  // once to the arriving view, never to the departing camera.
  const deferred=action.scene==='Room'&&action.kind==='change-directory'&&current!==requested;
  const readingAgain=action.kind==='read'&&sceneProps.volumeDir===action.cwd;
  if(!deferred&&action.kind==='change-directory'&&action.cwd===archiveDiaryPath)syncShelfFiles();
  const animated=deferred?undefined:sceneProps.handleAction(action);
  if(animated)dirty=true;
  if(animated?.handled!==false){
    if(action.kind==='run'&&action.target==='key'&&sceneBus?.carried?.name==='key.obj')hand.reset();
    if(action.kind==='quit'&&!action.target&&movie.active&&!shelf)sceneProps.dvd.stop();
    if(action.kind==='quit'&&action.target==='radio')stage?.portableRadio?.reset();
    if(action.kind==='radio'&&action.target&&action.args?.length){
      if(action.scene==='Studio')stage?.portableRadio?.submit(playNow(),action.target,action.args[0]==='tuned',action.band);
      else tuning.submit(playNow(),action.target,action.band);
    }
    // A second cat first returns the old binding. The new one makes its
    // own sound when it leaves the shelf, unless the player cancelled it.
    const audio=readingAgain
      ?sceneProps.returning?sound.action({kind:'quit',scene:action.scene,cwd:action.cwd}):undefined
      :sound.action(action);
    if(action.kind==='mic'&&action.args?.[0]==='rejected')micSwitch.holdThrough(audio);
    if(connectedCall&&audio)connectedCall.waitFor(audio);
    if(!action.media?.caseOnly&&action.media?.device==='dvd')transport.audio.pause();
    if(action.kind==='run'&&(action.target==='player'||action.target==='controller')&&transport.running)
      transport.audio.pause();
    if(action.kind==='radio'||action.kind==='mic')transport.audio.pause();
  }
  return animated;
}
// The table and the library use different GLBs within Lab. Hold the other
// half only for this visit and release it before loading any other room.
let parkedLab:Stage|undefined;
let warmingShelf:Promise<Stage|undefined>|undefined;
let warmTimer=0;
let lastInputAt=0;
function prepareShelf(){
  clearTimeout(warmTimer);
  if(!renderer||parkedLab||warmingShelf||!labTable(current))return;
  const gpu=renderer;
  // Only decode the book wall once the Lab is idle. Do not begin a second
  // GLB load in the middle of a walk, a prop animation or an active drag.
  const warm=()=>{
    if(ended||ending||busy||parkedLab||warmingShelf||!labTable(current)||current!==requested)return;
    if(document.hidden||playClock.paused||walk||pointer!==-1||playNow()-lastInputAt<700||
       sceneProps.executing||sceneProps.viewing||sceneProps.receiverOut||sceneBus?.awaitingAnswer||
       keys.some(k=>target[k]!==view[k])){
      warmTimer=window.setTimeout(warm,900);
      return;
    }
    warmingShelf=loadStage(gpu,shotIndex(15),clock,labTerminal.bitmap,note.bitmap)
      .catch(()=>undefined); // A real visit can retry a failed speculative load.
  };
  warmTimer=window.setTimeout(()=>{
    if(window.requestIdleCallback)window.requestIdleCallback(warm,{timeout:1500});
    else warm();
  },850);
}
function retireView(old:Stage){
  if(labDesk(old.id)&&labDesk(requested)&&labTable(old.id)!==labTable(requested)){
    parkedLab?.dispose();
    parkedLab=old;
  }else old.dispose();
}
const originalPictures=Object.keys(rooms.files[folioPath]).filter(isPicture);
// Coalesce repeated arrow presses. At most one replacement is decoded alongside
// the live scene, and the old buffers are released only when the next is ready.
async function change(){
  if(ending||requested===current)return;
  busy=true;
  status.value='';
  wrapper.setAttribute('aria-busy','true');
  try {
    while(current!==requested){
      const id=requested;
      if(renderer){
        // Same-room walks and the ageing canvas already have their own cut.
        // Keep the sender on screen for the whole line before losing signal.
        const cut=stage&&!reduced.matches&&!departingArt&&!route(current,id)?signal:undefined;
        let covered=broadcasting?undefined:cut?.begin();
        // The archive can reuse the desk's stage without calling loadStage.
        // Use the packaged originals, never the player's mutable inventory.
        if(id===0&&titleTransition()){
          // Overlap the first archive decode with the opening credit. A
          // missing page is retried by loadPrint on the actual visit.
          void loadPortfolio(originalPictures).catch(()=>{});
        }
        if(id===cabinetId||id===atelierId){
          await loadPortfolio(originalPictures);
          if(requested!==id)continue;
        }
        const sameRoom=stage&&(inRoom(stage.id)&&inRoom(id)||labTable(stage.id)&&labTable(id));
        const passage=!reduced.matches?route(current,id):undefined;
        const nextTerminal=labDesk(id)?labTerminal:id===atelierId?atelierTerminal:deskTerminal;
        if(!labDesk(id)){
          parkedLab?.dispose();
          parkedLab=undefined;
          const pending=warmingShelf;
          warmingShelf=undefined;
          void pending?.then(s=>s?.dispose());
        }
        if(id===shotIndex(15)&&warmingShelf){
          const pending=warmingShelf;
          warmingShelf=undefined;
          parkedLab=await pending;
          if(requested!==id)continue;
        }
        const reuse=parkedLab&&labTable(parkedLab.id)===labTable(id)?parkedLab:undefined;
        if(reuse)parkedLab=undefined;
        const next=sameRoom?stage!:reuse??await loadStage(renderer,id,clock,nextTerminal.bitmap,note.bitmap);
        if(reuse)next.invalidateNote();
        // Load the Studio before starting speech. The complete take belongs
        // to this side of the cut, then plays again through the receiver.
        if(id===requested&&broadcasting){
          await sound.send(sceneBus?.transmission);
          if(id===requested)covered=cut?.begin();
        }
        if(id===requested&&covered)await covered;
        if(requested!==id){if(!sameRoom)next.dispose();continue}
        cut?.arrive();
        if(broadcasting){
          broadcasting=false;
          sound.enter(id);
          receivingBroadcast=true;
        }
        const lastStage=sameRoom?undefined:stage;
        if(connectedCall)connectedCall.arrived=true;
        if(stage!==next)hand.detach();
        stage=next;
        stage.id=id;
        sceneProps.attach(stage);
        if(stage.album)stage.album.onCue=sound.studioCue;
        if(stage.journal)stage.journal.onCue=sound.studioCue;
        if(stage.studio){
          stage.studio.onCue=sound.studioCue;
          syncStudio();
        }
        syncShelfFiles();
        if(stage.shelf){
          if(passage||sceneBus?.cwd===bookshelf)stage.shelf.enterWall();
          else stage.shelf.reset();
          stage.shelf.onDrawer=sound.shelfDrawer;
          stage.shelf.onBinder=opening=>{
            floating('case',!opening,.26);
            effect(opening?'leather':'cover',.21,.28,opening?1.28:.54);
          };
          if(sceneBus&&!passage)stage.shelf.focus(sceneBus.cwd);
        }
        // The two Room views can reuse the same stage. Reapply its actual
        // cabinet after attach() clears the old selection, even for direct cd.
        const drawer=sceneBus&&cabinetAt(sceneBus.cwd);
        if(id===cabinetId&&drawer&&sceneBus&&!departingArt){
          const cwd=passage&&archiveBook(sceneBus.cwd)?parentDirectory(sceneBus.cwd):sceneBus.cwd;
          sceneProps.handleAction({kind:'change-directory',scene:'Room',cwd,target:drawer});
        }
        if(!labDesk(id)){
          transport.audio.pause();
          sceneProps.turntable.reset(true);
          sceneProps.dvd.reset(true);
        }
        if(next.radio&&!countdown){
          countdown=new Countdown(next.radio.initial);
          countdown.onElapsed=()=>{
            if(ending)return;
            // Manual clock tests in the scene catalogue only reset the inventory.
            if(opening?.phase==='playing')expireRound();
            else sceneBus?.resetFiles();
          };
          // The opening call owns the first start. Preview clocks remain manual.
        }
        heading=id===cabinetId?1:0;
        if(!sameRoom&&inRoom(id))editor.restore();
        next.syncPrint?.(sceneBus?.boardDrawing,!!sceneBus?.revealingCode,tracing);
        const replace=button('replace');
        replace.hidden=!preview||(!next.painting&&setNumber(id)!==14&&id!==atelierId);
        replace.title=labDesk(id)?'更换图纸':'更换画作';
        replace.setAttribute('aria-label',replace.title);
        button('keyboard').hidden=!acceptsInput(id)||!!stage.shelf?.wide;
        canvas.classList.toggle('fixed-view',acceptsInput(id));
        if(terminal!==nextTerminal)terminal.mount(false);
        terminal=nextTerminal;
        terminal.mount(acceptsInput(id));
        if(connectedCall||passage||departingArt||receivingBroadcast||signal?.active)terminal.setExecuting(true);
        if(stage.shelf?.wide)terminal.release();
        else if(acceptsInput(id)&&!menuOpen())terminal.focus();
        next.invalidateScreen();
        if(id===0&&opening?.phase==='tutorial'){
          if(current<0){
            let returning=false;
            try{returning=returningPlayer(localStorage)}catch{/* Game is playable without storage. */}
            opening.start(returning);
          }else opening.showLesson();
        }
        aspect=next.camera.aspect;
        reset(true);
        fit();
        if(departingArt&&id===cabinetId){
          label(id);
          stage.frame(0,0,1,0,0,heading);
          const previewFile=sceneBus?.studioFiles.preview;
          const name=previewFile?.name??'';
          const page=previewFile?.from===folioPath?(sceneBus?.entries().indexOf(name)??-1):-1;
          sceneProps.arriveWithPainting(departingArt,value=>optics?.crossfade(value),page,page<0?'':name,
            ()=>sceneBus?.workshop.returned(name));
          // The Room input has just been re-mounted. Lock it synchronously:
          // a quit between the swap and the first RAF would precede activeRead.
          syncCommandLock();
          departingArt=undefined;
          effect('drawer',.18,.31,0,1.4);
        }
        if(passage){
          walk=startWalk(lastStage??next,current,next,passage,playNow(),retireView);
        }else if(lastStage)retireView(lastStage);
        // The next animation frame is already scheduled. Drawing inside
        // change() used to submit two entire scenes on the final docking tick.
        dirty=true;
      }else{
        canvas.hidden=true;
        button('reset').hidden=true;
        still.src=root(id)+'main.webp';
        await still.decode();
        if(requested!==id)continue;
        aspect=still.naturalWidth/still.naturalHeight;
        still.alt=shots[id];
        still.hidden=false;
        status.value='WebGL 2 不可用，当前显示 Blender 静帧';
        fit();
      }
      current=id;
      prepareShelf();
      const entrance=titleTransition();
      if(entrance)await entrance.credit;
      if(sound.viewId!==id)sound.enter(id);
      if(entrance){
        await entrance.reveal();
        titleLoaded();
        if(renderer&&acceptsInput(id))terminal.focus();
      }
      broadcasting=false;
      if(preview&&!ending){
        const url=new URL(location.href);
        url.searchParams.set('preview','1');
        url.hash=number(id);
        history.replaceState(null,'',url);
      }
    }
  } catch(e){
    if(ending)return;
    signal?.cancel();
    connectedCall=undefined;
    dirty=true;
    console.error(e);
    titleLoaded();
    broadcasting=false;
    status.value=`场景 ${number(requested)} 加载失败，按 R 重试`;
    if(current>=0)label(current);
  } finally {
    busy=false;
    wrapper.setAttribute('aria-busy','false');
    wake();
  }
}
function fromURL(){
  const n=preview?Number(location.hash.slice(1)):1;
  select(Number.isInteger(n)&&n>=1&&n<=shots.length?n-1:0);
}
function toggleFull(){
  if(document.fullscreenElement)void document.exitFullscreen();
  else void document.documentElement.requestFullscreen().catch(()=>{status.value='浏览器未允许全屏'});
}
button('index').onclick=()=>galleryOpen(!!gallery.hidden);
button('prev').onclick=()=>select(requested-1);
button('next').onclick=()=>select(requested+1);
button('reset').onclick=()=>reset();
button('keyboard').onclick=focusTerminal;
button('turn').onclick=()=>select(requested===0?cabinetId:0);
button('card').onclick=()=>{terminal.release();editor.open()};
const picture=document.querySelector<HTMLInputElement>('#picture')!;
function canReplace(){
  return preview&&stage&&stage.id===requested&&(stage.painting||setNumber(requested)===14||requested===atelierId);
}
async function replacePicture(file?:File){
  if(!file||!canReplace())return;
  const kind=labDesk(requested)?'tracing':requested===atelierId?'atelier':'studio';
  status.value='';
  try{
    const next=await selectPicture(file,kind,kind!=='atelier');
    if(!next)return;
    if(kind==='tracing'){
      effect('folio',.23,-.3);
      tracing=next;
      stage?.syncPrint?.(sceneBus?.boardDrawing,!!sceneBus?.revealingCode,tracing);
    }else if(kind==='atelier'){
      paint();
      if(stage?.id===atelierId)stage.replaceSheet(next);
    }else if(stage?.painting){
      paint();
      stage.painting.image=next;
      stage.painting.needsUpdate=true;
    }
    dirty=true;
  }catch{
    if(requested===studioId||requested===atelierId||labDesk(requested))status.value='图片无法读取，请选择 PNG、JPG 或 WebP';
  }
}
button('replace').onclick=()=>picture.click();
picture.onchange=()=>{
  void replacePicture(picture.files?.[0]);
  picture.value='';
};
canvas.ondragover=e=>{
  if(canReplace()&&e.dataTransfer?.types.includes('Files')){
    e.preventDefault();
    e.dataTransfer.dropEffect='copy';
  }
};
canvas.ondrop=e=>{
  if(!canReplace())return;
  e.preventDefault();
  const file=e.dataTransfer?.files[0];
  if(preview&&stage?.rack&&file?.type.startsWith('audio/')){
    sound.unlock();
    sceneProps.dvd.stop();
    transport.load(file);
  }
  else void replacePicture(file);
};
button('full').onclick=toggleFull;
curtain.onclick=()=>galleryOpen(false);
if(preview)window.addEventListener('hashchange',fromURL);
window.addEventListener('resize',fit);
const inspection=()=>preview&&!acceptsInput(current);
function inputAvailable(){
  return !menuOpen()&&!ending&&gallery.hidden&&!editor.visible()&&
    !clockPanel.matches(':popover-open')&&!soundPanel.matches(':popover-open');
}
function restoreFocus(){
  if(inputAvailable()&&stage&&stage.id===requested&&!stage.shelf?.wide&&acceptsInput(requested)&&
    (!terminal.capturing||!document.activeElement?.classList.contains('tok-term-sink')))terminal.focus();
}
function atComputer(e:MouseEvent){
  if(!stage?.shelf?.wide||stage.id!==requested||walk||waitingForProps)return false;
  const r=canvas.getBoundingClientRect();
  return stage.shelf.hitComputerBay(stage.camera,(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height);
}
function approachComputer(){
  if(!stage?.shelf?.wide||stage.id!==requested||walk||waitingForProps||!inputAvailable())return;
  reset(reduced.matches);
  stage.shelf.approachComputer(playNow(),reduced.matches);
  button('keyboard').hidden=false;
  canvas.classList.remove('over-device');
  terminal.setExecuting(stage.shelf.moving);
  focusTerminal();
}
function glanceAllowed(){
  return !reduced.matches&&inputAvailable()&&stage?.id===requested&&!walk&&!waitingForProps&&
    !stage.shelf?.wide&&!stage.shelf?.moving&&!stage.shelf?.mounted&&!stage.shelf?.boxOpen&&
    !stage.studio?.holding&&!stage.album?.holding&&!stage.journal?.holding&&!sceneProps.viewing&&!departingArt;
}
function centerGlance(){
  lastPointer=undefined;
  if(!inspection())target.yaw=target.pitch=0;
}
window.addEventListener('focus',restoreFocus);
window.addEventListener('blur',centerGlance);
document.documentElement.addEventListener('pointerleave',centerGlance);
canvas.addEventListener('pointerleave',centerGlance);
canvas.addEventListener('pointercancel',centerGlance);
window.addEventListener('pointermove',e=>{
  if(menuOpen())return;
  wake();
  if(inspection())return;
  if(e.target!==canvas||!glanceAllowed()||e.pointerType!=='mouse')return centerGlance();
  const rect=canvas.getBoundingClientRect();
  const x=(e.clientX-rect.left)*2/rect.width-1;
  const y=(e.clientY-rect.top)*2/rect.height-1;
  target.yaw=outwardGlance(lastPointer?.x,x,target.yaw);
  target.pitch=outwardGlance(lastPointer?.y,y,target.pitch);
  lastPointer={x,y};
},{passive:true});
window.addEventListener('pointerdown',e=>{
  if(menuOpen())return;
  if(preview&&e.target instanceof Element&&e.target.closest('nav,#gallery,#clock-panel,#sound-panel,#card-proof,#curtain')){
    if(e.target.closest('nav')&&!e.target.closest('#keyboard'))terminal.release();
    sound.unlock();
    wake();
    return;
  }
  if(inspection())return;
  // Include letterbox bars. Suppress the browser's default focus transfer
  // without stealing focus from real menus, IME composition or the OS.
  e.preventDefault();
  restoreFocus();
});
window.addEventListener('contextmenu',e=>{
  if(!inspection()&&!menuOpen())e.preventDefault();
});
canvas.onpointerdown=e=>{
  if(!inspection()||e.button!==0||pointer!==-1)return;
  e.preventDefault();
  canvas.setPointerCapture(e.pointerId);
  pointer=e.pointerId;x=e.clientX;y=e.clientY;
};
canvas.onlostpointercapture=()=>pointer=-1;
canvas.onpointermove=e=>{
  if(!inspection()){
    canvas.classList.toggle('over-device',atComputer(e));
    return;
  }
  if(pointer!==e.pointerId)return;
  const speed=.72/(canvas.clientWidth*target.zoom);
  target.yaw=T.MathUtils.clamp(target.yaw-(e.clientX-x)*speed,-.167,.167);
  target.pitch=T.MathUtils.clamp(target.pitch+(e.clientY-y)*speed,-.046,.123);
  x=e.clientX;y=e.clientY;
};
canvas.onclick=e=>{
  if(e.button===0&&atComputer(e))approachComputer();
};
canvas.onwheel=e=>{
  e.preventDefault();
  if(walk||waitingForProps||stage?.shelf?.moving)return;
  if(!inspection()){
    if(terminal.capturing&&terminal.readingLongText&&!e.ctrlKey&&!e.altKey)
      terminal.scroll(-Math.sign(e.deltaY)*(Math.abs(e.deltaY)>50?3:1));
    return;
  }
  const rect=canvas.getBoundingClientRect();
  const zoom=T.MathUtils.clamp(target.zoom*Math.exp(-.00125*e.deltaY),1,3);
  const span=1/target.zoom-1/zoom;
  target.u=T.MathUtils.clamp(target.u+(e.clientX-rect.left)/rect.width*span,0,1-1/zoom);
  target.v=T.MathUtils.clamp(target.v+(e.clientY-rect.top)/rect.height*span,0,1-1/zoom);
  target.zoom=zoom;
};
canvas.ondblclick=e=>{
  e.preventDefault();
  if(inspection())reset();
};
canvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault();
  if(loss)return;
  status.value='显卡连接中断，正在等待恢复';
});
canvas.addEventListener('webglcontextrestored',()=>{if(!loss)location.reload()});
let entryKey='';
const endingInput=endingCommand(()=>sceneBus?.handle('reset'));
window.onkeyup=e=>{if((e.code||e.key)===entryKey)entryKey=''};
window.addEventListener('keydown',e=>{
  if(!sceneProps.awaitingPaintingKey||menuOpen()||ending||e.isComposing||
     e.altKey||e.ctrlKey||e.metaKey||['Shift','Alt','Control','Meta','CapsLock'].includes(e.key))return;
  e.preventDefault();
  e.stopImmediatePropagation();
  if(e.repeat)return;
  entryKey=e.code||e.key;
  sound.unlock();
  sceneProps.advancePainting();
  syncCommandLock();
  dirty=true;
},true);
window.onkeydown=e=>{
  if(menuOpen())return;
  // The failed round has no terminal, including the final screen's reset
  // shortcut. Leave the browser and operating system shortcuts alone.
  if(loss&&!deleted)return;
  if(e.repeat&&entryKey&&(e.code||e.key)===entryKey){e.preventDefault();return}
  lastInputAt=playNow();
  cat.onUserKeyActivity();
  if(ending){
    e.preventDefault();
    if(ended)endingInput(e);
    return;
  }
  sound.unlock();
  if(editor.visible()||clockPanel.matches(':popover-open')||soundPanel.matches(':popover-open'))return;
  if(gallery.hidden&&stage?.shelf?.wide){
    e.preventDefault();
    if(!e.repeat&&!walk&&!waitingForProps&&current===requested){
      entryKey=e.code||e.key;
      approachComputer();
    }
    return;
  }
  if(e.key==='Escape'&&(takingCall||departingArt||connectedCall||broadcasting)){e.preventDefault();return}
  if(e.key==='Escape'&&!e.isComposing&&gallery.hidden&&terminal===labTerminal&&!stage?.shelf&&
     (movie.active||sceneBus?.readingDvd)){
    e.preventDefault();
    closeDvd();
    restoreFocus();
    return;
  }
  if(e.key==='Escape'&&!e.isComposing&&gallery.hidden&&!opening?.locked&&
      (sceneProps.viewing||sceneProps.receiverOut||(terminal.capturing&&terminal.readingLongText))){
    e.preventDefault();
    if(!opening?.handle('quit'))submitScene('quit');
    focusTerminal();
    return;
  }
  if(!preview)restoreFocus();
  if(terminal.capturing&&gallery.hidden){
    if(e.key==='Escape'&&!preview&&!e.isComposing){e.preventDefault();return}
    if(e.key==='Tab'&&(sceneBus?.microphoneActive||e.shiftKey&&!preview)){e.preventDefault();return}
    if(stage?.shelf?.away&&e.key==='Enter'&&e.target instanceof HTMLInputElement&&!e.target.value){
      e.preventDefault();focusTerminal();return;
    }
    if(!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.isComposing&&!e.repeat&&
       (e.key.length===1||e.key==='Backspace'||e.key==='Enter'))typing(e.key==='Enter',stage?.id===atelierId ? .32 : stage?.id===0 ? .15 : 0);
    if(!opening?.active&&!e.ctrlKey&&!e.shiftKey&&!e.altKey&&!e.metaKey&&!e.isComposing&&terminal.canNavigate&&e.key.startsWith('Arrow')){
      const command=sceneBus?.neighbor(e.key);
      if(command!==undefined){
        e.preventDefault();
        if(command&&!e.repeat)submitScene(command);
        return;
      }
    }
    terminal.key(e);
    if(e.key==='Escape'&&!terminal.capturing)leaveScreen();
    return;
  }
  if(e.repeat||e.ctrlKey||e.metaKey||e.altKey)return;
  const key=e.key.toLowerCase();
  if(key==='enter'&&stage&&acceptsInput(stage.id)&&gallery.hidden&&!(e.target instanceof HTMLButtonElement)){
    e.preventDefault();focusTerminal();return;
  }
  if(!preview){
    if(key==='r'&&current!==requested&&!busy&&!waitingForProps&&!connectedCall)void change();
    return;
  }
  if(/^[0-9]$/.test(key)){select((Number(key)||10)-1);return}
  switch(key){
    case 'arrowleft':case 'arrowright':
      e.preventDefault();
      if(!gallery.hidden){
        const ix=Array.from(gallery.children).indexOf(document.activeElement!);
        const count=gallery.childElementCount;
        const n=(ix+(key==='arrowleft'?-1:1)+count)%count;
        (gallery.children[n] as HTMLElement).focus();
      }else select(requested+(key==='arrowleft'?-1:1));
      break;
    case 'g':galleryOpen(!!gallery.hidden);break;
    case 'escape':galleryOpen(false);document.body.classList.remove('clean');break;
    case 'h':galleryOpen(false);document.body.classList.toggle('clean');break;
    case 'r':if(current!==requested&&!busy&&!waitingForProps)void change();else reset();break;
    case 'w':if(stage)stage.scene.overrideMaterial=stage.scene.overrideMaterial?null:stage.wire;dirty=true;break;
    case 'l':if(stage)stage.enabled.value=1-stage.enabled.value;dirty=true;break;
    case 'f':toggleFull();break;
  }
};
let last=0, lastTube=0;
const keys=Object.keys(view) as (keyof typeof view)[];
document.addEventListener('visibilitychange',()=>{
  countdown?.checkElapsed();
  loss?.visibilityChanged();
});
function draw(time:number){
  if(playClock.paused)return;
  countdown?.checkElapsed();
  if(loss){
    if(!document.hidden&&!ended&&loss.draw(time)){
      holdFrame(canvas);
      loss.dispose();
      mix.clear();
      mix.pause(true);
      ended=true;
      if(deleted)fadeOut();
    }
    return;
  }
  const spoken=sound.subtitle;
  if(subtitle.textContent!==spoken)subtitle.textContent=spoken;
  const guide=sceneBus?.workshop;
  const hint=ending||opening?.active||connectedCall||takingCall||signal?.active||busy||walk||terminal.travelling||broadcasting?'':guide?.ringing?'run phone':guide?.hint??'';
  if(direction.textContent!==hint)direction.textContent=hint;
  if(ended)return;
  if(!stage||!optics||document.hidden)return;
  if(signal?.cached){
    signal.draw(time);
    if(!signal.active){
      dirty=true;
      syncCommandLock();
    }
    return;
  }
  if(keyOnArrival&&!busy&&!walk&&stage.id===cabinetId&&sceneProps.releaseLock(true)){
    keyOnArrival=false;
    syncShelfFiles();
  }
  const propMoving=sceneProps.update(time);
  if(receivingBroadcast&&!busy&&!signal?.active&&stage.id===atelierId){
    receivingBroadcast=false;
    const guide=sceneBus?.workshop;
    const received=sound.receive(sceneBus?.transmission,()=>{
      if(!ending&&requested===atelierId&&sceneBus?.workshop===guide&&sceneBus?.cwd==='Studio:/')guide?.studio();
    });
    micSwitch.holdThrough(received);
    void sceneBus?.showBroadcastUntil(received);
  }
  sceneBus?.update(time);
  if(stage.syncPrint?.(sceneBus?.boardDrawing,!!sceneBus?.revealingCode,tracing))dirty=true;
  if(stage.backlight?.update(time,!!sceneBus?.boardActive))dirty=true;
  if(stage.shelf?.update(time)){
    dirty=true;
  }
  // First return a lifted file, then close any binder/drawer, dock the CRT
  // and dolly out. Only a rendered, stationary overview can start the turn.
  // Even an immediately pasted number must play the whole pickup. Keep the
  // live handset at the ear through the last tone and the next scene's load.
  if(connectedCall?.arrived&&!busy&&!signal?.active&&connectedCall.settle(time,playPhoneLine)){
    sceneBus?.finishCallback();
    connectedCall=undefined;
  }
  const callReady=!connectedCall||(!connectedCall.arrived&&connectedCall.canLeave(time,sceneProps.receiverRaised,playPhoneLine));
  const settled=callReady&&waitingForProps&&!sceneProps.returning&&!stage.shelf?.moving&&!busy;
  if(settled&&requested!==current&&stage.shelf&&!stage.shelf.wide){
    stage.shelf.leaveWall(time,reduced.matches);
  }
  let readyToLeave=settled&&!stage.shelf?.moving&&
    (!stage.shelf||requested===current||keys.every(k=>view[k]===target[k]));
  // A cached Lab can change cameras synchronously. Leave a short, visible
  // beat at the panorama even if both sets are already resident on the GPU.
  if(readyToLeave&&stage.shelf?.wide&&requested!==current&&!reduced.matches){
    overviewSince??=time;
    readyToLeave=time-overviewSince>=200;
  }
  if(readyToLeave)dirty=true;
  if(afterReturn&&!sceneProps.autoReturning){
    const line=afterReturn;
    afterReturn=undefined;
    sceneBus?.handle(line);
    hand.sync(sceneBus?.carried,stage,time);
  }
  if(!propMoving&&!menuOpen()&&opening?.phase==='returning')opening.returned(time);
  if(propMoving)dirty=true;
  if(stage.rack?.update(transport,time,sceneBus?.controllerActive,sceneProps.dvd))dirty=true;
  const press=micSwitch.update(time,!!sceneBus?.microphoneActive||broadcasting,reduced.matches);
  if(stage.pressMic?.(press))dirty=true;
  if(stage.portableRadio?.update(time,sceneBus?.reception==='search',press>0,reduced.matches))dirty=true;
  // Reception continues when focus leaves the terminal or the camera changes.
  if(stage.scope&&sceneBus){
    // A command can switch the shell to Studio before its outgoing radio
    // finishes speaking. Keep the transmitting set on its own channel.
    const station=sceneBus.labStation;
    tuning.update(time,station?.channel??'',broadcasting?'tuned':sceneBus.reception,reduced.matches);
    if(stage.turnDial?.(tuning.angle))dirty=true;
    if(stage.setBand?.(station?.band??'FM'))dirty=true;
    if(stage.scope.update(time,tuning.channel,tuning.mode,reduced.matches,station?.band??'FM'))dirty=true;
  }
  if(countdown)sound.clock(countdown.halfSeconds,countdown.running);
  if(countdown&&stage.radio?.display(countdown.remaining)){
    if(clockPanel.matches(':popover-open'))showTime();
    if(stage.id===0||!!walk)dirty=true;
  }
  const activeScreen=acceptsInput(stage.id);
  if(terminal.travelling&&stage.id===requested&&!waitingForProps&&!busy&&!walk&&!stage.shelf?.moving){
    terminal.endTravel();
    dirty=true;
  }
  syncCommandLock();
  cat.onCountdownTick(countdown?.remaining??Infinity);
  cat.onWaitLockChange(terminal.waiting);
  cat.onVinylPlayingChange(labDesk(stage.id)&&transport.running);
  cat.onReadingChange(terminal.readingLongText||(sceneProps.viewing&&!sceneProps.autoReturning));
  cat.update();
  const film=terminal===labTerminal&&!stage.shelf&&!sceneBus?.awaitingAnswer?movie:undefined;
  const screenChanged=activeScreen&&terminal.paint(time,reduced.matches,cat.getTopBarText(),film);
  if(screenChanged){
    stage.invalidateScreen();
    dirty=true;
  }
  if(walk){
    const pass=walk.frame(time);
    if(pass){
      clock.value=time/1000;
      if(screenChanged&&pass.stage!==stage)pass.stage.invalidateScreen();
      if(screenChanged&&pass.other&&pass.other!==stage)pass.other.invalidateScreen();
      hand.frame(pass.stage,time,reduced.matches);
      optics.render(pass.stage,true,pass.other,pass.blend,pass.blur,pass.light);
      return;
    }
    stopWalk();
    if(stage.shelf&&sceneBus){
      stage.shelf.focus(sceneBus.cwd,time);
      button('keyboard').hidden=stage.shelf.wide;
    }
    if(stage.id===cabinetId&&sceneBus&&archiveBook(sceneBus.cwd))
      sceneProps.handleAction({kind:'change-directory',scene:'Room',cwd:sceneBus.cwd,target:cabinetAt(sceneBus.cwd)});
  }
  if(lastPointer&&!glanceAllowed())centerGlance();
  // Both receivers come within a few pixels of the upper bezel at full lift.
  if(sceneProps.receiverOut&&target.pitch>.13)target.pitch=.13;
  const moving=propMoving||keys.some(k=>view[k]!==target[k]);
  if(!moving&&!dirty&&!signal?.active&&(reduced.matches||time-last<1000/24))return;
  const rate=inspection() ? .018 : .009;
  const a=reduced.matches?1:1-Math.exp(-rate*T.MathUtils.clamp(time-last,0,75));
  last=time;
  for(const k of keys){
    const remain=target[k]-view[k];
    view[k]=Math.abs(remain)<.00001?target[k]:view[k]+remain*a;
  }
  clock.value=reduced.matches?0:time/1000;
  const redraw=dirty||moving||hand.moving||(!reduced.matches&&stage.id===atelierId)||(activeScreen&&time-lastTube>1000/(inRoom(stage.id)?30:17));
  if(redraw){
    if(inspection())stage.frame(view.yaw,view.pitch,view.zoom,view.u,view.v,heading);
    else{
      stage.frame(0,0,1,0,0,heading);
      glance(stage.camera,view.yaw,view.pitch);
    }
    if(stage.id===cabinetId&&!reduced.matches)stage.padlock?.frame(stage.camera);
    if(activeScreen&&terminal.capturing){
      const p=stage.caretPoint(terminal.caret.x,terminal.caret.y);
      if(p){
        const rect=canvas.getBoundingClientRect();
        terminal.positionIME(rect.x+p.x*rect.width,rect.y+p.y*rect.height);
      }
    }
    const dropping=hand.dropping;
    hand.frame(stage,time,reduced.matches);
    if(dropping&&!hand.dropping)syncShelfFiles();
    lastTube=time;
  }
  optics.render(stage,redraw);
  signal?.draw(time);
  dirty=false;
  if(readyToLeave){
    if(departingArt)optics.capture();
    waitingForProps=false;
    void change();
  }
}
function animate(time:number){
  if(ended)return;
  requestAnimationFrame(animate);
  draw(playClock.frame(time));
}
// The desktop host will attach its watcher and write queue here. The web
// build only mutates this instance, never the installation or author files.
const storage=new MemoryRoomStorage(rooms);
function syncShelfFiles(external=false){
  if(!stage)return;
  const carrying=sceneBus?.carried?.name??hand.dropping;
  const card=carrying==='card.txt';
  if(inRoom(stage.id))stage.carriedDeskProp(carrying);
  if(inRoom(stage.id))stage.locateCard(!card&&!!sceneBus?.entries('Room:/').includes('card.txt'),
    !card&&!!sceneBus?.entries(linkRoom).includes('card.txt'));
  dirty=true;
  if(!stage.shelf&&!stage.album)return; // No additional file-backed props in this shot.
  const key=stage.interactive.get('key')?.[0];
  stage.notebook?.sync(storage.snapshot.files[bookshelf]??{});
  if(stage.journal&&sceneBus?.cwd===archiveDiaryPath)
    stage.journal.sync(diaryEntries(storage.snapshot.files[archiveDiaryPath]));
  const has=(dir:string,file:string)=>Object.keys(storage.snapshot.files[dir]??{}).some(name=>name.toLowerCase()===file);
  if(key&&stage.shelf)key.visible=has(binderPath,'key.obj')&&sceneBus?.carried?.name!=='key.obj';
  if(stage.padlock&&!keyOnArrival){
    const open=!!sceneBus?.cabinetUnlocked;
    if(external&&open&&stage.padlock.closed&&stage.id===cabinetId&&!busy)sceneProps.releaseLock(false);
    stage.padlock.sync({open,inLink:sceneBus?.entries(linkRoom).includes('key.obj')??false,inDrawer:has(lockDrawer,'key.obj'),hasLock:has(lockDrawer,'lock.obj')});
  }
  dirty=true;
}
sceneBus=new SceneCommandBus({
  storage,
  ids:{
    room:0,
    cabinet:cabinetId,
    lab:shotIndex(13),
    workbench:shotIndex(14),
    bookshelf:shotIndex(15),
    studio:atelierId,
  },
  getScene:()=>sceneKey(requested),
  select:selectView,
  userName:()=>window.terminalFiles?.userName?.()||'player',
  guide:{
    heard:sound.heard,
    speaking:()=>sound.speaking||!!connectedCall||takingCall||receivingBroadcast||terminal.travelling,
    speak:(lines,mode)=>{
      if(ending)return;
      if(mode==='voice'){
        void sound.dialogue(lines);
        return;
      }
      const owner=sceneBus?.workshop;
      const pickup=mode==='incoming';
      if(pickup)takingCall=true;
      void sound.caller(lines,!pickup).finally(()=>{
        if(!pickup||ending||!takingCall||sceneBus?.workshop!==owner)return;
        takingCall=false;
        sceneProps.handleAction({kind:'quit',scene:sceneKey(current),cwd:sceneBus!.cwd,target:'phone'});
        effect('hang',.29,.23,.48);
        syncCommandLock();
      });
    },
    ring:active=>active?sound.ring():sound.stopRing()
  },
  onSleep:pauseGame,
  onForever:()=>countdown?.toggleFreeze(),
  onReset:()=>{
    ending=true;
    ended=false;
    countdown?.pause();
    movie.stop();
    mix.pause(true);
    terminal.release();
    void restartClean(mirror);
  },
  viewing:()=>sceneProps.viewing,
  remainingSeconds:()=>countdown?.remaining??puzzle.durationSeconds,
  lampOff:()=>stage?.deskLamp?.off,
  playerRunning:()=>transport.running,
  dvdPlaying:()=>sceneProps.dvd.playing,
  onDvdReady:playDvd,
  openBook:()=>sceneProps.openBook,
  volumeDir:()=>sceneProps.volumeDir,
  holdingStudioBook:()=>sceneProps.holdingStudioBook,
  deferLockFeedback:true,
  onLocked:()=>effect('lock',.25,.14,0,.83),
  onCommandSuccess:(cmd,target,emptyDirectory)=>cat.onCommandSuccess(cmd,target,{
    emptyDirectory,lightOff:stage?.deskLamp?.off
  }),
  onCommandError:()=>cat.onCommandError(),
  action:sceneAction,
  present:frame=>terminals[frame.scene].present(frame,!!opening?.active),
  writeNote:(value,origin)=>{
    if(origin==='reset')note.reset(value);
    else note.write(value);
    stage?.invalidateNote();
    if(origin==='game')effect('brush',.14,-.12,0,1.95);
    dirty=true;
  },
  onExternalMedia:(slot,occupied)=>{
    if(slot==='player'){
      sound.stopRecord();
      sceneProps.turntable.syncSlot(occupied);
    }else{
      transport.audio.pause();
      sceneProps.dvd.syncSlot(occupied);
    }
    dirty=true;
  },
  onFilesReset:()=>{
    keyOnArrival=false;
    hand.reset();
    takingCall=false;
    receivingBroadcast=false;
    afterReturn=undefined;
    connectedCall=undefined;
    broadcasting=false;
    departingArt=undefined;
    signal?.cancel();
    optics?.release();
    clearDrawings();
    micSwitch.holdThrough(undefined);
    tuning=new RadioTuning();
    transport.audio.pause();
    stopWalk();
    sceneProps.resetFiles();
    sceneProps.dvd.syncSlot(!!sceneBus?.dvdDisc);
    stage?.shelf?.reset();
    sound.resetFiles();
    for(const screen of Object.values(terminals))screen.resetFiles();
    dirty=true;
  },
  onDelete:finishRound,
});
function stopRound(expired:boolean){
  ending=true;
  // In-flight loads compare their destination again after every await.
  // Withdraw the pending destination before unblocking a signal cut.
  requested=current;
  waitingForProps=false;
  signal?.cancel();
  countdown?.pause();
  afterReturn=undefined;
  broadcasting=false;
  connectedCall=undefined;
  transport.audio.pause();
  movie.stop();
  sound.end(expired);
  subtitle.textContent=direction.textContent='';
  terminal.release();
}
function expireRound(){
  if(ending||!stage||!signal||!optics)return;
  const visible=stage;
  // The timer can fire between two rendered frames, in the middle of a
  // walk or while the next room is decoding. Keep the last visible plate
  // before resetting any objects, media or room files.
  loss=signal.lose(()=>{
    if(!walk&&visible.id===0&&visible.radio?.display(0))optics.render(visible,true);
    else optics.replay(visible);
  },reduced.matches);
  canvas.style.width=canvas.style.height='100%';
  canvas.style.objectFit='contain';
  canvas.classList.remove('over-device','over-crt');
  window.terminalFiles?.expire?.();
  sceneBus?.resetFiles();
  stopRound(true);
  if(mirror)void mirror.flush().then(()=>mirror?.close());
}
function finishRound(address:string){
  if(ending)return;
  if(opening?.phase==='playing'){
    history.replaceState(null,'','#01');
    try{recordFinish(localStorage,address)}catch{/* Storage may be disabled. */}
  }
  const visible=stage;
  deleted=true;
  cat.onEndingDeleteTriggered();
  if(visible&&signal&&optics){
    loss=signal.lose(()=>optics!.replay(visible),reduced.matches,true);
    canvas.classList.remove('over-device','over-crt');
  }
  stopRound(false);
  if(!loss){ended=true;fadeOut()}
}
function fadeOut(){
  const overlay=document.createElement('div');
  overlay.className='terminal-ending';
  document.body.append(overlay);
  const fade=overlay.animate([{opacity:0},{opacity:1}],{
    delay:650,duration:reduced.matches?650:1850,easing:'ease-in-out',fill:'both'
  });
  void fade.finished.then(async()=>{
    // Only the packaged game can close its own window. Web tabs stay open.
    try{await mirror?.flush()}finally{window.terminalFiles?.closeGame?.()}
  });
}
sceneProps.dvd.syncSlot(!!sceneBus.dvdDisc);
function syncStudio(){
  if(stage?.studio&&sceneBus){
    stage.studio.sync(sceneBus.studioFiles);
    dirty=true;
  }
}
// Register after the bus so the active image has already followed the edit.
// The command bus must consume each revision before the physical inventories.
storage.subscribe(change=>{
  if(stage&&change.origin!=='reset')hand.sync(sceneBus?.carried,stage,playNow());
  syncShelfFiles(change.origin==='external');
});
storage.subscribe(syncStudio);
if(window.terminalFiles){
  mirror=attachDesktop(storage,window.terminalFiles);
  window.addEventListener('pagehide',()=>mirror?.close(),{once:true});
  await mirror.ready;
}
// The scene catalogue can still open the original free inspection view.
if(renderer&&!preview){
  opening=new Opening({
    nextCall:()=>{
      try{return nextOpeningCall(localStorage)}catch{return 0}
    },
    execute:line=>{
      const result=sceneBus!.practice(line);
      syncCommandLock();
      return result;
    },
    show:frame=>{
      deskTerminal.showOpening(frame,opening!.locked);
      const busy=opening!.phase==='ringing'||opening!.phase==='listening';
      button('listen').disabled=button('broadcast').disabled=busy;
      dirty=true;
    },
    ring:()=>sound.ring(),
    answer:index=>{
      sceneBus!.workshop.opening(index);
      sceneProps.handleAction({kind:'phone',scene:'Room',cwd:'Room:/',target:'phone',args:['incoming']});
      return sound.answer(index);
    },
    begin:()=>{
      // Incoming calls never put the command bus in outgoing-number mode.
      sceneProps.handleAction({kind:'quit',scene:'Room',cwd:'Room:/',target:'phone'});
      effect('hang',.29,.23,.48);
      countdown!.reset(puzzle.durationSeconds);
      cat.onLoopReset();
      countdown!.start();
      label(0);
      showTime();
      if(!soundPanel.matches(':popover-open'))focusTerminal();
    }
  });
}
fit();
fromURL();
if(renderer)requestAnimationFrame(animate);
