import * as T from 'three';

export type Motion=(amount:number)=>void;
export const ramp=(t:number,start=0,end=1)=>T.MathUtils.smoothstep(t,start,end);
export const angle=(axis:'x'|'y'|'z',radians:number)=>{
  const v=new T.Vector3();v[axis]=1;
  return new T.Quaternion().setFromAxisAngle(v,radians);
};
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
  return t=>{
    const travel=ramp(t,.15,.91),clear=ramp(t,0,.32)*(1-travel);
    const turn=ramp(t,.27,.88)+.045*Math.sin(Math.PI*ramp(t,.78,1));
    handle.quaternion.copy(rotation).multiply(angle('y',detach_yaw*turn)).multiply(angle('z',detach_roll*turn));
    handle.position.copy(start).addScaledVector(clearance,clear).addScaledVector(offset,travel)
      .sub(tip.copy(anchor).applyQuaternion(handle.quaternion));
    if(!t)handle.position.copy(base);
    if(cord.morphTargetInfluences){
      cord.morphTargetInfluences[0]=travel;
      cord.morphTargetInfluences[1]=clear;
    }
  };
}
export function swapDisc(arm:T.Object3D,vinyl:T.Object3D):Motion{
  const base=vinyl.position.clone(),rotation=arm.quaternion.clone();
  return t=>{
    const lift=ramp(t,0,.09)-ramp(t,.91,1);
    const sweep=ramp(t,.08,.28)-ramp(t,.72,.92);
    arm.quaternion.copy(rotation).premultiply(angle('y',arm.userData.open_radians*sweep))
      .multiply(angle('x',-arm.userData.cue_lift*lift));
    const up=ramp(t,.28,.41)-ramp(t,.59,.72);
    const away=ramp(t,.4,.5)-ramp(t,.5,.6);
    const shift=new T.Vector3(-.58*away,.165*up,0);
    if(vinyl.parent)shift.applyQuaternion(vinyl.parent.quaternion.clone().invert());
    vinyl.position.copy(base).add(shift);
    vinyl.visible=away<.98;
  };
}
export const spinRadians=(elapsedMs:number,rpm:number)=>-elapsedMs*rpm*2*Math.PI/60000;

export function liftCD(disc:T.Object3D):Motion{
  const p=disc.position.clone(),q=disc.quaternion.clone();
  const motor=disc.parent!;
  const local=motor.quaternion.clone().invert();
  return t=>{
    const side=ramp(t,.29,.92);
    const offset=new T.Vector3(.325*side,.114*ramp(t,0,.46)+.021*Math.sin(Math.PI*side),0);
    disc.position.copy(p).add(offset.applyQuaternion(local));
    disc.quaternion.copy(q).premultiply(local.clone().multiply(angle('x',.28*side)).multiply(motor.quaternion));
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
                        open?:Motion,extract=false,depth=.79,frameInView=false,lift=0):Motion{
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
    const dist=Math.min(1.2,camera.position.length()*depth);
    const projection=camera.projectionMatrix.elements;
    center.set(dist*projection[8]/projection[0],dist*projection[9]/projection[5],-dist)
      .applyQuaternion(view).add(camera.position);
    sizeY=2*dist/projection[5];
  }
  open?.(1);
  obj.quaternion.copy(target);
  obj.updateWorldMatrix(true,true);
  const b=new T.Box3(),v=new T.Vector3(),inv=view.clone().invert();
  const origin=obj.getWorldPosition(new T.Vector3());
  obj.traverse(n=>{
    if(!(n instanceof T.Mesh))return;
    const pos=n.geometry.getAttribute('position');
    for(let i=0;i<pos.count;i++)
      b.expandByPoint(v.fromBufferAttribute(pos,i).applyMatrix4(n.matrixWorld).sub(origin).applyQuaternion(inv));
  });
  const span=b.getSize(new T.Vector3());
  const factor=sizeY/Math.max(span.y/.70+span.z*.32,span.x/(.74*camera.aspect)+span.z*.32);
  const offset=b.getCenter(new T.Vector3()).applyQuaternion(view).multiplyScalar(factor);
  const dest=parent.worldToLocal(center.sub(offset)),scale=s.clone().multiplyScalar(factor);
  const exit=p.clone();
  if(extract)exit.z+=lift?.07:.39;
  if(lift)exit.y+=lift;
  const fly=(t:number)=>{
    // Overlap lift and approach. Shorten the final world-space step near
    // the lens, where the same distance otherwise travels many more pixels.
    const approach=ramp(t,extract?.16:.07,1);
    const travel=frameInView?approach/(.71+.29*approach):ramp(t,extract?.26:.12,.98);
    const turn=frameInView?ramp(t,.145,.99):ramp(t,extract?.27:.1,.9);
    obj.position.lerpVectors(p,exit,ramp(t,0,.27)).lerp(dest,travel);
    obj.position.y+=sizeY*.11*Math.sin(Math.PI*(frameInView?travel:ramp(t,extract?.24:0,.98)))/parent.getWorldScale(v).y;
    obj.quaternion.slerpQuaternions(q,target,turn);
    obj.scale.lerpVectors(s,scale,travel);
    open?.(ramp(t,extract?.46:0,1));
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
