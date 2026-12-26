// Dev-only GPU regression. Compare real framebuffers at a fixed clock so CRT
// noise, album fades and moving water cannot mask a stale projection.
import * as T from 'three';
import {loadStage} from './stage.ts';
import {finish} from './optics.ts';
import {TerminalScreen} from './terminal-screen.ts';
import {cabinetId,inRoom,labDesk,labTable,shots} from './shots.ts';
import {route,startWalk} from './walk.ts';
import {bookshelf,bayName} from './shelf-path.ts';

export async function checkMotion(canvas,width,report,raw=false){
  const clock={value:3.25};
  const renderer=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});
  renderer.setClearColor(0,0);
  const gl=renderer.getContext();
  const optics=finish(renderer,clock);
  // Keep the linear offscreen colour transform and multisampling used by
  // the game. Rendering straight to the browser would encode only the PBR
  // materials to sRGB and make a static-to-mobile change look like a flash.
  const linear=raw?new T.WebGLRenderTarget(1,1,{
    samples:Math.min(4,renderer.capabilities.maxSamples),colorSpace:T.LinearSRGBColorSpace
  }):null;
  const terminals={};
  const note=document.createElement('canvas');
  let frames=0;
  const errors=[];
  renderer.debug.onShaderError=(_gl,program,vertex,fragment)=>{
    errors.push(gl.getProgramInfoLog(program)+gl.getShaderInfoLog(vertex)+gl.getShaderInfoLog(fragment));
  };
  async function load(id){
    const room=inRoom(id)?'Room':labDesk(id)?'Lab':'Studio';
    const screen=terminals[room]??=new TerminalScreen(()=>true,room);
    screen.paint(3250,true,'(=^.^=)');
    const stage=await loadStage(renderer,id,clock,screen.bitmap,note);
    stage.shelf?.enterWall();
    const h=Math.round(width/stage.camera.aspect);
    renderer.setSize(width,h,false);
    optics.setSize(width,h);
    linear?.setSize(width,h);
    return stage;
  }
  function render(stage,other,blend,blur,light){
    if(linear){
      if(other===stage)stage.useBench(false,blend);
      renderer.setRenderTarget(linear);
      renderer.render(stage.scene,stage.camera);
      renderer.setRenderTarget(null);
    }
    else optics.render(stage,true,other,blend,blur,light);
    frames++;
    if(gl.getError()||gl.isContextLost()||errors.length)throw Error(errors[0]||'WebGL failure at '+frames);
  }
  function pixels(){
    // The raw pass stores its CRT mask in alpha. A canvas 2D copy would
    // composite the non-CRT pixels over the preceding sample.
    const data=new Uint8Array(canvas.width*canvas.height*4);
    if(linear)renderer.readRenderTargetPixels(linear,0,0,canvas.width,canvas.height,data);
    else gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,data);
    return data;
  }
  function difference(a,b){
    if(a.length!==b.length)throw Error('Lens size changed');
    let sum=0;
    for(let i=0;i<a.length;i+=4){
      sum+=Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]));
    }
    return sum*4/a.length;
  }
  function verifySame(a,b,label){
    const error=difference(a,b);
    if(error>.05)throw Error(label+' return difference '+error);
  }
  function pose(stage,x=0,y=0,zoom=1){
    const edge=.5*(1-1/zoom);
    stage.frame(x,y,zoom,edge,edge,stage.id===cabinetId?1:0);
    render(stage);
  }
  function sweep(stage){
    pose(stage);
    const home=pixels();
    if(!home.some((v,i)=>i%4!==3&&v>32))throw Error('Empty view '+stage.id);
    pose(stage,0,.00002);
    const jump=difference(home,pixels());
    for(let i=0;i<=24;i++)pose(stage,0,T.MathUtils.lerp(-.046,.123,i/24));
    const top=pixels();
    for(let i=0;i<=16;i++)pose(stage,T.MathUtils.lerp(-.167,.167,i/16));
    for(const x of [-.167,.167])for(const y of [-.046,.123])for(const zoom of [1,2,3])pose(stage,x,y,zoom);
    pose(stage,0,.123);
    verifySame(top,pixels(),'upper limit');
    pose(stage);
    verifySame(home,pixels(),'home');
    return jump;
  }
  try{
    for(let id=0;id<shots.length;id++){
      const stage=await load(id);
      try{
        const jump=sweep(stage);
        await report((id+1)+' '+shots[id]+' Δ '+jump.toFixed(3));
        if(jump>1)throw Error('First movement discontinuity '+jump);
        if(stage.deskLamp){
          stage.deskLamp.off=true;
          sweep(stage);
          stage.deskLamp.off=false;
        }
        if(stage.shelf){
          const wall=stage.shelf;
          pose(stage);
          const wide=pixels();
          function step(now){wall.update(now);pose(stage)}
          wall.approachComputer(0);
          for(let ms=0;ms<=1760;ms+=40)step(ms);
          wall.mount(bookshelf,1800);
          step(3500);
          let now=3500;
          for(let col=1;col<=7;col++)for(let row=1;row<=8;row++){
            wall.focus(bookshelf+'/'+bayName(col,row),now);
            step(now+450);
            step(now+=1800);
          }
          wall.leaveWall(now);
          for(let i=0;i<=120&&wall.moving;i++)step(now+=50);
          if(!wall.wide)throw Error('Shelf did not reach overview');
          verifySame(wide,pixels(),'shelf');
          await report('56 bays + mount + return');
        }
      }finally{stage.dispose()}
    }
    for(let i=0;i<shots.length;i++)for(let j=0;j<shots.length;j++){
      const path=route(i,j);
      if(!path)continue;
      const a=await load(i),b=inRoom(i)||labTable(i)&&labTable(j)?a:await load(j);
      pose(a);
      const first=pixels();
      b.id=j;
      const walk=startWalk(a,i,b,path,0);
      try{
        for(let k=0;k<=60;k++){
          const pass=walk.frame(walk.duration*Math.min(k/60,.999999));
          render(pass.stage,pass.other,pass.blend,pass.blur,pass.light);
          if(!k)verifySame(first,pixels(),'walk start '+i+'→'+j);
        }
        const last=pixels();
        walk.dispose();
        pose(b);
        verifySame(last,pixels(),'walk end '+i+'→'+j);
        await report((i+1)+' → '+(j+1));
      }finally{b.dispose()}
    }
    return frames;
  }finally{linear?.dispose();renderer.dispose()}
}
