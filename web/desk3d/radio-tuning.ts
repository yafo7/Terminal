import * as T from 'three';
import { cues } from './sound-cues.ts';
import { INITIAL_CHANNEL, TUNING_MS, type RadioBand, type Reception } from './radio-signal.ts';

// Coarse turn, small correction, then programme audio and the CRT reply.
export const TURN_MS=TUNING_MS;
export const TUNE_RATE=1000*cues.tune[1]/TURN_MS;
export const LOCK_MS=TURN_MS*.79;
const ease=(t:number)=>t*t*(3-2*t);
const radians=T.MathUtils.degToRad;

// M-007 has a single amber jewel beside AM, plus a separate green power
// light. Reuse the original lens and the two keys' spacing before batching.
export function bandPilot(scene:T.Object3D){
  const body=scene.children.find(o=>o.userData.library_id==='M-007');
  const am=body?.children.find(o=>/^Band[ _]AM/.test(o.name));
  const fm=body?.children.find(o=>/^Band[ _]FM/.test(o.name));
  if(!body||!am||!fm)return;
  const lens=body.children.find(o=>/^Pilot[ _]jewel/.test(o.name)&&Math.abs(o.position.y-am.position.y)<.001);
  if(!(lens instanceof T.Mesh))return;
  const mount=new T.Group();
  mount.name='Band pilots';
  mount.applyMatrix4(body.matrixWorld);
  const second=lens.clone();
  second.position.y+=fm.position.y-am.position.y;
  const on=new T.MeshBasicMaterial({color:new T.Color(3,.55,.115),toneMapped:false});
  const off=new T.MeshBasicMaterial({color:0x48251e,toneMapped:false});
  mount.add(lens,second);
  mount.updateMatrixWorld(true);
  let active:RadioBand|undefined;
  const set=(band:RadioBand)=>{
    if(active===band)return false;
    active=band;
    lens.material=band==='AM'?on:off;
    second.material=band==='FM'?on:off;
    return true;
  };
  set('FM');
  return {mount,set};
}

// The receiver is angled on the desk. Rotate around the exported VFO's
// local Z axis (Blender Y) and always start from the authored rest pose.
export function dialRotor(scene:T.Object3D){
  const transceiver=scene.children.find(o=>o.userData.library_id==='M-007');
  const vfo=transceiver?.children.find(o=>o.userData.part==='tuning');
  if(!vfo)return;
  const finger=vfo.children.find(o=>o.name.startsWith('Finger_depression'));
  const cap=vfo.children.find(o=>o.name.startsWith('Tuning_cap'));
  const capFill=finger&&cap?{
    center:cap.getWorldPosition(new T.Vector3()),
    recess:finger.getWorldPosition(new T.Vector3())
  }:undefined;
  const home=vfo.matrixWorld.clone();
  const rotor=new T.Group();
  rotor.name='VFO';
  rotor.applyMatrix4(home);
  const rest=rotor.quaternion.clone();
  let current=0;
  function turn(angle:number){
    if(angle===current)return false;
    rotor.quaternion.copy(rest);
    rotor.rotateZ(angle);
    current=angle;
    return true;
  }
  function part(o:T.Object3D){
    if(o.parent!==vfo)return;
    if(o===finger)return 'finger';
    if(o===cap)return 'cap';
    return 'rim';
  }
  return {rotor,turn,part,capFill};
}

// The shallow relief is a separate 25 mm disc on the exported knob.
// Shade the concave lip in view space so it catches the upper softbox
// along its lower edge even when the dial is turned upside down.
export function fingerFinish(material:T.MeshStandardMaterial,geometry:T.BufferGeometry){
  geometry.computeBoundingBox();
  const box=geometry.boundingBox!;
  const center=box.getCenter(new T.Vector3());
  const radius=(box.max.x-box.min.x)/2;
  material.customProgramCacheKey=()=> 'vfo-recess';
  material.onBeforeCompile=shader=>{
    shader.uniforms.pocketCenter={value:center};
    shader.uniforms.pocketRadius={value:radius};
    shader.vertexShader=`uniform vec3 pocketCenter;
      uniform float pocketRadius;
      varying vec3 pocket;
    `+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      pocket=mat3(modelViewMatrix)*(transformed-pocketCenter)/pocketRadius;
    `);
    shader.fragmentShader='varying vec3 pocket;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float r=length(pocket);
      float lip=smoothstep(.74,.95,r)*(1.-smoothstep(.95,1.02,r));
      float edge=max(0.,-.9*pocket.y+.24*pocket.x);
      outgoingLight=vec3(.0015,.005,.008)+vec3(.002,.009,.012)*edge
        +vec3(.021,.076,.085)*lip*(.16+edge*edge);
      #include <opaque_fragment>
      gl_FragColor.a=0.;
    `);
  };
}

function sweepNumber(from:string,to:string,t:number){
  if(!Number.isFinite(+from)||!/^\d+(\.\d+)?$/.test(to))return from;
  const [integer,fraction='']=to.split('.');
  const value=T.MathUtils.lerp(+from,+to,t).toFixed(Math.min(8,fraction.length));
  return value.padStart(integer.length+(fraction?1+fraction.length:0),'0');
}

/** A visual transition only. The command bus owns the actual tuning result. */
export class RadioTuning {
  angle=0;
  channel='';
  mode:Reception='idle';
  private motion?:{start:number;from:string;to:string;base:number;peak:number;end:number};

  submit(now:number,to:string,band?:RadioBand){
    // Switching bands mid-sweep must not keep scrolling the inactive digits.
    const start=(this.channel||INITIAL_CHANNEL).split(',');
    const target=to.split(',');
    if(band==='AM')start[1]=target[1];
    if(band==='FM')start[0]=target[0];
    const from=start.join(',');
    const [am,fm]=from.split(',').map(Number);
    const [nextAM,nextFM]=to.split(',').map(Number);
    const change=(nextAM-am)||(nextFM-fm);
    const direction=change<0?1:-1;
    const repeat=from===to;
    const base=this.angle;
    const end=base+direction*radians(repeat?0:126);
    const peak=end+direction*radians(repeat?42:8);
    this.motion={start:now,from,to,base,peak,end};
  }

  update(now:number,channel:string,mode:Reception,reduced=false){
    this.channel=channel;
    this.mode=mode;
    const move=this.motion;
    if(!move)return;
    const elapsed=Math.max(0,now-move.start);
    if(reduced||elapsed>=TURN_MS||channel!==move.to){
      this.angle=move.end;
      this.motion=undefined;
    }else if(elapsed<LOCK_MS){
      const t=ease(elapsed/LOCK_MS);
      this.angle=T.MathUtils.lerp(move.base,move.peak,t);
      const [a,b]=move.from.split(','),[x,y]=move.to.split(',');
      this.channel=sweepNumber(a,x,t)+','+sweepNumber(b,y,t);
      this.mode='search';
    }else{
      this.angle=T.MathUtils.lerp(move.peak,move.end,ease((elapsed-LOCK_MS)/(TURN_MS-LOCK_MS)));
    }
  }
}
