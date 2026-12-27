import * as T from 'three';
import { clearDraft,drawing,rememberDrawing } from './artwork.ts';
import { PUZZLE_CONFIG as puzzle } from './puzzleConfig.ts';
import { angle,diaryLeaf,ramp,releaseBinding } from './prop-motion.ts';
import { pageInk,type Entry } from './studio-prints.ts';
import { diaryPath,folioPath,type Paper,type StudioFiles } from './studio-files.ts';
import { bookFlight,paperFlight,readingFrame,timed,portfolioGuard,coverMs,leafMs,type StudioCue,type StudioSequence,type TurnPage } from './studio-motion.ts';
import { studioPaper } from './studio-paper.ts';
import { turnPrint } from './portfolio-turn.ts';

type Book='diary'|'sketchbook';
type Mesh=T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
type CuePoints=Parameters<typeof timed<StudioCue>>[2];
function part(obj:T.Object3D,role:string){
  let found:T.Object3D|undefined;
  obj.traverse(o=>{if(o.userData.part===role)found=o});
  if(!found)throw Error('Missing Studio part '+role);
  return found;
}

function binding(root:T.Object3D){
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
  return {pose,leaves,fitDiary};
}

export function studioDesk(objects:Map<string,T.Object3D[]>,camera:T.PerspectiveCamera,
  textures:Set<T.Texture>,coast:HTMLCanvasElement,lamp?:Parameters<typeof studioPaper>[1]){
  const diary=objects.get('diary')![0],book=objects.get('sketchbook')![0];
  const books={diary:binding(diary),sketchbook:binding(book)};
  const print=part(objects.get('easel')![0],'easel_sheet');
  const insert=part(book,'folio_sheet');
  const face=print.children[0] as Mesh,leaf=insert.children[0] as Mesh;
  const original=face.material.map!;
  const easel=studioPaper(original,lamp),folio=studioPaper(original);
  folio.lift.value=.94;
  face.material.dispose();leaf.material.dispose();
  (face as T.Mesh).material=easel.mat;
  (leaf as T.Mesh).material=folio.mat;
  // Keep a blank ground on the board while its independent sheet is away.
  // Otherwise the original painting is sampled from the baked wooden support.
  const ground=studioPaper(original,lamp);
  const backing=new T.Mesh(face.geometry,ground.mat);
  backing.position.copy(print.position).add(face.position);
  backing.position.z-=.00017;
  print.parent!.add(backing);
  function image(canvas:HTMLCanvasElement){
    const tex=new T.CanvasTexture(canvas);
    tex.flipY=false;tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;
    textures.add(tex);
    return tex;
  }
  const proof=image(coast);
  const cache=new Map<string,T.Texture>();
  function picture(name:string){
    const bitmap=drawing(name);
    if(bitmap===coast)return proof;
    if(!bitmap)return original;
    const old=cache.get(name);
    if(old?.image===bitmap)return old;
    if(old){textures.delete(old);old.dispose()}
    const replacement=image(bitmap);
    cache.set(name,replacement);
    return replacement;
  }
  function display(target:typeof easel,name?:string){
    target.mat.map=name?picture(name):original;
    target.pigment.value=name?1:0;
  }

  // The folio stands on edge against the left cheek of the workstation.
  // Slide it out sideways before rotating it or swinging the cover forward.
  const resting=book.position.clone(),tilt=book.quaternion.clone();
  const stand=new T.Vector3(.80,1.033,.912);
  const facing=angle('y',-.12).multiply(angle('x',.044)).multiply(angle('z',-.028));
  function spread(t:number){
    const u=ramp(t,0,.55);
    book.position.lerpVectors(resting,stand,u);
    book.position.x-=.129*Math.sin(u*Math.PI);
    book.position.z=T.MathUtils.lerp(resting.z,stand.z,ramp(t,.17,.55));
    book.quaternion.slerpQuaternions(tilt,facing,ramp(t,.21,.53));
    books.sketchbook.pose(ramp(t,.32,1),t);
  }
  const pages=new Map<T.Object3D,{entry:Entry;ink:ReturnType<typeof pageInk>}>();
  let files:StudioFiles={diary:[],canvas:undefined,folio:undefined,preview:undefined};
  let opened:Book|undefined;
  let diaryIndex:number|undefined;
  function scrollDiary(excerpt?:string){
    if(diaryIndex===undefined||excerpt===undefined)return;
    const current=pages.get(books.diary.leaves[diaryIndex].page);
    if(current)current.ink.write(excerpt);
  }
  let moving=false;
  let manual=!!drawing('');
  function fileDraft(name:string){
    const draft=drawing('');
    if(draft)rememberDrawing(name,draft);
    clearDraft();
  }
  function sync(next:StudioFiles){
    if(files.canvas!==next.canvas){
      if(manual&&next.canvas)fileDraft(next.canvas);
      manual=false;
    }
    files=next;
    books.diary.fitDiary(files.diary.length);
    books.diary.leaves.forEach(({page},i)=>{
      const old=pages.get(page),entry=files.diary[i];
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
    if(moving)return;
    if(manual){easel.mat.map=picture('');easel.pigment.value=1}
    // Preview the chosen print on arrival. Only a completed diary drawing
    // creates a transferable file. Once filed, leave the easel empty.
    else display(easel,files.canvas??(files.preview?undefined:puzzle.dreamPaintingFile));
    display(folio,files.folio);
  }

  function play(cue:StudioCue):void{desk.onCue?.(cue)}
  const fly={diary:bookFlight(diary,camera,true),sketchbook:bookFlight(book,camera,false)};
  function stageBook(key:Book,lift:number,opening=0,framing=opening){
    fly[key](lift,opening,framing);
    books[key].pose(opening,lift);
  }
  const flightTime=1490;
  function directory(path:string):StudioSequence|undefined{
    const next=path===diaryPath?'diary':path===folioPath?'sketchbook':undefined;
    if(next===opened)return;
    const prev=opened;
    opened=next;
    const both=prev&&next;
    const cues:CuePoints=[];
    if(prev)cues.push([both?.48:.96,'settle']);
    if(next)cues.push([both?.5:0,'lift']);
    return timed({duration:flightTime*(both?2:1),step(t){
      if(prev)stageBook(prev,1-Math.min(t*(both?2:1),1));
      if(next)stageBook(next,Math.max(0,both?t*2-1:t));
    }},play,cues);
  }

  function readBook(key:Book,name:string){
    const {leaves}=books[key];
    const pageIndex=(file:string)=>Math.max(0,files.diary.findIndex(e=>e.date===file.replace(/\.txt$/i,'')));
    const turns=key==='diary'?pageIndex(name):0;
    if(key==='diary')diaryIndex=turns;
    let current=turns;
    const already=opened===key;
    const other=opened&&!already?opened:undefined;
    const lift=already?0:other?2*flightTime:flightTime;
    const guard=key==='sketchbook'?portfolioGuard(insert):undefined;
    const hinge=coverMs,perPage=turns?Math.min(leafMs,1760/turns):leafMs;
    const duration=lift+hinge+(guard?1:turns)*perPage;
    const cues:CuePoints=[];
    if(!already)cues.push([(lift-flightTime)/duration,'lift','settle']);
    cues.push([lift/duration,'tie'],[(lift+hinge*.34)/duration,'hinge','cover']);
    if(guard)cues.push([(lift+hinge+.08*perPage)/duration,'page','page']);
    for(let i=0;i<turns;i++)cues.push([(lift+hinge+perPage*(i+.14))/duration,'page','page']);
    if(key==='sketchbook'&&name!=='sketchbook')display(folio,name);
    moving=true;
    const read=timed({duration,step(t){
      const ms=t*duration;
      if(other)stageBook(other,Math.max(0,1-ms/flightTime));
      const travel=already?1:T.MathUtils.clamp(1+(ms-lift)/flightTime,0,1);
      const framing=T.MathUtils.clamp(1-(duration-ms)/(guard||turns?910:hinge),0,1);
      stageBook(key,travel,T.MathUtils.clamp((ms-lift)/hinge,0,1),framing);
      guard?.turn(ramp(ms,lift+hinge-110,duration));
      for(let i=0;i<leaves.length;i++)
        leaves[i].turn(i<turns?T.MathUtils.clamp((ms-lift-hinge)/perPage-i,0,1):0);
    },finish(){guard?.restore();diaryIndex=undefined;moving=false;sync(files)}},play,cues);
    const flip:TurnPage=(file,backwards)=>{
      if(key==='sketchbook')return turnPrint(insert,folio,picture(file),backwards,play);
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
      const lean=Math.min(.4,230/page.duration);
      return {...page,step(t){
        const raised=ramp(t,0,lean)*(1-ramp(t,1-lean,1));
        stageBook(key,1,1,1-.245*raised);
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
        stageBook('diary',1,Math.min(1,ms/hinge),framing);
        const stack=ramp(ms,hinge-130,hinge+leafMs);
        leaves.forEach(({turn},i)=>turn(i<current?T.MathUtils.clamp(stack*1.3-.3*i/current,0,1):0));
      }},play,cues);
    }
    return {...read,turnTo,close:key==='diary'&&already?closeDiary:undefined};
  }

  // Temporarily put down the closed directory book before a sheet has to
  // pass through the same reading space. Reversing a read restores the hold.
  function withSpace(sequence:()=>StudioSequence,roundTrip=false):StudioSequence{
    const key=opened;
    if(!key)return sequence();
    stageBook(key,0);
    const route=sequence();
    stageBook(key,1);
    const duration=route.duration+(roundTrip?2:1)*flightTime;
    return timed({duration,step(t){
      const ms=t*duration;
      route.step(T.MathUtils.clamp((ms-flightTime)/route.duration,0,1));
      if(ms<=flightTime)stageBook(key,1-ms/flightTime);
      if(roundTrip&&ms>=flightTime+route.duration)stageBook(key,(ms-flightTime-route.duration)/flightTime);
    },finish(){
      route.finish?.();
      stageBook(key,1);
    }},play,roundTrip?[[.96*flightTime/duration,'settle'],[1-flightTime/duration,'lift']]:
      [[.96*flightTime/duration,'settle','lift']]);
  }

  let held:T.Object3D|undefined;
  function readPaper(paper?:Paper):StudioSequence{
    return withSpace(()=>liftPaper(paper));
  }
  function liftPaper(paper?:Paper):StudioSequence{
    const fromBook=paper?.from===folioPath;
    const unfold=fromBook;
    const source=held=fromBook?insert:print;
    if(paper)display(fromBook?folio:easel,paper.name);
    if(unfold)spread(1);
    source.updateWorldMatrix(true,false);
    const home=source.matrix.clone();
    const target=readingFrame(camera,fromBook?1.094:1.08,fromBook);
    const fly=paperFlight(source,source.matrixWorld,target,fromBook?.29:.38);
    const cues:CuePoints=[[unfold?.49:0,'pull','settle']];
    if(unfold){spread(0);cues.push([.15,'tie'],[.28,'hinge','cover'])}
    moving=true;
    return timed({duration:unfold?2730:1470,step(t){
      if(unfold)spread(Math.min(1,t/.49));
      const travel=Math.max(0,unfold?(t-.49)/.51:t);
      fly(travel);
      if(!fromBook)easel.lift.value=ramp(travel,.08,.72);
    },finish(){
      held=undefined;
      home.decompose(source.position,source.quaternion,source.scale);
      if(unfold)spread(0);
      easel.lift.value=0;
      moving=false;
      sync(files);
    }},play,cues);
  }

  function printCopy(map:T.Texture){
    if(map.image instanceof HTMLCanvasElement)return map.image;
    const canvas=document.createElement('canvas');
    canvas.width=1280;canvas.height=1920;
    canvas.getContext('2d')!.drawImage(map.image as CanvasImageSource,0,0,canvas.width,canvas.height);
    return canvas;
  }
  let focus:((lens:T.PerspectiveCamera)=>void)|undefined;
  function depart(){
    if(!held)return;
    const source=held;
    const fromBook=source===insert;
    const surface=fromBook?folio:easel;
    const canvas=printCopy(surface.mat.map!);
    const start=camera.position.clone(),rotation=camera.quaternion.clone();
    const center=new T.Vector3(),normal=new T.Quaternion(),scale=new T.Vector3();
    const dest=new T.Vector3();
    let framed=false,amount=0;
    return {canvas,pigment:surface.pigment.value,step(t:number){
      // A quick "yes" can arrive during the lift. Lock the eye to the
      // final sheet plane only once, after that animation has completed.
      if(!framed){
        source.updateWorldMatrix(true,false);
        source.matrixWorld.decompose(center,normal,scale);
        if(fromBook)normal.multiply(angle('x',-Math.PI/2));
        const e=camera.projectionMatrix.elements;
        const depth=(fromBook?1.094:1.08)*scale.y*e[5]/1.6;
        dest.set(-depth*e[8]/e[0],-depth*e[9]/e[5],depth).applyQuaternion(normal).add(center);
        focus=lens=>{
          lens.position.lerpVectors(start,dest,amount);
          lens.quaternion.slerpQuaternions(rotation,normal,amount);
          lens.updateMatrixWorld();
        };
        framed=true;
      }
      amount=ramp(t,0,.56);
      surface.age.value=ramp(t,.32,.98);
    }};
  }

  function transfer(paper:Paper):StudioSequence{
    if(opened==='sketchbook')return moveSheet(paper,true);
    return withSpace(()=>moveSheet(paper),true);
  }
  function moveSheet(paper:Paper,inHand=false):StudioSequence{
    const toBook=paper.to===folioPath;
    const unfold=(amount:number)=>inHand?stageBook('sketchbook',1,amount):spread(amount);
    print.updateWorldMatrix(true,false);
    const home=print.matrix.clone();
    unfold(1);
    insert.updateWorldMatrix(true,false);
    const dock=insert.matrixWorld.clone().multiply(new T.Matrix4().makeRotationX(-Math.PI/2));
    const fly=paperFlight(print,print.matrixWorld,dock,.38,true);
    unfold(0);
    const cues:CuePoints=inHand?[[0,'tie'],[.095,'hinge'],[.875,'cover'],[.30,'pull'],[.693,'settle']]:[[0,'lift'],[.092,'tie'],[.18,'hinge'],[.84,'cover'],[.30,'pull'],[.693,'settle']];
    moving=true;
    manual=false;
    clearDraft();
    display(easel,paper.name);
    // The Room may be opened from the scene gallery without a prior trip.
    // Only retain a detached copy, never the Studio's disposable GPU bitmap.
    if(toBook&&!drawing(paper.name)&&typeof document!=='undefined')
      rememberDrawing(paper.name,printCopy(easel.mat.map!));
    const route=timed({duration:3750,step(t){
      unfold(Math.min(1,t/.3,(1-t)/.3));
      const u=T.MathUtils.clamp((t-.30)/.40,0,1);
      // Before extraction and after insertion the print follows the moving
      // folio. Only one visible sheet crosses the room.
      if(toBook?t>=.7:t<=.30){
        fly(1);
        print.visible=false;insert.visible=true;
        display(folio,paper.name);
        return;
      }
      print.visible=true;insert.visible=false;
      const f=toBook?u:1-u;
      fly(f);
      easel.lift.value=ramp(f,.06,.55);
    },finish(){
      home.decompose(print.position,print.quaternion,print.scale);
      unfold(0);
      print.visible=true;
      insert.visible=true;
      easel.lift.value=0;
      moving=false;
      sync(files);
    }},play,cues);
    route.step(0);
    return route;
  }
  function paint(){
    manual=false;
    display(easel,files.canvas);
    easel.pigment.value=0;
    moving=true;
    return timed({duration:2190,step(t){easel.pigment.value=t},finish(){
      moving=false;
      sync(files);
    }},play,[[0,'paint'],[.21,'brush'],[.41,'paint'],[.6,'brush'],[.79,'paint']]);
  }
  function replace(canvas:HTMLCanvasElement){
    rememberDrawing(files.canvas??'',canvas);
    manual=!files.canvas;
    sync(files);
  }
  function reset(){
    for(const tex of cache.values()){textures.delete(tex);tex.dispose()}
    cache.clear();
    focus=undefined;
    folio.age.value=easel.age.value=0;
    moving=false;manual=false;opened=undefined;held=undefined;diaryIndex=undefined;
    spread(0);
    stageBook('diary',0);
    for(const leaf of books.diary.leaves)leaf.turn(0);
    print.visible=insert.visible=true;
    easel.lift.value=0;
    sync(files);
  }
  const desk={sync,replace,directory,readBook,readPaper,depart,transfer,paint,reset,scrollDiary,
    onCue:undefined as ((cue:StudioCue)=>void)|undefined,
    frame(){focus?.(camera)},
    get holding(){return !!opened}};
  return desk;
}
