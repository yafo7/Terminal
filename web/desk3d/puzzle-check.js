// Vite development fixture, deliberately absent from the two release entries.
// Sample the actual final framebuffer. No scan is made against the input UV mask.
import * as T from 'three';
import jsQR from 'jsqr';
import {loadStage} from './stage.ts';
import {finish} from './optics.ts';
import {shotIndex} from './shots.ts';
import {TerminalScreen} from './terminal-screen.ts';
import {SceneCommandBus} from './scene-command-bus.ts';
import {PUZZLE_CONFIG as config} from './puzzleConfig.ts';
import {drawing,rememberDrawing} from './artwork.ts';

const output=document.querySelector('output');
const view=location.hash.slice(1)||'board';
const set=({shelf:15,studio:16,room:12})[view]??14;
const canvas=document.querySelector('#frame');
const clock={value:3};
// Second pass over the left side of the frame at different sampling scales
// and exposures. It has no access to the UV position, mask, or payload.
function bracket(frame,w,h,sampleWidth){
  const width=Math.floor(sampleWidth*.45);
  const target=document.createElement('canvas');
  target.width=width;
  target.height=Math.round(h*sampleWidth/w);
  const ctx=target.getContext('2d');
  ctx.drawImage(frame,0,0,sampleWidth,target.height);
  const data=ctx.getImageData(0,0,width,target.height).data;
  h=target.height;
  const grey=new Uint8ClampedArray(width*h);
  for(let i=0;i<grey.length;i++)
    grey[i]=.2126*data[4*i]+.7152*data[4*i+1]+.0722*data[4*i+2];
  // Quantise after testing the neighbouring exposure stops. Keeping a
  // narrow range also separates weak ink on a bright backlit print.
  for(const middle of [176,168,184,160,192,152,144,128,112,96,80]){
    for(let i=0;i<grey.length;i++)
      data[4*i]=data[4*i+1]=data[4*i+2]=128+12*(grey[i]-middle);
    const hit=jsQR(data,width,h,{inversionAttempts:'dontInvert'});
    if(hit)return hit.data;
  }
}
async function check(){
  const renderer=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});
  const post=finish(renderer,clock);
  const screen=new TerminalScreen(()=>true,set===16?'Studio':set===12?'Room':'Lab');
  const id=shotIndex(set);
  const stage=await loadStage(renderer,id,clock,screen.bitmap);
  const params=new URLSearchParams(location.search);
  if(set===14){
    if(params.get('art')==='3'&&drawing('tree.png')){
      rememberDrawing(config.dreamPaintingFile,drawing('tree.png'));
      stage.syncPrint.registration.value=[.513,.465,.38];
    }
    if(params.has('p'))stage.syncPrint.registration.value=params.get('p').split(',').map(Number);
    if(params.has('d'))stage.syncPrint.density.value=stage.syncPrint.smallDensity.value=Number(params.get('d'));
    if(params.has('w'))stage.syncPrint.width.value=Number(params.get('w'));
  }
  let scene='Room';
  const bus=new SceneCommandBus({
    ids:{room:0,cabinet:1,lab:2,workbench:3,bookshelf:4,studio:5},
    getScene:()=>scene,select:i=>{scene=i<2?'Room':i<5?'Lab':'Studio'},
    present:frame=>screen.present(frame)
  });
  const enter=(...commands)=>commands.forEach(line=>bus.handle(line));
  const call=()=>enter('run phone',config.labPhone);
  call();
  if(set===15){
    enter('cd bookshelf','mount computer','cd x07-y03');
    stage.shelf.mount('Lab:/bookshelf',0);
    stage.shelf.update(5000);
    stage.shelf.focus(bus.cwd,5100);
    stage.shelf.update(12000);
    enter('cat 4');
  }else if(set===12){
    enter('cd bookshelf/x02-y02/box','mv key ../cb2-2','run phone',config.roomPhone,'cd fileroom/cb2-2');
  }else{
    enter('run radio',config.targetRadioChannel,'run mic',config.targetMicPhrase);
    if(set===16)stage.studio.sync(bus.studioFiles);
    else{
      const picture=config.dreamPaintingFile;
      enter('run easel',config.dreamDiaryName);
      bus.update(performance.now()+config.paintMs+1);
      enter('mv '+picture+' /sketchbook','cat easel','y','q',
        'cd sketchbook','mv '+picture+' /fileroom/cb2-2');
      call();
      enter('cd /bookshelf/x02-y02/cb2-2','mv '+picture+' /workbench/drafting-board','cd /workbench/drafting-board');
      if(view!=='dark')enter('run board',picture);
      if(!bus.boardDrawing)throw Error(bus.cwd);
      stage.syncPrint(bus.boardDrawing,bus.revealingCode,undefined,0);
      stage.syncPrint(bus.boardDrawing,bus.revealingCode,undefined,2000);
      stage.backlight.update(0,bus.boardActive);
      stage.backlight.update(2000,bus.boardActive);
    }
  }
  screen.paint(performance.now(),true,'(=o.o=)');
  stage.invalidateScreen();
  const scan=document.createElement('canvas');
  const ctx=scan.getContext('2d',{willReadFrequently:true});
  const results=[];
  const verify=view==='verify'||view==='dark';
  for(const w of verify?[960,1024,1280,1366,1600,1920]:[1920]){
    const h=Math.round(w/stage.camera.aspect);
    renderer.setSize(w,h,false);
    post.setSize(w,h);
    stage.frame(0,0,1,0,0,set===12?1:0);
    post.render(stage,true);
    if(!verify)break;
    scan.width=w;scan.height=h;
    ctx.drawImage(canvas,0,0);
    const pixels=ctx.getImageData(0,0,w,h).data;
    const read=p=>jsQR(p,w,h,{inversionAttempts:'dontInvert'})?.data;
    const direct=read(pixels);
    let contrast;
    if(!direct)for(const sample of new Set([w,1600,1240])){
      contrast=bracket(scan,w,h,sample);
      if(contrast)break;
    }
    results.push(w+' '+(direct??(contrast?'contrast '+contrast:'—')));
  }
  if(!verify){
    output.hidden=true;
    if(set===14){
      canvas.style.cursor='pointer';
      canvas.onclick=()=>{
        if(bus.boardActive)enter('q');
        else enter('run board',config.dreamPaintingFile);
        function redraw(now){
          const ink=stage.syncPrint(bus.boardDrawing,bus.revealingCode,undefined,now);
          const light=stage.backlight.update(now,bus.boardActive);
          post.render(stage,true);
          if(ink||light)requestAnimationFrame(redraw);
        }
        requestAnimationFrame(redraw);
      };
    }
    return;
  }
  output.textContent=[bus.cwd,...results].join('  /  ');
}
check().catch(e=>{output.textContent=e.stack;console.error(e)});
