import * as T from 'three';

export type Motion=(amount:number)=>void;
export const cardTiming={inspect:1880,take:1220,put:1050} as const;
export const ramp=(t:number,start=0,end=1)=>T.MathUtils.smoothstep(t,start,end);
const axes={x:new T.Vector3(1,0,0),y:new T.Vector3(0,1,0),z:new T.Vector3(0,0,1)};
export const angle=(axis:'x'|'y'|'z',radians:number,out=new T.Quaternion())=>
  out.setFromAxisAngle(axes[axis],radians);
export function slide(part:T.Object3D):Motion{
  const base=part.position.clone();
  // Blender -Y becomes glTF +Z. M-083's older metadata uses metres after scaling.
  const dz=part.userData.travel_local??part.userData.travel_m/(part.parent?.scale.z??1);
  // Room drawers inherit the side wall's rotation when attached to the
  // scene. Follow the runner in local space even after that reparenting.
  const axis=new T.Vector3(0,0,1).applyQuaternion(part.quaternion);
  return t=>{part.position.copy(base).addScaledVector(axis,dz*t)};
}
export function receiver(handle:T.Object3D,cord:T.Mesh):Motion{
  const base=handle.position.clone(),rotation=handle.quaternion.clone();
  const {detach_lift,detach_distance,detach_side,detach_roll,detach_yaw,cord_anchor}=handle.userData;
  const anchor=new T.Vector3().fromArray(cord_anchor);
  const start=anchor.clone().applyQuaternion(rotation).add(base);
  const offset=new T.Vector3(detach_side,detach_lift,detach_distance);
  const clearance=new T.Vector3(0,.034,.055);
  const tip=new T.Vector3();
  const yaw=new T.Quaternion(),roll=new T.Quaternion();
  return t=>{
    const travel=ramp(t,.15,.91),clear=ramp(t,0,.32)*(1-travel);
    const turn=ramp(t,.27,.88)+.045*Math.sin(Math.PI*ramp(t,.78,1));
    handle.quaternion.copy(rotation).multiply(angle('y',detach_yaw*turn,yaw)).multiply(angle('z',detach_roll*turn,roll));
    handle.position.copy(start).addScaledVector(clearance,clear).addScaledVector(offset,travel)
      .sub(tip.copy(anchor).applyQuaternion(handle.quaternion));
    if(!t)handle.position.copy(base);
    if(cord.morphTargetInfluences){
      cord.morphTargetInfluences[0]=travel;
      cord.morphTargetInfluences[1]=clear;
    }
  };
}
export const spinRadians=(elapsedMs:number,rpm:number)=>-elapsedMs*rpm*2*Math.PI/60000;

export function liftCD(disc:T.Object3D):Motion{
  const p=disc.position.clone(),q=disc.quaternion.clone();
  const motor=disc.parent!;
  const local=motor.quaternion.clone().invert();
  const offset=new T.Vector3(),tilt=new T.Quaternion(),rotation=new T.Quaternion();
  return t=>{
    const side=ramp(t,.29,.92);
    offset.set(.325*side,.114*ramp(t,0,.46)+.021*Math.sin(Math.PI*side),0);
    disc.position.copy(p).add(offset.applyQuaternion(local));
    disc.quaternion.copy(q).premultiply(rotation.copy(local).multiply(angle('x',.28*side,tilt)).multiply(motor.quaternion));
    if(t===0)disc.quaternion.copy(q);
  };
}

export function releaseBinding(cover:T.Object3D,band:T.Object3D):Motion{
  const p=band.position.clone(),s=band.scale.clone();
  const across=band.userData.release_axis==='X';
  return t=>{
    const slip=ramp(t,0,.29),stretch=Math.sin(Math.PI*slip);
    band.position.copy(p);
    band.position[across?'x':'z']+=band.userData.release_distance*slip;
    band.scale.copy(s);
    band.scale[across?'z':'x']*=1+.06*stretch;
    band.scale.y*=1+.21*stretch;
    const away=ramp(t,.25,.36);
    band.scale.multiplyScalar(1-away);
    band.position[across?'x':'z']+=(across?.27:.01)*away;
    band.visible=away<1;
    cover.rotation.z=cover.userData.open_radians*ramp(t,.3,1);
  };
}

export function diaryLeaf(leaf:T.Object3D):Motion{
  const p=leaf.position.clone();
  return t=>{
    leaf.rotation.z=leaf.userData.open_radians*ramp(t);
    leaf.position.y=p.y+leaf.userData.turn_lift*ramp(t,0,.75);
  };
}

