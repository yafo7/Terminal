import * as T from 'three';
import { motorLight } from './motor-controller.ts';
import { mix } from './sound-mix.ts';
import { selectPicture } from './artwork.ts';
import { framePrint,printMap } from './studio-paper.ts';
import { notePaper } from './lab-note.ts';
import { remainingCD,vfd } from './lab-audio.ts';

type Face=T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;

function texture(image:HTMLCanvasElement){
  const tex=new T.CanvasTexture(image);
  tex.flipY=false;
  tex.colorSpace=T.SRGBColorSpace;
  tex.anisotropy=8;
  return tex;
}

export class PropEffects{
  private materials=new Map<Face,T.MeshStandardMaterial>();
  private textures=new Set<T.Texture>();
  private light?:T.PointLight;
  private paper?:ReturnType<typeof notePaper>;
  private display?:ReturnType<typeof vfd>;
  private media?:HTMLVideoElement;
  private url='';
  private revision=0;
  private readonly nodes:T.Object3D[];
  private readonly refresh:()=>void;
  constructor(nodes:T.Object3D[],refresh:()=>void){
    this.nodes=nodes;this.refresh=refresh;
  }
  private edit(mesh:Face){
    if(!this.materials.has(mesh)){
      this.materials.set(mesh,mesh.material);
      mesh.material=mesh.material.clone();
    }
    return mesh.material;
  }
  private face(name:string){
    return this.nodes.find(o=>o.userData.surface===name||o.userData.artwork===name||o.userData.screen===name) as Face;
  }
  private setMap(face:Face,map:T.Texture){
    const m=this.edit(face);
    if(m.map&&this.textures.delete(m.map))m.map.dispose();
    this.textures.add(map);
    m.map=map;
    m.color.set(0xffffff);
    if(m.emissiveMap)m.emissiveMap=map;
    m.needsUpdate=true;
  }
  note(value:string){
    const paper=this.paper??=notePaper();
    paper.write(Array.from(value).slice(0,15).join(''));
    const face=this.face('lab_note'),m=this.edit(face);
    const image=this.materials.get(face)!.map?.image;
    if(image){
      const ctx=paper.bitmap.getContext('2d')!;
      ctx.globalCompositeOperation='multiply';
      ctx.drawImage(image as CanvasImageSource,0,0,paper.bitmap.width,paper.bitmap.height);
      ctx.globalCompositeOperation='source-over';
    }
    if(m.map&&this.textures.has(m.map))m.map.needsUpdate=true;
    else this.setMap(face,texture(paper.bitmap));
    this.refresh();
  }
  async picture(file:File){
    const rev=++this.revision;
    const tracing=this.face('tracing');
    const image=await selectPicture(file,tracing?'tracing':'atelier',false);
    if(image&&rev===this.revision){
      const face=tracing||this.face('painting')||this.face('folio_paper');
      this.setMap(face,texture(image));
      if(!tracing)framePrint(face.material);
      this.refresh();
      return true;
    }
    return false;
  }
  paint(){
    const face=this.face('painting');
    const m=this.edit(face),progress={value:0};
    m.customProgramCacheKey=()=>'easel-pigment';
    m.onBeforeCompile=shader=>{
      shader.uniforms.pigment=progress;
      shader.fragmentShader='uniform float pigment;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
        ${printMap}
        vec2 p=vMapUv;
        float stroke=.054*sin(29.*p.x+4.*p.y)+.016*sin(86.*p.x+13.*p.y)+.006*sin(p.x*733.);
        float d=p.y+.12*p.x+stroke;
        float edge=mix(-.18,1.3,pigment);
        diffuseColor.rgb=mix(vec3(.82,.775,.69),diffuseColor.rgb,1.-smoothstep(edge-.07,edge+.07,d));
      `);
    };
    m.needsUpdate=true;
    return (t:number)=>{progress.value=t};
  }
  scan(){
    const face=this.nodes.find(o=>o.userData.screen||o.userData.surface==='screen') as Face;
    const m=this.edit(face),line={value:-.08};
    face.geometry.computeBoundingBox();
    const bounds=face.geometry.boundingBox!;
    m.onBeforeCompile=shader=>{
      shader.uniforms.scanLine=line;
      shader.uniforms.screenRange={value:new T.Vector2(bounds.max.y,bounds.max.y-bounds.min.y)};
      shader.vertexShader='uniform vec2 screenRange;\nvarying float scanY;\n'+shader.vertexShader
        .replace('#include <begin_vertex>',`#include <begin_vertex>
          scanY=(screenRange.x-position.y)/screenRange.y;`);
      shader.fragmentShader='uniform float scanLine;\nvarying float scanY;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        float d=scanY-scanLine;
        float glow=1.-smoothstep(.0,.048,abs(d));
        outgoingLight=outgoingLight*mix(1.,.16,smoothstep(.0,.04,d))
          +vec3(.48,1.,.78)*glow*(.9+.22*sin(720.*scanY));
        #include <opaque_fragment>`);
    };
    m.customProgramCacheKey=()=>'prop-refresh';
    m.needsUpdate=true;
    return (t:number)=>{line.value=-.08+t*1.17};
  }
  brighten(t:number){
    const face=this.face('tracing');
    const m=this.edit(face);
    m.emissiveIntensity=this.materials.get(face)!.emissiveIntensity*(1+t*1.25)+t*.48;
  }
  lamp(t:number){
    const face=this.nodes.find(o=>/^(Lamp_luminous_face|Box_pleats|Opaline_flame)/.test(o.name))!;
    face.traverse(o=>{
      if(!(o instanceof T.Mesh))return;
      const m=this.edit(o),original=this.materials.get(o)!;
      m.emissiveIntensity=original.emissiveIntensity*(1-.99*t);
      m.color.copy(original.color).multiplyScalar(1-.65*t);
    });
    if(!this.light){
      const light=this.light=new T.PointLight(0xffc580,0,1.6);
      new T.Box3().setFromObject(face).getCenter(light.position);
      light.position.y-=.14;
      this.nodes[0].parent!.add(light);
    }
    this.light.intensity=(1-t)*.14;
  }
  shadeButton(key:T.Object3D,depth:number){
    // Deepen the contact shadow on the selected silver cap only. The
    // original material is shared by all eleven keys in the library GLB.
    key.traverse(o=>{
      if(!(o instanceof T.Mesh)||Array.isArray(o.material))return;
      const cap=this.edit(o);
      cap.color.copy(this.materials.get(o)!.color).multiplyScalar(1-.63*depth);
    });
  }
  motor(key:T.Object3D,depth:number,on:boolean,t:number){
    this.shadeButton(key,depth);
    const face=this.face('motor_led');
    if(!face)return;
    const m=this.edit(face);
    motorLight(m.emissive,on,false,t);
    m.color.copy(m.emissive);
    m.emissiveIntensity=1;
  }
  led(amount:number){
    for(const node of this.nodes){
      if(!/^Pilot_jewel/.test(node.name)&&node.userData.surface!=='motor_led'&&
          node.userData.surface!=='studio_tuner'&&!/^Illuminated_tuning/.test(node.name))continue;
      const m=this.edit(node as Face);
      if(m.emissive.getHex()===0)m.emissive.set(0xff782a);
      m.emissiveIntensity=.02+amount*5;
    }
  }
  dvdTime(seconds:number){
    if(this.display){
      this.display.display(seconds);
      return;
    }
    const display=this.display=vfd();
    const face=this.face('cd_remaining');
    const m=this.edit(face);
    this.textures.add(display.texture);
    m.emissiveMap=display.texture;m.emissive.set(0xffffff);m.emissiveIntensity=1.9;
    m.map=display.texture;m.needsUpdate=true;
    display.display(seconds);
  }
  video(file:File,video:HTMLVideoElement){
    if(this.url)URL.revokeObjectURL(this.url);
    mix.start();mix.media(video);
    this.media=video;
    video.hidden=false;
    video.src=this.url=URL.createObjectURL(file);
    const sync=()=>{
      this.dvdTime(remainingCD(video));
      this.led(video.paused||video.ended?0:1);
      if(video.ended)video.hidden=true;
      this.refresh();
    };
    video.onplay=video.onpause=video.ontimeupdate=video.onloadedmetadata=video.onended=sync;
    return video.play();
  }
  reset(){
    this.revision++;

    if(this.media){
      const v=this.media;
      v.onplay=v.onpause=v.ontimeupdate=v.onloadedmetadata=v.onended=null;
      v.pause();v.hidden=true;v.removeAttribute('src');v.load();
      URL.revokeObjectURL(this.url);
      this.url='';this.media=undefined;
    }
    this.display=undefined;
    this.light?.removeFromParent();this.light=undefined;
    for(const [face,original] of this.materials){
      face.material.dispose();face.material=original;
    }
    this.materials.clear();
    for(const t of this.textures)t.dispose();
    this.textures.clear();
  }
}
