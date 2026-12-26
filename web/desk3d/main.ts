import * as T from 'three';
import { loadStage, number, atelierId, studioId, type Stage } from './stage';
import { selectPicture } from './artwork';
import { finish } from './optics';
import { TerminalScreen } from './terminal-screen';
import { cabinetId, inRoom, labDesk, root, setNumber, shotIndex, shots } from './shots';
import { labNote } from './lab-note';
import { RadioTuning } from './radio-tuning';
import { MicrophoneSwitch } from './microphone';
import { labAudio } from './lab-audio';
import { cardEditor } from './card-editor';
import { Opening } from './opening';
import { Countdown, parseTimecode, timecode } from './countdown';
import { SceneCommandBus, type SceneAction, type SceneActionResult, type SceneKey } from './scene-command-bus';
import { ScenePropController } from './scene-props';
import { SceneSound } from './scene-sound';
import { mix } from './sound-mix';
import { effect, paint, typing } from './prop-sound';
import { audioPanel } from './sound-settings';

const canvas=document.querySelector('canvas')!;
const wrapper=document.querySelector('main')!;
const still=document.querySelector<HTMLImageElement>('#still')!;
const progress=document.querySelector('progress')!;
const status=document.querySelector('output')!;
const button=(name:string)=>document.querySelector<HTMLButtonElement>('#'+name)!;
const gallery=document.querySelector<HTMLElement>('#gallery')!;
const curtain=document.querySelector<HTMLElement>('#curtain')!;
const clock={value:0};
let sceneBus:SceneCommandBus|undefined;
const sceneProps=new ScenePropController();
sceneProps.onReturn=key=>{
  if(key==='cup')effect('ceramic',.17,.24,1.27);
};
let waitingForProps=false;
const sound=new SceneSound();
const tuning=new RadioTuning();
const micSwitch=new MicrophoneSwitch();
const soundPanel=audioPanel(type=>type==='phone'?sound.call():sound.previewBroadcast(),()=>sound.stopVoice());
let broadcasting=false;
let ending=false;
let opening:Opening|undefined;
// A fast second command can arrive while the previous object is descending.
// Wait for the original transform and its baked material before starting it.
let afterReturn:string|undefined;
function submitScene(line:string){
  const cmd=line.trim().split(/\s+/,1)[0].toLowerCase();
  if(cmd==='q'||cmd==='quit')afterReturn=undefined;
  else if(sceneProps.autoReturning&&!waitingForProps&&sceneBus?.suggestions().includes(cmd)){
    afterReturn=line;
    terminal.showSceneState(line,'','');
    return true;
  }
  return sceneBus?.handle(line)??false;
}
const deskTerminal=new TerminalScreen(line=>opening?.handle(line)||submitScene(line));
const atelierTerminal=new TerminalScreen(submitScene,true);
const note=labNote();
const transport=labAudio(message=>{status.value=message},active=>sound.externalMedia(active));
mix.media(transport.audio);
const labTerminal=new TerminalScreen(submitScene);
let terminal=deskTerminal;
let tracing:HTMLCanvasElement|undefined;
const acceptsInput=(id:number)=>id===0||id===cabinetId||id===atelierId||labDesk(id);
document.querySelector('#total')!.textContent=String(shots.length);
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const renderer=canvas.getContext('webgl2',{powerPreference:'high-performance',antialias:false})
  ?new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'}):null;
