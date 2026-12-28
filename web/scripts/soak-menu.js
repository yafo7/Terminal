// The browser itself stays muted. Inspect the actual decoded signal upstream
// of its output, including after the game has reloaded back to the title.
import {mix} from '/sound-mix.ts';

export async function testTitle({button,check,key,report,tick}){
  const score=mix.beds.get('score'),air=mix.beds.get('space');
  check(score?.clip==='title'&&air?.clip==='flat','Missing title or Room ambience');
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
      'Missing title score, room ambience or master signal before input');
    const loop=await mix.buffers.get('title');
    check(Math.abs(loop.duration-59)<.05,'Title music has a silent tail');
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
    starting(){
      check(voices('enter').length===1,'Start Game should make one Enter sound');
      const menu=button('game-menu'),still=menu.classList.contains('still');
      check(menu.dataset.intro==='darken'&&menu.querySelector('.intro-credit')?.textContent==='yafo777 present','Missing intro');
      button('start-game').click();key('Enter');key('Escape');
      check(voices('enter').length===1&&voices('beep').length===(still?2:4)&&voices('approach').length===(still?0:1),
        'Missing or doubled start effects');
    },
    async atDesk(desk){
      await until(()=>!voices('title').length,'Title loop leaked into Room');
      check(!desk.buffers.has('title')&&!desk.buffers.has('approach'),'Menu audio retained after entry');
      check(!button('game-menu').open&&!document.querySelector('.intro-credit'),'Opening curtain still present');
      check(desk===mix&&desk.beds.get('score')?.clip==='room'&&desk.beds.get('space')===air&&
        voices('room').length===1&&voices('flat').length===1,'Room music missing or duplicated on entry');
    },
    async labScore(){
      const voice=mix.beds.get('score');
      check(voice?.clip==='lab','No permanent Lab score');
      const lab=await mix.buffers.get('lab');
      check(lab&&Math.abs(lab.duration-80)<.05,'Missing Lab loop or wrong duration');
      for(let ch=0;ch<lab.numberOfChannels;ch++){
        const data=lab.getChannelData(ch);
        check(Math.abs(data[0]-data.at(-1))<.025,'Discontinuity at Lab loop point');
      }
      await until(()=>voice.startedAt!==undefined&&mix.now-voice.startedAt>1.55,'Lab crossfade did not complete');
      const meter=mix.ctx.createAnalyser(),samples=new Float32Array(meter.fftSize);
      mix.channels.music.connect(meter);
      try{
        await until(()=>{
          meter.getFloatTimeDomainData(samples);
          return samples.some(s=>Math.abs(s)>.00025);
        },'No Lab music at the bus');
      }finally{mix.channels.music.disconnect(meter)}
      const at=voice.startedAt;
      return async view=>{
        check(mix.beds.get('score')===voice&&voice.startedAt===at&&voices('lab').length===1,'Lab loop restarted at '+view);
        await report('lab-score',{view,elapsed:+(mix.now-at).toFixed(2),duck:mix.duck});
      };
    }
  };
}
