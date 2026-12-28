import * as T from 'three';
import {catFace,Ink,roomSize} from '../cat-ink.ts';
import {kitten} from '../cat-actors.ts';
import type {Kitten} from '../cat-play.ts';
import {credits,desks,ink,type Desk,type ScreenStyle} from './layout.ts';

// Use the actual Cat Room actor at the centre of each CRT. The actor canvas
// contains just one cat. Neither the room nor a picture of it is loaded.
function actor(id:Desk,time:number,focus:number):Kitten{
  const i=desks.indexOf(id);
  const t=time+i*1.93;
  const blink=(t+1.26)%(4.05+i*.29)<.14;
  const resting=id==='room'&&focus<.15;
  const face=blink||resting?'(=-.-=)':focus>.28||id==='studio'?'(=^.^=)':'(=o.o=)';
  const reach=Math.sin(Math.PI*focus);
  return {
    x:0,y:0,fur:'#ffffff',face,dir:id==='studio'?-1:1,
    pose:resting?'loaf':reach>.35?'bat':'sit',
    step:Math.sin(t*3)*.28,reach,lift:reach*4,
    tilt:Math.sin(t*1.7)*.038+reach*(i===1?-.11:.09),size:1
  };
}

const vertex=`
  varying vec2 st;
  uniform vec4 bounds;
  void main(){
    st=(position.xy-bounds.xy)*bounds.zw;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`;
const fragment=`
  uniform sampler2D credit,word;
  uniform float time,focus,curve;
  uniform vec3 tint;
  varying vec2 st;
  float hash(vec2 p){
    vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  #ifdef SHOW_CAT
  uniform sampler2D cat;
  float phosphorus(vec2 p){
    vec4 glyph=texture2D(cat,p);
    // The room actor carries a dark contact shadow on transparent pixels.
    // Only its white strokes should excite this screen's phosphor.
    return max(0.,glyph.r-.052)*glyph.a*1.055;
  }
  #endif
  void main(){
    vec2 s=st*2.-1.;
    vec2 uv=st+.013*s*dot(s,s)*curve;
    float frame=floor(time*24.);
    float grain=hash(floor(uv*vec2(502.,385.))+frame)-.5;
    float scan=.5+.5*cos(uv.y*150.*6.283185);
    scan*=1.-smoothstep(.23,.82,fwidth(uv.y)*150.);
    float roll=exp(-abs(fract(time*.16)-1.+uv.y)*15.);
    // Dim the outgoing phosphor before the other legend lights up.
    float idle=1.-smoothstep(.16,.445,focus);
    float action=smoothstep(.445,.83,focus);
    float letters=texture2D(credit,uv).a*idle+texture2D(word,uv).a*action;
    float bloom=texture2D(word,uv,3.35).a*action
      +texture2D(credit,uv,3.35).a*idle;
    float field=.014+.008*focus+.016*exp(-3.*dot(s,s))-.004*dot(s,s);
    vec3 colour=tint*(field+.011*grain+.013*roll*curve);
    #ifdef SHOW_CAT
      vec4 soft=texture2D(cat,uv,3.15);
      bloom+=max(0.,soft.r-.05)*soft.a;
      vec2 d=vec2(.004,.005);
      float glow=.25*(phosphorus(uv+d)+phosphorus(uv-d)+phosphorus(uv+vec2(d.x,-d.y))+phosphorus(uv+vec2(-d.x,d.y)));
      colour+=tint*(.24*glow+phosphorus(uv)*(1.12+.54*focus));
    #endif
    colour+=tint*.31*bloom;
    colour=mix(colour,mix(tint,vec3(1.),.08+.11*action)*(1.16+.28*action),letters);
    colour*=1.-curve*scan*.2;
    colour*=1.-.45*smoothstep(.68,1.6,length(s));
    colour+=vec3(.025,.036,.05)*pow(max(0.,dot(normalize(vec3(s,1.7)),normalize(vec3(-.84,.9,1.)))),21.);
    gl_FragColor=vec4(max(colour,vec3(0.)),1.);
    #include <colorspace_fragment>
  }`;

