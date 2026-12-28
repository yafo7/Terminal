// Isolated Vite test. Inspect rendered frames and Web Audio sources without
// touching the user's volume, running game, or acceptance snapshot.
import {cues} from '/sound-cues.ts';
import copy from '/radio-script.json';
export async function testRadio({get,canvas,p,check,send,report,until,idle}){
  const {sceneBus:bus,stage,mix,signal,renderer}=get();
  const dial=stage.scene.getObjectByName('VFO');
  const lamps=stage.scene.getObjectByName('Band pilots')?.children;
  check(get().current===2&&dial&&lamps?.length===2&&stage.scope,'Lab receiver missing');
  const active=()=>lamps[0].material.color.r>lamps[1].material.color.r?'AM':'FM';
  const frame=()=>bus.current.description;
  const wait=async ms=>{
    const start=performance.now();
    await until(()=>performance.now()-start>=ms,ms+5000);
  };
  const sheet=document.createElement('canvas'),ctx=sheet.getContext('2d');
  const w=800,h=350;
  sheet.width=2*w;sheet.height=3*h;
  let slot=-1;
  const draw=signal.draw.bind(signal);
  signal.draw=now=>{
    draw(now);
    if(slot<0)return;
    const height=Math.min(h,canvas.height*w/canvas.width);
    const width=height*canvas.width/canvas.height;
    ctx.drawImage(canvas,slot%2*w+(w-width)/2,Math.floor(slot/2)*h,width,height);
    slot=-1;
  };
  const capture=async index=>{
    await wait(135);
    slot=index;
    await until(()=>slot===-1);
  };
  mix.start();
  await until(()=>mix.clockRunning);
  await mix.prepare('foley','station');
  // Tap the actual looping source. An analyser has no output connection,
  // leaving both the test mix and the machine's mute state unchanged.
  const start=AudioBufferSourceNode.prototype.start;
  const recordings=[];
  AudioBufferSourceNode.prototype.start=function(...args){
    if(this.loop&&Math.abs(this.loopStart-cues.static[0])<.001){
      const analyser=this.context.createAnalyser();
      this.connect(analyser);
      recordings.push({analyser,source:this,at:args[0]});
    }
    return start.apply(this,args);
  };
  const peak=analyser=>{
    const a=new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(a);
    return Math.max(...a.map(Math.abs));
  };
  const bed=key=>mix.beds.get(key);
  const checkBand=band=>{
    const c=stage.scope.map.image.getContext('2d');
    const red=x=>c.getImageData(x,107,1,1).data[0];
    check(active()===band&&bus.radioBand===band,'Physical band mismatch');
    check((red(160)>red(480)?'AM':'FM')===band,'Screen band mismatch');
  };
  try{
    checkBand('FM');
    const rest=dial.quaternion.clone();
    await send('run radio');
    check(frame()===copy.prompt,'Missing tuning prompt');
    await send('97.5','am720,fm97.5');
    check(frame()===copy.invalid&&bus.awaitingAnswer,'Invalid frequency did not allow a retry');
    check(!bed('radio')&&!bed('station')&&rest.equals(dial.quaternion),'Invalid input tuned the receiver');
    await capture(0);
    const at=mix.now;
    await send('am720');
    check(frame()===copy.switching&&bus.reception==='noise','Empty AM treated as an error');
    await wait(230);
    check(!rest.equals(dial.quaternion),'Tuning knob did not turn');
    await capture(1);
    checkBand('AM');
    const input=document.getElementById('command-Lab');
    input.value='pw';
    input.dispatchEvent(new Event('input',{bubbles:true}));
    await until(()=>frame()===copy.playing,3500);
    check(input.value==='pw'&&document.activeElement===input,'Lost an input draft during the sweep');
    check(bed('radio')?.clip==='static'&&!bed('station'),'Wrong empty AM audio bed');
    const staticLoop=recordings.at(-1);
    check(staticLoop&&Math.abs(staticLoop.at-at-1)<.28,'Static not scheduled at the end of the turn');
    await capture(2);
    const first=peak(staticLoop.analyser);
    await until(()=>mix.now>staticLoop.at+cues.static[1]+.2,6500);
    const second=peak(staticLoop.analyser);
    check(first>.001&&second>.001&&bed('radio')?.completed,'Noise did not loop');
    check(frame()===copy.playing,'Playing text expired');
    await report('empty',{first,second,delay:staticLoop.at-at,band:active()});
    await send('run radio','FM97.5');
    await until(()=>frame()===copy.playing);
    checkBand('FM');
    check(bed('station')?.completed&&bus.reception==='tuned','No FM station');
    await capture(3);
    await send('run radio','AM97.5','pwd');
    await wait(1150);
    checkBand('AM');
    check(!bed('station')&&bus.current.command==='pwd'&&frame()!==copy.playing,'Previous station or transition leaked');
    await send('q');
    check(!bed('radio')&&!bed('station'),'Quit left an active loop');
    await send('run radio',p.targetRadioChannel,'run mic',p.targetMicPhrase);
    await until(s=>idle(s)&&s.current===5);
    check(!bed('radio')&&!bed('station')&&bus.radioChannel==='','Lab station leaked into Studio');
    await send('run radio','AM720');
    await until(()=>frame()===copy.playing);
    check(bus.radioBand==='AM'&&bed('radio')?.completed&&!bed('station'),'Missing Studio static');
    await capture(4);
    await send('run radio','fm97.5');
    await until(()=>frame()===copy.playing);
    check(bus.radioBand==='FM'&&bed('station')?.completed,'Missing Studio program');
    await capture(5);
    await send('run radio','q');
    check(!bed('radio')&&!bed('station')&&!bus.awaitingAnswer,'Cancelled search left a loop');
    check(!renderer.getContext().getError(),'GL error');
    return {channels:['AM720','FM97.5','AM97.5'],rooms:['Lab','Studio']};
  }finally{
    AudioBufferSourceNode.prototype.start=start;
    signal.draw=draw;
    await report('frames',{data:sheet.toDataURL('image/jpeg',.95).split(',')[1]});
  }
}
