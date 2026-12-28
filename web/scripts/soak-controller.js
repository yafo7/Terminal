// Isolated Vite run. Verify M-089, M-090 and the actual decoded Web Audio
// buffers. The test never serializes audio or touches the user's speakers.
import {controllerKeys} from '/motor-controller.ts';
import {cues} from '/sound-cues.ts';
import copy from '/controller-script.json';
export async function testController({get,canvas,check,send,report,until,idle}){
  const {sceneBus:bus,stage,sceneProps,transport,mix,signal,renderer,playClock}=get();
  const deck=sceneProps.turntable;
  const keys=controllerKeys(stage.interactive.get('M-090')[0]).slice(0,3);
  const rest=keys.map(key=>key.position.z);
  check(get().current===3&&stage.rack&&deck.available&&!deck.ejected,'Workbench missing deck');
  const wait=async ms=>{
    const start=performance.now();
    await until(()=>performance.now()-start>=ms,ms+5000);
  };
  const sheet=document.createElement('canvas'),ctx=sheet.getContext('2d');
  const w=864,h=378;
  sheet.width=2*w;sheet.height=2*h;
  let slot=-1;
  const draw=signal.draw.bind(signal);
  signal.draw=now=>{
    draw(now);
    if(slot<0)return;
    ctx.drawImage(canvas,slot%2*w,Math.floor(slot/2)*h,w,h);
    slot=-1;
  };
  const capture=async index=>{
    slot=index;
    await until(()=>slot===-1);
  };
  mix.start();
  await until(()=>mix.clockRunning);
  await mix.prepare('record','foley');
  const master=await mix.buffers.get('record');
  check(master?.length>10000,'No playable record');
  const calls=[],arm=[];
  const start=AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start=function(...args){
    if(this.loop&&this.buffer?.length===master.length){
      calls.push({buffer:this.buffer,time:args[0],offset:args[1]});
    }else if(!this.loop&&Math.abs(args[1]-cues.stylus[0])<.001)arm.push(args[0]);
    return start.apply(this,args);
  };
  const verifyButton=async(index,mode)=>{
    await send(mode);
    check(bus.current.description===copy[mode]&&transport.mode===mode,'Wrong action '+mode);
    await until(()=>keys[index].position.z<rest[index]-.002,1500);
    check(keys.every((k,i)=>i===index||k.position.z===rest[i]),'More than one button moved');
    // Capture after the electrical contact, while the key is still recessed.
    await wait(90);
    await capture(index+1);
    await until(()=>keys.every((k,i)=>k.position.z===rest[i]),1500);
    check(!bus.awaitingAnswer,'Stuck after '+mode);
  };
  const disc=()=>mix.beds.get('disc');
  const motor=()=>transport.motorTime(playClock.now());
  try{
    await send('run controller');
    check(bus.current.description===copy.prompt&&bus.controllerActive,'Wrong menu');
    await wait(500);
    await capture(0);
    await send('yes');
    check(!bus.awaitingAnswer&&!transport.running&&!disc(),'Obsolete confirmation activated the motor');
    await send('run controller');
    await verifyButton(0,'play');
    await until(()=>disc()?.completed,4000);
    const pos=motor();
    await wait(500);
    check(motor()>pos&&calls[0]?.buffer===master&&arm.length===1,'No normal playback');
    await send('run controller');
    await verifyButton(2,'reverse');
    await until(()=>disc()?.clip==='reverseRecord'&&disc()?.completed);
    const reverse=calls[1],back=motor();
    check(reverse&&reverse.buffer!==master&&arm.length===1,'Direction change incorrectly re-cued');
    const n=master.length;
    for(let c=0;c<master.numberOfChannels;c++){
      const a=master.getChannelData(c),b=reverse.buffer.getChannelData(c);
      for(let i=0;i<n;i+=997)check(a[i]===b[n-1-i],'Reverse buffer content mismatch');
    }
    const gap=Math.abs(master.duration-reverse.offset-(reverse.time-calls[0].time));
    check(gap<.18,'Direction change jumped '+gap+'s');
    await send('run controller','bad');
    await wait(340);
    check(!bus.controllerActive&&motor()<back&&calls.length===2,'Bad input changed playback');
    await send('run controller');
    await verifyButton(1,'stop');
    const stopped=motor();
    await wait(1800);
    check(!disc()&&stopped===motor()&&arm.length===2,'Not paused');
    await send('run controller','play');
    await until(()=>disc()?.completed,4000);
    const duration=master.duration;
    const expected=(duration*2-reverse.offset-(arm[1]-reverse.time))%duration;
    check(Math.min(Math.abs(calls[2].offset-expected),duration-Math.abs(calls[2].offset-expected))<.22,
      'Resumed away from the saved groove');
    check(calls[2].buffer===master&&arm.length===3,'Master was replaced');
    await send('run controller','reverse');
    await until(()=>disc()?.clip==='reverseRecord'&&disc()?.completed);
    check(calls[3].buffer===reverse.buffer,'Repeated reversal allocated a second copy');
    await send('run controller','play');
    await until(()=>disc()?.clip==='record'&&disc()?.completed);
    check(arm.length===3,'Changing direction lifted a seated stylus');
    await send('run player');
    await until(()=>!disc()&&!transport.running&&idle(get()),4600);
    check(arm.length===4,'Direct stop did not lift the stylus');
    await send('run player');
    await until(()=>disc()?.clip==='record'&&disc()?.completed,4600);
    check(arm.length===5,'Direct start did not seat the stylus');
    await send('run controller','pause');
    await until(()=>!disc()&&!transport.running&&idle(get()));
    check(!renderer.getContext().getError(),'GL error');
    return {modes:['play','reverse','stop'],channels:master.numberOfChannels,offsetErrorMs:Math.round(1000*gap),contacts:arm.length};
  }finally{
    signal.draw=draw;
    AudioBufferSourceNode.prototype.start=start;
    await report('frames',{data:sheet.toDataURL('image/jpeg',.95).split(',')[1]});
  }
}
