// Isolated Web profile only. Check the actual CRT pixels, input and scene
// state across hard reloads without exposing test hooks in the game.
const phase=sessionStorage.getItem('terminal.phase');
function leaving(next){
  sessionStorage.setItem('terminal.phase',next);
  return new Promise((_,reject)=>setTimeout(()=>reject(Error('Did not reload: '+next)),10000));
}
function endingReset(key){
  for(const letter of 'reset')key(letter);
  key('Enter');
}
export async function atEntry({p,check,key,page,report}){
  if(!phase)return false;
  if(phase==='cats'){
    check(document.querySelector('.cleared-cats'),'Missing cleared-game screen');
    const wait=leaving('clean');
    endingReset(key);
    await wait;
  }
  check(page('title')&&!document.querySelector('.cleared-cats'),'Expected a new title');
  check(!localStorage.getItem(p.clearedKey)&&!localStorage.getItem(p.openingCallKey),'Stale progress');
  check(localStorage.getItem('terminal-ok.reduced-motion')==='true','Preferences deleted');
  await report('reset',{phase});
  if(phase==='ending'){
    localStorage.setItem(p.clearedKey,'true');
    localStorage.setItem(p.openingCallKey,'3');
    const wait=leaving('cats');
    location.reload();
    await wait;
  }
  return phase==='clean';
}
const edit=(input,value)=>{
  input.value=value;
  input.dispatchEvent(new Event('input',{bubbles:true}));
};

export async function beforeOpening({get,check,key,report,original,tick}){
  const {terminal,opening,countdown}=get();
  check(!countdown.running&&opening.phase==='tutorial','Opening did not restart');
  if(phase){
    check(original===sessionStorage.getItem('terminal.inventory'),'Dirty inventory after reset');
    return;
  }
  sessionStorage.setItem('terminal.inventory',original);
  const input=document.activeElement;
  const bitmap=terminal.bitmap;
  const ctx=bitmap.getContext('2d');
  // Ignore the blinking cursor and read only the cells after the typed prefix.
  edit(input,'cat ph');
  await tick();await tick();
  const x=Math.round(terminal.caret.x*bitmap.width)+44;
  const y=Math.round(terminal.caret.y*bitmap.height)-80;
  function peak(){
    const data=ctx.getImageData(x,y,180,66).data;
    let high=0;
    for(let i=0;i<data.length;i+=4)high=Math.max(high,data[i]);
    return high;
  }
  const ghost=peak();
  check(input.value==='cat ph'&&input.selectionStart===6,'Preview changed the native command');
  input.dispatchEvent(new CompositionEvent('compositionstart'));
  await tick();await tick();
  const blank=peak();
  input.dispatchEvent(new CompositionEvent('compositionend'));
  await tick();await tick();
  key('Tab');
  check(input.value==='cat photo1.png','First suggestion diverged from Tab');
  await tick();await tick();
  const filled=peak();
  check(ghost>blank+30&&ghost<filled-30,'Hint is hidden or indistinguishable '+[blank,ghost,filled]);
  key('Tab');
  check(input.value==='cat photo2.png','Repaint consumed a candidate');
  edit(input,'');
  await report('hint',{blank,ghost,filled});
}

export async function play({get,send,check,key,report,tick,until,idle,p}){
  if(phase==='round'){
    // A first call, if tracked by the opening, must start the sequence over.
    const heard=localStorage.getItem(p.openingCallKey);
    check(heard===null||heard==='1','Unexpected first call');
    await send(p.finalDeleteCommand+' '+p.finalDeleteAddress);
    await until(s=>s.ended);
    check(localStorage.getItem(p.clearedKey)==='true','Missing clear flag');
    const wait=leaving('ending');
    endingReset(key);
    await wait;
  }
  await send('cat photo2.png','q','run phone',p.labPhone,'echo 82460 > note.txt','cd workbench');
  await until(idle);
  const input=document.activeElement;
  edit(input,'mv cd-rack/lp2');
  await tick();key('Tab');
  check(input.value==='mv cd-rack/lp2.mp3','Missing record suffix');
  await send('mv lp2 player','mv player/lp2 cd-rack','mv rain_window DVD','cd DVD');
  await until(idle);
  check(get().sceneBus.dvdDisc?.name==='rain_window.mp4','Incorrect disc');
  await send('mv rain_window ../cd-rack','cd /','run radio',p.targetRadioChannel,'run mic',p.targetMicPhrase,'run easel');
  await until(idle);
  const studio=document.activeElement;
  edit(studio,p.dreamDiaryName);
  key('Tab');
  check(studio.value===p.dreamDiaryName+'.txt','Studio file prompt lost the diary');
  check(get().storage.snapshot.files['Lab:/']['note.txt']==='82460','Note lost');
  await report('terminal',{cwd:get().sceneBus.cwd,pending:get().sceneBus.awaitingAnswer});
  localStorage.setItem('terminal-ok.reduced-motion','true');
  localStorage.setItem(p.openingCallKey,'3');
  const wait=leaving('round');
  edit(studio,'reset');
  key('Enter');
  await wait;
}
