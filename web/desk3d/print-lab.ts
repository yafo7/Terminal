import * as T from 'three';
import {assetRoot} from './asset-root.ts';
import {drawing,rememberDrawing} from './artwork.ts';
import {finish} from './optics.ts';
import {loadStage} from './stage.ts';
import {shotIndex} from './shots.ts';
import {TerminalScreen} from './terminal-screen.ts';
import {PUZZLE_CONFIG as puzzle} from './puzzleConfig.ts';
import {plates,methods,frameCrop} from './print-plates.ts';
import {emulsion} from './print-emulsion.ts';

const el=<E extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as E;
const view=el<HTMLCanvasElement>('view'),status=el('status');
const light=el('light'),original=el('original'),crop=el('crop'),hint=el('hint');
const sample=el('sample'),phase=el<HTMLInputElement>('phase'),power=el<HTMLInputElement>('power');
const ctx=view.getContext('2d',{alpha:false,willReadFrequently:true})!;
const src=new URL(location.href);
const query=src.searchParams;
const initial=(i:number)=>({strength:i===2?76:100,angle:i===5?0:50});
const choices=methods.map((_,i)=>initial(i));
let art=plates.findIndex((_,i)=>String(i+1)===query.get('art'));
if(art<0)art=3;
let method=methods.findIndex(m=>m.id===query.get('mode'));
if(method<0)method=2;
let lit=query.get('light')!=='off',close=query.get('paper')==='1'||innerWidth<640;
let sampling=false,plain=false,held=false,revision=0;
const active=()=>choices[method];
function pressed(node:HTMLElement,on:boolean){node.setAttribute('aria-pressed',String(on))}
const resetView=()=>{sampling=false;plain=false;held=false};
const isReader=()=>method<2;
const snap=document.createElement('canvas');
const collect=snap.getContext('2d',{alpha:false,willReadFrequently:true})!;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');

function showFrame(frame:HTMLCanvasElement){
  const [x,y,w,h]=frameCrop(frame.width,frame.height,close);
  if(view.width!==w||view.height!==h){view.width=w;view.height=h}
  ctx.drawImage(frame,x,y,w,h,0,0,w,h);
  if(!sampling)return;
  if(method===5){
    // Simulate a sensor whose sampling lattice is aligned with one of three
    // rows. Do not read the glyph texture or draw a second answer on top.
    const offset=(Math.min(2,Math.floor(active().angle*3/101))-y%3+3)%3;
    const pixels=ctx.getImageData(0,0,w,h);
    const pitch=w*4;
    for(let j=0;j<h;j+=3){
      const line=Math.min(h-1,j+(h-j-1-offset+3)%3);
      for(let k=j;k<Math.min(h,j+3);k++)
        pixels.data.copyWithin(k*pitch,line*pitch,(line+1)*pitch);
    }
    ctx.putImageData(pixels,0,0);
  }else{
    const scale=Math.min(1,240/frame.width);
    snap.width=Math.max(1,Math.round(w*scale));snap.height=Math.max(1,Math.round(h*scale));
    collect.imageSmoothingQuality='high';
    collect.drawImage(view,0,0,snap.width,snap.height);
    ctx.drawImage(snap,0,0,w,h);
  }
}

