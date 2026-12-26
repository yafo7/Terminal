import * as T from 'three';
import { angle, ramp, receiver, type Motion } from './prop-motion.ts';

// glTF preserves "Cabinet 1" as metadata, while Three sanitizes its
// Object3D name to "Cabinet_1". The bank alone identifies a pair of cabinets.
export function drawerKey(drawer:T.Object3D){
  for(let p=drawer.parent;p;p=p.parent){
    const match=/^Cabinet[ _]+(\d+)$/u.exec(p.userData.name??p.name);
    if(match)return `drawer:cb${match[1]}-${drawer.userData.slot}`;
  }
}

// One continuous telephone spring. Both plugs are fixed to their respective
// sockets. The changing pitch takes up the slack above the two picture frames.
function telephoneSpring(mesh:T.Mesh) {
  const turns=34, count=turns*12, sides=7;
  const geometry=new T.BufferGeometry();
  const positions=new T.BufferAttribute(new Float32Array((count+1)*sides*3),3);
  const normals=new T.BufferAttribute(new Float32Array(positions.count*3),3);
  const indices:number[]=[];
  for(let i=0;i<count;i++)for(let j=0;j<sides;j++){
    const a=i*sides+j,b=i*sides+(j+1)%sides;
    indices.push(a,b,a+sides,b,b+sides,a+sides);
  }
  geometry.setAttribute('position',positions);
  geometry.setAttribute('normal',normals);
  geometry.setIndex(indices);
  mesh.geometry=geometry;
  mesh.frustumCulled=false;
  mesh.morphTargetInfluences=undefined;
  const plug=new T.Vector3(.041,-.187,.051);
  const path=Array.from({length:count+1},()=>new T.Vector3());
  const normal=new T.Vector3(),side=new T.Vector3(),tangent=new T.Vector3(),v=new T.Vector3();
  const ring=Array.from({length:sides},(_,j)=>[Math.cos(j*Math.PI*2/sides),Math.sin(j*Math.PI*2/sides)]);
  return (tip:T.Vector3,extension:number)=>{
    const slack=.142-.104*extension;
    normal.set(0,0,1);
    for(let i=0;i<=count;i++){
      const t=i/count,arc=4*t*(1-t);
      const a=t*turns*2*Math.PI;
      const radius=(.011-.002*extension)*ramp(t,0,.048)*ramp(1-t,0,.048);
      tangent.subVectors(plug,tip);
      tangent.y-=4*(1-2*t)*slack;
      tangent.z+=4*(1-2*t)*.026;
      tangent.normalize();
      side.crossVectors(tangent,normal).normalize();
      normal.crossVectors(side,tangent);
      v.set(0,-slack,.026);
      path[i].lerpVectors(tip,plug,t).addScaledVector(v,arc)
        .addScaledVector(normal,radius*Math.cos(a)).addScaledVector(side,radius*Math.sin(a));
    }
    normal.set(0,0,1);
    for(let i=0;i<=count;i++){
      tangent.subVectors(path[Math.min(count,i+1)],path[Math.max(i-1,0)]).normalize();
      side.crossVectors(tangent,normal).normalize();
      normal.crossVectors(side,tangent);
      for(let j=0;j<sides;j++){
        const [x,y]=ring[j],k=i*sides+j;
        v.copy(normal).multiplyScalar(x).addScaledVector(side,y);
        normals.setXYZ(k,v.x,v.y,v.z);
        v.multiplyScalar(.0036).add(path[i]);
        positions.setXYZ(k,v.x,v.y,v.z);
      }
    }
    positions.needsUpdate=normals.needsUpdate=true;
  };
}

export function deskReceiver(handle:T.Object3D,cord:T.Mesh):Motion{
  // The same pickup as the Lab, with a shorter spring above the desk frames.
  const lift=receiver(handle,cord);
  const socket=new T.Vector3().fromArray(handle.userData.cord_anchor);
  const tip=new T.Vector3(),spring=telephoneSpring(cord);
  return t=>{
    lift(t);
    spring(tip.copy(socket).applyQuaternion(handle.quaternion).add(handle.position),ramp(t,.15,.91));
  };
}

// Move the lip, not the base, towards the viewer. Pivot about the near rim
// during the sip. The liquid counter-rotates relative to the ceramic body.
export function drink(mug:T.Object3D,camera:T.PerspectiveCamera):Motion{
  const parent=mug.parent!,p=mug.position.clone(),q=mug.quaternion.clone();
  const liquid=mug.getObjectByName('Tea'),water=liquid?.quaternion.clone();
  const level=liquid?.position.y??0,span=liquid?.scale.z??1;
  const lip=new T.Vector3(0,.246,.095);
  const start=lip.clone().applyQuaternion(q).add(p);
  const m=camera.projectionMatrix.elements,dist=.83*m[5]/4.56;
  const end=parent.worldToLocal(new T.Vector3(
    dist*(m[8]+.04)/m[0],dist*(m[9]-.06)/m[5],-dist
  ).applyQuaternion(camera.quaternion).add(camera.position));
  const view=parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(camera.quaternion);
  const v=new T.Vector3();
  return t=>{
    const near=ramp(t,.15,.78),tilt=.398*ramp(t,.55,.97);
    // Approach below eye height, then raise the near rim to the lips.
    const sip=ramp(t,.49,.745)*(1-ramp(t,.805,.985));
    mug.quaternion.slerpQuaternions(q,view,near).multiply(angle('x',tilt));
    mug.position.lerpVectors(start,end,near);
    mug.position.y+=.194*ramp(t,0,.24)*(1-near)+.042*Math.sin(Math.PI*near)-.083*sip;
    mug.position.sub(v.copy(lip).applyQuaternion(mug.quaternion));
    if(liquid&&water){
      liquid.quaternion.copy(water).multiply(angle('x',-tilt+.025*Math.sin(near*3*Math.PI)));
      liquid.position.y=level-.006*ramp(t,.82,1);
      // A horizontal slice through a tilted cylinder is an ellipse.
      liquid.scale.z=span/Math.cos(tilt);
    }
    if(t===0)mug.position.copy(p);
  };
}
