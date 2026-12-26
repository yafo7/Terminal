import * as T from 'three';
import { propSurface } from './prop-surface.ts';
import { angle, ramp } from './prop-motion.ts';
import type { Slot } from './media-slot.ts';

// Time is measured from the shelf to the spindle. Ejection samples the same
// path backwards. The first and last 820 ms also drive the DVD tray.
export const CASE_MS={closed:4400,extended:820,appear:0,seated:3360,retract:3580};
export type CaseCue='pull'|'lid'|'release'|'seat'|'shut'|'file'|'air'|'land'|'lift';
export type CaseSound=(cue:CaseCue,cd:boolean)=>void;
export function cases(root:T.Object3D,device:Slot){
  const items:T.Object3D[]=[];
  root.traverse(o=>{if(o.userData.part===(device==='dvd'?'cd':'lp'))items.push(o)});
  return items.sort((a,b)=>a.position.x-b.position.x);
}

const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const surface=(color:T.ColorRepresentation,metalness=0,roughness=.54)=>{
  const m=new T.MeshStandardMaterial({color,metalness,roughness});
  m.emissive.copy(m.color).multiplyScalar(.18);
  return propSurface(m);
};
function mesh(parent:T.Object3D,g:T.BufferGeometry,m:T.MeshStandardMaterial,p:T.Vector3){
  const part=new T.Mesh(g,m);
  part.position.copy(p);
  part.castShadow=part.receiveShadow=true;
  parent.add(part);
  return part;
}
function dispose(group:T.Object3D){
  group.removeFromParent();
  group.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();o.material.dispose()}});
}

// Both exports have a single solid Slipcase. Split just that block for the
// duration of a move. Keep the original fold, colour, hinge and spine marks.
function lining(obj:T.Object3D){
  const cd=obj.userData.part==='cd';
  const shell=obj.children.find(o=>/^Slipcase/.test(o.name)) as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
  const inside=new T.Group(),hinge=new T.Group();
  shell.geometry.computeBoundingBox();
  const {x:w,y:h,z:d}=shell.geometry.boundingBox!.getSize(v()).multiply(shell.scale);
  const tint=shell.material.color;
  const box=(parent:T.Object3D,size:T.Vector3,at:T.Vector3,color:T.ColorRepresentation,metal=0)=>
    mesh(parent,new T.BoxGeometry(size.x,size.y,size.z),surface(color,metal),at);
  const center=v(0,h/2,-d/2);
  const face=(x:number)=>v(x,h/2,-d/2);
  const radius=cd?.092:h*.469;
  const hide=obj.children.filter(o=>o===shell||/^Pressed[ _]LP/.test(o.name));
  const saved=hide.map(o=>o.visible);
  for(const o of hide)o.visible=false;
  obj.add(inside);
  box(inside,v(.002,h,d),face(-w/2+.001),tint);
  box(inside,v(w,h,.012),v(0,h/2,-.006),cd?0x303b43:tint);
  for(const y of [.001,h-.001])box(inside,v(w,.002,d),v(0,y,-d/2),tint);
  if(cd){
    const base=0x243039;
    box(inside,v(.008,h-.004,d-.014),v(-.005,h/2,-d/2-.006),base);
    center.set(.001,h/2,-d/2-.006);
    const ring=mesh(inside,new T.TorusGeometry(.095,.002,6,72),surface(0x758892,.28),v(0,center.y,center.z));
    ring.rotation.y=Math.PI/2;
    for(let i=0;i<10;i++){
      const a=i*Math.PI/5;
      box(inside,v(.008,.003,.004),v(.003,center.y+.009*Math.sin(a),center.z+.009*Math.cos(a)),0x63747b,.25).rotation.x=-a;
    }
    hinge.position.set(w/2-.001,h/2,-.012);
    inside.add(hinge);
    const lid=box(hinge,v(.002,h,d-.012),v(0,0,-(d-.012)/2),tint,.12);
    lid.material.roughness=.28;
    for(const y of [-h*.47,h*.47])box(hinge,v(.005,.005,d-.016),v(-.002,y,-(d-.012)/2),0x899da0,.32);
    for(const z of [-.006,.018-d])box(hinge,v(.006,h-.008,.004),v(-.002,0,z),0x82949c,.24);
    box(hinge,v(.001,.157,.168),v(-.0014,0,-.11),tint.clone().multiplyScalar(.68));
    // Small moulded booklet clips and finger cutouts in the tray.
    for(const y of [-.083,.083])for(const z of [-.039,-.173])
      box(hinge,v(.004,.013,.019),v(-.003,y,z),0x748389,.4);
    for(const z of [center.z-.099,center.z+.099]){
      const grip=mesh(inside,new T.CircleGeometry(.013,24),surface(0x10171e),v(.0002,h/2,z));
      grip.rotation.y=Math.PI/2;
    }
  }else{
    // The open edge is opposite the spine. The full-size disc slides
    // between two leaves before it is allowed to turn towards the deck.
    box(inside,v(.0015,h,d),face(w/2-.00075),tint);
    for(const y of [.08,.10,.86])box(inside,v(.0004,.004,d*.8),v(w/2+.0002,h*y,-d/2),0xc8c2aa);
    const motif=mesh(inside,new T.RingGeometry(h*.22,h*.24,64),surface(0xc2b69c),face(w/2+.0004));
    motif.rotation.y=Math.PI/2;
  }
  return {cd,hinge,center,radius,h,d,dispose(){
    dispose(inside);
    hide.forEach((o,i)=>o.visible=saved[i]);
  }};
}

