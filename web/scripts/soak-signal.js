// Inspect the real graded framebuffer before Chromium discards it at swap.
// This hook is installed in the isolated Vite test server only.
export async function testCuts({get,canvas,p,check,send,report,until,idle,tick}){
  const {renderer,signal}=get();
  const {default:captions}=await import('/voice-subtitles.json');
  const {default:room}=await import('/room-script.json');
  const {default:lab}=await import('/lab-script.json');
  const sub=document.getElementById('voice-subtitle');
  const lines=[];
  const recorder=new MutationObserver(()=>{
    if(sub.textContent)lines.push([get().current,sub.textContent,get().terminal.body.textContent]);
  });
  recorder.observe(sub,{childList:true});
  const plate=document.createElement('canvas');
  const w=400,h=225;
  plate.width=4*w;plate.height=3*h;
  const ctx=plate.getContext('2d');
  ctx.fillRect(0,0,plate.width,plate.height);
  const paint=signal.draw.bind(signal);
  let row=-1,col=0,frames=0,completed=0;
  const released=()=>{
    check(!signal.u.previous.value&&!signal.u.nextFrame.value&&!canvas.style.transform,'Cut leaked a frame or a scale');
    check(!renderer.getContext().getError(),'WebGL error during cut');
    check(!document.querySelector('progress'),'Progress reappeared');
  };
  signal.draw=now=>{
    const active=signal.active;
    paint(now);
    if(!active)return;
    frames++;
    if(!signal.active)completed++;
    if(row<0||col>=4)return;
    const {amount,blend,displayAspect}=signal.u;
    if(col===0&&amount.value>=.44||col===1&&amount.value>=.99||
        col===2&&blend.value>=.4||col===3&&blend.value===1&&amount.value<=.08){
      const height=w/displayAspect.value;
      ctx.drawImage(canvas,col*w,row*h+(h-height)/2,w,height);
      col++;
    }
  };
  const cut=async (position,to,...lines)=>{
    row=position;
    const before=completed;
    frames=col=0;
    await send(...lines);
    await until(idle);
    check(get().current===to&&(position<0||col===4)&&completed===before+1&&frames>=10,'Missing or incomplete cut to '+to);
    released();
    await report('cut',{to,frames});
    row=-1;
  };
  await cut(0,2,'run phone',p.labPhone);
  await send('cd workbench','cd /');
  await until(idle);
  check(get().current===2&&completed===1,'Signal interrupted a walk');
  await cut(1,0,'run phone',p.roomPhone);
  await cut(-1,2,'run phone',p.labPhone);
  await cut(2,5,'run radio',p.targetRadioChannel,'run mic',p.targetMicPhrase);
  // The receiver and the painter say the same sentence. Only the first
  // is also shown on the LCD, so checking subtitles alone ends too early.
  await until(()=>!get().terminal.body.textContent&&sub.textContent===captions['painter-echo'][0].text);
  await until(()=>!sub.textContent&&!get().terminal.body.textContent);
  recorder.disconnect();
  const forward=[[0,'investigator',room.connected],[2,'researcher','Lab:/ · 调查员号码：'+p.roomPhone]];
  const spoken=[...forward,[2,'researcher-return',''],
    [0,'investigator-return',lab.receivedCall+'\n'+room.returnCall],...forward,
    [2,'send',''],[5,'receive',p.targetMicPhrase],[5,'painter-echo','']];
  const expected=spoken.map(([view,part,crt])=>[view,captions[part][0].text,crt]);
  check(JSON.stringify(lines)===JSON.stringify(expected),'Unexpected captions/CRT '+JSON.stringify(lines));
  await report('voice-subtitles',{takes:lines.length,cleared:true});
  for(let i=0;i<3;i++){
    const pixels=ctx.getImageData(0,i*h,w*4,h).data;
    for(let j=0;j<4;j++){
      let spread=0,bright=0;
      for(let y=30;y<h-30;y+=3)for(let x=0;x<w;x+=3){
        const k=4*(y*w*4+j*w+x);
        bright+=pixels[k+1]>22;
        if(j)spread+=Math.abs(pixels[k+1]-pixels[k-4*w+1]);
      }
      check(bright>500&&(!j||spread>13000),'Blank or frozen image '+i+','+j);
    }
  }
  await report('frames',{data:plate.toDataURL('image/jpeg',.94).split(',')[1]});
  get().select(0);
  await until(s=>s.signal.cached);
  get().select(5);
  await until(idle);
  released();
  check(get().current===5,'Interrupted selection took over');
  await send('sleep');
  document.querySelector('#open-settings').click();
  document.querySelector('#toggle-motion').click();
  document.querySelector('#settings-back').click();
  document.querySelector('#resume-game').click();
  get().select(0);
  await until(idle);
  check(get().current===0&&completed===4,'Reduced motion must skip the signal cut');
  released();
  await tick();
  return {interrupted:true,reduced:true};
}
