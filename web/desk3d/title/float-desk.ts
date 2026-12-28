import {Euler,Vector3,type Object3D} from 'three';
import {clamp,desks,eye,Spring,type Desk,type Layout,type Point} from './layout.ts';
import {Orbit,type Motion} from './orbit.ts';

type Body=Object3D;
type Bodies=Record<Desk,Body>;
type Grip={
  id:Desk; point:Point; local:Vector3; stamp:number; release:boolean;
};

const temp=new Vector3(),center=new Vector3(),angle=new Euler();
const ease=(dt:number,k:number)=>1-Math.exp(-k*dt);

// Distance to the projected outline, including the side and the top of the
// case. A small gap counts for hover. Grabbing uses a real mesh raycast.
function distance(vertices:Point[],p:Point){
  let side=false,best=Infinity;
  for(let i=0,j=vertices.length-1;i<vertices.length;j=i++){
    const a=vertices[i],b=vertices[j],dx=b.x-a.x,dy=b.y-a.y;
    if((a.y>p.y)!==(b.y>p.y)&&p.x<a.x+(p.y-a.y)*dx/dy)side=!side;
    const t=clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1),0,1);
    best=Math.min(best,Math.hypot(a.x+t*dx-p.x,a.y+t*dy-p.y));
  }
  return side?0:best;
}

function outline(corners:Point[],polygon:Point[]){
  corners.sort((a,b)=>a.x-b.x||a.y-b.y);
  polygon.length=0;
  const add=(p:Point,start:number)=>{
    while(polygon.length>=start+2){
      const a=polygon.at(-2)!,b=polygon.at(-1)!;
      if((b.x-a.x)*(p.y-a.y)>(b.y-a.y)*(p.x-a.x))break;
      polygon.pop();
    }
    polygon.push(p);
  };
  for(const p of corners)add(p,0);
  const start=polygon.length-1;
  for(let i=corners.length-2;i>=0;i--)add(corners[i],start);
  polygon.pop();
}

class FloatState {
  x=0; y=0;
  vx=0; vy=0;
  z=0;
  nearest=0; farthest=0;
  left=0; right=0; top=0; bottom=0;
  power=new Spring();
  lift=new Spring();
  turn=new Spring();
  tip=new Spring();
  corners=Array.from({length:8},()=>({x:0,y:0}));
  polygon:Point[]=[];
}

function drift(t:number,i:number){
  return {
    x:.029*Math.sin(t*(.441+.026*i)+2.52*i)+.009*Math.sin(t*.77-1.31*i),
    y:.05*Math.sin(t*(.62+.065*i)+2.43*i)+.017*Math.sin(t*.41-1.74*i)
  };
}

// Solve the translation of a rigid body from a picked point on its surface.
// Even when the case pitches, the same bit of glass stays under the pointer.
function place(f:Layout,s:FloatState,body:Body,grip:Grip|undefined,dragging:boolean){
  const [sx,sy,sz]=body.userData.extent;
  const scale=body.scale.x;
  center.set(0,0,.21*sz*scale).applyQuaternion(body.quaternion);
  const z=eye-s.z-center.z;
  let x=(s.x-f.w/2)*s.z/f.lens-center.x;
  let y=(f.cy-s.y)*s.z/f.lens-center.y;
  if(grip){
    temp.copy(grip.local).multiplyScalar(scale).applyQuaternion(body.quaternion);
    const k=(eye-z-temp.z)/f.lens;
    x=(grip.point.x-f.w/2)*k-temp.x;
    y=(f.cy-grip.point.y)*k-temp.y;
  }
  const margin=.024*Math.min(f.w,f.h);
  let l=-Infinity,r=Infinity,t=Infinity,b=-Infinity;
  for(let i=0;i<8;i++){
    temp.set(i&1?sx:-sx,i&2?sy:-sy,i&4?sz:-sz)
      .multiplyScalar(scale*.5).applyQuaternion(body.quaternion);
    const k=(eye-z-temp.z)/f.lens;
    const side=(f.w/2-margin)*k;
    l=Math.max(l,-side-temp.x);
    r=Math.min(r,side-temp.x);
    b=Math.max(b,(f.cy-f.h+margin)*k-temp.y);
    t=Math.min(t,(f.cy-margin)*k-temp.y);
  }
  if(!dragging){
    if(x<l&&s.vx<0||x>r&&s.vx>0)s.vx*=-.23;
    if(y<b&&s.vy>0||y>t&&s.vy<0)s.vy*=-.23;
  }
  x=clamp(x,l,r); y=clamp(y,b,t);
  body.position.set(x,y,z);
  body.updateMatrixWorld();
  s.x=f.w*.5+(x+center.x)*f.lens/s.z;
  s.y=f.cy-(y+center.y)*f.lens/s.z;
  s.nearest=Infinity;
  s.farthest=0;
  s.left=s.top=Infinity;
  s.right=s.bottom=-Infinity;
  for(let i=0;i<8;i++){
    temp.set(i&1?sx:-sx,i&2?sy:-sy,i&4?sz:-sz).multiplyScalar(.5).applyMatrix4(body.matrixWorld);
    s.nearest=Math.min(s.nearest,eye-temp.z);
    s.farthest=Math.max(s.farthest,eye-temp.z);
    const k=f.lens/(eye-temp.z);
    s.corners[i].x=f.w*.5+temp.x*k;
    s.corners[i].y=f.cy-temp.y*k;
    s.left=Math.min(s.left,s.corners[i].x);
    s.right=Math.max(s.right,s.corners[i].x);
    s.top=Math.min(s.top,s.corners[i].y);
    s.bottom=Math.max(s.bottom,s.corners[i].y);
  }
  outline(s.corners,s.polygon);
}

