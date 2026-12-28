import { assetRoot } from './asset-root.ts';
import { motionKey, readMotion, systemMotion } from './reduced-motion.ts';
import { busLabels, mix, type Bus } from './sound-mix.ts';
import './game-menu.css';

let lowMotion=readMotion();
export const reduced={get matches(){return systemMotion.matches||lowMotion}};

const menu=document.createElement('dialog');
menu.id='game-menu';
document.body.append(menu);
const byId=(id:string)=>menu.querySelector<HTMLButtonElement>('#'+id)!;
export const menuOpen=()=>menu.open;

type Actions={resume:()=>void;home:()=>void};
let pauseActions:Actions|undefined;
let startGame:()=>void;
let loading=false;

// The title is a close view of the Room CRT. Start just before a pair of
// piano notes. SceneSound.enter reuses both loops and fades to desk levels.
function titleMusic(){
  mix.bed('score','room',.56,'music',.55,0,24);
  mix.bed('space','flat',.13,'space',1.1);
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
  if(document.activeElement===item)return;
  item.focus({preventScroll:pointer});
  // Hover can't grant autoplay. Don't queue a burst for the first real click.
  if(document.activeElement===item&&(!pointer||mix.clockRunning))feedback('move');
}

function close(){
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
function choices(focus?:string){
  const paused=!!pauseActions;
  menu.classList.toggle('still',reduced.matches);
  menu.dataset.page=paused?'pause':'title';
  menu.setAttribute('aria-label',paused?'暂停':document.title);
  menu.innerHTML='<div class="menu-room"><div class="menu-glass">'+
    (paused?'<h1>暂停</h1>':'<h1 class="wordmark"></h1>')+
    '<div class="menu-options">'+
    (paused?'<button id="resume-game">继续游戏</button>':'<button id="start-game">开始游戏</button>')+
    '<button id="open-settings">设置</button>'+
    (paused?'<button id="return-home">回到主页面</button>':'<button id="exit-game">退出</button>')+
    '</div></div></div>';
  if(paused){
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
    const room=menu.querySelector<HTMLElement>('.menu-room')!;
    room.style.backgroundImage='url("'+assetRoot+'sets/01/main.webp")';
    byId('start-game').onclick=()=>{
      if(loading)return;
      feedback('start');
      loading=true;
      menu.dataset.loading='';
      startGame();
    };
    byId('exit-game').onclick=()=>{feedback('back');exit()};
  }
  byId('open-settings').onclick=()=>{feedback('switch');settings()};
  present(focus??(paused?'resume-game':'start-game'));
}

export function showTitle(start:()=>void){
  startGame=start;
  choices();
  titleMusic();
}

export function titleLoaded(){
  if(!loading||menu.dataset.page!=='title')return;
  loading=false;
  delete menu.dataset.loading;
  close();
}

export function showPause(actions:Actions){
  if(menu.open)return;
  pauseActions=actions;
  choices();
}

function settings(){
  menu.dataset.page='settings';
  menu.setAttribute('aria-label','设置');
  menu.innerHTML='<div class="menu-settings"><h1>设置</h1>'+
    '<fieldset><legend>声音</legend><div class="volume-controls"></div><button id="toggle-mute">静音</button></fieldset>'+
    '<fieldset><legend>显示</legend><button id="toggle-screen">全屏</button>'+
    '<button id="toggle-motion">减少动态效果</button></fieldset>'+
    '<button id="settings-back">返回</button></div>';
  const full=byId('toggle-screen'),motion=byId('toggle-motion'),mute=byId('toggle-mute');
  const refresh=()=>{
    full.setAttribute('aria-pressed',String(!!document.fullscreenElement));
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
  full.disabled=!document.fullscreenEnabled;
  full.onclick=async()=>{
    feedback('switch');
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    }catch{full.disabled=true}
    refresh();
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

document.addEventListener('fullscreenchange',()=>{
  if(menu.open&&menu.dataset.page==='settings')
    byId('toggle-screen').setAttribute('aria-pressed',String(!!document.fullscreenElement));
});
menu.oncancel=e=>e.preventDefault();
menu.onpointerdown=e=>{
  wakeTitle();
  if(e.target instanceof Element&&!e.target.closest('button,label,input,.menu-settings'))e.preventDefault();
};
menu.addEventListener('pointerup',wakeTitle);
menu.addEventListener('pointermove',event=>{
  if(loading||event.buttons||!(event.target instanceof HTMLButtonElement))return;
  moveTo(event.target,true);
});
menu.addEventListener('click',e=>{
  if(loading){e.preventDefault();e.stopImmediatePropagation();return}
  wakeTitle();
},true);
menu.onkeydown=e=>{
  e.stopPropagation();
  if(loading){e.preventDefault();return}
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