// The isolated collection GLB contains no removable CD or detailed record.
// In the room the actual device disc is carried all the way to the sleeve.
function sampleDisc(parent:T.Object3D,cd:boolean,radius:number){
  const group=new T.Group();
  parent.add(group);
  const ring=(a:number,b:number,z:number,color:number,metal:number)=>{
    const m=surface(color,metal,.31);
    m.side=T.DoubleSide;
    mesh(group,new T.RingGeometry(radius*a,radius*b,96),m,v(0,0,z));
  };
  ring(cd?.118:.031,1,0,cd?0xcbd3d0:0x101317,cd?.6:.34);
  ring(cd?.15:.031,cd?.26:.318,.0005,cd?0x5c7583:0xdaa455,.22);
  ring(.975,1,.0006,cd?0x788994:0x15191c,.52);
  if(!cd)for(let i=0;i<3;i++)
    mesh(group,new T.BoxGeometry(.004+i*.002,.001,.0003),surface(0x4b4036),v(.019,(i-1)*.003,.001));
  for(let i=0;i<(cd?3:10);i++){
    const r=.97-i*.062;
    ring(r-.004,r,.0007,cd?0x91a3ab:0x2e353d,.34);
  }
  return group;
}

export class MediaCase{
  private readonly home;
  private readonly insert;
  private readonly held;
  private readonly facing;
  private readonly sample?:T.Group;
  private readonly anchor;
  private readonly rack;
  private readonly saved=new Map<T.Mesh,T.Material>();
  private readonly obj:T.Object3D;
  constructor(obj:T.Object3D,camera?:T.PerspectiveCamera,sample=false){
    this.obj=obj;
    this.rack=obj.parent!;
    this.home={p:obj.position.clone(),q:obj.quaternion.clone()};
    // Drop the fixed room light projection from the moving spine only.
    if(!camera)obj.traverse(o=>{
      if(!(o instanceof T.Mesh)||Array.isArray(o.material))return;
      this.saved.set(o,o.material);
      o.material=surface(o.material.color,o.material.metalness,o.material.roughness);
    });
    this.insert=lining(obj);
    const {cd,radius,h,d}=this.insert;
    this.anchor=v(0,h/2,-d/2);
    if(camera||sample)this.sample=sampleDisc(obj,cd,radius);
    if(camera){
      const scale=this.rack.getWorldScale(v()).x;
      const orientation=this.rack.getWorldQuaternion(new T.Quaternion()).invert().multiply(camera.quaternion);
      const depth=camera.position.length()/scale;
      const offset=cd?-.012:-.202;
      this.held=this.rack.worldToLocal(v()).add(v(offset,0,Math.min(depth*.47,cd?.68:.54)).applyQuaternion(orientation));
      this.facing=orientation.multiply(angle('x',-.085)).multiply(angle('y',-Math.PI/2+.10));
    }else{
      this.held=cd?v(-.32,.219,.91):v(-.465,.295,.95);
      this.facing=angle('x',-.13).multiply(angle('y',-Math.PI/2+.16));
    }
  }
  // Pull straight out until the back edge clears both neighbours and the
  // dividers. Rotate around the case centre, not the spine's bottom corner.
  pose(ms:number){
    const {cd,hinge,center,d}=this.insert;
    const t=Math.min(ms,CASE_MS.closed-ms);
    const pull=ramp(t,0,720);
    const present=ramp(t,590,1250);
    const {p,q}=this.home;
    const mid=this.anchor.clone().applyQuaternion(q).add(p);
    mid.z+=pull*(d+.15);
    mid.lerp(this.held,present);
    this.obj.quaternion.copy(q).slerp(this.facing,present);
    this.obj.position.copy(mid).sub(this.anchor.clone().applyQuaternion(this.obj.quaternion));
    if(t<=0)this.obj.position.copy(p);
    hinge.rotation.y=-2.86*ramp(t,1070,1630);
    const out=ramp(ms,1650,2310);
    const point=center.clone();
    if(cd)point.x+=.063*ramp(out,0,.45);
    point.z-=(cd?.245:d+.033)*(cd?ramp(out,.26,1):out);
    if(this.sample){
      this.sample.position.copy(point);
      const tilt=ramp(out,cd?.45:.94,1);
      this.sample.quaternion.copy(angle('y',Math.PI/2-.16*tilt)).multiply(angle('x',-.09*tilt));
    }
    return point;
  }
  float(ms:number){
    this.pose(ms);
    const sample=this.sample!;
    const up=ramp(ms,2310,3130);
    sample.position.add(v(.095,.40,-.042).multiplyScalar(up));
    sample.rotateX(-.55*up);
    sample.visible=up<1;
    sample.traverse(o=>{
      if(o instanceof T.Mesh){
        o.material.transparent=true;
        o.material.opacity=1-ramp(up,.68,1);
      }
    });
  }
  // The GLB pivot of the LP is 40 mm below its centre. Account for this
  // before tilting so the record stays between the two faces of the sleeve.
  carry(ms:number,disc:T.Object3D){
    const point=this.pose(ms);
    const {cd,radius}=this.insert;
    if(ms>=CASE_MS.seated)return;
    const parent=disc.parent!;
    const origin=disc.position.clone();
    const offset=cd?0:.040;
    const end=origin.clone().add(v(0,offset));
    const start=parent.worldToLocal(this.obj.localToWorld(point));
    const inv=parent.getWorldQuaternion(new T.Quaternion()).invert();
    const face=inv.clone().multiply(this.obj.getWorldQuaternion(new T.Quaternion())).multiply(angle('z',-Math.PI/2));
    const size=radius/(cd?.145:.211)*this.rack.getWorldScale(v()).x/parent.getWorldScale(v()).x;
    const u=T.MathUtils.clamp((ms-2290)/(CASE_MS.seated-2290),0,1);
    const approach=ramp(u,0,.76);
    const above=end.clone().add(v(0,cd?.24:.215,0));
    // Clear the front edge of the upper platform before crossing it.
    const control=above.clone().add(v(-.06,cd?.02:.16,cd?.32:.89).applyQuaternion(inv));
    const pos=new T.QuadraticBezierCurve3(start,control,above).getPoint(approach);
    pos.lerp(end,ramp(u,.72,1));
    disc.quaternion.copy(face).slerp(new T.Quaternion(),ramp(u,0,.69));
    disc.scale.setScalar(T.MathUtils.lerp(size,1,approach));
    disc.position.copy(pos).sub(v(0,offset*disc.scale.y,0).applyQuaternion(disc.quaternion));
    disc.visible=true;
  }
  dispose(){
    this.obj.position.copy(this.home.p);
    this.obj.quaternion.copy(this.home.q);
    if(this.sample)dispose(this.sample);
    this.insert.dispose();
    for(const [mesh,mat] of this.saved){if(!Array.isArray(mesh.material))mesh.material.dispose();mesh.material=mat}
  }
}

