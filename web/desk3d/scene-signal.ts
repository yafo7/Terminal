import * as T from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { lossFrame } from './signal-loss.ts';

// The scene is ready to change only after the old frame has broken up.
// A slow decode can extend the middle, never skip the recovery.
const breakMs=260, resolveMs=480;
const ease=(t:number)=>T.MathUtils.smoothstep(t,0,1);
export function signalFrame(elapsed:number,arrival?:number){
  const reveal=arrival===undefined?0:Math.max(0,elapsed-arrival)/resolveMs;
  return {
    covered:elapsed>=breakMs,
    strength:ease(elapsed/breakMs)*(1-ease((reveal-.12)/.88)),
    mix:ease(reveal/.76),
    done:reveal>=1
  };
}

// Draw with the two finished, display-referred frames. In the Studio prints
// a patch stretches a column of the image into thin horizontal threads.
// Keep clusters stable; only a few scanlines change on each field.
const fragmentShader=`
  varying vec2 uv0;
  uniform sampler2D previous, nextFrame;
  uniform float amount, blend, seconds, aspectA, aspectB, displayAspect, drift;
  uniform bool failure;
  float hash(vec2 v){
    vec3 q=fract(vec3(v.xyx)*vec3(.1031,.103,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  vec2 cover(vec2 uv,float sourceAspect){
    vec2 scale=vec2(displayAspect/sourceAspect,sourceAspect/displayAspect);
    return .5+(uv-.5)*min(scale,vec2(1.));
  }
  vec3 cut(vec2 p,float m){
    vec3 a=texture2D(previous,cover(p,aspectA)).rgb;
    vec3 b=texture2D(nextFrame,cover(p,aspectB)).rgb;
    return mix(a,b,m);
  }
  void main(){
    vec2 p=uv0;
    // Advect uneven tiles through a shallow current. Each samples the
    // captured image around its own centre. The lens never rolls.
    float shard=0.;
    if(failure&&drift>0.){
      vec2 metric=vec2(displayAspect,1.);
      float clock=floor(seconds*11.)/11.;
      vec2 flow=vec2(.074*sin(p.y*6.4+clock*.93)+.053*cos(p.x*6.1-clock*.54),
                     .052*cos(p.x*7.8+p.y*3.8+clock*.66));
      vec2 river=p+drift*flow;
      float band=floor(river.y*26.);
      float wide=8.+floor(hash(vec2(band,3.))*12.);
      vec2 grid=vec2(wide,26.);
      float phase=hash(vec2(band,9.))+.34*drift*clock*(hash(vec2(band,5.))-.5);
      vec2 tiles=river*grid+vec2(phase,0.);
      vec2 index=floor(tiles);
      float value=hash(index+17.2);
      float weight=smoothstep(.18,.7,value+drift*.25);
      vec2 local=(fract(tiles)-.5)/grid*metric;
      float dir=hash(index+12.33)-.5;
      float angle=drift*weight*dir*(2.4+1.7*sin(value*9.+clock*.81));
      float c=cos(angle),s=sin(angle);
      vec2 delta=(mat2(c,s,-s,c)*local-local)/metric;
      delta+=drift*weight*vec2(dir*.32,.16*(hash(index+5.)-.5));
      p=1.-abs(mod(p+drift*flow+delta,2.)-1.);
      shard=weight;
    }
    float field=floor(seconds*14.);
    float row=floor(p.y*68.);
    float thread=floor(p.y*640.);
    float r=hash(vec2(row,17.));
    float fine=hash(vec2(thread,field));
    float x=p.x*5.6+r*1.5;
    vec2 block=vec2(floor(x),row);
    float seed=hash(block);
    float group=hash(floor(vec2(p.x*6.+.28+r*.74,p.y*15.)));
    float flutter=hash(vec2(row,field));
    float weight=.37*group+.35*seed+.18*flutter+.1*fine;
    float damage=amount;
    if(failure){
      // Leave coherent islands between the pulled threads. On street.png
      // a narrow path survives between both banks of broken scenery.
      float bank=hash(floor(p*vec2(8.,9.)));
      float lane=abs(p.x-.44+.065*sin(p.y*5.)+.042*(r-.5));
      float side=smoothstep(.032,.19,lane);
      float intact=1.-smoothstep(.22,.56,bank);
      damage*=.38+.62*side*(1.-intact*.74);
    }
    float split=smoothstep(.0,.18,damage*1.18-weight);
    float factor=damage*split;
    float line=step(.67,seed)*step(.51,fine);
    float edge=hash(block+4.7);
    float smear=smoothstep(.28,.67,edge)*split;
    float anchor=(floor(x)+seed-r*1.5)/5.6;
    // Pull the original pixels to either side. A minority of the wider
    // strips are turned over, like the reflected roofs on street.png.
    vec2 q=p;
    q.x=mix(p.x,anchor,smear*.995);
    q.x+=factor*((r-.5)*.24+(group-.5)*.42+(fine-.5)*(.008+.08*line)
         +.024*sin(seconds*6.+row));
    q.y+=factor*((edge-.5)*.088+(seed-.5)*.028);
    q.y=mix(q.y,1.-q.y,step(.84,group)*split);
    q=1.-abs(mod(q,2.)-1.);
    float threshold=.12+.76*(.58*seed+.42*group);
    float m=smoothstep(threshold-.11,threshold+.11,blend);
    if(failure){
      float grain=1.+floor(amount*amount*(5.+27.*seed)*max(shard,group));
      vec2 scale=vec2(displayAspect,1.)*720./grain;
      q=mix(q,(floor(q*scale)+.5)/scale,smoothstep(.28,.86,amount)*step(.36,seed));
    }
    vec3 c=cut(q,m);
    // Restrict colour breakup to the short, frayed ends of the streaks.
    float fray=factor*line;
    if(fray>0.){
      vec2 d=vec2((.002+.019*flutter)*fray,0.);
      c.r=cut(q+d,m).r;
      c.b=cut(q-d,m).b;
      c+=fray*vec3(.10,.045,.12)*fine;
    }
    gl_FragColor=vec4(c,1.);
  }`;

