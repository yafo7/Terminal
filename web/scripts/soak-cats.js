// This runs on an isolated origin and never touches the player's profile.
import {mix} from '/sound-mix.ts';
import {pawClips} from '/cat-play.ts';
export async function testCats({p,tick,check,errors}){
  localStorage.setItem(p.clearedKey,'true');
  const played=[],play=mix.play.bind(mix);
  mix.play=(id,opts)=>{
    const voice=play(id,opts);
    if(voice)played.push(voice);
    return voice;
  };
  await import('/entry.ts');
  const deadline=performance.now()+20000;
  async function until(read){
    while(!read()){check(performance.now()<deadline,'Postgame menu timed out');await tick()}
  }
  const menu=document.querySelector('#game-menu');
  check(menu?.open&&menu.dataset.page==='cleared'&&!document.getElementById('cat-command'),'Skipped postgame menu');
  check(!document.getElementById('command-Room')&&!document.getElementById('start-game'),'Loaded normal game after clearing');
  const live=()=>menu.querySelector('[data-scene="live"] canvas');
  await until(live);
  const canvas=live();
  check([...menu.querySelectorAll('button')].map(b=>b.textContent).join('|')==='进入房间|设置|退出','Postgame labels');
  document.getElementById('open-settings').click();
  check(menu.dataset.page==='settings','Postgame settings missing');
  document.getElementById('settings-back').click();
  await until(live);
  check(menu.dataset.page==='cleared'&&live()===canvas,'Settings reset the cleared menu');
  document.getElementById('enter-room').click();
  await until(()=>document.getElementById('cat-command'));
  check(!document.querySelector('.intro-credit,#game-menu,#command-Room'),'Wrong transition to cats');
  const label=document.querySelector('.cat-crt [role="status"]'),input=document.getElementById('cat-command');
  const welcome='welcome to cats world！';
  await document.fonts.ready;
  check(input&&document.activeElement===input&&label.textContent===welcome,'Missing cat CRT or welcome');
  check(label.scrollHeight<=label.clientHeight+1&&label.scrollWidth<=label.clientWidth+1,'Clipped cat greeting');
  const enter=key=>input.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
  input.value='ls';
  enter('Enter');
  check(label.textContent.includes('ls'),'Missing cat shell response');
  enter('Escape');
  check(label.textContent===welcome,'Greeting not restored after escape');
  const start=performance.now(),ids=()=>new Set(played.filter(v=>v.startedAt!==undefined).map(v=>v.clip));
  const required=['cats',...pawClips];
  while(performance.now()-start<11500&&!required.every(id=>ids().has(id)))await tick();
  check(!errors.length,errors.join('; '));
  const tracks=[...ids()];
  check(required.every(id=>tracks.includes(id)),'Silent cue '+JSON.stringify(tracks));
  check(mix.beds.get('score')?.clip==='cats'&&played.filter(v=>v.clip==='cats').length===1,'Overlapping music');
  const music=await mix.buffers.get('cats');
  check(Math.abs(music.duration-32)<.05,'Unexpected loop '+music.duration);
  const channel=music.getChannelData(0);
  check(Math.abs(channel[0]-channel.at(-1))<.01,'Abrupt loop seam');
  mix.mute(true);
  check(mix.silent,'Cat room ignored mute');
  return {tracks,loopSeconds:music.duration,greeting:label.textContent};
}
