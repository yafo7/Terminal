import * as T from 'three';
import type {Stage} from './stage.ts';
import type {HeldItem} from './scene-command-bus.ts';
import {drawing} from './artwork.ts';
import {linkRoom} from './room-files.ts';
import {bayIn} from './shelf-path.ts';
import {cabinetId,setNumber} from './shots.ts';
import {cardTiming,ramp} from './prop-motion.ts';

// A carried object outlives the camera that supplied it. Keep its geometry
// separate from the GLB caches and never bake the light-table mask into paper.
function portable(item:HeldItem,stage:Stage){
  const stem=item.name.replace(/\.[^.]+$/,'');
  const card=stem==='card',image=drawing(item.name);
  const bay=bayIn(item.dir);
  const label=bay&&/^\d+$/.test(stem)?bay+'-'+stem:undefined;
  const volume=label&&stage.shelf?stage.volumes?.take(label,stage.camera,stage.shelf.readingPosition):undefined;
  const key=card&&item.dir===linkRoom?'filed-card':stem;
  const source=volume?.object??(stem==='note67'?stage.notebook?.root:stage.interactive.get(key)?.[0]);
  const materials=new Set<T.Material>(),geometry=new Set<T.BufferGeometry>(),maps=new Set<T.Texture>();
  const root=new T.Group(),object=new T.Group();
  root.name='Carrying '+item.name;
  root.add(object);
  const origin=new T.Vector3();
  let original:boolean|undefined;
  function mesh(geo:T.BufferGeometry,color:T.ColorRepresentation,map?:T.Texture){
    const mat=new T.MeshBasicMaterial({map:map??null,color,side:T.DoubleSide,toneMapped:false});
    // The carried mesh crosses baked sets without their world lights. A
    // view-relative key keeps the ceramic rim, handle and metal teeth legible
    // even when a set is released mid-turn. Paper stays nearly flat-lit.
    mat.customProgramCacheKey=()=> 'held-fill-v1';
    mat.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 carryN;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\ncarryN=normalMatrix*normal;');
      shader.fragmentShader='varying vec3 carryN;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 n=normalize(carryN)*(gl_FrontFacing?1.0:-1.0);
        vec3 l=normalize(vec3(-.62,.86,.85));
        float key=max(0.,dot(n,l));
        float rim=pow(max(0.,dot(n,normalize(l+vec3(0,0,1)))),34.);
        outgoingLight *= vec3(.27,.295,.326)+vec3(.83,.76,.68)*key;
        outgoingLight += vec3(.105,.09,.07)*rim;
        #include <opaque_fragment>
      `);
    };
    materials.add(mat);geometry.add(geo);
    const part=new T.Mesh(geo,mat);
    object.add(part);
    return part;
  }
  if(image){
    const map=new T.CanvasTexture(image);
    map.colorSpace=T.SRGBColorSpace;
    map.anisotropy=4;maps.add(map);
    mesh(new T.BoxGeometry(image.width/image.height,1,.006),0xd7c6ae,map);
  }else if(source){
    source.updateWorldMatrix(true,true);
    const inverse=source.matrixWorld.clone().invert();
    // Borrow the exact shape and editable ink. The disposed stage is free
    // to return all its materials to the projection cache on the next cut.
    source.traverseVisible(node=>{
      if(!(node instanceof T.Mesh))return;
      const src=(Array.isArray(node.material)?node.material[0]:node.material) as T.MeshStandardMaterial;
      const tint=src.color?.clone()??new T.Color(.64,.55,.43);
      if(!src.map)tint.multiplyScalar(.87);
      let map=src.map;
      if(map?.image){
        const picture=map.image as HTMLCanvasElement|ImageBitmap;
        const copy=document.createElement('canvas');
        const scale=Math.min(1,1024/Math.max(picture.width,picture.height));
        copy.width=Math.max(1,picture.width*scale);copy.height=Math.max(1,picture.height*scale);
        const ctx=copy.getContext('2d')!;
        if(!(map instanceof T.DataTexture)){
          ctx.drawImage(picture,0,0,copy.width,copy.height);
          const texture=new T.CanvasTexture(copy);
          texture.flipY=map.flipY;texture.colorSpace=map.colorSpace;
          texture.anisotropy=4;maps.add(texture);map=texture;
        }else map=null;
      }
      const part=mesh(node.geometry.clone(),tint,map??undefined);
      part.applyMatrix4(new T.Matrix4().multiplyMatrices(inverse,node.matrixWorld));
    });
    original=source.visible;
    new T.Box3().setFromObject(source).getCenter(origin);
    source.visible=false;
    const size=new T.Box3().setFromObject(object).getSize(new T.Vector3());
    if(size.y<Math.min(size.z,size.x))object.rotation.x=Math.PI/2;
    else if(size.x<Math.min(size.y,size.z))object.rotation.y=-Math.PI/2;
    if(stem==='key')object.rotateZ(-.46);
  }
  if(!object.children.length){
    if(/\.mp[34]$/i.test(item.name)){
      mesh(new T.RingGeometry(.08,.5,64),0x333239);
      mesh(new T.RingGeometry(.08,.17,64),0xbda688);
    }else{
      // External text files may have no physical book in the scene.
      mesh(new T.BoxGeometry(.68,.94,.04),0x735843);
      mesh(new T.BoxGeometry(.64,.89,.033),0xcdbda5).position.z=.01;
      mesh(new T.BoxGeometry(.68,.94,.006),0x9b7656).position.z=.032;
    }
  }
  const bounds=new T.Box3().setFromObject(object);
  object.position.sub(bounds.getCenter(new T.Vector3()));
  const size=bounds.getSize(new T.Vector3());
  const extent=Math.max(size.x,size.y,size.z,.0001);
  let released=false;
  function release(){
    if(released)return;
    released=true;
    if(source&&original!==undefined)source.visible=original;
    volume?.restore();
  }
  return {root,origin,source,extent,release,dispose(){
    release();
    root.removeFromParent();
    materials.forEach(mat=>mat.dispose());geometry.forEach(geo=>geo.dispose());maps.forEach(map=>map.dispose());
  }};
}

export class HeldProp {
  private model?:ReturnType<typeof portable>;
  private held?:HeldItem;
  private start=0;
  private landing=false;
  private sourceStage?:Stage;
  private from=new T.Vector3();
  private side=0;
  private lastFrame=0;
  get moving(){return this.landing||!!this.model&&this.start!==-1}
  get dropping(){return this.landing?this.held?.name:undefined}
  reset(){this.model?.dispose();this.model=this.held=this.sourceStage=undefined;this.landing=false}
  detach(){this.model?.root.removeFromParent();this.model?.release();this.sourceStage=undefined}
  sync(item:HeldItem|undefined,stage:Stage,time:number){
    if(item===this.held)return;
    if(!item&&this.model){
      if(!this.landing){this.landing=true;this.start=time}
      return;
    }
    this.reset();
    if(!item)return;
    this.held=item;
    this.side=0;
    this.start=time;
    this.sourceStage=stage;
    const prop=this.model=portable(item,stage);
    this.from.set(.54,-1.08,.45);
    if(prop.source){
      const p=prop.origin.clone().project(stage.camera);
      if(Math.abs(p.x)<1.1&&Math.abs(p.y)<1.1)this.from.set(p.x,p.y,.22);
    }
  }
  frame(stage:Stage,time:number,reduced:boolean){
    if(!this.model||!this.held)return;
    const {root,extent}=this.model;
    const camera=stage.camera,e=camera.projectionMatrix.elements;
    if(root.parent!==stage.scene)stage.scene.add(root);
    const distance=Math.max(.24,camera.near*1.6);
    const key=this.held.name;
    const card=key==='card.txt';
    const ms=card?(this.landing?cardTiming.put:cardTiming.take):(this.landing?540:740);
    const t=this.start===-1?1:ramp((time-this.start)/(reduced?160:ms));
    const paper=!!drawing(key);
    // Keep the typing area visible on both halves of the Lab desk. Change
    // hands below the screen while the camera travels to the other side.
    const view=setNumber(stage.id);
    const left=view===14||view===16||!!stage.shelf&&stage.shelf.readingPosition<0;
    const target=left?-.71:.71;
    const dt=Math.min(100,time-this.lastFrame);
    this.lastFrame=time;
    if(!this.side||reduced)this.side=target;
    else this.side=T.MathUtils.lerp(this.side,target,1-Math.exp(-Math.max(0,dt)*.009));
    const x=this.side,y=(paper?-.61:-.65)-.43*(1-Math.abs(x)/.71);
    const filed=stage.id===cabinetId&&this.held.dir===linkRoom;
    const end=this.landing&&card?stage.interactive.get(filed?'filed-card':'card')?.[0]:undefined;
    if(end){
      const p=end.getWorldPosition(new T.Vector3()).project(camera);
      if(Math.abs(p.x)<1.2&&Math.abs(p.y)<1.2)this.from.set(p.x,p.y,.46);
    }else if(this.landing&&paper)this.from.set(view===14?-.58:x,.02,.65);
    else if(this.landing&&this.sourceStage!==stage)this.from.set(x,-1.18,.84);
    const f=this.landing?1-t:t;
    const arc=reduced?0:Math.sin(Math.PI*f);
    const u=T.MathUtils.lerp(this.from.x,x,f),v=T.MathUtils.lerp(this.from.y,y,f)+.20*arc;
    root.position.set((e[8]+u)*distance/e[0],(e[9]+v)*distance/e[5],-distance)
      .applyQuaternion(camera.quaternion).add(camera.position);
    root.quaternion.copy(camera.quaternion);
    root.rotateY((left?1:-1)*(.18-.35*arc));root.rotateZ((left?1:-1)*(.074+.11*arc));
    root.rotateX((key.startsWith('cup')?.18:-.14)-.62*(1-f));
    const height=paper?.30:card?.263:key==='key.obj'?.17:.245;
    root.scale.setScalar((.84*arc+T.MathUtils.lerp(this.from.z,1,f))*height*2*distance/e[5]/extent);
    if(t===1){
      if(this.landing)this.reset();
      else this.start=-1;
    }
  }
}
