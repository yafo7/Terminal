import * as T from 'three';
import { diaryLeaf,ramp,releaseBinding } from './prop-motion.ts';
import { pageInk,type Entry } from './studio-prints.ts';
import { timed,portfolioGuard,coverMs,leafMs,type StudioCue,type StudioSequence,type TurnPage } from './studio-motion.ts';

type CuePoints=Parameters<typeof timed<StudioCue>>[2];
type Placement=(lift:number,opening:number,framing:number)=>void;
export type BookReading=StudioSequence&{turnTo:TurnPage;close?:()=>StudioSequence};
type ReadingOptions={
  pickupMs?:number;
  lowerOther?:(lift:number)=>void;
  insert?:T.Object3D;
  turnPrint?:TurnPage;
  finish?:()=>void;
};

export function part(obj:T.Object3D,role:string){
  let found:T.Object3D|undefined;
  obj.traverse(o=>{if(o.userData.part===role)found=o});
  if(!found)throw Error('Missing Studio part '+role);
  return found;
}

export function binding(root:T.Object3D,textures:Set<T.Texture>,projected=true){
  const nodes:T.Object3D[]=[];
  root.traverse(o=>nodes.push(o));
  const hinge=nodes.find(o=>o.userData.book_part==='cover')!;
  const tie=nodes.find(o=>o.userData.book_part==='fastening')!;
  const open=releaseBinding(hinge,tie);
  const stock=nodes.filter(o=>o.userData.part==='diary_page')
    .sort((a,b)=>a.userData.slot-b.userData.slot);
  const bindLeaf=(leaf:T.Object3D)=>({leaf,page:part(leaf,'entry'),turn:diaryLeaf(leaf)});
  const leaves=stock.map(bindLeaf);
  const blank=stock.at(-1)?.clone();
  function fitDiary(count:number){
    if(!blank||count<=leaves.length)return;
    // Keep the first two hand-modelled leaves. Subdivide the last leaf's
    // thickness so extra entries fit between the same cover and signatures.
    const start=stock.length-1,depth=count-start;
    for(let i=start;i<count;i++){
      const leaf=leaves[i]?.leaf??blank.clone();
      if(!leaf.parent)stock[start].parent!.add(leaf);
      leaf.userData.slot=i;
      leaf.scale.y=blank.scale.y/depth;
      leaf.position.y=blank.position.y+.00054*(count-1-i)/depth;
      leaf.userData.turn_lift=blank.userData.turn_lift+.0018*(i-start)/depth;
      leaves[i]=bindLeaf(leaf);
    }
  }
  // Keep one program through the entire pickup. The vertex projection is
  // anchored at the exported rest matrix, so neither a turning leaf nor a
  // moving cover samples the wall that happens to be behind it.
  const travel={value:0};
  for(const node of nodes){
    if(!(node instanceof T.Mesh)||node.userData.surface==='folio_paper')continue;
    const material=node.material as T.MeshStandardMaterial;
    if(node.name.startsWith('Deckled_edge'))material.side=T.DoubleSide;
    if(!projected)continue;
    const compile=material.onBeforeCompile;
    const key=material.customProgramCacheKey();
    material.customProgramCacheKey=()=>key+'-binding';
    material.onBeforeCompile=(shader,renderer)=>{
      compile.call(material,shader,renderer);
      shader.uniforms.bookLift=travel;
      shader.fragmentShader='uniform float bookLift;\n'+shader.fragmentShader
        .replace('vec3 live=outgoingLight',`
          vec3 stock=outgoingLight*.54+diffuseColor.rgb*.49;
          stock=stock/(.94+.38*max(stock,vec3(0.)));
          vec3 live=outgoingLight`)
        .replace('#include <opaque_fragment>',`
          outgoingLight=mix(outgoingLight,stock,bookLift);
          #include <opaque_fragment>`);
    };
  }
  function pose(t:number,lift:number){
    travel.value=ramp(lift,0,.21);
    open(t);
  }
  const pages=new Map<T.Object3D,{entry:Entry;ink:ReturnType<typeof pageInk>}>();
  let entries:Entry[]=[];
  let diaryIndex:number|undefined;
  function scrollDiary(excerpt?:string){
    if(diaryIndex===undefined||excerpt===undefined)return;
    pages.get(leaves[diaryIndex].page)?.ink.write(excerpt);
  }
  function sync(next:Entry[]){
    entries=next;
    fitDiary(entries.length);
    leaves.forEach(({page},i)=>{
      const old=pages.get(page),entry=entries[i];
      if(old&&old.entry.date===entry?.date&&old.entry.text===entry.text)return;
      if(old){
        const {ink}=old;
        ink.removeFromParent();
        ink.geometry.dispose();
        textures.delete(ink.material.map!);
        ink.material.map!.dispose();
        ink.material.dispose();
        pages.delete(page);
      }
      if(entry&&typeof document!=='undefined'){
        const ink=pageInk(entry,i);
        textures.add(ink.material.map!);
        pages.set(page,{entry,ink});
        page.add(ink);
      }
    });
  }
  function reset(){
    diaryIndex=undefined;
    for(const leaf of leaves)leaf.turn(0);
    pose(0,0);
  }

  // Both instances of M-102 use the same hinge and leaf timing. Where the
  // book rests and where it is held belong to the particular desk or drawer.
  function read(name:string,place:Placement,play:(cue:StudioCue)=>void,options:ReadingOptions={}):BookReading{
    const pageIndex=(file:string)=>Math.max(0,entries.findIndex(e=>e.date===file.replace(/\.txt$/i,'')));
    const turns=options.insert?0:pageIndex(name);
    if(!options.insert)diaryIndex=turns;
    let current=turns;
    const flightTime=options.pickupMs??0;
    const lift=options.lowerOther?2*flightTime:flightTime;
    const guard=options.insert?portfolioGuard(options.insert):undefined;
    const hinge=coverMs,perPage=turns?Math.min(leafMs,1760/turns):leafMs;
    // The deckled leaves are taller than the first page. Keep their tips
    // inside the lens until the last leaf is nearly flat, even on a fast skip.
    const settle=turns?Math.max(0,350-.5*perPage):0;
    const duration=lift+hinge+(guard?1:turns)*perPage+settle;
    const cues:CuePoints=[];
    if(lift)cues.push([(lift-flightTime)/duration,'lift','settle']);
    cues.push([lift/duration,'tie'],[(lift+hinge*.34)/duration,'hinge','cover']);
    if(guard)cues.push([(lift+hinge+.08*perPage)/duration,'page','page']);
    for(let i=0;i<turns;i++)cues.push([(lift+hinge+perPage*(i+.14))/duration,'page','page']);
    const read=timed({duration,step(t){
      const ms=t*duration;
      options.lowerOther?.(Math.max(0,1-ms/flightTime));
      const travel=lift?T.MathUtils.clamp(1+(ms-lift)/flightTime,0,1):1;
      const framing=T.MathUtils.clamp(1-(duration-ms)/(guard||turns?910:hinge),0,1);
      place(travel,T.MathUtils.clamp((ms-lift)/hinge,0,1),framing);
      guard?.turn(ramp(ms,lift+hinge-110,duration));
      for(let i=0;i<leaves.length;i++)
        leaves[i].turn(i<turns?T.MathUtils.clamp((ms-lift-hinge)/perPage-i,0,1):0);
    },finish(){guard?.restore();diaryIndex=undefined;options.finish?.()}},play,cues);
    const flip:TurnPage=(file,backwards)=>{
      if(options.turnPrint)return options.turnPrint(file,backwards);
      const next=pageIndex(file),from=current;
      const count=Math.abs(next-from);
      if(!count)return;
      const speed=Math.min(leafMs,1760/count);
      diaryIndex=current=next;
      const flips:CuePoints=[];
      for(let i=0;i<count;i++)flips.push([(i+.14)/count,'page']);
      return timed({duration:speed*count,step(t){
        const at=T.MathUtils.lerp(from,next,t);
        leaves.forEach(({turn},i)=>turn(T.MathUtils.clamp(at-i,0,1)));
      }},play,flips);
    };
    const turnTo:TurnPage=(file,backwards)=>{
      const page=flip(file,backwards);
      if(!page)return;
      // Ease the open binding away from the eye while a leaf is edge-on.
      // A multi-leaf jump is one gesture, not one camera pulse per leaf.
      const lean=Math.min(.4,(options.insert?230:185)/page.duration);
      return {...page,step(t){
        const raised=ramp(t,0,lean)*(1-ramp(t,1-lean,1));
        place(1,1,1-(options.insert ? .245 : .324)*raised);
        page.step(t);
      }};
    };
    // After browsing, close from the current spread rather than replaying the
    // route to the first page. The turned stack settles ahead of the cover.
    function closeDiary(){
      const duration=hinge+(current?leafMs:0);
      const cues:CuePoints=[[(duration-hinge*.34)/duration,'cover']];
      if(current)cues.unshift([.04,'page']);
      return timed({duration,step(t){
        const ms=duration*(1-t);
        const framing=T.MathUtils.clamp(1-duration*t/(current?910:hinge),0,1);
        place(1,Math.min(1,ms/hinge),framing);
        const stack=ramp(ms,hinge-130,hinge+leafMs);
        leaves.forEach(({turn},i)=>turn(i<current?T.MathUtils.clamp(stack*1.3-.3*i/current,0,1):0));
      }},play,cues);
    }
    return {...read,turnTo,close:!options.insert&&!lift?closeDiary:undefined};
  }
  return {pose,sync,scrollDiary,read,reset};
}
