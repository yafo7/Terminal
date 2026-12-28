import {isResetLine,restartClean} from './postgame.ts';
import {catFace,glass,Ink,roomSize} from './cat-ink.ts';
import {playRoom} from './cat-actors.ts';
import {litKey,paintRoom} from './cat-room-art.ts';
import {motionKey,readMotion,systemMotion} from './reduced-motion.ts';
import room from './room-script.json' with {type:'json'};
import './cat-room.css';

function connectComputer(root:HTMLElement,press:(key:string)=>void){
  const crt=root.querySelector<HTMLElement>('.cat-crt')!;
  const input=root.querySelector('input')!;
  const reply=crt.querySelector<HTMLElement>('[role="status"]')!;
  const cursor=crt.querySelector<HTMLElement>('i')!;
  const face=crt.querySelector<HTMLElement>('.cat-strip')!;
  let composing=false;
  const focus=()=>{if(!input.readOnly)input.focus({preventScroll:true})};
  function caret(){
    const pos=input.selectionEnd??input.value.length;
    cursor.hidden=composing||input.readOnly||input.selectionStart!==pos||/[^\x20-\x7e]/.test(input.value);
    input.style.caretColor=cursor.hidden?'currentColor':'transparent';
    cursor.style.left='calc('+pos+'ch - '+input.scrollLeft+'px)';
    cursor.style.width=pos<input.value.length?'.16ch':'1ch';
  }
  input.addEventListener('compositionstart',()=>{composing=true;caret()});
  input.addEventListener('compositionend',()=>{composing=false;caret()});
  input.addEventListener('input',caret);
  input.addEventListener('scroll',caret);
  document.addEventListener('selectionchange',caret);
  document.addEventListener('pointerdown',event=>{
    if(event.target!==input){
      event.preventDefault();
      focus();
    }
  });
  document.addEventListener('contextmenu',event=>event.preventDefault());
  window.addEventListener('focus',focus);
  input.addEventListener('keydown',async event=>{
    if(event.isComposing||composing||event.altKey||event.metaKey||event.ctrlKey||input.readOnly)return;
    press(event.key);
    if(event.key==='Escape'){
      input.value='';
      reply.textContent='';
      face.textContent='(=^.^=)';
      caret();
      return;
    }
    // This computer has no public command list. Keep focus without giving a hint.
    if(event.key==='Tab'){event.preventDefault();return}
    if(event.key!=='Enter')return;
    event.preventDefault();
    const line=input.value.trim();
    if(!isResetLine(line)){
      reply.textContent=line?room.errors.unknown.replace('<command>',()=>line.split(/\s+/)[0]):'';
      face.textContent=line?'(=?.?=)':'(=^.^=)';
      input.value='';
      caret();
      return;
    }
    input.readOnly=true;
    reply.textContent='';
    caret();
    try{
      await restartClean();
    }catch(error){
      console.error(error);
      input.readOnly=false;
      caret();
      focus();
    }
  });
  caret();
  focus();
}

export async function showCats(){
  const root=document.createElement('main');
  root.className='cleared-cats';
  root.setAttribute('aria-label','Room');
  root.innerHTML='<div class="cat-room">'+
    '<canvas aria-label="俯视的字符房间，颜文字猫咪在电脑桌和档案柜之间玩耍"></canvas>'+
    '<canvas aria-hidden="true"></canvas>'+
    '<section class="cat-crt" aria-label="Room 电脑">'+
    '<div class="cat-strip" aria-hidden="true">(=^.^=)</div>'+
    '<div role="status"></div>'+
    '<label>Room:/$ <span><input id="cat-command" aria-label="Room:/$" autocomplete="off" '+
    'autocapitalize="off" spellcheck="false" maxlength="64" enterkeyhint="go">'+
    '<i></i></span></label>'+
    '</section></div>';
  const stage=root.querySelector<HTMLElement>('.cat-room')!;
  const screen=root.querySelector<HTMLElement>('.cat-crt')!;
  screen.style.left=glass.x/roomSize.w*100+'%';
  screen.style.top=glass.y/roomSize.h*100+'%';
  screen.style.width=glass.w/roomSize.w*100+'%';
  screen.style.height=glass.h/roomSize.h*100+'%';
  const [base,actors]=root.querySelectorAll('canvas');
  await document.fonts.load('20px "'+catFace+'"').catch(()=>{});
  document.body.replaceChildren(root);
  let key='',litUntil=0;
  connectComputer(root,value=>{key=value;litUntil=performance.now()+145});
  let animation:Ink,scale=0,elapsed=.7,last=0,raf=0;
  function resize(){
    const size=Math.min(2.5,Math.max(1.25,stage.clientWidth*devicePixelRatio/roomSize.w));
    if(size===scale)return;
    scale=size;
    paintRoom(new Ink(base,size));
    animation=new Ink(actors,size);
    playRoom(animation,elapsed);
  }
  function frame(now:number){
    raf=requestAnimationFrame(frame);
    if(!last)last=now;
    if(now-last<1000/30-1)return;
    elapsed+=Math.min(now-last,100)/1000;
    last=now;
    playRoom(animation,elapsed);
    if(now<litUntil)litKey(animation,key);
  }
  function motion(){
    cancelAnimationFrame(raf);
    last=0;
    const still=systemMotion.matches||readMotion();
    root.classList.toggle('still',still);
    if(still)playRoom(animation,elapsed);
    if(!still&&!document.hidden)raf=requestAnimationFrame(frame);
  }
  resize();
  window.addEventListener('resize',resize);
  document.addEventListener('visibilitychange',motion);
  systemMotion.addEventListener('change',motion);
  window.addEventListener('storage',e=>{if(e.key===motionKey)motion()});
  motion();
}
