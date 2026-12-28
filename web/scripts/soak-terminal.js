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
  check(document.title==='terminalOk','Stale browser title');
  if(phase!=='cats'){
    const mark=document.querySelector('#game-menu .wordmark');
    check(mark?.getAttribute('aria-label')===document.title&&mark.closest('dialog').getAttribute('aria-label')===document.title,'Stale game title');
  }
  if(!phase)return false;
  if(phase==='cats'){
    check(page('cleared')&&document.activeElement.id==='enter-room','Cleared launch skipped the menu');
    key('Enter');
    const deadline=performance.now()+12000;
    while(!document.getElementById('cat-command')){
      check(performance.now()<deadline,'Failed to enter the cat room from the keyboard');
      await new Promise(requestAnimationFrame);
    }
    const room=document.querySelector('.cleared-cats');
    const input=room?.querySelector('input');
    check(input&&document.activeElement===input&&room.querySelectorAll('canvas').length===2,'Missing cat room or computer');
    check(!document.querySelector('#stage,#game-menu,#command-Room')&&room.classList.contains('still'),'Loaded a regular game or ignored motion preference');
    const crt=input.closest('section').getBoundingClientRect(),field=input.getBoundingClientRect();
    check(crt.width>0&&field.width>0&&field.left>crt.left&&field.right<crt.right&&field.bottom<crt.bottom,'Input outside cat CRT');
    const idle=room.textContent;
    check(!/reset/i.test(idle+input.placeholder)&&!input.value,'Cat computer leaked the command at rest');
    for(const line of ['cat','sleep','cd lab','reset extra','preset','reset!']){
      edit(input,line);
      key('Enter');
      check(input.value===''&&!input.readOnly&&localStorage.getItem(p.clearedKey)==='true','Unexpected command '+line);
    }
    key('Escape');
    for(const prefix of ['','r','res','rese']){
      edit(input,prefix);
      check(room.textContent===idle,'Cat computer suggested a command');
      key('Tab');
      check(room.textContent===idle&&input.value===prefix&&document.activeElement===input,'Cat computer revealed a command on Tab');
    }
    key('Enter');
    check(!input.readOnly&&localStorage.getItem(p.clearedKey)==='true','Submitted a partial command');
    edit(input,'res');
    key('Escape');
    check(input.value==='','Escape did not clear the draft');
    edit(input,' RESET ');
    key('Enter',{isComposing:true});
    check(input.value===' RESET '&&!input.readOnly,'IME confirmation sent the command');
    await report('cat-computer',{width:crt.width,readable:field.width,onlyReset:true});
    const wait=leaving('clean');
    key('Enter');
    await wait;
  }
  check(page('title')&&!document.querySelector('.cleared-cats'),'Expected a new title');
  check(!localStorage.getItem(p.clearedKey)&&!localStorage.getItem(p.openingCallKey)&&!localStorage.getItem(p.heardLinesKey),'Stale progress');
  check(localStorage.getItem('terminal-ok.reduced-motion')==='true','Preferences deleted');
  await report('reset',{phase});
  if(phase==='ending'){
    localStorage.setItem(p.clearedKey,'true');
    localStorage.setItem(p.openingCallKey,'3');
    localStorage.setItem(p.heardLinesKey,JSON.stringify(['virtual','knew','paper']));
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
  const typed={...terminal.caret};
  function peak(anchor=typed){
    const x=Math.round(anchor.x*bitmap.width)+44;
    const y=Math.round(anchor.y*bitmap.height)-80;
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
  edit(input,'cd ');
  key('Tab');
  check(input.value==='cd ','Tab filled an empty argument');
  edit(input,'cd f');
  key('Tab');
  check(input.value==='cd fileroom/','Folder completion failed');
  await tick();await tick();
  const afterSlash=peak(terminal.caret);
  key('Tab');
  check(input.value==='cd fileroom/','Tab descended without a prefix');
  edit(input,'cd fileroom/c');
  await tick();await tick();
  const afterLetter=peak(terminal.caret);
  check(afterSlash<=blank+10&&afterLetter>afterSlash+30,'Expected a hint only after typing a child name '+[blank,afterSlash,afterLetter]);
  key('Tab');
  check(input.value==='cd fileroom/cb1-1/','Child name did not complete');
  key('Tab');
  check(input.value==='cd fileroom/cb1-2/','Sibling cycling lost its prefix');
  edit(input,'');
  await report('hint',{blank,ghost,filled,afterSlash,afterLetter});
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
  await send('cat photo2.png','q','run phone',p.labPhone,'echo 123 > note.txt','cd workbench');
  await until(idle);
  const input=document.activeElement;
  edit(input,'mv cd-rack/lp2');
  await tick();key('Tab');
  check(input.value==='mv cd-rack/lp2.mp3','Missing record suffix');
  const {rack,slots}=await import('/room-storage.ts');
  const files=()=>get().storage.snapshot.files;
  const before=Object.keys(files()[rack]).sort().join();
  for(const [slot,first,second] of [['player','lp2.mp3','lp1.mp3'],['dvd','rain_window.mp4','seaside_1998.mp4']]){
    const path=slots[slot];
    await send('mv '+first.split('.')[0]+' '+slot,'mv '+second+' '+slot);
    await until(idle);
    check(Object.keys(files()[path]).join()===second&&first in files()[rack]&&!(second in files()[rack]),'Bad swap '+slot);
    await send('mv '+slot+'/'+second.split('.')[0]+' cd-rack');
    await until(idle);
    check(Object.keys(files()[rack]).sort().join()===before&&!Object.keys(files()[path]).length,'Missing returned disc '+slot);
    await send('run '+slot);
    if(slot==='player'){
      await until(s=>s.transport.running&&!s.sceneProps.turntable.ejected);
      await send('run player');
      await until(s=>!s.transport.running);
    }else{
      // A default disc is physically loaded even before its film is supplied.
      await until(s=>!s.sceneBus.readingDvd&&!s.sceneProps.dvd.busy);
      check(!get().sceneProps.dvd.ejected,'Default DVD stayed outside the drive');
      if(get().sceneBus.dvdDisc.path){
        await until(s=>s.movie.active&&s.sceneProps.dvd.playing);
        await send('q');
        await until(s=>!s.movie.active);
      }else{
        const {movie,sceneProps:{dvd},terminal}=get();
        check(!movie.active&&!dvd.playing&&!dvd.seconds&&terminal.capturing,'Missing film claimed the display or ran a timer');
      }
    }
    await report('default-playback',{slot,first,second});
  }
  await send('cd /','run radio',p.targetRadioChannel,'run mic',p.targetMicPhrase,'run easel');
  await until(idle);
  const studio=document.activeElement;
  edit(studio,p.dreamDiaryName);
  key('Tab');
  check(studio.value===p.dreamDiaryName+'.txt','Studio file prompt lost the diary');
  check(get().storage.snapshot.files['Lab:/']['note.txt']==='82460','Note lost');
  const start=get().playClock.now();
  key('Enter');
  await until(s=>s.sceneBus.painting&&s.terminal.waiting);
  await until(s=>!s.sceneBus.painting&&idle(s),p.paintMs+4000);
  const painted=Math.round(get().playClock.now()-start);
  const {default:copy}=await import('/studio-script.json');
  check(painted>=p.paintMs-2&&get().sceneBus.current.description===copy.finished,'Painting ended early or did not finish');
  await report('paint',{painted});
  await send('run easel');
  await report('terminal',{cwd:get().sceneBus.cwd,pending:get().sceneBus.awaitingAnswer});
  localStorage.setItem('terminal-ok.reduced-motion','true');
  localStorage.setItem(p.openingCallKey,'3');
  const wait=leaving('round');
  edit(studio,'reset');
  key('Enter');
  await wait;
}