function overlap(a:FloatState,b:FloatState){
  return a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
}

export class FloatDesk {
  private frame?:Layout;
  private grip?:Grip;
  private stack:Desk[]=[...desks];
  private raised=new Set<Desk>();
  private time=0;
  private lastHover?:Desk;
  readonly machines={room:new FloatState(),lab:new FloatState(),studio:new FloatState()};
  private bodies:Bodies;
  private orbit?:Orbit;
  private visibleCase?:(p:Point,f:Layout)=>Desk|undefined;
  constructor(bodies:Bodies,mode:Motion='free',pick?:(p:Point,f:Layout)=>Desk|undefined){
    this.bodies=bodies;
    this.visibleCase=pick;
    if(mode==='orbit')this.orbit=new Orbit();
  }
  get holding(){return this.grip?.id}
  get selected(){return this.grip?.id??this.lastHover}
  get active(){
    return !!this.grip||desks.some(id=>{
      const s=this.machines[id];
      return this.orbit?.returning(id)||s.power.speed!==0||s.lift.speed!==0||Math.abs(s.vx)+Math.abs(s.vy)>2;
    });
  }

  near(point?:Point){
    if(!point||!this.frame)return undefined;
    const f=this.frame,halo=clamp(.042*Math.min(f.w,f.h),13,48);
    let key:Desk|undefined,score=Infinity,within=0;
    for(const id of desks){
      const s=this.machines[id],d=distance(s.polygon,point);
      if(d===0)within++;
      const range=halo*(id===this.lastHover?1.25:1);
      const rank=d+.05*s.z;
      if(d<=range&&rank<score){key=id;score=rank}
    }
    // Corners and the gap beneath the Studio monitor can expose a machine
    // behind it. In that case hover and click must use the same mesh hit.
    return within>1?this.visibleCase?.(point,f)??key:key;
  }
  grab(id:Desk,point:Point,local:Vector3,stamp:number){
    this.grip={id,point,local,stamp,release:false};
    this.lastHover=id;
    this.stack=[id,...this.stack.filter(key=>key!==id)];
    if(this.orbit)this.raised.add(id);
    const item=this.machines[id];
    item.vx=item.vy=0;
  }
  move(point:Point,stamp:number){
    const grip=this.grip;
    if(!grip||grip.release||!this.frame)return;
    const dt=Math.max(.003,(stamp-grip.stamp)*.001);
    const item=this.machines[grip.id];
    const limit=Math.min(this.frame.w,this.frame.h)*1.1;
    const k=ease(dt,21);
    item.vx+=(clamp((point.x-grip.point.x)/dt,-limit,limit)-item.vx)*k;
    item.vy+=(clamp((point.y-grip.point.y)/dt,-limit,limit)-item.vy)*k;
    grip.point=point;
    grip.stamp=stamp;
  }
  drop(cancel=false){
    if(!this.grip)return;
    if(cancel){
      const s=this.machines[this.grip.id];
      s.vx=s.vy=0;
      this.grip=undefined;
    }else this.grip.release=true;
  }

  // Project an item's current attitude and its reachable range in the room.
  private pose(f:Layout,id:Desk,i:number,still:boolean,time:number){
    const body=this.bodies[id],s=this.machines[id];
    const grip=this.grip?.id===id?this.grip:undefined;
    const power=s.power.value,lift=s.lift.value;
    const path=this.orbit?.path[id];
    const roll=still?0:Math.sin(time*.535+i*2.51)*(path?.079:.127);
    const pitch=still?0:Math.sin(time*.43-i*2.24)*(path?.062:.089);
    const easeIn=1-power*.76;
    const yaw=(id==='lab'?.175:id==='studio'?-.21:-.094)-roll*.81;
    angle.set(Math.atan2(f.cy-s.y,f.lens)+pitch*easeIn+s.tip.value*.19,
      Math.atan2(f.w*.5-s.x,f.lens)+yaw*easeIn+s.turn.value*.26,
      (roll+[.045,.077,-.076][i])*easeIn-s.turn.value*.29,'YXZ');
    body.quaternion.setFromEuler(angle);
    // Keep the physical size steady through the slow depth drift. A pickup
    // moves into the foreground without enlarging the case past the cursor.
    const drift=still||path?0:.036*Math.sin(time*.47+2.38*i)*(1-power);
    const width=(path?.width??f.home[id].width/(1+drift))*(1+(path?.083:.113)*power+.038*lift);
    const depth=4.45*1.52**this.stack.indexOf(id);
    s.z=path?.z??depth*(1+drift-.043*power-.046*lift);
    if(this.raised.has(id))s.z=3.35;
    body.scale.setScalar(width*s.z/(body.userData.extent[0]*f.lens));
    place(f,s,body,grip,!!grip);
  }