class SignalSurface {
  protected readonly renderer:T.WebGLRenderer;
  protected readonly u={
    previous:{value:null as T.FramebufferTexture|null},
    nextFrame:{value:null as T.FramebufferTexture|null},
    amount:{value:0},blend:{value:0},seconds:{value:0},drift:{value:0},failure:{value:false},
    aspectA:{value:1},aspectB:{value:1},displayAspect:{value:1}
  };
  protected readonly quad=new FullScreenQuad(new T.ShaderMaterial({
    uniforms:this.u,depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 uv0;
      void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader
  }));
  constructor(renderer:T.WebGLRenderer){this.renderer=renderer}
  protected capture(){
    const canvas=this.renderer.domElement;
    const texture=new T.FramebufferTexture(canvas.width,canvas.height);
    texture.minFilter=texture.magFilter=T.LinearFilter;
    this.renderer.copyFramebufferToTexture(texture);
    return texture;
  }
}

export class SceneSignal extends SignalSurface {
  private covered?:()=>void;
  private last?:number;
  private elapsed=0;
  private arrival?:number;
  get active(){return !!this.covered||!!this.u.previous.value}
  get cached(){return !!this.u.previous.value&&(this.arrival===undefined||!!this.u.nextFrame.value)}
  begin(){
    this.cancel();
    return new Promise<void>(resolve=>{this.covered=resolve});
  }
  arrive(){
    if(this.active)this.arrival=this.elapsed;
  }
  cancel(){
    if(!this.active)return;
    this.covered?.();
    this.covered=undefined;
    this.last=this.arrival=undefined;
    this.elapsed=0;
    this.renderer.domElement.style.transform='';
    for(const slot of [this.u.previous,this.u.nextFrame]){
      slot.value?.dispose();
      slot.value=null;
    }
  }
  // An alarm may run between animation frames, after WebGL has discarded
  // its drawing buffer. Repaint the exact cut or lens before taking the copy.
  lose(repaint:()=>void,reduced:boolean,deleting=false){
    if(this.u.previous.value)this.quad.render(this.renderer);
    else repaint();
    const source=this.capture();
    this.cancel();
    return new SignalLoss(this.renderer,source,reduced,deleting);
  }
  // Called after the final colour grade on the two capture frames only.
  // While the GLB loads, keep drawing the signal without rendering either set.
  draw(now:number){
    if(!this.active)return;
    const u=this.u,canvas=this.renderer.domElement;
    if(!this.cached){
      const texture=this.capture();
      if(!u.previous.value){
        u.previous.value=texture;
        u.aspectA.value=u.aspectB.value=canvas.width/canvas.height;
      }else{
        u.nextFrame.value=texture;
        u.aspectB.value=canvas.width/canvas.height;
      }
    }else if(this.last!==undefined){
      const delta=now-this.last;
      // The held signal changes fields at 14 Hz. Leave GPU time for the
      // incoming set's texture uploads, especially on high refresh displays.
      if(!this.covered&&this.arrival===undefined&&delta<1000/30)return;
      this.elapsed+=T.MathUtils.clamp(delta,0,60);
    }
    this.last=now;
    const frame=signalFrame(this.elapsed,this.arrival);
    if(frame.covered&&this.covered){
      this.covered();
      this.covered=undefined;
    }
    u.amount.value=frame.strength;
    u.blend.value=frame.mix;
    u.seconds.value=this.elapsed/1000;
    const a=u.aspectA.value,b=u.aspectB.value;
    const aspect=u.displayAspect.value=T.MathUtils.lerp(a,b,frame.mix);
    if(Math.abs(a-b)>.002){
      // Studio and Lab have different letterboxing. Move the matte with
      // the cut, cropping both images to the same window without stretching.
      const sy=Math.min(innerHeight,innerWidth/aspect)/Math.min(innerHeight,innerWidth/b);
      canvas.style.transform='scale('+sy*aspect/b+','+sy+')';
    }
    this.quad.render(this.renderer);
    if(frame.done)this.cancel();
  }
}

