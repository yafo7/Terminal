import { playNow } from './play-clock.ts';
import * as T from 'three';
import { CASE_MS, type CaseTransfer, type CaseSound } from './media-case.ts';
import { angle, ramp, spinRadians, type Motion } from './prop-motion.ts';
import type { RecordMode } from './record-mode.ts';

// Phase 0 = supported at the right, 1 = lifted, 2 = above the groove, 3 = seated.
// The cue lever lowers the stylus more slowly than it lifts it.
const inward = [390, 810, 900];
const outward = [440, 810, 410];

function mechanism(root:T.Object3D){
  const nodes:T.Object3D[]=[];
  root.traverse(o=>nodes.push(o));
  const arm=nodes.find(o=>o.userData.interaction==='tonearm');
  const platter=nodes.find(o=>o.userData.interaction==='spin');
  const disc=nodes.find(o=>o.userData.part==='vinyl');
  if(!arm||!platter||!disc)return;
  const contact=arm.quaternion.clone(),base=disc.position.clone();
  const {open_radians,cue_lift}=arm.userData;
  const swing=new T.Quaternion(),pitch=new T.Quaternion();
  const upAxis=new T.Vector3(0,1,0),hinge=new T.Vector3(1,0,0);
  const shift=new T.Vector3(),inverse=new T.Quaternion();
  const pose:Motion=phase=>{
    const sweep=1-ramp(phase,1,2);
    const lift=.2+.8*ramp(phase,0,1)-ramp(phase,2,3);
    // Swing about the bearing's vertical axis, pitch about the arm's own axis.
    // The original GLB transform is the calibrated point of contact.
    arm.quaternion.copy(contact).premultiply(swing.setFromAxisAngle(upAxis,open_radians*sweep))
      .multiply(pitch.setFromAxisAngle(hinge,-cue_lift*lift));
  };
  const initial=disc.quaternion.clone();
  const seat:Motion=t=>{
    disc.scale.setScalar(1);
    disc.quaternion.copy(initial);
    const up=ramp(t,0,.30)-ramp(t,.70,1);
    const away=ramp(t,.28,.50)-ramp(t,.50,.72);
    shift.set(-.58*away,.165*up,0).applyQuaternion(inverse.copy(platter.quaternion).invert());
    disc.position.copy(base).add(shift);
    disc.visible=away<.98;
  };
  const travel=(ms:number,remove:boolean,route?:CaseTransfer)=>{
    seat(0);
    if(route){
      route.update(ms,disc);
      return;
    }
    // The isolated deck has no rack. Float above the spindle, tilt and
    // leave at the top of the viewer, in reverse for a new record.
    const up=ramp(remove?ms:1650-ms,180,1460);
    const free=ramp(up,.18,.96);
    const inv=inverse.copy(platter.quaternion).invert();
    disc.position.add(shift.set(-.075*free,.18*up+.45*free,.07*free).applyQuaternion(inv));
    disc.quaternion.premultiply(inv.multiply(angle('x',.53*free,pitch)).multiply(platter.quaternion));
    disc.visible=up<1;
  };
  return {root,platter,pose,seat,disc,travel,rpm:platter.userData.rpm as number};
}

/** Shared by the Lab cameras and the M-089 preview. Commands can reverse mid-stroke. */
export class Turntable {
  // A cached Lab stage can return with the arm already raised. Its original
  // contact pose must only be measured once, before any motion is applied.
  private readonly mechanisms=new WeakMap<T.Object3D,ReturnType<typeof mechanism>>();
  private parts?:ReturnType<typeof mechanism>;
  private phase=0;
  private motorMs=0;
  private last=0;
  private drive:RecordMode='stop';
  private relay?:{mode:RecordMode,at:number};
  private change?:{duration:number,elapsed:number,remove?:boolean,route?:CaseTransfer};
  private empty=false;
  onCaseSound?:CaseSound;
  get movingCase(){return !!this.change?.route&&this.phase===0}
  get available(){return !!this.parts}
  get ejected(){return this.change?.remove??this.empty}
  bindRack(root?:T.Object3D){this.change?.route?.bind(root)}
  private played=0;
  private contactAt?:number;
  onMotor?:(running:boolean)=>void;
  onContact?:(down:boolean,offset:number,reverse:boolean)=>void;
  onDirection?:(offset:number,reverse:boolean)=>void;
  onSwap?:(seconds:number)=>void;

  get playing(){return this.drive!=='stop'}
  get mode(){return this.relay?.mode??this.drive}
  get swapping(){return !!this.change}
  private get running(){return this.playing&&!this.change}
  private get direction(){return this.drive==='reverse'?-1:1}
  private get rotation(){return spinRadians(this.motorMs,this.parts?.rpm??100/3)%(2*Math.PI)}
  motorTime(now:number){
    return this.motorMs+(this.running?this.direction*Math.max(0,now-this.last):0);
  }