renderer?.setClearColor(0x000000,0);
const optics=renderer?finish(renderer,clock):undefined;
let stage:Stage|undefined;
let requested=-1, current=-1, busy=false, dirty=true;
let aspect=2560/1140;
let pointer=-1,x=0,y=0;
let dragging=false;
const home=()=>({yaw:0,pitch:0,zoom:1,u:0,v:0});
const view=home(),target=home();
let heading=0, turnFrom=0, turnStart=0, turnTo=0;
const editor=cardEditor(bitmap=>{
  if(stage&&inRoom(stage.id)){stage.reprint(bitmap);dirty=true}
});
const clockPanel=document.querySelector<HTMLFormElement>('#clock-panel')!;
const clockField=document.querySelector<HTMLInputElement>('#timecode')!;
let countdown:Countdown|undefined;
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
  if(!countdown||opening?.active)return;
  if(editingTime){
    const seconds=parseTimecode(clockField.value);
    if(seconds===undefined)return;
    countdown.reset(seconds);
    editingTime=false;
  }
  if(countdown.running)countdown.pause();
  else countdown.start();
  showTime();
};
button('clock-reset').onclick=()=>{
  if(opening?.active)return;
  countdown?.reset();
  editingTime=false;
  showTime();
};
let timer=0;
function wake(){
  document.body.classList.add('awake');
  clearTimeout(timer);
  timer=window.setTimeout(()=>document.body.classList.remove('awake'),3100);
}
function galleryOpen(show:boolean){
  if(show&&opening?.active)return;
  if(show)document.body.classList.remove('clean');
  gallery.hidden=curtain.hidden=!show;
  button('index').setAttribute('aria-expanded',String(show));
  document.body.classList.toggle('browsing',show);
  if(show){
    terminal.release();
    const selected=gallery.children[Math.max(0,requested)] as HTMLButtonElement;
    selected.focus({preventScroll:true});
    selected.scrollIntoView({block:'nearest'});
  }
  wake();
}
for(const [i,title] of shots.entries()){
  const el=document.createElement('button');
  el.innerHTML=`<img src="${root(i)}thumb.webp" alt=""><span><b>${number(i)}</b>${title}</span>`;
  el.onclick=()=>select(i);
  gallery.append(el);
}
function fit(){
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
  renderer.setSize(width,height,false);
  optics.setSize(width,height);
  dirty=true;
}
function reset(snap=false){
  if(stage){
    stage.scene.overrideMaterial=null;
    stage.enabled.value=1;
  }
  Object.assign(target,home());
  if(snap)Object.assign(view,target);
  dirty=true;
}
function focusTerminal(){
  if(!stage||stage.id!==requested||!acceptsInput(requested)||!gallery.hidden)return;
  terminal.focus();
  dirty=true;
}
function leaveScreen(){
  terminal.release();
  document.body.classList.remove('clean');
}
function label(id:number){
  document.querySelector('#number')!.textContent=number(id);
  document.querySelector('#title')!.textContent=shots[id];
  document.title=`${number(id)} · ${shots[id]} — Terminal Seven`;
  for(const [n,el] of Array.from(gallery.children).entries())el.setAttribute('aria-current',String(n===id));
  document.documentElement.style.setProperty('--accent',
    ['#efaa74','#dd9778','#a5cf82','#f59e6b','#aecf83','#c9dcad','#73d6e5','#e8a07e','#85cccf','#57d9e8','#98bce7','#91c8d8',
      '#73d6e5','#73d6e5','#95dce4','#a9c8df'][setNumber(id)-1]);
  const guided=!!opening?.active;
  button('turn').hidden=guided||!inRoom(id);
  document.getElementById('picker')!.hidden=guided;
  button('turn').textContent=id===0?'打开档案柜  →':'←  返回电脑桌';
  button('turn').setAttribute('aria-label',id===0?'打开档案柜':'返回电脑桌');
  button('card').hidden=id!==0||!renderer;
  button('clock').hidden=guided||id!==0||!renderer;
  if(id!==0)clockPanel.hidePopover();
}
function select(i:number){
  if(opening?.active&&current>=0){
    history.replaceState(null,'','#01');
    return;
  }
  broadcasting=false;
  requested=(i+shots.length)%shots.length;
  sceneBus?.visit(requested);
  selectView(requested);
}
function selectView(i:number,transition?:'broadcast'){
  afterReturn=undefined;
  requested=i;
  broadcasting=transition==='broadcast';
  // A cd within Room runs while the controller is busy handling Enter.
  // Blurring its shared input here would discard the next keystroke.
  if(!(stage&&inRoom(stage.id)&&inRoom(requested)))terminal.release();
  canvas.classList.remove('over-crt','over-device');
  galleryOpen(false);
  label(requested);
  if(requested===current&&acceptsInput(requested))terminal.focus();
  if(requested!==current)sceneProps.returnToRest();
  waitingForProps=sceneProps.returning;
  if(waitingForProps)return;
  if(!busy)void change();
}

function sceneKey(id:number):SceneKey{
  if(id===atelierId)return 'Studio';
  if(inRoom(id)||labDesk(id))return labDesk(id)?'Lab':'Room';
  return 'Room';
}

