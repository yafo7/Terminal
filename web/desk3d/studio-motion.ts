import * as T from 'three';
import { angle, ramp, type Motion } from './prop-motion.ts';

// The three exported frames have different parents. Interpolate in room
// coordinates, then return to local space, including the portfolio's 64% scale.
export function paperFlight(sheet:T.Object3D,from:T.Matrix4,to:T.Matrix4,arc:number,transfer=false):Motion{
  const a=new T.Vector3(),b=new T.Vector3(),sa=a.clone(),sb=b.clone();
  const qa=new T.Quaternion(),qb=qa.clone();
  const p=a.clone(),s=a.clone(),q=qa.clone(),m=new T.Matrix4();
  from.decompose(a,qa,sa);
  to.decompose(b,qb,sb);
  const local=sheet.parent!.matrixWorld.clone().invert();
  return t=>{
    const u=ramp(t);
    p.lerpVectors(a,b,u);
    // Unstick the sheet before moving it across the clips or past the spine.
    const bow=Math.sin(Math.PI*u);
    if(transfer){
      // Clear the upright portfolio's left cover in depth *before*
      // crossing it. Reverse the identical curve on extraction.
      p.x=T.MathUtils.lerp(a.x,b.x,ramp(t,.24,.89));
      p.z=T.MathUtils.lerp(a.z,b.z,ramp(t,0,.46));
    }
    p.z+=arc*bow;
    p.y+=.43*arc*bow;
    q.slerpQuaternions(qa,qb,u).multiply(angle('z',.07*bow));
    m.compose(p,q,s.lerpVectors(sa,sb,u)).premultiply(local)
      .decompose(sheet.position,sheet.quaternion,sheet.scale);
  };
}

export function readingFrame(camera:T.PerspectiveCamera,height:number,fromBook:boolean,fraction=.62){
  const dist=1.02;
  const projection=camera.projectionMatrix.elements;
  const p=new T.Vector3(dist*projection[8]/projection[0],dist*projection[9]/projection[5],-dist)
    .applyQuaternion(camera.quaternion).add(camera.position);
  const q=camera.quaternion.clone().multiply(angle('z',fromBook?.024:-.026))
    .multiply(angle('y',fromBook?-.096:.09)).multiply(angle('x',-.036));
  if(fromBook)q.multiply(angle('x',Math.PI/2));
  const size=2*fraction*dist/projection[5];
  return new T.Matrix4().compose(p,q,new T.Vector3().setScalar(size/height));
}


// Let the leather binding rise with the cord as it slips off its lower edge.
// The same smooth path plays backwards while the cover is tied shut.
export const slipLift=(opening:number)=>ramp(opening,0,.24)*(1-ramp(opening,.26,.57));

