import * as T from 'three';
import { LOCK_MS, TURN_MS } from './radio-tuning.ts';
import { RadioSignal, type RadioBand } from './radio-signal.ts';
import { ramp } from './prop-motion.ts';

// Only the FM scale on M-101 has printed numbers. On AM the pointer
// follows the same carrier as the scope, never the remembered FM dial.
export function tuningMark(channel:string,locked:boolean,band:RadioBand='FM'){
  const value=Number(channel.split(',')[1]);
  const fm=value>=880&&value<=1080?value/10:value;
  if(band==='FM'&&fm>=88&&fm<=108)return (fm-88)/20;
  const signal=new RadioSignal();
  signal.sample(0,channel,locked?'tuned':'noise',band);
  return signal.cursor;
}

export function studioRadio(radio:T.Object3D){
  const dial=radio.children.find(o=>o.userData.part==='tuning')!;
  const pointer=radio.children.find(o=>o.userData.part==='tuner_pointer')!;
  const strip=radio.children.find(o=>o.userData.surface==='studio_tuner') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
  const [a,b]=pointer.userData.tuning_bounds;
  const rest=pointer.position.x,zero=dial.rotation.z;
  const indicator=pointer.children[0] as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
  // The painted needle in the capture would remain on the glass. Use the
  // real engraved scale, cap and pointer under live light instead.
  for(const obj of [dial,pointer,strip,...radio.children.filter(o=>/^(Scale_tick|Band)/.test(o.name))]){
    obj.traverse(o=>{
      if(!(o instanceof T.Mesh))return;
      const mat=o.material as T.MeshStandardMaterial;
      mat.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',
          'outgoingLight=outgoingLight*.52+diffuseColor.rgb*.26;\n#include <opaque_fragment>\ngl_FragColor.a=0.;');
      };
      mat.customProgramCacheKey=()=>'pocket-tuner';
      if(o.name.startsWith('Dial_index'))mat.emissive.setHex(0xe2c398);
    });
  }
  indicator.scale.x*=2.6;
  indicator.material.color.setHex(0x570c06);
  let turn:{start:number;from:number;peak:number;end:number;locked:boolean}|undefined;
  let level=0,station=0;
  const pose=(x:number,brightness:number)=>{
    if(pointer.position.x===x&&brightness===level)return false;
    pointer.position.x=x;
    dial.rotation.z=zero+dial.userData.open_radians*(x-rest)/(b-a);
    strip.material.emissiveIntensity=brightness;
    level=brightness;
    return true;
  };
  function submit(now:number,channel:string,locked:boolean,band?:RadioBand){
    const from=pointer.position.x,end=T.MathUtils.lerp(a,b,tuningMark(channel,locked,band));
    const push=Math.abs(end-from)<.025?(end>0?-.047:.047):Math.sign(end-from)*.009;
    station=locked?3.4:1.05;
    turn={start:now,from,peak:T.MathUtils.clamp(end+push,a,b),end,locked};
  }
  function update(now:number,search:boolean,receiving:boolean,reduced:boolean){
    if(turn){
      const {start,from,peak,end,locked}=turn;
      const elapsed=now-start;
      if(elapsed>=TURN_MS||reduced){
        turn=undefined;
        return pose(end,locked?3.4:1.05);
      }
      if(elapsed<LOCK_MS)return pose(T.MathUtils.lerp(from,peak,ramp(elapsed,0,LOCK_MS)),2.2+.55*Math.sin(elapsed*.041));
      return pose(T.MathUtils.lerp(peak,end,ramp(elapsed,LOCK_MS,TURN_MS)),locked?3.4:1.05);
    }
    return pose(pointer.position.x,receiving?3.4:search?2.05+(reduced?0:.36*Math.sin(now*.009)):station||.32);
  }
  function reset(){turn=undefined;station=0;pose(rest,.32)}
  reset();
  return {submit,update,reset};
}
