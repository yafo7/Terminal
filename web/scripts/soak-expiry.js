// Isolated Chromium only. Sample the actual graded GL frames before swap,
// and use the same origin on reload to exercise the real save and voice order.
import {SignalLoss} from '/scene-signal.ts';
import {lossDuration} from '/signal-loss.ts';
import {dialogueSubtitle} from '/scene-sound.ts';
import {firstCall} from '/workshop.ts';

export async function observe({get,canvas,check,report,until,key,inventory,original,p},round){
  const sheet=document.createElement('canvas'),w=400,h=225;
  sheet.width=w*3;sheet.height=h*3;
  const ctx=sheet.getContext('2d');
  const draw=SignalLoss.prototype.draw;
  const stamps=[0,1600,2700,3900,5100,6050,6770,7650,lossDuration];
  let index=0,holds=0,drift=0;
  SignalLoss.prototype.draw=function(time){
    const last=this.drawn;
    const done=draw.call(this,time);
    if(last===this.drawn)holds++;
    else if(this.elapsed>=stamps[index]){
      const height=w*canvas.height/canvas.width;
      ctx.drawImage(canvas,(index%3)*w,Math.floor(index/3)*h+(h-height)/2,w,height);
      index++;
    }
    drift=this.u.drift.value;
    return done;
  };
  await until(s=>s.ending,90000);
  const since=performance.now(),stamp=localStorage.getItem(p.openingCallKey);
  const revision=get().storage.snapshot.revision;
  const attempt=()=>{
    for(const c of ['Escape',...'sleep','Enter',...'reset','Enter',' '])key(c);
    window.dispatchEvent(new Event('resize'));
    window.dispatchEvent(new Event('focus'));
  };
  attempt();
  await until(s=>s.ended,30000);
  SignalLoss.prototype.draw=draw;
  const frozen=document.querySelector('.signal-hold');
  check(frozen&&canvas.hidden&&!document.querySelector('.terminal-ending'),'Wrong final screen');
  const pixels=()=>frozen.toDataURL('image/jpeg',.76);
  const before=pixels(),renders=get().renderer.info.render.frame;
  attempt();
  await new Promise(resolve=>setTimeout(resolve,610));
  check(before===pixels()&&get().ended&&!get().terminal.capturing&&!document.getElementById('game-menu').open,'Freeze did not hold');
  check(get().renderer.info.render.frame===renders,'Renderer still drawing behind the frozen frame');
  check(!get().movie.active&&get().transport.audio.paused&&!get().transport.running,'Playback survived expiry');
  check(get().storage.snapshot.revision===revision&&inventory()===original,'Stale inventory after expiry');
  check(!document.getElementById('voice-subtitle').textContent&&!get().mix.clockRunning,'Sound or subtitle left running');
  check(!localStorage.getItem(p.clearedKey)&&localStorage.getItem(p.openingCallKey)===stamp,'Wrong progress saved');
  check(!get().renderer.getContext().getError(),'WebGL error');
  await report('frames',{round,holds,drift,elapsed:Math.round(performance.now()-since),data:sheet.toDataURL('image/jpeg',.92).split(',')[1]});
  check(index===stamps.length,'Missing fields');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches||localStorage.getItem('terminal-ok.reduced-motion')==='true';
  check(reduced?drift===0:drift===1&&holds>=3,'Unexpected fragment drift or missed holds');
  const sample=i=>ctx.getImageData(i%3*w,Math.floor(i/3)*h,w,h).data;
  const held=frozen.getContext('2d').getImageData(0,0,frozen.width,frozen.height).data;
  let light=0;
  for(let i=1;i<held.length;i+=64)light+=held[i];
  check(light>held.length/64*3&&light<held.length/64*235,'Empty still after GL handoff');
  const initial=sample(0);
  for(let i=0;i<index;i++){
    const data=sample(i);
    let sum=0,delta=0;
    for(let j=0;j<data.length;j+=4){
      sum+=data[j+1];
      delta+=Math.abs(data[j+1]-initial[j+1]);
    }
    check(sum>w*h*3&&sum<w*h*235,'Blank field '+i);
    if(i===index-1)check(delta>w*h*4,'Missing image damage');
  }
}

export function reload(round){
  sessionStorage.setItem('expired',String(round));
  location.reload();
  return new Promise((_,reject)=>setTimeout(()=>reject(Error('Reload failed')),10000));
}
export async function reopen(test){
  const {get,check,send,p,until,report,mode}=test;
  const round=Number(sessionStorage.getItem('expired'));
  const {opening,terminal,countdown}=get();
  check(opening.phase==='ringing'&&!countdown.running&&countdown.remaining===420,'Replay did not skip tutorial');
  check(!terminal.body.textContent.includes('run computer')&&terminal.body.textContent.includes('run phone'),'Wrong replay prompt');
  check(Number(localStorage.getItem(p.openingCallKey))===Math.min(round,3),'Reload consumed a call');
  await send('run phone');
  if(round<3){
    const opening=dialogueSubtitle(firstCall(round),0);
    await until(()=>document.getElementById('voice-subtitle').textContent===opening,11000);
    check(!countdown.running,'Clock started before the call finished');
  }
  await until(()=>opening.phase==='playing');
  check(countdown.running&&countdown.remaining===420,'Missing full new round');
  await report('reopened',{round,heard:localStorage.getItem(p.openingCallKey),remaining:countdown.remaining});
  if(mode==='timeout'||round===6)return {reopened:true};
  return shorten(test,round);
}

export async function shorten(test,round){
  const {get,send,until,idle,p,report}=test;
  const {countdown}=get();
  if(round===0)await send('cat photo1.png');
  if(round===1){
    await send('cd fileroom');
    await until(s=>s.walk);
  }
  if(round===2){
    await send('run phone',p.labPhone);
    await until(s=>s.signal.cached,50000);
    const heard=JSON.parse(localStorage.getItem(p.heardLinesKey)||'[]');
    test.check(heard.includes('agree')&&!heard.includes('whereKey')&&!heard.includes('drawer'),
      'The outgoing side, interrupted observation and unheard reply were not distinguished');
  }
  if(round===3){
    await send('run phone',p.labPhone);
    const plan=get().sceneBus.workshop.conversation;
    test.check(!plan.short&&!plan.before.length&&plan.after.join()==='whereKey','Interrupted call did not resume on arrival');
    await send('run radio',p.targetRadioChannel,'run mic',p.targetMicPhrase);
    await until(s=>s.current===5&&idle(s));
    await send('cd sketchbook');
    await until(idle);
  }
  if(round===4){
    await send('run phone',p.labPhone,'cd workbench/cd-rack','mv rain_window.mp4 dvd','cd ../DVD','run dvd');
    test.check(get().sceneBus.workshop.conversation.short,'Completed conversation did not switch to short takes');
    // Expire while reading if the author has not supplied the movie yet.
    if(get().sceneBus.dvdDisc.path)await until(s=>s.movie.active&&s.sceneProps.dvd.playing);
    else await until(s=>s.sceneBus.readingDvd);
  }
  if(round===5){
    await send('sleep');
    for(const id of ['open-settings','toggle-motion','settings-back','resume-game'])document.getElementById(id).click();
  }
  const observing=observe(test,round);
  countdown.reset(1);
  countdown.start();
  if(round===2){
    // Expire inside the actual cut, before decoding can complete.
    countdown.deadline=performance.now();
    countdown.checkElapsed();
  }
  await report('shortened',{round,view:get().current});
  await observing;
  return reload(round+1);
}
