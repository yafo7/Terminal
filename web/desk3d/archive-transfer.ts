import * as T from 'three';
import { angle,ramp,type Motion } from './prop-motion.ts';
import { timed,type StudioCue } from './studio-motion.ts';
import type { archiveAlbum } from './archive-painting.ts';

export type ArchiveCue=StudioCue|'sourceOpen'|'sourceClose'|'extract'|'glide'|'linkOpen'|'land'|'linkClose';
type Track={motion:Motion;amount:number};
const railMs=650;
const openAt=740,over=2140,landAt=2690,closeAt=landAt+120;

// One M-096 leaf all the way from the printed page to the bottom of cb2-2.
// Shape the arc in the camera plane to clear the CRT, but use the real page
// transform, binding pivot, drawer scale and slide axis for both contacts.
function paperPath(camera:T.PerspectiveCamera,insert:T.Object3D,target:T.Object3D){
  insert.updateWorldMatrix(true,false);
  const parent=insert.parent!,local=new T.Matrix4();
  const origin=new T.Vector3(),start=new T.Quaternion(),size=new T.Vector3();
  insert.matrixWorld.decompose(origin,start,size);
  const lift=camera.quaternion.clone().multiply(angle('z',.091)).multiply(angle('y',-.16))
    .multiply(angle('x',Math.PI/2-.11));
  const flat=target.getWorldQuaternion(new T.Quaternion());
  const top=target.localToWorld(new T.Vector3(0,.246,-.208));
  const bottom=target.localToWorld(new T.Vector3(0,-.13,-.208));
  const width=.305*target.getWorldScale(new T.Vector3()).x;
  const depth=(v:T.Vector3)=>-v.clone().applyMatrix4(camera.matrixWorldInverse).z;
  const near=depth(origin),far=depth(top);
  const a=origin.project(camera),b=top.clone().project(camera);
  const p=new T.Vector3(),q=new T.Quaternion(),s=new T.Vector3(),m=new T.Matrix4();
  const e=camera.projectionMatrix.elements;
  const lerp=T.MathUtils.lerp;
  return (ms:number)=>{
    const out=ramp(ms,0,640),sweep=ramp(ms,750,over);
    const tilt=ramp(ms,1340,over),drop=ramp(ms,over,landAt);
    // Peel away from the book before sliding across the opened cover.
    const d=1/lerp(1/lerp(near,near-.09,out),1/far,ramp(ms,220,1730));
    const x=lerp(lerp(a.x,.494,ramp(ms,145,1040)),b.x,sweep);
    const y=lerp(lerp(a.y,.655,ramp(ms,350,1360)),b.y,ramp(ms,1370,over));
    p.set((x+e[8])*d/e[0],(y+e[9])*d/e[5],-d)
      .applyQuaternion(camera.quaternion).add(camera.position);
    q.slerpQuaternions(start,lift,out).slerp(flat,tilt);
    s.setScalar(lerp(size.x,width,sweep));
    if(ms>=over)p.lerpVectors(top,bottom,drop);
    parent.updateWorldMatrix(true,false);
    m.compose(p,q,s).premultiply(local.copy(parent.matrixWorld).invert()).decompose(insert.position,insert.quaternion,insert.scale);
  };
}

export function fileDrawing(camera:T.PerspectiveCamera,album:ReturnType<typeof archiveAlbum>,
  target:T.Object3D,source:Track,destination:Track,keepBook:boolean,keepSource:boolean){
  const {insert,total}=album;
  const route=album.route();
  const start=album.progress;
  const wait=railMs*(1-source.amount);
  const take=wait+(1-start)*total+90;
  const closeBook=take+closeAt+190;
  const endBook=closeBook+(1-(keepBook?album.raised:0))*total;
  const duration=endBook+(keepSource?0:railMs);
  insert.updateMatrix();
  const home=insert.matrix.clone();
  let fly:ReturnType<typeof paperPath>|undefined;
  let landed=false;
  function restore(){
    home.decompose(insert.position,insert.quaternion,insert.scale);
    album.display();
    fly=undefined;
  }
  function cancel(){
    restore();
    insert.visible=true;
    album.reset();
    source.motion(0);
    destination.motion(0);
  }
  const cues:[number,ArchiveCue][]=[];
  if(!source.amount)cues.push([0,'sourceOpen']);
  cues.push([take/duration,'extract']);
  if(!destination.amount)cues.push([(take+openAt)/duration,'linkOpen']);
  cues.push([(take+950)/duration,'glide'],[(take+landAt)/duration,'land'],
    [(take+closeAt)/duration,'linkClose']);
  if(!keepSource)cues.push([endBook/duration,'sourceClose']);
  const sequence=timed<ArchiveCue>({duration,step(t){
    const ms=t*duration,air=ms-take;
    const sourceOpen=Math.min(1,source.amount+ms/railMs);
    source.motion(ramp(sourceOpen)*(keepSource?1:1-ramp(ms,endBook,duration)));
    const opening=Math.min(1,start+Math.max(0,ms-wait)/total);
    const closing=ms>=endBook?(keepBook?album.raised:0):1-(ms-closeBook)/total;
    if(air>=0&&air<landAt&&!fly){
      // Sample both contacts exactly once, even if we skipped a frame.
      route.step(1);
      destination.motion(1);
      fly=paperPath(camera,insert,target);
    }
    album.makeSpace(ramp(air,55,940)*(1-ramp(air,1830,closeAt+180)));
    route.step(Math.min(opening,closing));
    if(fly&&air<landAt){
      fly(air);
    }else if(air>=landAt&&!landed){
      // Below the lip the sheet is gone. Leave the underlying stock visible
      // until the interleaf has turned back to conceal the empty slot.
      insert.visible=false;
      restore();
      landed=true;
    }
    if(landed&&ms>=endBook)insert.visible=true;
    const extension=Math.min(1,destination.amount+Math.max(0,air-openAt)/railMs);
    destination.motion(ramp(extension)*(1-ramp(air,closeAt,closeAt+railMs)));
  }},cue=>album.onCue?.(cue),cues);
  return {...sequence,cancel};
}
