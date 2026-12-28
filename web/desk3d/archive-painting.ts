import * as T from 'three';
import { angle,ramp,releaseBinding } from './prop-motion.ts';
import { coverMs,leafMs,portfolioGuard,slipLift,timed,type StudioCue } from './studio-motion.ts';
import type { ArchiveCue } from './archive-transfer.ts';
import { propSurface } from './prop-surface.ts';
import { studioPaper } from './studio-paper.ts';
import { binding } from './book-binding.ts';
import { diaryInk } from './sonnet-pages.ts';
import { turnPrint } from './portfolio-turn.ts';

export type CarriedPainting={canvas:HTMLCanvasElement; pigment:number};
export const DISSOLVE_MS=1350;
export const SETTLE_MS=1100;
const liftMs=1630;
const total=liftMs+coverMs+leafMs;
const raised=liftMs/total;

// Keep both archive books on the same physical path above the rim, with
// the binding outside the CRT's right edge when a spread is open.
function drawerFlight(camera:T.PerspectiveCamera,drawer:T.Object3D,holder:T.Object3D,pivot:number){
  const flat=angle('x',-Math.PI/2);
  const tilt=angle('z',.018).multiply(angle('y',-.094)).multiply(angle('x',-.035));
  const q=new T.Quaternion(),offset=new T.Vector3(),end=new T.Vector3();
  const inverse=new T.Quaternion(),world=new T.Vector3();
  return (lift:number,opening:number,height:number,arrival=1,clearance=0,rise=0)=>{
    // The closed book lies flat behind the lip. Lift vertically first,
    // clear the front in depth, then tilt it upright on the way to the eye.
    const pull=ramp(lift,.19,.56),approach=ramp(lift,.38,1);
    holder.position.set(0,-.076+.304*ramp(lift,0,.26),-.209+.465*pull);
    holder.quaternion.copy(flat);
    holder.scale.setScalar(.306);
    if(!approach)return;
    const e=camera.projectionMatrix.elements;
    // Let the open binding recede as a print is lifted free. Its physical
    // size stays fixed while the freed sheet crosses in front of the spine.
    const distance=1.18+1.04*clearance;
    // At the cut, align the right-hand print to the outgoing portrait.
    // Ease back to reveal the spread alongside (and clear of) the CRT.
    const scale=1.18*2/e[5]*T.MathUtils.lerp(.8/1.094,height/1.124,arrival);
    const x=arrival*.563+.081*clearance;
    q.identity().slerp(tilt,arrival).premultiply(camera.quaternion);
    offset.set(T.MathUtils.lerp(.001,-pivot*opening,arrival),0,.0158*(1-arrival))
      .multiplyScalar(scale).applyQuaternion(q);
    end.set(distance*(x+e[8])/e[0],distance*(e[9]+rise-.325*clearance)/e[5],-distance)
      .applyQuaternion(camera.quaternion).add(camera.position).sub(offset);
    drawer.worldToLocal(end);
    drawer.getWorldQuaternion(inverse).invert();
    const factor=scale/drawer.getWorldScale(world).x;
    // Correct interpolation for foreshortening on the long flight.
    const depth=drawer.localToWorld(world.copy(holder.position)).applyMatrix4(camera.matrixWorldInverse).z;
    const travel=approach/(approach+(1-approach)*distance/Math.max(distance,-depth));
    holder.position.lerp(end,travel);
    holder.quaternion.slerp(q.premultiply(inverse),ramp(lift,.46,.96));
    holder.scale.setScalar(T.MathUtils.lerp(.306,factor,travel));
  };
}

function lightBinding(parts:T.Object3D[],textures:Set<T.Texture>,face?:T.Mesh){
  const materials=new Set<T.MeshStandardMaterial>();
  for(const node of parts){
    if(node instanceof T.Mesh&&node!==face)
      for(const material of [node.material].flat())materials.add(material);
  }
  for(const mat of materials){
    for(const tex of [mat.map,mat.normalMap,mat.roughnessMap,mat.metalnessMap])if(tex)textures.add(tex);
    // Soft fill on the hand-held cover. The drawer's baked light must not
    // stick to it when it leaves the cabinet.
    mat.emissive.copy(mat.color).multiplyScalar(.38);
    mat.emissiveMap=mat.map;
    propSurface(mat);
  }
  return materials;
}

