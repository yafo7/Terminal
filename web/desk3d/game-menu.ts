import { assetRoot } from './asset-root.ts';
import { busLabels, mix, type Bus } from './sound-mix.ts';
import './game-menu.css';

const motionKey='terminal-ok.reduced-motion';
const systemMotion=matchMedia('(prefers-reduced-motion: reduce)');
function readMotion(){
  try{return localStorage.getItem(motionKey)==='true'}catch{return false}
}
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
  menu.setAttribute('aria-label',paused?'暂停':'Terminal Seven');
  menu.innerHTML='<div class="menu-room"><div class="menu-glass">'+
    (paused?'<h1>暂停</h1>':'<h1 class="wordmark" aria-label="Terminal Seven"></h1>')+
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
    const room=menu.querySelector<HTMLElement>('.menu-room')!;
    room.style.backgroundImage='url("'+assetRoot+'sets/01/main.webp")';
    byId('start-game').onclick=()=>{
      if(loading)return;
      loading=true;
      mix.start();
      menu.dataset.loading='';
      startGame();
    };
    byId('exit-game').onclick=exit;
  }
  byId('open-settings').onclick=settings;
  present(focus??(paused?'resume-game':'start-game'));
}

export function showTitle(start:()=>void){
  startGame=start;
  choices();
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
    input.oninput=()=>{mix.set(bus,input.valueAsNumber/100);paint();refresh()};
    label.append(input,value);
    menu.querySelector('.volume-controls')!.append(label);
  }
  mute.onclick=()=>{mix.mute(!mix.isMuted);refresh()};
  full.disabled=!document.fullscreenEnabled;
  full.onclick=async()=>{
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    }catch{full.disabled=true}
    refresh();
  };
  motion.onclick=()=>{
    lowMotion=!lowMotion;
    try{localStorage.setItem(motionKey,String(lowMotion))}catch{}
    refresh();
  };
  byId('settings-back').onclick=()=>choices('open-settings');
  refresh();
  present('volume-master');
}

document.addEventListener('fullscreenchange',()=>{
  if(menu.open&&menu.dataset.page==='settings')
    byId('toggle-screen').setAttribute('aria-pressed',String(!!document.fullscreenElement));
});
menu.oncancel=e=>e.preventDefault();
menu.onpointerdown=e=>{
  if(e.target instanceof Element&&!e.target.closest('button,label,input,.menu-settings'))e.preventDefault();
};
menu.addEventListener('pointermove',event=>{
  if(loading||event.buttons||!(event.target instanceof HTMLButtonElement))return;
  if(document.activeElement!==event.target)event.target.focus({preventScroll:true});
});
menu.addEventListener('click',e=>{
  if(loading){e.preventDefault();e.stopImmediatePropagation()}
},true);
menu.onkeydown=e=>{
  e.stopPropagation();
  if(loading){e.preventDefault();return}
  const controls=Array.from(menu.querySelectorAll<HTMLElement>('button:enabled,input:enabled'));
  const index=controls.indexOf(document.activeElement as HTMLElement);
  if(e.key==='Escape'){
    e.preventDefault();
    if(e.repeat)return;
    if(menu.dataset.page==='settings')choices('open-settings');
    else if(pauseActions)byId('resume-game').click();
  }else if(e.key==='ArrowUp'||e.key==='ArrowDown'||e.key==='Tab'){
    e.preventDefault();
    const previous=e.key==='Tab'?e.shiftKey:e.key==='ArrowUp';
    controls[(index+controls.length+(previous?-1:1))%controls.length].focus();
  }else if(e.key==='Enter'||(e.key===' '&&e.target instanceof HTMLButtonElement)){
    e.preventDefault();
    if(!e.repeat)controls[index]?.click();
  }
};
