import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type {Stage} from './stage';
import {cabinetId,inRoom,labDesk,shotIndex} from './shots.ts';

const up=new T.Vector3(0,1,0);
const {lerp,smoothstep,smootherstep}=T.MathUtils;
export type Passage='archive'|'library'|'bench';
export function route(from:number,to:number):Passage|undefined{
  if(from===to||from<0)return;
  if(inRoom(from)&&inRoom(to))return 'archive';
  if(labDesk(from)&&labDesk(to))return [from,to].includes(shotIndex(15))?'library':'bench';
}

// Plan in a common, upright room frame. The two rear sets were authored in
// separate camera spaces. The side wall is shared through the entire turn.
export function stride(path:Passage,reverse:boolean,time:number){
  const bench=path==='bench';
  const rise=smootherstep(time,0,.225);
  const settle=smootherstep(time,.745,1);
  const walk=smoothstep(time,bench?.15:.34,.947);
  const step=walk*(bench?3:4)*Math.PI;
  const weight=Math.sin(walk*Math.PI);
  const pivot=smoothstep(time,.125,.652);
  const facing=reverse?1-pivot:pivot;
  const travel=reverse?1-walk:walk;
  const yaw=bench?(reverse?-1:1)*.125*weight:
    (path==='archive'?-1:1)*Math.PI*facing;
  return {travel,facing,yaw,rise,settle,
    bob:weight*.013*Math.cos(step*2),sway:weight*.024*Math.sin(step),
    roll:.006*weight*Math.sin(step+.38)+(reverse?-1:1)*Math.sin(Math.PI*pivot)*.009,
    blur:bench?weight*.16:Math.sin(pivot*Math.PI)};
}

// Return walls join the two physical sets where neither Blender camera could
// see. The mouldings have real thickness and remain fixed in world space.
const walls=new Map<string,T.Mesh>();
function returnWall(room:boolean,depth:number,bench:boolean){
  const key=room?'archive':bench?'bench':'lab';
  const existing=walls.get(key);
  if(existing)return existing.clone();
  const start=new T.Vector3(room?2.88:bench?-2.66:-3.53,0,room?-3.76:bench?-4.65:-3.68);
  // The library walk now lands at the 4.93 m panorama. Continue the
  // return wall to the back of the case instead of the former CRT close-up.
  const end=new T.Vector3(room?2.88:-2.54,0,depth+5.26);
  const length=start.distanceTo(end);
  const along=end.clone().sub(start).normalize();
  const normal=new T.Vector3().crossVectors(along,up);
  const sign=room?1:-1;
  const mat=new T.ShaderMaterial({
    // The panelling replaces the cut edge of the set, including its depth.
    // Otherwise contact shadows from the discarded set leak into the turn.
    transparent:true,depthWrite:true,depthTest:true,depthFunc:T.AlwaysDepth,
    blending:T.NoBlending,
    vertexShader:`
      varying vec3 surface;
      varying vec3 N;
      void main(){
        surface=position;
        N=normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 surface;
      varying vec3 N;
      void main(){
        vec2 p=surface.xy;
        float fleck=fract(52.982*fract(dot(floor(p*850.),vec2(.06711,.005837))));
        float edge=abs(fract(p.x/.805)-.5);
        float oak=.87+.095*sin(p.x*218.+sin(p.y*4.+p.x*29.))+.055*sin(p.x*483.);
        vec3 wood=${room?'vec3(.134,.061,.036)*oak':'vec3(.044,.108,.128)'};
        float band=smoothstep(.02,.10,abs(p.y-.24));
        vec3 base=wood*(.74+.26*band)*(.53+.47*smoothstep(0.,.072,.5-edge));
        float slope=p.y-p.x*.16;
        float bars=smoothstep(-.37,.32,cos(slope*36.));
        float spill=exp(-pow(abs(p.x-1.9)*.69,2.)-pow(abs(p.y-.93),2.));
        float bounce=exp(-pow(abs(p.x-${(length-1.28).toFixed(3)})*.78,2.));
        vec3 light=vec3(.22,.29,.36)+vec3(.19,.98,1.26)*bounce
          +${room?'vec3(2.1,1.1,.38)':'vec3(.24,.98,1.24)'}*spill*(.36+.64*bars);
        vec3 col=(base+vec3(.022,.018,.012)*abs(surface.z)*36.)*light;
        col*=.98+.105*(fleck-.5)+.39*N.y+.24*N.x;
        gl_FragColor=vec4(col,0.);
      }`
  });
  const geo=new T.BoxGeometry();
  const parts:T.BufferGeometry[]=[];
  function board(x:number,y:number,z:number,w:number,h:number,d:number){
    const g=geo.clone();
    g.scale(w,h,d);g.translate(x,y,z*sign);
    parts.push(g);
  }
  board(length/2,.6,-.024,length,5,.048);
  for(let j=0;j<length;j+=.805){
    board(j,.68,.006,.039,4.2,.014);
    board(j,.68,.014,.018,4.2,.009);
  }
  for(const y of [.2,.26,1.74]){
    board(length/2,y,.016,length,.038,.032);
    board(length/2,y+.016,.036,length,.008,.012);
  }
  geo.dispose();
  // The pieces have one material and a fixed painter's order. Keep that
  // triangle order and share a single buffer across all subsequent turns.
  const wall=new T.Mesh(mergeGeometries(parts),mat);
  for(const part of parts)part.dispose();
  wall.name='Side panelling';
  wall.renderOrder=100;
  wall.position.copy(start);
  wall.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(along,up,normal));
  walls.set(key,wall);
  return wall.clone();
}

