// The browser itself stays muted. Inspect the actual decoded signal upstream
// of its output, including after the game has reloaded back to the title.
import {mix} from '/sound-mix.ts';

export async function testTitle({button,check,key,report,tick}){
  const score=mix.beds.get('score'),air=mix.beds.get('space');
  check(score?.clip==='room'&&air?.clip==='flat','No Room beds under the title');
  const until=async (ok,message)=>{
    const limit=performance.now()+8000;
    while(!ok()){
      check(performance.now()<limit,message);
      await tick();
    }
  };
  const beat=async seconds=>{
    const target=mix.now+seconds;
    await until(()=>mix.now>=target,'Menu audio clock stalled');
  };
  const voices=clip=>[...mix.playing].filter(v=>v.clip===clip);
  const outputs=['music','space','effects','master'].map(bus=>{
    const analyser=mix.ctx.createAnalyser(),data=new Float32Array(analyser.fftSize);
    const gain=mix.channels[bus];
    gain.connect(analyser);
    return {
      peak(){
        analyser.getFloatTimeDomainData(data);
        return data.reduce((p,s)=>Math.max(p,Math.abs(s)),0);
      },
      detach:()=>gain.disconnect(analyser)
    };
  });
  const [music,space,effects,master]=outputs;
  try{
    await until(()=>music.peak()>.002&&space.peak()>.0004&&master.peak()>.001,
      'Missing piano, room ambience or master signal before input');
    check(!button('command-Room'),'Starting the score also started the game');
    const level=outputs.map(o=>+o.peak().toFixed(5));
    await mix.ctx.suspend();
    const hover=id=>button(id).dispatchEvent(new PointerEvent('pointermove',{bubbles:true}));
    hover('open-settings');hover('start-game');
    check(!mix.clockRunning&&!voices('key2').length,'Hover queued a sound while blocked');
    button('game-menu').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));
    await until(()=>mix.clockRunning,'First press failed to resume a suspended title');
    hover('open-settings');hover('open-settings');
    check(voices('key2').length===1,'Missing or repeated selection sound');
    await until(()=>effects.peak()>.002,'No sound on the effects bus');
    await beat(.12);
    key('ArrowUp');
    check(document.activeElement===button('start-game')&&voices('key2').length,'Keyboard navigation silent');
    button('open-settings').click();
    check(voices('switch').length,'Settings missing confirmation');
    button('toggle-mute').click();
    await beat(.23);
    check(master.peak()<.00001,'Mute leaked into the output');
    button('toggle-mute').click();
    await until(()=>master.peak()>.0002,'Could not unmute the title');
    const slider=button('volume-effects'),original=slider.value;
    const adjust=value=>{
      slider.value=value;
      slider.dispatchEvent(new Event('input',{bubbles:true}));
    };
    adjust(0);
    await beat(.65);
    check(effects.peak()<.00001,'Effects fader leaked');
    adjust(original);
    await until(()=>effects.peak()>.0002,'Slider did not preview the new level');
    key('Escape');
    check(voices('key3').length,'Escape back missing its sound');
    button('start-game').focus();
    check(mix.beds.get('score')===score&&mix.beds.get('space')===air,'Settings restarted the title');
    await report('title-sound',{level,resumed:true,mute:true});
  }finally{outputs.forEach(o=>o.detach())}
  return {
    starting(){check(voices('enter').length===1,'Start Game should make one Enter sound')},
    atDesk(desk){
      check(desk===mix&&desk.beds.get('score')===score&&desk.beds.get('space')===air&&
        voices('room').length===1&&voices('flat').length===1,'Title audio restarted or doubled on entry');
    }
  };
}
