import * as T from 'three';
import { cues } from './sound-cues.ts';
import { INITIAL_CHANNEL, type Reception } from './radio-signal.ts';

// The end of the coarse turn is also where the station starts to fade in.
export const TUNE_RATE=.75;
export const TURN_MS=1000*cues.tune[1]/TUNE_RATE;
export const LOCK_MS=TURN_MS*.79;
const ease=(t:number)=>t*t*(3-2*t);
const radians=T.MathUtils.degToRad;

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

  submit(now:number,to:string){
    const from=this.channel||INITIAL_CHANNEL;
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