// The notebook rests flat, the portfolio stands on its lower edge. Keep the
// spine fixed to the cover throughout the lift and recenter the *spread* as
// the front cover swings open. All offsets are in the exported object's units.
export function bookFlight(obj:T.Object3D,camera:T.PerspectiveCamera,diary:boolean){
  const base=obj.position.clone(),rotation=obj.quaternion.clone(),size=obj.scale.clone();
  const pose=diary?angle('x',Math.PI/2):new T.Quaternion();
  const local=new T.Matrix4(),unparented=obj.parent!.matrixWorld.clone().invert();
  const dest=new T.Vector3(),q=new T.Quaternion(),scale=new T.Vector3();
  const pivot=new T.Vector3(),normal=new T.Quaternion();
  const distance=1.18;
  return (lift:number,opening:number,framing=opening)=>{
    if(!lift){
      obj.position.copy(base);obj.quaternion.copy(rotation);obj.scale.copy(size);
      return;
    }
    const page=ramp(opening,.25,1);
    const e=camera.projectionMatrix.elements;
    // Leave room for a leaf that faces edge-on, closest to the lens.
    // Enlarge the spread only as the last leaf settles on the left.
    const slip=diary?slipLift(opening):0;
    const swing=diary?ramp(opening,.36,.58)*(1-ramp(opening,.76,.98)):0;
    const extent=distance*2/e[5]*(.578+(diary?.116:.146)*ramp(framing,.56,1)-.077*slip-.056*swing);
    // Hold the open journal further away without changing the camera,
    // its closed position or the path of the separate portfolio.
    const retreat=diary?.135*ramp(opening,.18,1):0;
    const k=extent/(diary?.247:1.124);
    normal.copy(camera.quaternion).multiply(angle('z',-.023+.011*page))
      .multiply(angle('y',.105-.066*page)).multiply(angle('x',-.055)).multiply(pose);
    pivot.set(-(diary?.089:.385)*page,diary?.025:.562,0).multiplyScalar(k).applyQuaternion(normal);
    const held=distance+retreat;
    dest.set(held*e[8]/e[0],held*(e[9]+.272*slip)/e[5],-held)
      .applyQuaternion(camera.quaternion).add(camera.position).sub(pivot);
    local.compose(dest,normal,scale.setScalar(k)).premultiply(unparented).decompose(dest,q,scale);
    const clear=ramp(lift,0,.31),approach=ramp(lift,.11,1);
    const travel=approach/(.57+.43*approach);
    obj.position.copy(base);
    obj.position.y+=clear*(diary?.22:.066);
    obj.position.x-=clear*(diary?.04:.22);
    obj.position.z+=clear*(diary?.08:.19);
    obj.position.lerp(dest,travel);
    obj.position.y+=.092*Math.sin(Math.PI*travel);
    obj.quaternion.slerpQuaternions(rotation,q,ramp(lift,.19,.95));
    obj.scale.lerpVectors(size,scale,travel);
  };
}

// Blender renumbers the cotton leaves on individual export. The guard is
// always the uppermost loose leaf immediately below the portfolio print.
export function portfolioGuard(insert:T.Object3D){
  const binding=insert.parent!;
  const guard=binding.children.slice(0,binding.children.indexOf(insert))
    .filter(o=>/^Drawing[ _]paper/.test(o.name)).at(-1);
  if(!guard)return;
  guard.updateMatrix();
  const home=guard.matrix.clone();
  const pivot=new T.Group();
  pivot.name='Portfolio interleaf';
  binding.add(pivot);pivot.add(guard);
  pivot.position.set(-.37,.018,0);
  // The stage stores the leaf offset on its node, the catalogue bakes
  // it into the vertices. Apply the same *relative* shim to both exports.
  guard.position.x+=.37;
  guard.position.y+=.0041-.018;
  guard.rotation.z-=.00278;
  return {
    turn(t:number){
      pivot.rotation.z=t*Math.PI;
      pivot.position.y=.018+.031*t;
    },
    restore(){
      binding.add(guard);
      // Preserve the exported order so a second read uses the same leaf.
      binding.children.splice(binding.children.indexOf(insert),0,binding.children.pop()!);
      home.decompose(guard.position,guard.quaternion,guard.scale);
      pivot.removeFromParent();
    }
  };
}

export const coverMs=1200,leafMs=530;

export type StudioSequence={duration:number;step:Motion;finish?:()=>void};
export type TurnPage=(name:string,backwards:boolean)=>StudioSequence|undefined;
export type StudioCue='tie'|'hinge'|'page'|'pull'|'settle'|'cover'|'brush'|'paint'|'lift';

// Trigger sounds on crossing the physical contact, including early reversals.
// A tab restored after a long pause must not play every missed contact at once.
export function timed<C extends string=StudioCue>(sequence:StudioSequence,play:(cue:C)=>void,
                      cues:[number,C,C?][],initial=0):StudioSequence{
  let previous=initial;
  return {...sequence,step(t){
    sequence.step(t);
    for(const [at,out,back] of cues){
      const cue=t>previous&&previous<=at&&t>at?out:
        t<previous&&previous>at&&t<=at?back:undefined;
      if(cue&&Math.abs(t-at)*sequence.duration<360)play(cue);
    }
    previous=t;
  }};
}