// A private copy survives the inventory reset and disposal of a camera
// mid-walk. No room rendering, DOM animation or busy-wait during the loss.
export class SignalLoss extends SignalSurface {
  private readonly reduced:boolean;
  private readonly deleting:boolean;
  private last?:number;
  private elapsed=0;
  private drawn=-1;
  constructor(renderer:T.WebGLRenderer,source:T.FramebufferTexture,reduced:boolean,deleting=false){
    super(renderer);
    this.reduced=reduced;
    this.deleting=deleting;
    const u=this.u;
    u.failure.value=true;
    u.previous.value=u.nextFrame.value=source;
    u.displayAspect.value=u.aspectA.value=u.aspectB.value=source.image.width/source.image.height;
  }
  visibilityChanged(){
    // A hidden document may receive no frames. Resume from the last field,
    // without counting the time away as part of the turn.
    this.last=undefined;
  }
  draw(now:number){
    // Some window managers provide one frame per second to an occluded
    // window while still reporting it as visible. Keep wall-clock timing.
    if(this.last!==undefined)this.elapsed+=T.MathUtils.clamp(now-this.last,0,1000);
    this.last=now;
    const f=lossFrame(this.elapsed,this.reduced,this.deleting);
    const stamp=this.reduced?this.elapsed:f.field;
    // Held fields require no GPU work.
    if(!f.done&&this.drawn>=0&&stamp-this.drawn<32)return false;
    this.drawn=stamp;
    this.u.amount.value=f.strength;
    this.u.drift.value=f.drift;
    this.u.seconds.value=f.field/1000;
    this.quad.render(this.renderer);
    return f.done;
  }
  dispose(){
    this.u.previous.value?.dispose();
    this.u.previous.value=this.u.nextFrame.value=null;
    this.quad.material.dispose();
  }
}

export function holdFrame(canvas:HTMLCanvasElement){
  // Copy before the browser presents the last GL frame. This still survives
  // minimise, resize, fullscreen toggles and loss of the GPU context.
  const still=document.createElement('canvas');
  still.width=canvas.width;
  still.height=canvas.height;
  still.className='signal-hold';
  const ctx=still.getContext('2d',{alpha:false});
  if(!ctx)return;
  ctx.drawImage(canvas,0,0);
  canvas.after(still);
  canvas.hidden=true;
}
