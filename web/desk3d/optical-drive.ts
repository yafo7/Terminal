import { playNow } from './play-clock.ts';
import * as T from 'three';
import { CASE_MS, type CaseTransfer } from './media-case.ts';
import { BUTTON_MS, CONTACT, motorButton } from './motor-controller.ts';
import { angle, ramp, slide, spinRadians } from './prop-motion.ts';

// The Lab catalogue lists seaside_1998.mp4 as approximately four minutes.
// Virtual filenames have no media stream. A real player supplies its own clock.
export const DVD_PREVIEW_SECONDS=4*60;
export const LOAD_MS={extended:820,appear:1000,seated:1930,retract:2180,closed:3000};
export type DriveCue='open'|'seat'|'lift'|'close'|'press'|'spin'|'stop';

// Catalogue meshes bake their offsets into vertices, while the Lab keeps local transforms.
function centerX(o:T.Object3D){
  if(!(o instanceof T.Mesh))return o.position.x;
  const g=o.geometry;
  if(!g.boundingBox)g.computeBoundingBox();
  return o.position.x+(g.boundingBox.min.x+g.boundingBox.max.x)*.5;
}
function driveParts(root:T.Object3D,projected:boolean){
  const nodes:T.Object3D[]=[];
  root.traverse(o=>nodes.push(o));
  const tray=nodes.find(o=>o.userData.interaction==='slide');
  const motor=nodes.find(o=>o.userData.part==='cd_motor');
  const disc=nodes.find(o=>o.userData.part==='cd_disc');
  if(!tray||!motor||!disc)return;
  const move=slide(tray),base=disc.position.clone(),rotation=disc.quaternion.clone();
  const faces:T.Material[]=[];
  disc.traverse(o=>{
    if(o instanceof T.Mesh)faces.push(...[o.material].flat());
  });
  const key=nodes.filter(o=>/^Transport[ _]key/i.test(o.name)).sort((a,b)=>centerX(b)-centerX(a))[0];
  const mark=key&&nodes.find(o=>/^Transport[ _]marks/i.test(o.name)&&Math.abs(centerX(o)-centerX(key))<.003);
  const markZ=mark?.position.z??0;
  const stroke=key&&motorButton(key,projected,.006);
  function press(t:number){
    const depth=stroke?.(t)??0;
    if(mark)mark.position.z=markZ-depth*.006;
    return depth;
  }
  const offset=new T.Vector3(),local=new T.Quaternion();
  const pitch=new T.Quaternion(),roll=new T.Quaternion();
  const load=(ms:number,routed=false)=>{
    const {extended,appear,seated,retract,closed}=routed?CASE_MS:LOAD_MS;
    const extension=ramp(ms,0,extended)-ramp(ms,retract,closed);
    move(extension);
    disc.visible=ms>=appear;
    disc.scale.setScalar(1);
    if(routed){
      disc.position.copy(base);
      disc.quaternion.copy(rotation);
      return extension;
    }
    const t=ramp(ms,appear,seated);
    // Clear the shelf from the front. Level the disc before its bore reaches
    // the spring teeth, then travel strictly along the spindle for the last part.
    const approach=1-ramp(t,0,.77);
    const height=.315*(1-t);
    offset.set(-.062*approach,height,.13*approach);
    local.copy(motor.quaternion).invert();
    disc.position.copy(base).add(offset.applyQuaternion(local));
    disc.quaternion.copy(rotation);
    if(approach>0){
      const tilt=angle('x',.44*approach,pitch).multiply(angle('z',-.16*approach,roll));
      disc.quaternion.premultiply(local.multiply(tilt).multiply(motor.quaternion));
    }
    const opacity=ms<appear?1:ramp(ms,appear,appear+160);
    for(const face of faces){
      if(face.transparent!==(opacity<1)){
        face.transparent=opacity<1;
        face.needsUpdate=true;
      }
      face.opacity=opacity;
    }
    return extension;
  };
  return {root,motor,disc,key,mark,press,load};
}