function sceneAction(action:SceneAction):SceneActionResult|void{
  const animated=sceneProps.handleAction(action);
  if(animated)dirty=true;
  if(animated?.handled!==false){
    if(action.scene==='Lab'&&action.kind==='radio'&&action.target&&action.args?.length){
      tuning.submit(performance.now(),action.target);
    }
    sound.action(action);
    if(action.kind==='run'&&(action.target==='player'||(action.target==='controller'&&action.args?.length))){
      const play=action.target==='player'||action.args?.[0]==='yes';
      if(play!==transport.running)toggleMotor();
    }
    if(action.kind==='radio'||action.kind==='mic')transport.audio.pause();
  }
  if(animated)return animated;
  const host=stage as unknown as {
    sceneProps?:{handleAction?:(next:typeof action)=>unknown};
    interactive?:{handleAction?:(next:typeof action)=>unknown};
    handleSceneAction?:(next:typeof action)=>unknown;
  }|undefined;
  const handler=(host?.sceneProps?.handleAction??host?.interactive?.handleAction??host?.handleSceneAction) as
    ((next:SceneAction)=>SceneActionResult|void)|undefined;
  if(typeof handler==='function')return handler.call(host,action);
}
function toggleMotor(){
  if(!transport.running)transport.audio.pause();
  transport.press('motor');
  sound.motor(transport.running,transport.motorTime(performance.now())/1000);
  dirty=true;
}
// Coalesce repeated arrow presses. At most one replacement is decoded alongside
// the live scene, and the old buffers are released only when the next is ready.
async function change(){
  if(requested===current)return;
  busy=true;
  status.value='';
  const delay=window.setTimeout(()=>{
    wrapper.classList.add('loading');
    progress.hidden=false;
  },250);
  try {
    while(current!==requested){
      const id=requested;
      if(renderer){
        const sameRoom=stage&&inRoom(stage.id)&&inRoom(id);
        const nextTerminal=labDesk(id)?labTerminal:id===atelierId?atelierTerminal:deskTerminal;
        const next=sameRoom?stage!:await loadStage(renderer,id,clock,nextTerminal.bitmap,note.bitmap);
        // Hold the Lab frame until the first part ends. Load Studio before
        // starting speech, so GPU/GLB decoding can't interrupt the line.
        if(id===requested&&broadcasting){
          clearTimeout(delay);
          wrapper.classList.remove('loading');
          progress.hidden=true;
          await sound.send();
        }
        if(requested!==id){if(!sameRoom)next.dispose();continue}
        if(broadcasting){
          broadcasting=false;
          sound.enter(id);
          micSwitch.holdThrough(sound.receive());
        }
        const lastStage=sameRoom?undefined:stage;
        stage=next;
        stage.id=id;
        sceneProps.attach(stage);
        if(!labDesk(id)){
          transport.audio.pause();
          if(transport.running)toggleMotor();
        }else if(transport.running){
          sceneProps.handleAction({kind:'run',scene:'Lab',cwd:'Lab:/',target:'controller',args:['yes']});
        }
        if(next.radio&&!countdown){
          countdown=new Countdown(next.radio.initial);
          // The opening call owns the first start. Preview clocks remain manual.
        }
        turnTo=id===cabinetId?1:0;
        if(!sameRoom||reduced.matches)heading=turnTo;
        turnFrom=heading;
        turnStart=performance.now();
        if(!sameRoom&&inRoom(id))editor.restore();
        if(labDesk(id)&&tracing)next.replaceSheet(tracing);
        const replace=button('replace');
        replace.hidden=!next.painting&&setNumber(id)!==14&&id!==atelierId;
        replace.title=labDesk(id)?'更换图纸':'更换画作';
        replace.setAttribute('aria-label',replace.title);
        button('keyboard').hidden=!acceptsInput(id);
        if(terminal!==nextTerminal)terminal.mount(false);
        terminal=nextTerminal;
        terminal.mount(acceptsInput(id));
        if(acceptsInput(id))terminal.focus();
        sceneBus?.refreshPrompt();
        if(id===0&&opening?.phase==='tutorial')opening.showLesson();
        aspect=next.camera.aspect;
        reset(true);
        fit();
        draw(performance.now());
        lastStage?.dispose();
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
      if(sound.viewId!==id)sound.enter(id);
      broadcasting=false;
      history.replaceState(null,'',`#${number(id)}`);
    }
  } catch(e){
    console.error(e);
    broadcasting=false;
    status.value=`场景 ${number(requested)} 加载失败，按 R 重试`;
    if(current>=0)label(current);
  } finally {
    busy=false;
    clearTimeout(delay);
    progress.hidden=true;
    wrapper.classList.remove('loading');
    wake();
  }
}
function fromURL(){
  const n=Number(location.hash.slice(1));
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
  return stage&&stage.id===requested&&(stage.painting||setNumber(requested)===14||requested===atelierId);
}
async function replacePicture(file?:File){
  if(!file||!canReplace())return;
  const kind=labDesk(requested)?'tracing':requested===atelierId?'atelier':'studio';
  status.value='';
  try{
    const next=await selectPicture(file,kind);
    if(!next)return;
    if(kind==='tracing'){
      effect('folio',.23,-.3);
      tracing=next;
      if(stage&&labDesk(stage.id))stage.replaceSheet(next);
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
  if(stage?.rack&&file?.type.startsWith('audio/')){
    sound.unlock();
    transport.load(file);
  }
  else void replacePicture(file);
};
button('full').onclick=toggleFull;
curtain.onclick=()=>galleryOpen(false);
window.addEventListener('hashchange',fromURL);
window.addEventListener('resize',fit);
window.addEventListener('pointermove',wake,{passive:true});
window.addEventListener('pointerdown',e=>{
  sound.unlock();
  wake();
  if(e.target instanceof Element&&e.target.closest('nav')&&!e.target.closest('#keyboard'))terminal.release();
},{passive:true});
function screenAt(e:MouseEvent){
  if(!stage||stage.id!==requested||!acceptsInput(requested)||heading!==turnTo)return;
  const r=canvas.getBoundingClientRect();
  return stage.screenPoint((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height);
}
function deviceAt(e:MouseEvent){
  if(!stage?.rack||stage.id!==requested||stage.scene.overrideMaterial)return;
  const r=canvas.getBoundingClientRect();
  return stage.rack.hit((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height);
}
canvas.onpointerdown=e=>{
  if(e.button!==0||pointer!==-1||heading!==turnTo)return;
  e.preventDefault();
  dragging=false;
  canvas.setPointerCapture(e.pointerId);
  pointer=e.pointerId;x=e.clientX;y=e.clientY;
};
canvas.onlostpointercapture=()=>pointer=-1;
canvas.onpointermove=e=>{
  if(pointer!==e.pointerId){
    canvas.classList.toggle('over-crt',!!screenAt(e));
    canvas.classList.toggle('over-device',!!deviceAt(e));
    return;
  }
  if(!dragging&&Math.hypot(e.clientX-x,e.clientY-y)<4)return;
  dragging=true;
  const speed=.72/(canvas.clientWidth*target.zoom);
  target.yaw=T.MathUtils.clamp(target.yaw-(e.clientX-x)*speed,-.167,.167);
  target.pitch=T.MathUtils.clamp(target.pitch+(e.clientY-y)*speed,-.046,.123);
  x=e.clientX;y=e.clientY;
};
canvas.onpointerup=e=>{
  if(pointer!==e.pointerId||dragging)return;
  const device=deviceAt(e);
  if(device){
    leaveScreen();
    if(device==='motor'){
      toggleMotor();
      sceneProps.handleAction({kind:'run',scene:'Lab',cwd:'Lab:/Workbench',target:'controller',args:[transport.running?'yes':'no']});
    }else{
      effect('switch',.2,.26);
      transport.press(device);
    }
    dirty=true;
    return;
  }
  const hit=screenAt(e);
  if(hit){
    terminal.hit(hit.y);
    focusTerminal();
  }else if(stage&&acceptsInput(stage.id))leaveScreen();
};
canvas.onwheel=e=>{
  e.preventDefault();
  if(heading!==turnTo)return;
  if(!e.ctrlKey&&!e.altKey&&((stage&&inRoom(stage.id))||stage?.id===atelierId||terminal.capturing)&&screenAt(e)){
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
  if(!screenAt(e)){
    if(!deviceAt(e))reset();
    return;
  }
  if(stage?.id!==cabinetId)return;
  if(target.zoom>1){reset();return}
  // Fit the whole face in the reading view even if the stool moves in Blender.
  const center=stage.caretPoint(.5,.5);
  const top=stage.caretPoint(.5,0),bottom=stage.caretPoint(.5,1);
  if(!center||!top||!bottom)return;
  const cabinetZoom=T.MathUtils.clamp(.66*view.zoom/Math.abs(bottom.y-top.y),1,3);
  const offset=(v:number)=>T.MathUtils.clamp(v-.5/cabinetZoom,0,1-1/cabinetZoom);
  target.u=offset(view.u+center.x/view.zoom);
  target.v=offset(view.v+center.y/view.zoom);
  target.zoom=cabinetZoom;
};
canvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault();
  status.value='显卡连接中断，正在等待恢复';
});
canvas.addEventListener('webglcontextrestored',()=>location.reload());
window.onkeydown=e=>{
  sound.unlock();
  if(editor.visible()||clockPanel.matches(':popover-open')||soundPanel.matches(':popover-open'))return;
  if(e.key==='Escape'&&!e.isComposing&&gallery.hidden&&!opening?.locked&&
      (sceneProps.viewing||sceneProps.receiverOut)){
    e.preventDefault();
    if(!opening?.handle('quit'))submitScene('quit');
    focusTerminal();
    return;
  }
  if(terminal.capturing&&gallery.hidden){
    if(!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.isComposing&&!e.repeat&&
       (e.key.length===1||e.key==='Backspace'||e.key==='Enter'))typing(e.key==='Enter',stage?.id===atelierId ? .32 : stage?.id===0 ? .15 : 0);
    terminal.key(e);
    if(e.key==='Escape'&&!terminal.capturing)leaveScreen();
    return;
  }
  if(e.repeat||e.ctrlKey||e.metaKey||e.altKey)return;
  const key=e.key.toLowerCase();
  if(key==='enter'&&stage&&acceptsInput(stage.id)&&gallery.hidden&&!(e.target instanceof HTMLButtonElement)){
    e.preventDefault();focusTerminal();return;
  }
  if(/^[0-9]$/.test(key)){select((Number(key)||10)-1);return}
  switch(key){
    case 'arrowleft':case 'arrowright':
      e.preventDefault();
      if(!gallery.hidden){
        const ix=Array.from(gallery.children).indexOf(document.activeElement!);
        const n=(ix+(key==='arrowleft'?-1:1)+shots.length)%shots.length;
        (gallery.children[n] as HTMLElement).focus();
      }else select(requested+(key==='arrowleft'?-1:1));
      break;
    case 'g':galleryOpen(!!gallery.hidden);break;
    case 'escape':galleryOpen(false);document.body.classList.remove('clean');break;
    case 'h':galleryOpen(false);document.body.classList.toggle('clean');break;
    case 'r':if(current!==requested&&!busy)void change();else reset();break;
    case 'w':if(stage)stage.scene.overrideMaterial=stage.scene.overrideMaterial?null:stage.wire;dirty=true;break;
    case 'l':if(stage)stage.enabled.value=1-stage.enabled.value;dirty=true;break;
    case 'f':toggleFull();break;
  }
};
let last=0, lastTube=0;
const keys=Object.keys(view) as (keyof typeof view)[];
function draw(time:number){
  if(!stage||!optics||document.hidden)return;
  const propMoving=sceneProps.update(time);
  sceneBus?.update(time);
  if(waitingForProps&&!sceneProps.returning&&!busy){
    waitingForProps=false;
    void change();
    return;
  }
  if(afterReturn&&!sceneProps.autoReturning){
    const line=afterReturn;
    afterReturn=undefined;
    sceneBus?.handle(line);
  }
  if(!propMoving&&opening?.phase==='returning')opening.returned();
  if(propMoving)dirty=true;
  if(stage.rack?.update(transport,time,sceneBus?.controllerActive))dirty=true;
  const press=micSwitch.update(time,!!sceneBus?.microphoneActive||broadcasting,reduced.matches);
  if(stage.pressMic?.(press))dirty=true;
  // Reception continues when focus leaves the terminal or the camera changes.
  if(stage.scope&&sceneBus){
    tuning.update(time,sceneBus.radioChannel,sceneBus.reception,reduced.matches);
    if(stage.turnDial?.(tuning.angle))dirty=true;
    if(stage.scope.update(time,tuning.channel,tuning.mode,reduced.matches))dirty=true;
  }
  if(countdown)sound.clock(countdown.halfSeconds,countdown.running);
  if(countdown&&stage.radio?.display(countdown.remaining)){
    if(clockPanel.matches(':popover-open'))showTime();
    if(stage.id===0||heading!==turnTo)dirty=true;
  }
  const activeScreen=stage.id===0||stage.id===cabinetId||stage.id===atelierId||(labDesk(stage.id)&&terminal.capturing);
  stage.setInput(terminal.capturing);
  if(acceptsInput(stage.id)&&terminal.paint(time,reduced.matches)){
    stage.invalidateScreen();
    dirty=true;
  }
  const turning=heading!==turnTo;
  if(turning){
    const t=T.MathUtils.clamp((time-turnStart)/760,0,1);
    heading=t===1?turnTo:T.MathUtils.lerp(turnFrom,turnTo,t*t*(3-2*t));
  }
  const moving=turning||propMoving||keys.some(k=>view[k]!==target[k]);
  if(!moving&&!dirty&&(reduced.matches||time-last<1000/24))return;
  const a=reduced.matches?1:1-Math.exp(-.018*(time-last));
  last=time;
  for(const k of keys){
    const remain=target[k]-view[k];
    view[k]=Math.abs(remain)<.00001?target[k]:view[k]+remain*a;
  }
  clock.value=reduced.matches?0:time/1000;
  const redraw=dirty||moving||(!reduced.matches&&stage.id===atelierId)||(activeScreen&&time-lastTube>1000/(inRoom(stage.id)?30:17));
  if(redraw){
    stage.frame(view.yaw,view.pitch,view.zoom,view.u,view.v,heading);
    if(activeScreen&&terminal.capturing){
      const p=stage.caretPoint(terminal.caret.x,terminal.caret.y);
      if(p){
        const rect=canvas.getBoundingClientRect();
        terminal.positionIME(rect.x+p.x*rect.width,rect.y+p.y*rect.height);
      }
    }
    lastTube=time;
  }
  optics.render(stage,redraw);
  dirty=false;
}
function animate(time:number){
  requestAnimationFrame(animate);
  draw(time);
}
sceneBus=new SceneCommandBus({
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
  recordPlaying:()=>transport.running,
  viewing:()=>sceneProps.viewing,
  onLocked:()=>effect('lock',.25,.14,0,.83),
  action:sceneAction,
  showSceneState:(command,reply,description)=>{
    if(opening?.active)return;
    const target=sceneKey(requested);
    const active=target==='Lab'?labTerminal:target==='Studio'?atelierTerminal:deskTerminal;
    active.showSceneState(command,reply,description);
  },
  setPrompt:prompt=>{
    deskTerminal.setPrompt(prompt);
    labTerminal.setPrompt(prompt);
    atelierTerminal.setPrompt(prompt);
  },
  initialNote:note.initial,
  writeNote:value=>{
    note.write(value);
    stage?.invalidateNote();
    effect('brush',.14,-.12,0,1.95);
    dirty=true;
  },
  onDelete:address=>{
    if(ending)return;
    ending=true;
    transport.audio.pause();
    sound.end();
    status.value=`404 Not Found · ${address}`;
    dirty=true;
    const overlay=document.createElement('div');
    overlay.className='terminal-ending';
    overlay.textContent='404 Not Found';
    document.body.append(overlay);
    window.setTimeout(()=>window.close(),1200);
  },
});
// The scene catalogue can still open the original free inspection view.
const initialShot=Number(location.hash.slice(1))||1;
if(renderer&&initialShot===1&&new URLSearchParams(location.search).get('preview')!=='1'){
  opening=new Opening({
    execute:line=>sceneBus!.practice(line),
    show:frame=>{
      deskTerminal.showOpening(frame,opening!.locked);
      const busy=opening!.phase==='ringing'||opening!.phase==='listening';
      button('listen').disabled=button('broadcast').disabled=busy;
      dirty=true;
    },
    ring:()=>sound.ring(),
    answer:()=>{
      sceneProps.handleAction({kind:'phone',scene:'Room',cwd:'Room:/',target:'phone',args:['incoming']});
      return sound.answer();
    },
    begin:()=>{
      // Incoming calls never put the command bus in outgoing-number mode.
      sceneProps.handleAction({kind:'quit',scene:'Room',cwd:'Room:/',target:'phone'});
      effect('hang',.29,.23,.48);
      countdown!.reset(7*60);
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