// Compile the shared side-wall shader before the first turn, in the same
// offscreen target as the desk. Clones reuse geometry and material.
export function warmWall(room:boolean){
  const wall=returnWall(room,room?1.27:2.32,false);
  wall.frustumCulled=false;
  return wall;
}

function anchor(stage:Stage,id:number){
  stage.frame(0,0,1,0,0,id===cabinetId?1:0,false,id);
  return stage.camera.clone();
}

export type WalkLight={front:number;rear:number;amount:number};
export type WalkFrame={stage:Stage;other?:Stage;blend?:number;blur:number;light?:WalkLight};
export function startWalk(from:Stage,id:number,to:Stage,path:Passage,start:number,retire:(stage:Stage)=>void=s=>s.dispose()){
  const room=path==='archive',bench=path==='bench';
  const reverse=id===(room?cabinetId:shotIndex(bench?14:15));
  const front=reverse?to:from,rear=reverse?from:to;
  const frontId=reverse?to.id:id,rearId=reverse?id:to.id;
  const a=anchor(front,frontId),b=anchor(rear,rearId);
  const duration=bench?3250:4000;
  const depth=room?1.27:2.32;
  const wall=bench?undefined:returnWall(room,depth,frontId===shotIndex(14));
  const outgoingWall=wall?.position.clone();
  const eulerA=new T.Euler().setFromQuaternion(a.quaternion,'YXZ');
  const eulerB=new T.Euler().setFromQuaternion(b.quaternion,'YXZ');
  const endYaw=room?-Math.PI:Math.PI;
  const eye=new T.Vector3(),rotation=new T.Quaternion();
  const offset=(camera:T.PerspectiveCamera)=>camera.view?camera.view.offsetY/camera.view.fullHeight:0;
  const setOffset=(camera:T.PerspectiveCamera,amount:number)=>{
    const view=camera.view!;
    view.offsetY=view.fullHeight*amount;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  };
  function frame(now:number):WalkFrame|undefined{
    const time=Math.max(0,(now-start)/duration);
    if(time>=1)return;
    const {yaw,facing,travel,rise,settle,bob,sway,roll,blur}=stride(path,reverse,time);
    // Smootherstep can leave a tiny nonzero eye height after the footfall.
    // Once it is below 1/100 mm use the actual seated transform and materials
    // together. A truthy rounding remainder used to select a moving desk for
    // one more frame, especially visible across the last 4K lamp highlights.
    if(room&&time>.947&&Math.abs(rise-settle)<1e-5){
      wall?.removeFromParent();
      to.frame(0,0,1,0,0,to.id===cabinetId?1:0,false,to.id);
      return {stage:to,blur:0,light:{front:frontId,rear:rearId,amount:facing}};
    }
    const standing=room?.82:1.15;
    const height=lerp(lerp(reverse?b.position.y:a.position.y,standing,rise),reverse?a.position.y:b.position.y,settle)+bob;
    const tilt=lerp(lerp(reverse?eulerB.x:eulerA.x,bench?-.134:-.057,rise),
      reverse?eulerA.x:eulerB.x,settle);
    const shift=lerp(lerp(reverse?offset(b):offset(a),0,rise),reverse?offset(a):offset(b),settle);
    if(bench){
      // Both light passes use the very same physical desk. Draw them through
      // an identical moving lens so the lighting can change without parallax.
      eye.lerpVectors(a.position,b.position,travel);
      eye.x+=sway;
      eye.y=height;
      eye.z+=.17*(rise-settle);
      for(const s of front===rear?[front]:[front,rear]){
        s.frame(0,0,1,0,0,0,rise-settle);
        s.camera.position.copy(eye);
        s.camera.rotation.set(tilt,yaw,roll,'YXZ');
        setOffset(s.camera,shift);
      }
      const blend=smoothstep(travel,.18,.8);
      if(front===rear)front.useBench(blend===1);
      if(blend===0||blend===1)return {stage:blend===0?front:rear,blur};
      return {stage:front,other:rear,blend,blur};
    }
    const back=facing>=.5;
    const scene=back?rear:front;
    const base=back?b:a;
    const c=scene.camera;
    scene.frame(0,0,1,0,0,room&&back?1:0,rise-settle);
    // Convert the same physical eye into the active export's axes. The
    // optical handover happens looking squarely at the shared side wall.
    rotation.setFromAxisAngle(up,back?eulerB.y-endYaw:eulerA.y);
    eye.set(sway,0,depth*travel+(reverse?-.12:.12)*(rise-settle));
    if(back)eye.z-=depth;
    eye.applyQuaternion(rotation);
    c.position.copy(base.position).add(eye);
    c.position.y=height;
    c.rotation.set(tilt,yaw+(back?eulerB.y-endYaw:eulerA.y),roll,'YXZ');
    setOffset(c,shift);
    wall!.position.copy(outgoingWall!);
    if(back)wall!.position.z-=depth;
    wall!.position.applyQuaternion(rotation).add(base.position);
    wall!.position.y=0;
    wall!.quaternion.copy(rotation).multiply(restRotation!);
    if(wall!.parent!==scene.scene)scene.scene.add(wall!);
    return {stage:scene,blur,light:{front:frontId,rear:rearId,amount:smoothstep(facing,.25,.75)}};
  }
  const restRotation=wall?.quaternion.clone();
  function dispose(){
    wall?.removeFromParent();
    if(from!==to)retire(from);
  }
  return {frame,dispose,duration};
}
