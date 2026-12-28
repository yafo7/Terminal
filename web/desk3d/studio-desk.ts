import * as T from 'three';
import { clearDraft,drawing,rememberDrawing } from './artwork.ts';
import { PUZZLE_CONFIG as puzzle } from './puzzleConfig.ts';
import { angle,ramp } from './prop-motion.ts';
import { binding,part } from './book-binding.ts';
import { diaryPath,folioPath,type Paper,type StudioFiles } from './studio-files.ts';
import { bookFlight,paperFlight,readingFrame,timed,type StudioCue,type StudioSequence } from './studio-motion.ts';
import { studioPaper } from './studio-paper.ts';
import { brushCues } from './studio-brush.ts';
import { turnPrint } from './portfolio-turn.ts';
import { diaryInk } from './sonnet-pages.ts';

type Book='diary'|'sketchbook';
type Mesh=T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
type CuePoints=Parameters<typeof timed<StudioCue>>[2];

export function studioDesk(objects:Map<string,T.Object3D[]>,camera:T.PerspectiveCamera,
  textures:Set<T.Texture>,coast:HTMLCanvasElement,lamp?:Parameters<typeof studioPaper>[1]){
  const diary=objects.get('diary')![0],book=objects.get('sketchbook')![0];
  const books={diary:binding(diary,true,diaryInk(diary,textures)),sketchbook:binding(book)};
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
  let files:StudioFiles={diary:[],canvas:undefined,folio:undefined,preview:undefined};
  let opened:Book|undefined;
  let choosing=false;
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
    books.diary.sync(files.diary);
    if(moving)return;
    if(choosing)display(easel);
    else if(manual){easel.mat.map=picture('');easel.pigment.value=1}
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
    const other=opened&&opened!==key?opened:undefined;
    if(key==='sketchbook'&&name!=='sketchbook')display(folio,name);
    moving=true;
    return books[key].read(name,(lift,opening,framing)=>stageBook(key,lift,opening,framing),play,{
      pickupMs:opened===key?0:flightTime,
      lowerOther:other?lift=>stageBook(other,lift):undefined,
      insert:key==='sketchbook'?insert:undefined,
      turnPrint:key==='sketchbook'?(file,backwards)=>turnPrint(insert,folio,picture(file),backwards,play):undefined,
      finish(){moving=false;sync(files)}
    });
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
  function preparePaper(waiting:boolean){
    choosing=waiting;
    sync(files);
  }
  function paint(name=files.canvas){
    choosing=false;
    manual=false;
    clearDraft();
    display(easel,name);
    easel.pigment.value=0;
    moving=true;
    return timed({duration:puzzle.paintMs,step(t){easel.pigment.value=t},finish(){
      moving=false;
      // The command bus publishes the file on the same clock. Never flash
      // the old image between the last bristle and the inventory callback.
      easel.pigment.value=1;
    }},play,brushCues);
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
    moving=false;manual=false;choosing=false;opened=undefined;held=undefined;
    spread(0);
    stageBook('diary',0);
    books.diary.reset();
    print.visible=insert.visible=true;
    easel.lift.value=0;
    sync(files);
  }
  const desk={sync,replace,directory,readBook,readPaper,depart,transfer,preparePaper,paint,reset,
    onCue:undefined as ((cue:StudioCue)=>void)|undefined,
    frame(){focus?.(camera)},
    get holding(){return !!opened}};
  return desk;
}