  // Never push cases sideways. If two depth ranges touch, slide the rear
  // case away along its camera ray and compensate its scale. Its complete
  // screen projection is invariant, including the point held by the mouse.
  private depthOrder(still:boolean){
    const items=this.machines;
    for(const id of this.raised){
      if(this.grip?.id===id)continue;
      // Hand a dropped planet back to its orbit only in clear space. This
      // avoids an abrupt order reversal while the two screens overlap.
      if(still||!desks.some(key=>key!==id&&overlap(items[id],items[key]))){
        this.raised.delete(id);
      }
    }
    const ordered=this.stack.slice().sort((a,b)=>items[a].z-items[b].z);
    for(let i=1;i<ordered.length;i++){
      const id=ordered[i],s=items[id];
      let near=s.nearest;
      for(let j=0;j<i;j++){
        const other=items[ordered[j]];
        if(overlap(s,other))near=Math.max(near,other.farthest+.04);
      }
      if(near<=s.nearest)continue;
      const ratio=near/s.nearest;
      const body=this.bodies[id];
      body.position.z-=eye;
      body.position.multiplyScalar(ratio);
      body.position.z+=eye;
      body.scale.multiplyScalar(ratio);
      body.updateMatrixWorld();
      s.z*=ratio;
      s.nearest=near;
      s.farthest*=ratio;
    }
  }

  step(f:Layout,dt:number,point:Point|undefined,still:boolean,tempo=1,keyboard?:Desk):number{
    const old=this.frame;
    const resized=f!==old;
    if(resized){
      this.frame=f;
      for(const id of desks){
        const s=this.machines[id],home=f.home[id];
        s.x=old?home.x+(s.x-old.home[id].x)*f.w/old.w:home.x;
        s.y=old?home.y+(s.y-old.home[id].y)*f.h/old.h:home.y;
        s.vx=s.vy=0;
      }
    }
    const before=this.time;
    if(!still)this.time+=dt*tempo;
    const time=still?0:this.time;
    this.lastHover=this.grip?.id??keyboard??this.near(point);
    if(still&&!this.grip)this.raised.clear();
    this.orbit?.advance(f,dt,tempo,this.grip?.id,still);
    for(const [i,id] of desks.entries()){
      const s=this.machines[id];
      const held=this.grip?.id===id;
      const power=s.power.follow(id===this.lastHover?1:0,dt,21,still);
      if(still)s.vx=s.vy=0;
      if(this.orbit&&!held){
        const path=this.orbit.path[id];
        s.x=path.x;
        s.y=path.y;
        s.vx*=Math.exp(-dt*6.15);
        s.vy*=Math.exp(-dt*6.15);
      }else if(!held&&!still){
        const a=drift(before,i),b=drift(time,i);
        const freedom=1-power*.86;
        const decay=Math.exp(-6.15*dt);
        s.x+=(b.x-a.x)*f.span*freedom+s.vx*(1-decay)/6.15;
        s.y+=(b.y-a.y)*f.h*freedom+s.vy*(1-decay)/6.15;
        s.vx*=decay;
        s.vy*=decay;
      }
      s.lift.follow(held||!still&&this.orbit?.returning(id)?1:0,dt,19,still);
      s.turn.follow(clamp(s.vx/f.span,-.8,.8),dt,14,still);
      s.tip.follow(clamp(s.vy/f.h,-.85,.85),dt,14,still);
      if(held){s.vx*=Math.exp(-dt*5);s.vy*=Math.exp(-dt*5)}
      this.pose(f,id,i,still,time);
    }
    if(this.grip){
      const id=this.grip.id,s=this.machines[id];
      this.orbit?.carry(f,id,s);
      if(this.grip.release){
        this.grip=undefined;
        // The release may be the only scheduled frame in reduced motion.
        // After anchoring the last input, project once more at rest.
        if(still)return this.step(f,0,point,true,tempo,keyboard);
      }
    }
    this.depthOrder(still);
    if(still&&resized&&point&&!this.grip)return this.step(f,0,point,true,tempo,keyboard);
    return time;
  }
}