// Fit the fully opened object in the current view. Only the selected node
// moves. Parent scales and arbitrary starting poses survive the return trip.
export function present(obj:T.Object3D,camera:T.PerspectiveCamera,orientation:T.Quaternion,
                        open?:Motion,extract=false,depth=.79,frameInView=false,lift=0,shelfX?:number,shelfPart?:'box'|'key'):Motion{
  const parent=obj.parent!;
  const p=obj.position.clone(),q=obj.quaternion.clone(),s=obj.scale.clone();
  const view=camera.quaternion.clone();
  const toWorld=parent.getWorldQuaternion(new T.Quaternion()).invert();
  const target=toWorld.multiply(view).multiply(orientation);
  const center=camera.position.clone().multiplyScalar(1-depth);
  let sizeY=2*camera.position.length()*depth*Math.tan(T.MathUtils.degToRad(camera.fov/2));
  if(frameInView){
    // The desk camera is above the world origin. Centre the print on the
    // current lens axis, including the zoom and off-axis crop of the viewer.
    const dist=shelfX===undefined?Math.min(1.2,camera.position.length()*depth):shelfPart==='key'?.31:.54;
    const projection=camera.projectionMatrix.elements;
    center.set(dist*(projection[8]+(shelfX??0))/projection[0],dist*projection[9]/projection[5],-dist)
      .applyQuaternion(view).add(camera.position);
    sizeY=2*dist/projection[5];
  }
  open?.(1);
  obj.quaternion.copy(target);
  obj.updateWorldMatrix(true,true);
  const b=new T.Box3(),v=new T.Vector3(),inv=view.clone().invert();
  const origin=obj.getWorldPosition(new T.Vector3());
  const toEye=new T.Matrix4().makeRotationFromQuaternion(inv)
    .multiply(new T.Matrix4().makeTranslation(-origin.x,-origin.y,-origin.z));
  const localToEye=new T.Matrix4();
  obj.traverseVisible(n=>{
    if(!(n instanceof T.Mesh))return;
    localToEye.multiplyMatrices(toEye,n.matrixWorld);
    const pos=n.geometry.getAttribute('position');
    for(let i=0;i<pos.count;i++)
      b.expandByPoint(v.fromBufferAttribute(pos,i).applyMatrix4(localToEye));
  });
  const span=b.getSize(new T.Vector3());
  const height=shelfPart==='key'?.43:.70;
  const width=shelfPart==='key'?.26:shelfX===undefined?.74:.405;
  const factor=sizeY/Math.max(span.y/height+span.z*.32,span.x/(width*camera.aspect)+span.z*.32);
  const offset=b.getCenter(new T.Vector3()).applyQuaternion(view).multiplyScalar(factor);
  const dest=parent.worldToLocal(center.sub(offset)),scale=s.clone().multiplyScalar(factor);
  const exit=p.clone();
  // Slide spine-first clear of the neighbouring files before turning.
  const upright=shelfX!==undefined&&!!open&&!shelfPart;
  const local=upright?origin.clone().sub(camera.position).applyQuaternion(inv):undefined;
  const sweep=local?(shelfX??0)*Math.max(0,-local.z-.5)/camera.projectionMatrix.elements[0]-local.x:0;
  if(shelfX!==undefined){
    // Follow the lean of the spine while lifting between its neighbours.
    const pull=upright?new T.Vector3(0,.03,0).applyQuaternion(q).add(new T.Vector3(0,0,.224)):
      new T.Vector3(0,0,shelfPart==='key'?.048:.26);
    exit.copy(parent.worldToLocal(origin.add(pull.applyQuaternion(view))));
  }else if(extract)exit.z+=lift?.07:.39;
  if(lift)exit.y+=lift;
  const arc=shelfPart==='box'?new T.Vector3():undefined;
  const arcHeight=sizeY*(upright?.009:.11)/parent.getWorldScale(v).y;
  const fly=(time:number)=>{
    // Let the binder settle before its lid turns. The same timeline runs
    // backwards on cd .., keeping the lid clear of the upper shelf.
    const t=shelfPart==='box'?Math.min(1,time/.68):time;
    // Overlap lift and approach. Shorten the final world-space step near
    // the lens, where the same distance otherwise travels many more pixels.
    const approach=ramp(t,shelfX!==undefined?.27:extract?.16:.07,1);
    const travel=frameInView?approach/(.71+.29*approach):ramp(t,extract?.26:.12,.98);
    const turn=frameInView?ramp(t,shelfX!==undefined?.27:.145,.99):ramp(t,extract?.27:.1,.9);
    obj.position.lerpVectors(p,exit,ramp(t,0,.27)).lerp(dest,travel);
    if(upright){
      // Turn toward the reading lane only after clearing the other files.
      const inward=sweep*.48*Math.sin(Math.PI*ramp(t,.27,.97));
      obj.position.add(v.set(inward,0,0).applyQuaternion(view));
    }
    if(arc){
      // The front hinge is offset from the centre. Clear the extended drawer
      // before rolling the binder down and away from the handheld screen.
      const clearance=.036*Math.sin(Math.PI*ramp(travel,0,.58));
      const descent=.043*Math.sin(Math.PI*ramp(travel,.32,1));
      arc.set(shelfX?.056*Math.sin(Math.PI*travel):0,clearance-descent,0);
      obj.position.add(arc.applyQuaternion(view));
    }else{
      obj.position.y+=arcHeight*Math.sin(Math.PI*(frameInView?travel:ramp(t,extract?.24:0,.98)));
    }
    obj.quaternion.slerpQuaternions(q,target,turn);
    obj.scale.lerpVectors(s,scale,upright?ramp(travel,0,.65):travel);
    open?.(shelfPart==='box'?ramp(time,.66,1):ramp(t,extract?.46:0,1));
  };
  fly(0);
  return fly;
}

export function bookParts(parts:T.Object3D[]){
  const sorted=parts.slice().sort((a,b)=>a.userData.column-b.userData.column||
    a.userData.row-b.userData.row||a.position.x-b.position.x||b.position.y-a.position.y);
  const counts=new Map<string,number>();
  return sorted.map(obj=>{
    const {column,row}=obj.userData;
    const cell=`x${String(column).padStart(2,'0')}-y${String(row).padStart(2,'0')}`;
    const index=(counts.get(cell)??0)+1;
    counts.set(cell,index);
    return {obj,label:`${cell}-${index}`};
  });
}
