import { assetRoot } from './asset-root.ts';
import { motionKey, readMotion, systemMotion } from './reduced-motion.ts';
import { busLabels, mix, type Bus } from './sound-mix.ts';
import { actions, desks, menuStudy, type Desk } from './title/layout.ts';
import { beginIntro } from './title/intro.ts';
import type { Player, Session } from './title/player.ts';
import './game-menu.css';

let lowMotion=readMotion();
export const reduced={get matches(){return systemMotion.matches||lowMotion}};

const menu=document.createElement('dialog');
menu.id='game-menu';
document.body.append(menu);
const byId=(id:string)=>menu.querySelector<HTMLButtonElement>('#'+id)!;
export const menuOpen=()=>menu.open;

declare global {
  interface Window {
    terminalWindow?:{
      toggleFullscreen():void;
      onFullscreenChange(listen:(active:boolean)=>void):void;
    };
  }
}
const desktopWindow=window.terminalWindow;
let fullscreen=!!document.fullscreenElement;
function showFullscreen(active:boolean){
  fullscreen=active;
  if(menu.open&&menu.dataset.page==='settings')
    byId('toggle-screen').setAttribute('aria-pressed',String(active));
}
// Subscribe once per document, not on each visit to either settings screen.
if(desktopWindow)desktopWindow.onFullscreenChange(showFullscreen);
else document.addEventListener('fullscreenchange',()=>showFullscreen(!!document.fullscreenElement));

type Actions={resume:()=>void;home:()=>void};
let pauseActions:Actions|undefined;
let startGame:()=>void;
let loading=false;
let cleared=false;
let intro:ReturnType<typeof beginIntro>|undefined;
let player:Promise<Player>|undefined;
let session:Session|undefined;
let keyboard:Desk|undefined;

// Room takes over the music slot at the end of the credit. The quiet
// apartment bed is already in place, so there is no second attack.
function titleMusic(){
  mix.bed('score','title',.56,'music',.8);
  if(cleared)return;
  mix.bed('space','flat',.13,'space',1.1);
  void mix.prepare('approach','room');
}
function wakeTitle(){
  if(pauseActions||loading||mix.clockRunning)return;
  if(mix.active)mix.start();
  else titleMusic();
}
let lastStep=-Infinity;
function feedback(action:'move'|'adjust'|'switch'|'back'|'start'){
  if(pauseActions||loading||document.hidden||mix.silent||!mix.levels.effects)return;
  if(action==='move'||action==='adjust'){
    // Coalesce pointer jitter, held arrows and continuous range input.
    if(mix.now-lastStep<(action==='adjust'?.085:.045))return;
    lastStep=mix.now;
  }
  switch(action){
    case 'move':mix.effect('key2',.085,-.08,0,1.17);break;
    case 'adjust':mix.effect('switch',.065,0,0,1.52);break;
    case 'switch':mix.effect('switch',.16,0,0,1.06);break;
    case 'back':mix.effect('key3',.14,-.04,0,.87);break;
    case 'start':mix.effect('enter',.22,.06,0,.95);break;
  }
}
function moveTo(item:HTMLElement,pointer=false){
  if(!pointer&&item.dataset.desk){
    keyboard=item.dataset.desk as Desk;
    session?.focus(keyboard);
  }
  if(document.activeElement===item)return;
  item.focus({preventScroll:pointer});
  // Hover can't grant autoplay. Don't queue a burst for the first real click.
  if(document.activeElement===item&&(!pointer||mix.clockRunning))feedback('move');
}