function texture(canvas:HTMLCanvasElement){
  const map=new T.CanvasTexture(canvas);
  map.anisotropy=2;
  return map;
}

function lettering(label:string,idle:boolean,style:ScreenStyle){
  const sheet=document.createElement('canvas');
  sheet.width=800;
  sheet.height=620;
  const c=sheet.getContext('2d')!;
  const long=label.length>=5;
  const solo=style==='text';
  const spacing=idle?(long?.621:.675):1.12;
  const size=solo
    ?Math.min(idle?212:177,618/(spacing*label.length))
    :idle?(long?126:142):(long?101:115);
  c.font=idle?size+'px "'+catFace+'", monospace':
    '500 '+size+'px "Microsoft YaHei UI", "PingFang SC", sans-serif';
  c.textAlign='center';
  c.textBaseline='middle';
  c.lineJoin='round';
  c.lineWidth=idle?2.8:1.1;
  c.strokeStyle=c.fillStyle='#fff';
  const advance=size*spacing;
  let x0=sheet.width/2-(label.length-1)*advance/2;
  let y=idle?459:469;
  if(solo){
    // Centre the actual ink, including the descender in "yafo". Keep
    // both the credit and its replacement inside the curved glass.
    const glyphs=Array.from(label,ch=>c.measureText(ch));
    x0+=(glyphs[0].actualBoundingBoxLeft-glyphs.at(-1)!.actualBoundingBoxRight)*.5;
    const top=Math.max(...glyphs.map(g=>g.actualBoundingBoxAscent));
    const bottom=Math.max(...glyphs.map(g=>g.actualBoundingBoxDescent));
    y=(sheet.height+top-bottom)*.5;
  }
  for(let i=0;i<label.length;i++){
    const x=x0+i*advance;
    c.strokeText(label[i],x,y);
    c.fillText(label[i],x,y);
  }
  return texture(sheet);
}

function catLayer(id:Desk,aspect:number){
  const canvas=document.createElement('canvas');
  const p=new Ink(canvas,.45);
  const cat=texture(canvas);
  let previous=-1;
  return {
    cat,
    draw(time:number,focus:number){
      const field=Math.floor(time*24)*1024+Math.floor(focus*128);
      if(field===previous)return;
      previous=field;
      const {w,h}=roomSize;
      const scale=w*(.488-.022*focus)/100;
      p.c.clearRect(0,0,w,h);
      p.at(w*.5,h*(.365-.012*focus),0,
        ()=>kitten(p,actor(id,time,focus),time,desks.indexOf(id)),scale,scale*h/w*aspect);
      cat.needsUpdate=true;
    }
  };
}

export function raster(id:Desk,bounds:number[],label:string,style:ScreenStyle){
  const width=bounds[3]-bounds[0],height=bounds[4]-bounds[1];
  // Text-only screens have two static glyph maps, no animated canvas or
  // per-frame cat texture uploads. The CRT effects use the same clock.
  const layer=style==='cat'?catLayer(id,width/height):undefined;
  const uniforms={
    ...(layer?{cat:{value:layer.cat}}:{}),
    credit:{value:lettering(credits[id],true,style)},word:{value:lettering(label,false,style)},
    tint:{value:new T.Color(ink[id])},
    time:{value:0},focus:{value:0},curve:{value:id==='studio'?.26:1},
    bounds:{value:new T.Vector4(bounds[0],bounds[1],1/width,1/height)}
  };
  const material=new T.ShaderMaterial({
    defines:layer?{SHOW_CAT:1}:{},
    vertexShader:vertex,fragmentShader:fragment,uniforms,toneMapped:false,side:T.DoubleSide
  });
  return {
    material,
    label(next:string){
      if(next===label)return;
      const previous=uniforms.word.value;
      uniforms.word.value=lettering(next,false,style);
      label=next;
      previous.dispose();
    },
    draw(time:number,focus:number){
      uniforms.time.value=time;
      uniforms.focus.value=focus;
      layer?.draw(time,focus);
    }
  };
}