export class CaseTransfer{
  private open?:MediaCase;
  private obj?:T.Object3D;
  private last=-1;
  readonly device:Slot;
  readonly index:number;
  readonly remove:boolean;
  private sound?:CaseSound;
  constructor(device:Slot,index:number,remove:boolean,sound?:CaseSound){
    this.device=device;this.index=index;this.remove=remove;this.sound=sound;
  }
  bind(root?:T.Object3D){
    this.dispose();
    this.obj=root&&cases(root,this.device)[this.index];
  }
  update(elapsed:number,disc?:T.Object3D,caseOnly=false){
    const cd=this.device==='dvd';
    const ms=this.remove?CASE_MS.closed-elapsed:elapsed;
    const cue=(at:number,event:CaseCue)=>{
      if(this.last<at&&elapsed>=at&&elapsed-at<350)this.sound?.(event,cd);
    };
    cue(0,'pull');
    cue(1080,'lid');
    if(this.remove){
      cue(1260,'air');
      cue(cd?2720:2110,'seat');
    }else{
      cue(1680,'release');
      cue(2280,'air');
    }
    cue(3110,'shut');
    cue(3700,'file');
    this.last=elapsed;
    if(!this.obj)return;
    if(elapsed>=CASE_MS.closed){this.dispose();return}
    this.open??=new MediaCase(this.obj,undefined,caseOnly);
    if(caseOnly)this.open.float(ms);
    else if(disc)this.open.carry(ms,disc);
  }
  dispose(){this.open?.dispose();this.open=undefined;this.obj=undefined}
}