function leaveOrbit(){
  session?.stop();
  session=undefined;
  keyboard=undefined;
}
function close(){
  leaveOrbit();
  menu.close();
  menu.replaceChildren();
}
function present(focus:string){
  if(!menu.open)menu.showModal();
  byId(focus).focus({preventScroll:true});
}
function exit(){
  // A normal browser tab may be owned by the user and decline close().
  window.close();
  if(!window.terminalFiles&&import.meta.env.MODE!=='player'){
    window.setTimeout(()=>{if(!window.closed)location.replace('./library.html')},180);
  }
}
function orbit(host:HTMLElement,paused:boolean,preserve:boolean){
  const study=menuStudy(paused);
  const buttons={} as Record<Desk,HTMLButtonElement>;
  for(const id of desks){
    const button=host.querySelector<HTMLButtonElement>('[data-desk="'+id+'"]')!;
    buttons[id]=button;
  }
  // Keep the ordinary opening light. Only the cleared menu and sleep need
  // the three orbiting CRTs, and settings can reuse the same renderer.
  player??=import('./title/player.ts').then(m=>m.createPlayer(study));
  void player.then(show=>{
    // Keyboard navigation can leave the page before the GLB finishes loading.
    if(!host.isConnected||!menu.open)return;
    session=show(host,study,{
      buttons,keyboard,preserve,
      still:()=>reduced.matches,
      busy:()=>loading,
      select(id){if(id)moveTo(buttons[id],true)},
      activate(id){if(!loading&&host.isConnected)buttons[id].click()}
    });
  }).catch(error=>{
    if(!host.isConnected)return;
    // Keep the same native buttons usable if the GPU or asset is unavailable.
    host.dataset.scene='fallback';
    console.warn('Orbital menu unavailable',error);
  });
}
function choices(focus?:string){
  const paused=!!pauseActions;
  const orbital=paused||cleared;
  const first=paused?'resume-game':cleared?'enter-room':'start-game';
  menu.classList.toggle('still',reduced.matches);
  menu.dataset.page=paused?'pause':cleared?'cleared':'title';
  menu.setAttribute('aria-label',paused?actions.pauseHeading:document.title);
  menu.innerHTML='<div class="menu-room"'+(orbital?' data-scene="pending"':'')+'><div class="menu-glass">'+
    (paused?'<h1></h1>':'<h1 class="wordmark"></h1>')+
    '<div class="menu-options">'+
    '<button data-desk="room" id="'+first+'"></button>'+
    '<button data-desk="lab" id="open-settings"></button>'+
    '<button data-desk="studio" id="'+(paused?'return-home':'exit-game')+'"></button>'+
    '</div></div></div>';
  const host=menu.querySelector<HTMLElement>('.menu-room')!;
  const labels=orbital?menuStudy(paused).words:actions.title;
  for(const id of desks)host.querySelector('[data-desk="'+id+'"]')!.textContent=labels[id];
  if(!orbital)host.style.backgroundImage='url("'+assetRoot+'sets/01/main.webp")';
  if(paused){
    host.querySelector('h1')!.textContent=actions.pauseHeading;
    byId('resume-game').onclick=()=>{
      close();
      pauseActions!.resume();
      pauseActions=undefined;
    };
    byId('return-home').onclick=()=>{
      loading=true;
      pauseActions!.home();
    };
  }else{
    menu.querySelector('.wordmark')!.setAttribute('aria-label',document.title);
    byId(first).onclick=()=>{
      if(loading)return;
      feedback('start');
      loading=true;
      menu.dataset.loading='';
      if(cleared)session?.focus('room');
      else intro=beginIntro(menu,reduced.matches);
      startGame();
    };
    byId('exit-game').onclick=()=>{feedback('back');exit()};
  }
  byId('open-settings').onclick=()=>{feedback('switch');settings()};
  if(orbital){
    if(focus)keyboard=byId(focus).dataset.desk as Desk;
    orbit(host,paused,!!focus);
  }
  present(focus??first);
}

export function showTitle(start:()=>void,postgame=false){
  cleared=postgame;
  startGame=start;
  choices();
  titleMusic();
}

export const titleTransition=()=>intro;

export function titleLoaded(){
  if(!loading||pauseActions)return;
  loading=false;
  delete menu.dataset.loading;
  intro?.dispose();
  intro=undefined;
  close();
  mix.release('title','approach');
  if(cleared){
    // No return from the cat room without a fresh document. Release even
    // a still-loading GLB when Enter arrived before its first frame.
    void player?.then(show=>show.dispose(),()=>{});
    player=undefined;
  }
}

export function showPause(actions:Actions){
  if(menu.open)return;
  // Let resume() restore the editable caret. Chromium's automatic dialog
  // restore can leave the input focused but unable to insert typed text.
  if(document.activeElement instanceof HTMLInputElement)document.activeElement.blur();
  pauseActions=actions;
  choices();
}