async function start(){
  const clock={value:3},renderer=new T.WebGLRenderer({antialias:false,powerPreference:'high-performance'});
  const post=finish(renderer,clock);
  const terminal=new TerminalScreen(()=>true,'Lab');
  const proof=emulsion();
  const stage=await loadStage(renderer,shotIndex(14),clock,terminal.bitmap,undefined,proof);
  const sync=stage.syncPrint!,backlight=stage.backlight!;
  const images=plates.map(p=>drawing(p.file)!);
  if(images.some(image=>!image)||!sync||!backlight)throw Error('画纸载入失败');
  const frame=renderer.domElement;
  const w=1920,h=Math.round(w/stage.camera.aspect);
  renderer.setSize(w,h,false);
  post.setSize(w,h);
  stage.frame(0,0,1,0,0,0);
  let last=-1,animation=0,job=0;
  const uniform=proof.uniforms;

  function draw(){
    sync.exposure.value=held||plain||!lit||!active().strength?0:1;
    post.render(stage,true);
    showFrame(frame);
  }
  function fade(){
    cancelAnimationFrame(animation);
    const from=backlight.level.value,goal=Number(lit);
    const t0=performance.now();
    function tick(t:number){
      const v=reduced.matches?1:T.MathUtils.smoothstep(t-t0,0,340);
      backlight.level.value=T.MathUtils.lerp(from,goal,v);
      draw();
      if(v<1)animation=requestAnimationFrame(tick);
    }
    tick(t0);
  }
  function update(animate=false){
    revision++;
    cancelAnimationFrame(job);
    const entry=plates[art],mode=methods[method],settings=active();
    if(last!==art){
      last=art;
      rememberDrawing(puzzle.dreamPaintingFile,images[art]);
      sync(puzzle.dreamPaintingFile,true,undefined,0);
      terminal.present({scene:'Lab',cwd:'Lab:/workbench/drafting-board',entries:[entry.file],
        command:'run board',reply:'',description:entry.file});
      terminal.paint(performance.now(),true,'(=o.o=)');
      stage.invalidateScreen();
    }
    sync.registration.value=entry.qr;
    const ink=(entry.qrGain??1)*settings.strength/100;
    sync.density.value=puzzle.printDensity*ink;
    sync.smallDensity.value=puzzle.printSmallDensity*ink;
    uniform.proofPlace.value=entry.centre;
    uniform.proofStrip.value=entry.bar;
    uniform.proofMethod.value=method;
    uniform.proofPower.value=settings.strength/100;
    uniform.proofPhase.value=settings.angle/100;
    for(const [i,b] of [...el('prints').children].entries())pressed(b as HTMLElement,i===art);
    for(const [i,b] of [...el('methods').children].entries())pressed(b as HTMLElement,i===method);
    pressed(light,lit);pressed(view,lit);pressed(crop,close);pressed(original,held||plain);
    crop.textContent=close?'全景':'纸面';
    power.value=String(settings.strength);
    phase.value=String(settings.angle);
    el('reading').textContent=power.value+'%';
    el('adjust').hidden=method!==4&&method!==5;
    el('adjust').querySelector('span')!.textContent=method===4?'栅片':'采样行';
    sample.hidden=method===2||method===4;
    sample.textContent=isReader()?'试读':method===5?'模拟采样':'远看';
    if(isReader())sample.removeAttribute('aria-pressed');else pressed(sample,sampling);
    hint.textContent=held||plain?'原画对照 · 保留同一盏灯和纸纹':!lit?'背光已关':mode.hint;
    query.set('art',String(art+1));query.set('mode',mode.id);
    if(!lit)query.set('light','off');else query.delete('light');
    if(close)query.set('paper','1');else query.delete('paper');
    if(location.href!==src.href)history.replaceState(null,'',src);
    if(animate)fade();
    else job=requestAnimationFrame(draw);
  }
  for(const [i,p] of plates.entries()){
    const b=document.createElement('button');
    b.textContent='0'+(i+1);
    const img=new Image();img.src=assetRoot+p.src;img.alt='';
    b.prepend(img);b.title=p.name;b.setAttribute('aria-label','图 '+(i+1)+' '+p.name);
    b.onclick=()=>{art=i;update()};
    el('prints').append(b);
  }
  for(const [i,m] of methods.entries()){
    const b=document.createElement('button'),n=document.createElement('b');
    n.textContent='0'+(i+1);
    b.append(n,m.name);b.onclick=()=>{method=i;resetView();update()};
    el('methods').append(b);
  }
  function toggle(){lit=!lit;update(true)}
  light.onclick=view.onclick=toggle;
  crop.onclick=()=>{close=!close;update()};
  original.onclick=()=>{plain=!plain;update()};
  power.oninput=()=>{active().strength=Number(power.value);plain=false;update()};
  phase.oninput=()=>{active().angle=Number(phase.value);if(method===5)sampling=true;update()};
  el('reset').onclick=()=>{choices[method]=initial(method);resetView();lit=true;update(true)};
  sample.onclick=async()=>{
    if(!isReader()){sampling=!sampling;update();return}
    const turn=++revision;
    hint.textContent='正在试读…';
    try{
      const {readPrint}=await import('./print-read.ts');
      if(turn!==revision)return;
      post.render(stage,true);
      snap.width=w;snap.height=h;
      collect.drawImage(frame,0,0);
      const result=await readPrint(snap,method===1);
      if(turn!==revision)return;
      hint.textContent=result?'已读出 '+result:'当前画面未识别';
    }catch(error){hint.textContent='试读失败';console.error(error)}
  };
  window.onkeydown=e=>{
    if(e.altKey||e.ctrlKey||e.metaKey)return;
    if(e.code==='Space'&&!(e.target instanceof HTMLButtonElement)){
      e.preventDefault();
      if(!held){held=true;update()}
    }else if(e.target===view&&e.key==='Enter')toggle();
    else if(/^[1-4]$/.test(e.key)){art=Number(e.key)-1;update()}
  };
  window.onkeyup=e=>{if(e.code==='Space'&&held){held=false;update()}};
  window.onblur=()=>{if(held){held=false;update()}};
  backlight.level.value=Number(lit);
  update();
  status.hidden=true;
  if(import.meta.env.DEV&&query.has('verify')){
    const {audit}=await import('./print-audit.ts');
    await audit(view,async (index,id,on)=>{
      close=sampling=plain=false;
      art=index;method=id;lit=on;backlight.level.value=Number(on);
      update();
      await new Promise<void>(done=>requestAnimationFrame(()=>done()));
    });
  }
}
start().catch(err=>{status.textContent=String(err);console.error(err)});