// The locked journal is the artist's M-102. Its local Y axis points
// out of the page, while the archive carrier faces forward along Z.
export function archiveDiary(camera:T.PerspectiveCamera,drawer:T.Object3D,book:T.Object3D,textures:Set<T.Texture>){
  const holder=new T.Group();
  holder.name='Archive diary';
  drawer.add(holder);
  holder.add(book);
  const unit=1.124/.247;
  book.scale.setScalar(unit);
  book.quaternion.copy(angle('x',Math.PI/2));
  book.position.set(0,0,-.025*unit);
  const parts:T.Object3D[]=[];
  book.traverse(o=>parts.push(o));
  lightBinding(parts,textures);
  const journal=binding(book,false,diaryInk(book,textures));
  const fly=drawerFlight(camera,drawer,holder,.089*unit);
  let progress=0,spread=0,height=0,rise=0;
  function frame(){fly(progress,spread,height,1,0,rise)}
  function place(lift:number,opening=0,framing=opening){
    progress=lift;
    spread=ramp(opening,.25,1);
    rise=.24*slipLift(opening);
    height=(.596-.103*ramp(opening,0,.31)+.076*ramp(framing,.56,1))*(1-.094*spread);
    journal.pose(opening,lift);
    frame();
  }
  function play(cue:StudioCue):void{diary.onCue?.(cue)}
  function reset(){journal.reset();place(0);holder.visible=false}
  const diary={
    drawer,frame,reset,sync:journal.sync,
    reveal(visible:boolean){holder.visible=visible},
    get holding(){return progress>0},get progress(){return progress},
    route:()=>timed<StudioCue>({duration:liftMs,step:place},play,[[.034,'lift','settle']],progress),
    read:(name:string)=>journal.read(name,place,play),
    onCue:undefined as ((cue:StudioCue)=>void)|undefined
  };
  reset();
  return diary;
}

// The same exported M-096 binding as in the studio. Keep a single physical
// copy in the drawer, including during the dissolve from the artist's easel.
export function archiveAlbum(camera:T.PerspectiveCamera,drawer:T.Object3D,book:T.Object3D,textures:Set<T.Texture>){
  const holder=new T.Group();
  holder.name='Archive sketchbook';
  drawer.add(holder);
  holder.add(book);
  book.position.set(0,-.562,0);
  book.quaternion.identity();
  book.scale.setScalar(1);
  const parts:T.Object3D[]=[];
  book.traverse(o=>parts.push(o));
  const hinge=parts.find(o=>o.userData.book_part==='cover')!;
  const tie=parts.find(o=>o.userData.book_part==='fastening')!;
  const insert=parts.find(o=>o.userData.part==='folio_sheet')!;
  const face=insert.children[0] as T.Mesh;
  const release=releaseBinding(hinge,tie);
  const guard=portfolioGuard(insert);
  const materials=lightBinding(parts,textures,face);
  const paper=studioPaper(new T.Texture());
  if(!materials.has(face.material as T.MeshStandardMaterial))(face.material as T.Material).dispose();
  face.material=paper.mat;
  textures.add(paper.mat.map!);
  paper.lift.value=paper.age.value=1;
  function print(canvas:HTMLCanvasElement){
    const map=new T.CanvasTexture(canvas);
    map.colorSpace=T.SRGBColorSpace;
    map.flipY=false;
    map.anisotropy=8;
    textures.add(map);
    return map;
  }
  function drop(map:T.Texture){
    textures.delete(map);
    map.dispose();
  }
  function display(art?:CarriedPainting){
    paper.pigment.value=art?.pigment??0;
    if(!art||paper.mat.map?.image===art.canvas)return;
    drop(paper.mat.map!);
    paper.mat.map=print(art.canvas);
  }
  function turn(canvas:HTMLCanvasElement,backwards:boolean){
    paper.pigment.value=1;
    return turnPrint(insert,paper,print(canvas),backwards,cue=>album.onCue?.(cue),drop);
  }

  const fly=drawerFlight(camera,drawer,holder,.385);
  let progress=0,arrival=1,clearance=0;
  function frame(){
    const ms=progress*total;
    const lift=Math.min(ms/liftMs,1);
    const opening=ramp(ms,liftMs+coverMs*.34,liftMs+coverMs);
    const page=ramp(ms,total-440,total);
    const height=.625-.115*ramp(ms,liftMs,liftMs+480)+.096*page;
    fly(lift,opening,height,arrival,clearance);
  }
  function pose(t:number,blend=1){
    progress=t;
    arrival=blend;
    release(T.MathUtils.clamp((t*total-liftMs)/coverMs,0,1));
    guard?.turn(ramp(t*total,liftMs+coverMs-110,total));
    frame();
  }
  function arrive(ms:number){
    pose(1,ramp(ms,DISSOLVE_MS,DISSOLVE_MS+SETTLE_MS));
  }
  function route(){
    return timed<StudioCue>({duration:total,step:pose},cue=>album.onCue?.(cue),[
      [.034,'lift','settle'],[raised,'tie'],
      [(liftMs+coverMs*.34)/total,'hinge','cover'],
      [(liftMs+coverMs+leafMs*.08)/total,'page','page']
    ],progress);
  }
  function reset(){clearance=0;pose(0);display()}
  const album={
    get progress(){return progress},get holding(){return progress>0},
    drawer,insert,raised,total,display,turn,arrive,frame,route,reset,
    makeSpace(value:number){clearance=value},
    onCue:undefined as ((cue:ArchiveCue)=>void)|undefined
  };
  reset();
  return album;
}