/** The tray, spindle and display keep their place across Lab camera changes. */
export class OpticalDrive {
  private parts?:ReturnType<typeof driveParts>;
  private loadingAt?:number;
  private route?:CaseTransfer;
  private removing=false;
  private empty=false;
  get movingCase(){return !!this.route}
  get ejected(){return this.empty||this.removing}
  bindRack(root?:T.Object3D){this.route?.bind(root)}
  private pressedAt?:number;
  private queued=false;
  private last=0;
  private end?:number;
  private rotation=0;
  private previousLoad=0;
  private duration=DVD_PREVIEW_SECONDS;
  seconds?:number;
  extension=0;
  onCue?:(cue:DriveCue)=>void;
  mediaClock?:()=>{ended:boolean;seconds:number}|undefined;
  onKey?:(key:T.Object3D,depth:number)=>void;
  get available(){return !!this.parts}
  get playing(){return this.end!==undefined}
  isPlayKey(o:T.Object3D){return o===this.parts?.key||o===this.parts?.mark}
  get busy(){return this.loadingAt!==undefined||this.pressedAt!==undefined}
  bind(root?:T.Object3D,projected=false){
    if(root===this.parts?.root)return;
    if(root&&!this.mechanisms.has(root))this.mechanisms.set(root,driveParts(root,projected));
    this.parts=root?this.mechanisms.get(root):undefined;
    if(this.parts){
      this.parts.motor.rotation.y=this.rotation;
      // An eject or key stroke can finish while the cached desk is offscreen.
      // Restore the current rest pose without replaying cues or resetting time.
      if(this.loadingAt===undefined)this.parts.load(LOAD_MS.closed);
      if(this.pressedAt===undefined)this.parts.press(1);
      this.parts.disc.visible=!this.empty;
    }
  }
  private readonly mechanisms=new WeakMap<T.Object3D,ReturnType<typeof driveParts>>();
  private button(t:number){
    const p=this.parts;
    if(!p)return;
    const depth=p.press(t);
    if(p.key)this.onKey?.(p.key,depth);
  }
  reset(keepSlot=false){
    this.syncSlot(!keepSlot||!this.ejected);
  }
  syncSlot(occupied:boolean){
    this.route?.dispose();
    this.route=undefined;
    this.removing=false;
    this.empty=!occupied;
    if(this.playing)this.onCue?.('stop');
    this.loadingAt=this.pressedAt=this.end=this.seconds=undefined;
    this.rotation=this.previousLoad=this.extension=0;
    this.queued=false;
    this.duration=DVD_PREVIEW_SECONDS;
    if(this.parts){
      this.parts.motor.rotation.y=0;
      this.parts.load(LOAD_MS.closed);
      this.parts.disc.visible=!this.empty;
      this.button(1);
    }
  }
  load(now=playNow(),route?:CaseTransfer){return this.move(false,now,route)}
  eject(now=playNow(),route?:CaseTransfer){return this.move(true,now,route)}
  private move(remove:boolean,now:number,route?:CaseTransfer){
    if(!this.parts||this.loadingAt!==undefined||(remove&&this.empty))return false;
    this.reset();
    this.removing=remove;
    this.route=route;
    this.loadingAt=now;
    this.parts.load(remove?LOAD_MS.closed:0);
    this.route?.update(0,this.parts.disc);
    this.seconds=0;
    this.onCue?.('open');
    return true;
  }
  play(now=playNow(),duration=DVD_PREVIEW_SECONDS){
    if(this.ejected||this.pressedAt!==undefined||(!this.parts&&!this.queued))return;
    this.duration=Number.isFinite(duration)&&duration>0?duration:DVD_PREVIEW_SECONDS;
    if(this.loadingAt!==undefined){this.queued=true;return}
    this.pressedAt=now;
    this.onCue?.('press');
  }
  stop(){
    this.queued=false;
    if(!this.playing&&this.pressedAt===undefined)return;
    if(this.pressedAt!==undefined){
      this.pressedAt=undefined;
      this.button(1);
    }
    this.end=undefined;
    this.seconds=0;
    this.onCue?.('stop');
  }
  update(now:number){
    if(!this.busy&&!this.playing)return false;
    if(this.loadingAt!==undefined){
      const t=Math.max(0,now-this.loadingAt);
      const timing=this.route?CASE_MS:LOAD_MS;
      const ms=this.removing?timing.closed-t:t;
      this.extension=this.parts?.load(ms,!!this.route)??0;
      this.route?.update(t,this.parts?.disc);
      const contact=this.removing?timing.closed-timing.seated:timing.seated;
      for(const [at,cue] of [[contact,this.removing?'lift':'seat'],[timing.retract,'close']] as const){
        if(this.previousLoad<at&&t>=at&&t-at<300)this.onCue?.(cue);
      }
      this.previousLoad=t;
      if(t<timing.closed)return true;
      this.loadingAt=undefined;
      this.empty=this.removing;
      this.removing=false;
      this.route=undefined;
      if(this.parts){
        this.parts.load(LOAD_MS.closed);
        this.parts.disc.visible=!this.empty;
      }
      if(this.queued){
        this.play(now,this.duration);
        this.queued=false;
      }
    }
    if(this.pressedAt!==undefined){
      const t=T.MathUtils.clamp((now-this.pressedAt)/BUTTON_MS,0,1);
      this.button(t);
      if(!this.playing&&t>=CONTACT){
        this.last=this.pressedAt+BUTTON_MS*CONTACT;
        this.end=this.last+this.duration*1000;
        this.onCue?.('spin');
      }
      if(t===1)this.pressedAt=undefined;
    }
    if(this.end!==undefined){
      // A decoder may be buffering, seeking or already at the final frame.
      // The simulated clock only applies to discs with no authored stream.
      const media=this.mediaClock?.();
      const time=media?now:Math.min(now,this.end);
      const rpm=Number(this.parts?.motor.userData.preview_rpm)||34;
      this.rotation=(this.rotation+spinRadians(Math.max(0,time-this.last),rpm))%(2*Math.PI);
      this.last=Math.max(time,this.last);
      if(this.parts){
        this.parts.motor.rotation.y=this.rotation;
        this.parts.disc.visible=!this.empty;
      }
      this.seconds=media?.seconds??Math.ceil((this.end-time)/1000);
      if(media?media.ended:time>=this.end)this.stop();
    }
    return true;
  }
}
