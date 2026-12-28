import {desks,Spring,type Desk,type Layout,type Point} from './layout.ts';

export type Motion='free'|'orbit';
export const orbitSeconds=40;

// Two inclined orbits centred on the yellow TV. The same perspective
// factor projects the travel and the case width, so each world-space
// model keeps its size while moving in front of and behind the star.
export function orbitalPose(f:Layout,id:Desk,phase:number){
  const vertical=f.h>f.w;
  const minor=Math.min(f.w,f.h);
  const major=Math.min(Math.max(f.w,f.h),minor*1.94);
  const size=Math.min(major,minor*1.73);
  const cx=f.w*.5,cy=f.h*.5;
  const radius=6.25;
  if(id==='room')return {x:cx,y:cy,z:radius,width:size*.194};
  const inner=id==='lab';
  const a=inner?Math.PI+2*phase:phase;
  const sin=Math.sin(a),cos=Math.cos(a);
  const orbitRadius=(inner?.246:.372)*major;
  const u=orbitRadius*cos;
  // Match the foreshortened axis to monitor sizes rather than allowing a
  // square or tall viewport to change the character of a transit.
  const across=vertical?(inner?.091:.112):(inner?.073:.097);
  const v=across*size*sin;
  const tilt=inner?-.152:.14;
  const x=u*Math.cos(tilt)-v*Math.sin(tilt);
  const y=u*Math.sin(tilt)+v*Math.cos(tilt);
  const depth=radius*(1-(inner?.212:.284)*sin);
  const magnify=radius/depth;
  return {
    x:cx+(vertical?-y:x)*magnify,y:cy+(vertical?x:y)*magnify,
    z:depth,width:size*(inner?.127:.101)*magnify
  };
}

class Tether {
  x=new Spring();
  y=new Spring();
  get returning(){return Math.abs(this.x.value)+Math.abs(this.y.value)>.018}
}

// Hover only affects the CRT. Even while a computer is being held, both
// orbits advance so it can rejoin its moving target on release.
export class Orbit {
  private phase=.248;
  private offsets={room:new Tether(),lab:new Tether(),studio:new Tether()};
  readonly path={} as Record<Desk,ReturnType<typeof orbitalPose>>;

  advance(f:Layout,dt:number,tempo:number,held:Desk|undefined,still:boolean){
    if(!still)this.phase=(this.phase+dt*tempo*2*Math.PI/orbitSeconds)%(2*Math.PI);
    for(const id of desks){
      const p=this.path[id]=orbitalPose(f,id,this.phase);
      if(held===id)continue;
      const d=this.offsets[id];
      p.x+=d.x.follow(0,dt,8.5,still)*f.w;
      p.y+=d.y.follow(0,dt,8.5,still)*f.h;
    }
  }

  carry(f:Layout,id:Desk,body:Point&{vx:number;vy:number}){
    const home=this.path[id],d=this.offsets[id];
    d.x.value=(body.x-home.x)/f.w;
    d.y.value=(body.y-home.y)/f.h;
    d.x.speed=.32*body.vx/f.w;
    d.y.speed=.32*body.vy/f.h;
  }
  returning(id:Desk){return this.offsets[id].returning}
}