  bind(root?:T.Object3D){
    if(root===this.parts?.root)return;
    if(root&&!this.mechanisms.has(root))this.mechanisms.set(root,mechanism(root));
    this.parts=root?this.mechanisms.get(root):undefined;
    this.apply();
  }
  reset(keepSlot=false){
    this.syncSlot(!keepSlot||!this.ejected);
  }
  syncSlot(occupied:boolean){
    this.empty=!occupied;
    this.change?.route?.dispose();
    this.drive='stop';
    this.relay=undefined;
    this.change=this.contactAt=undefined;
    this.phase=this.motorMs=this.played=this.last=0;
    this.apply();
  }
  private apply(){
    if(!this.parts)return;
    this.parts.platter.rotation.y=this.rotation;
    this.parts.pose(this.phase);
    this.parts.seat(0);
    this.parts.disc.visible=!this.empty;
    if(this.change&&this.change.remove===undefined)this.parts.seat(this.change.elapsed/this.change.duration);
  }
  setPlaying(on:boolean,now=playNow(),delay=0){
    this.setMode(on?'play':'stop',now,delay);
  }
  setMode(mode:RecordMode,now=playNow(),delay=0){
    this.relay=undefined;
    if(mode===this.drive||(mode!=='stop'&&this.ejected))return;
    if(delay>0){
      this.relay={mode,at:now+delay};
      return;
    }
    this.advance(now);
    this.last=now;
    const on=mode!=='stop';
    if(!this.change&&on!==this.playing)this.onMotor?.(on);
    if(!on)this.lift(now);
    else if(this.contactAt!==undefined){
      // Direction changes at the switch contact, without lifting the stylus
      // or replaying its landing sound. Carry the exact signed groove time.
      this.played=this.position(now);
      this.contactAt=now;
      this.onDirection?.(this.played,mode==='reverse');
    }
    this.drive=mode;
  }
  private position(now:number){
    return this.played+this.direction*Math.max(0,now-(this.contactAt??now))/1000;
  }
  private lift(now:number){
    if(this.contactAt===undefined)return;
    this.played=this.position(now);
    this.contactAt=undefined;
    this.onContact?.(false,this.played,this.drive==='reverse');
  }
  transfer(remove:boolean,now=playNow(),route?:CaseTransfer){
    if(remove&&this.ejected)return false;
    const duration=route?CASE_MS.closed:1650;
    if(!this.exchange(duration,now))return false;
    this.relay=undefined;
    this.change={duration,elapsed:0,remove,route};
    if(remove)this.drive='stop';
    this.played=0;
    if(!this.phase)this.parts?.travel(0,remove,route);
    return true;
  }
  exchange(duration:number,now=playNow()){
    if(!this.parts||this.change)return false;
    this.update(now);
    this.last=now;
    this.lift(now);
    if(this.playing)this.onMotor?.(false);
    this.change={duration,elapsed:0};
    return true;
  }
  update(now:number){
    // Only a physical switch has a travel time. A direct command supersedes
    // any pending relay without leaving a timer behind on a camera change.
    const relay=this.relay;
    if(relay&&now>=relay.at)this.setMode(relay.mode,relay.at);
    return this.advance(now)||!!this.relay;
  }
  private advance(now:number){
    if(!this.running&&!this.change&&!this.phase)return false;
    let dt=Math.max(0,now-this.last);
    let spinTime=this.running?dt:0;
    this.last=Math.max(now,this.last);
    const before=this.phase;
    // Consume elapsed time at each boundary so a slow frame never skips the
    // lift or lets a record leave the spindle with the arm still above it.
    while(dt>0){
      if(this.phase===0&&this.change){
        const swap=this.change;
        const prev=swap.elapsed;
        if(!prev&&swap.remove===undefined)this.onSwap?.(swap.duration/1000);
        const step=Math.min(dt,swap.duration-swap.elapsed);
        swap.elapsed+=step;
        dt-=step;
        if(swap.remove===undefined)this.parts?.seat(swap.elapsed/swap.duration);
        else{
          const contact=swap.route?CASE_MS.seated:1460;
          const at=swap.remove?swap.duration-contact:contact;
          if(prev<at&&swap.elapsed>=at&&swap.elapsed-at<350)this.onCaseSound?.(swap.remove?'lift':'land',false);
          if(!swap.route&&prev<600&&swap.elapsed>=600)this.onCaseSound?.('air',false);
          if(this.parts)this.parts.travel(swap.elapsed,swap.remove,swap.route);
          else swap.route?.update(swap.elapsed);
        }
        if(swap.elapsed>=swap.duration){
          this.empty=!!swap.remove;
          this.parts?.seat(0);
          if(this.parts)this.parts.disc.visible=!this.empty;
          this.change=undefined;
          if(this.playing){spinTime=dt;this.onMotor?.(true)}
        }
        continue;
      }
      const forward=this.running;
      if(this.phase===(forward?3:0))break;
      const edge=forward?Math.floor(this.phase)+1:Math.ceil(this.phase)-1;
      const duration=forward?inward[edge-1]:outward[edge];
      const remaining=Math.abs(edge-this.phase)*duration;
      if(dt<remaining){
        this.phase+=(forward?dt:-dt)/duration;
        dt=0;
      }else{
        this.phase=edge;
        dt-=remaining;
      }
    }
    if(this.running){
      // The bookshelf camera has no turntable mesh but shares the Lab's motor.
      this.motorMs+=this.direction*spinTime;
      if(this.parts)this.parts.platter.rotation.y=this.rotation;
    }
    if(this.phase!==before)this.parts?.pose(this.phase);
    if(this.phase===3&&this.running&&this.contactAt===undefined){
      this.contactAt=now;
      this.onContact?.(true,this.played,this.drive==='reverse');
    }
    return true;
  }
}
