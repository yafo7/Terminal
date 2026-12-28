// Exercise two real rounds on one fresh origin. Only the final timeout is
// shortened. No voice IDs, puzzle flags or items are seeded by this test.
import script from '/workshop-script.json';
import captions from '/voice-subtitles.json';
import {dialogueSubtitle} from '/scene-sound.ts';

export async function playAgain({get,send,p,report,check,until,idle,tick,sleepCheck,repeat,inventory,original,continuePainting}){
  const {countdown:clock,sceneBus:bus}=get();
  const subtitle=document.getElementById('voice-subtitle');
  const direction=document.getElementById('voice-direction');
  const saved=()=>JSON.parse(localStorage.getItem(p.heardLinesKey)||'[]');
  const spoken=[],hints=new Set();
  const log=new MutationObserver(()=>{
    if(subtitle.textContent&&spoken.at(-1)!==subtitle.textContent)spoken.push(subtitle.textContent);
    if(direction.textContent)hints.add(direction.textContent);
  });
  log.observe(subtitle,{childList:true});
  log.observe(direction,{childList:true});
  const ready=()=>until(s=>idle(s)&&!s.sound.inDialogue&&!s.sound.subtitle&&!s.sceneBus.workshop.thinking);
  const step=async(...lines)=>{await send(...lines);await ready()};
  const hint=async id=>until(s=>idle(s)&&direction.textContent===script.hints[id],25000);
  const incoming=async id=>{
    if(repeat){
      await ready();
      check(!bus.workshop.ringing&&!bus.workshop.queued,'Old call was armed: '+id);
      const page=get().terminal.body.textContent;
      await send('help');
      await until(()=>subtitle.textContent===dialogueSubtitle(id,0),10000);
      check(get().terminal.body.textContent===page,'Help overwrote the CRT');
    }else{
      await until(()=>bus.workshop.ringing&&direction.textContent==='run phone');
      await send('run phone');
    }
    await ready();
    check(!bus.workshop.ringing&&saved().includes(id),'Missing fyy call '+id);
    await report('fyy',{repeat,id,activeHelp:repeat});
  };
  const dial=async(out,id)=>{
    const offset=spoken.length;
    await step('run phone',out?p.labPhone:p.roomPhone);
    check(bus.workshop.conversation.short===repeat,'Unexpected phone plan '+id);
    const actual=spoken.slice(offset);
    if(repeat){
      const expected=(out?['investigator','researcher']:['researcher-return','investigator-return']).map(k=>captions[k][0].text);
      check(JSON.stringify(expected)===JSON.stringify(actual),'Short call mismatch '+JSON.stringify(actual));
    }else check(actual.includes(dialogueSubtitle(id,0)),'Missing first call '+id);
    await report('dial',{repeat,id,captions:actual.length});
  };
  check(clock.running&&clock.remaining===p.durationSeconds,'New round inherited a frozen timer');
  check(repeat?saved().includes('act'):!saved().length,'History did not follow the player');
  await until(()=>clock.remaining<p.durationSeconds);
  await send('forever');
  const remaining=clock.remaining,started=performance.now();
  check(!clock.running&&!get().playClock.paused,'Forever paused simulation');
  await step('run clock');
  const clockText=get().terminal.body.textContent;
  await sleepCheck(540);
  await step('cd fileroom');
  await step('cd cb2-2');
  await hint('takeCard');
  if(repeat)check(!spoken.length,'Repeated cabinet observation '+spoken.join(','));
  await step('mount card.txt','cd /');
  // Let the arrival frame show its direction before putting the card down.
  await hint('placeCard');
  await step('umount card.txt','run clock');
  check(clockText===get().terminal.body.textContent,'Different visible time while frozen');
  await dial(true,'hello');
  await step('cd bookshelf','mount computer','cd x02-y02','cd box');
  await hint('inBox');
  await step('mv key.obj cb2-2','cd /');
  await dial(false,'done');
  await step('cd fileroom/cb2-2');
  await hint('useKey');
  await step('run key','cd diary','cat 061231','q');
  await incoming('folio');
  await step('cd /');
  await dial(true,'askRadio');
  await hint('tune');
  await step('run radio',p.targetRadioChannel);
  await hint('microphone');
  await send('run mic',p.targetMicPhrase);
  await hint('dream');
  await ready();
  if(repeat)check(spoken.includes(captions['painter-echo'][0].text)&&
    !spoken.includes(dialogueSubtitle('dream',0))&&!spoken.includes(dialogueSubtitle('ahem',0)),'Radio sequence was not shortened');
  await step('cd diary','cat '+p.dreamDiaryName,'q');
  await hint('paint');
  await send('run easel',p.dreamDiaryName);
  await hint('finished');
  await ready();
  await send('cat easel');
  await continuePainting();
  await hint('marks');
  await ready();
  await step('mv hometown.png cb2-2','cd /');
  await dial(true,'sent');
  await step('cd bookshelf','mount computer','cd x02-y02','cd cb2-2');
  await hint('lift');
  await step('mount hometown.png');
  await hint('board');
  await step('cd workbench');
  await hint('placePaper');
  await step('umount hometown.png');
  await hint('light');
  await step('run board');
  await incoming('scan');
  await step('q','cd /bookshelf','mount computer','cd x07-y03','cat 4');
  await step('q','cd /');
  await dial(false,'virtual');
  await incoming('finish');
  check(get().terminal.body.textContent.includes(p.finalDeleteAddress),'Final return lost the address');
  const missing=Object.keys(script.hints).filter(id=>!hints.has(script.hints[id]));
  check(!missing.length&&hints.has('run phone')!==repeat,'Missing hints '+missing.join(','));
  log.disconnect();
  if(!repeat)await until(()=>performance.now()-started>p.durationSeconds*1000+1000,240000);
  const elapsed=Math.round(performance.now()-started);
  check(clock.remaining===remaining&&!clock.running&&!get().ending,'Countdown leaked while frozen');
  await send('forever');
  await until(()=>clock.remaining<remaining,4500);
  await report('replay-round',{repeat,elapsed,remaining,resumed:clock.remaining,heard:saved().length,hints:hints.size});
  if(!repeat){
    const heard=localStorage.getItem(p.heardLinesKey);
    clock.reset(1);
    clock.start();
    await until(s=>s.ended);
    check(inventory()===original&&localStorage.getItem(p.heardLinesKey)===heard,'Expiry touched voice progress or kept items');
    sessionStorage.setItem('replay','repeat');
    location.reload();
  }else{
    await send('forever');
    sessionStorage.setItem('replay','clean');
    await send('reset');
  }
  return new Promise((_,reject)=>setTimeout(()=>reject(Error('Reload did not finish')),15000));
}