function settings(){
  leaveOrbit();
  menu.dataset.page='settings';
  menu.setAttribute('aria-label','设置');
  menu.innerHTML='<div class="menu-settings"><h1>设置</h1>'+
    '<fieldset><legend>声音</legend><div class="volume-controls"></div><button id="toggle-mute">静音</button></fieldset>'+
    '<fieldset><legend>显示</legend><button id="toggle-screen">全屏</button>'+
    '<button id="toggle-motion">减少动态效果</button></fieldset>'+
    '<button id="settings-back">返回</button></div>';
  const full=byId('toggle-screen'),motion=byId('toggle-motion'),mute=byId('toggle-mute');
  const refresh=()=>{
    motion.setAttribute('aria-pressed',String(reduced.matches));
    motion.disabled=systemMotion.matches;
    mute.setAttribute('aria-pressed',String(mix.isMuted));
  };
  for(const bus of Object.keys(busLabels) as Bus[]){
    const label=document.createElement('label');
    const input=document.createElement('input'),value=document.createElement('span');
    label.textContent=busLabels[bus];
    input.type='range';
    input.id='volume-'+bus;
    input.setAttribute('aria-label',busLabels[bus]);
    input.value=String(Math.round(mix.levels[bus]*100));
    function paint(){
      value.textContent=input.value;
      input.style.setProperty('--level',input.value+'%');
    }
    paint();
    input.oninput=()=>{
      mix.set(bus,input.valueAsNumber/100);
      paint();
      refresh();
      if(bus==='master'||bus==='effects')feedback('adjust');
    };
    label.append(input,value);
    menu.querySelector('.volume-controls')!.append(label);
  }
  mute.onclick=()=>{mix.mute(!mix.isMuted);refresh();feedback('switch')};
  full.setAttribute('aria-pressed',String(fullscreen));
  full.disabled=!desktopWindow&&!document.fullscreenEnabled;
  full.onclick=async()=>{
    feedback('switch');
    if(desktopWindow){desktopWindow.toggleFullscreen();return}
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    }catch{showFullscreen(!!document.fullscreenElement)}
  };
  motion.onclick=()=>{
    feedback('switch');
    lowMotion=!lowMotion;
    try{localStorage.setItem(motionKey,String(lowMotion))}catch{}
    refresh();
  };
  byId('settings-back').onclick=()=>{feedback('back');choices('open-settings')};
  refresh();
  present('volume-master');
}

menu.oncancel=e=>e.preventDefault();
menu.onpointerdown=e=>{
  wakeTitle();
  if(e.target instanceof Element&&(e.target.closest('[data-scene="live"]')||
    !e.target.closest('button,label,input,.menu-settings')))e.preventDefault();
};
menu.addEventListener('pointerup',wakeTitle);
menu.addEventListener('pointermove',event=>{
  if(loading||event.buttons||!(event.target instanceof HTMLButtonElement))return;
  if(event.pointerType&&event.target.closest('[data-scene="live"]'))return;
  moveTo(event.target,true);
});
menu.addEventListener('click',e=>{
  // Native pointer clicks can still follow a drag. The live scene already
  // validated pointerup. Keep keyboard and assistive button activation.
  const nativePointer=e.detail>0||e instanceof PointerEvent&&!!e.pointerType;
  if(loading||nativePointer&&e.target instanceof Element&&e.target.closest('[data-scene="live"]')){
    e.preventDefault();
    e.stopImmediatePropagation();
    return;
  }
  wakeTitle();
},true);
menu.onkeydown=e=>{
  e.stopPropagation();
  if(loading){e.preventDefault();return}
  if(session?.pressing){
    if(e.key==='Escape')session.cancel();
    e.preventDefault();
    return;
  }
  wakeTitle();
  const controls=Array.from(menu.querySelectorAll<HTMLElement>('button:enabled,input:enabled'));
  const index=controls.indexOf(document.activeElement as HTMLElement);
  if(e.key==='Escape'){
    e.preventDefault();
    if(e.repeat)return;
    if(menu.dataset.page==='settings')byId('settings-back').click();
    else if(pauseActions)byId('resume-game').click();
  }else if(e.key==='ArrowUp'||e.key==='ArrowDown'||e.key==='Tab'){
    e.preventDefault();
    const previous=e.key==='Tab'?e.shiftKey:e.key==='ArrowUp';
    moveTo(controls[(index+controls.length+(previous?-1:1))%controls.length]);
  }else if(e.key==='Enter'||(e.key===' '&&e.target instanceof HTMLButtonElement)){
    e.preventDefault();
    if(!e.repeat)controls[index]?.click();
  }
};
