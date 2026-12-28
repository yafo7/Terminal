import * as T from 'three';
import { ramp, type Motion } from './prop-motion.ts';
import { recordKeys, type RecordMode } from './record-mode.ts';

export const BUTTON_MS=440;
export const CONTACT=.25;
export const RELEASE=.82;

// The two M-090 exports suffix mesh names differently. Count from the
// pilot to the right: play, stop, reverse.
export function controllerKeys(root:T.Object3D){
  const keys:T.Object3D[]=[];
  root.traverse(o=>{if(o.userData.interaction==='press')keys.push(o)});
  return keys.sort((a,b)=>a.position.x-b.position.x);
}

export function motorButton(key:T.Object3D,projected=false,travel=key.userData.press_distance){
  const rest=key.position.z;
  const depth={value:0};
  if(projected)key.traverse(o=>{
    if(!(o instanceof T.Mesh))return;
    // The bench is viewed almost head-on. The fixed Cycles plate cannot
    // show the upper rim occluding the cap as it sinks into its recess.
    for(const mat of [o.material as T.MeshStandardMaterial|T.MeshStandardMaterial[]].flat()){
      const compile=mat.onBeforeCompile,program=mat.customProgramCacheKey();
      mat.customProgramCacheKey=()=>program+'-motor-button';
      mat.onBeforeCompile=(shader,renderer)=>{
        compile.call(mat,shader,renderer);
        shader.uniforms.keyDepth=depth;
        shader.vertexShader='varying float capY;\n'+shader.vertexShader.replace(
          '#include <project_vertex>','#include <project_vertex>\ncapY=position.y;');
        shader.fragmentShader='uniform float keyDepth; varying float capY;\n'+
          shader.fragmentShader.replace('#include <opaque_fragment>',`
            float shade=smoothstep(.007-.010*keyDepth,.009,capY);
            float lip=1.-smoothstep(-.009,-.004,capY);
            vec3 recessed=outgoingLight*(.29-.26*shade)+vec3(.18,.23,.24)*lip;
            outgoingLight=mix(outgoingLight,recessed,keyDepth);
            #include <opaque_fragment>
          `);
      };
    }
  });
  return (t:number)=>{
    // Short dwell against the switch, then a spring return and a small settling bounce.
    const settle=.045*Math.sin(Math.PI*ramp(t,RELEASE,1));
    depth.value=t>=1?0:ramp(t,0,CONTACT)-ramp(t,.46,RELEASE)+settle;
    key.position.z=rest-travel*depth.value;
    return depth.value;
  };
}

export function motorLight(color:T.Color,mode:RecordMode,waiting=false,t=1,from?:T.Color){
  const on=mode!=='stop';
  const contact=ramp(t,CONTACT-.045,CONTACT+.045);
  if(contact===0&&from){
    color.copy(from);
    return;
  }
  const prior=on?0x991708:0x64ffa1;
  color.setHex(mode==='reverse'?0xffa12b:on?0x64ffa1:0x991708);
  if(on)color.multiplyScalar(2.7);
  if(waiting)color.multiplyScalar(on?1.6:5);
  if(t<1){
    const flash=contact*(1-ramp(t,CONTACT+.07,.85));
    color.multiplyScalar(1+flash*(on ? .85:4.5));
    if(contact<1)color.lerp(from??new T.Color(prior).multiplyScalar(on?1:2.7),1-contact);
  }
}

export function motorPanel(root:T.Object3D,lamp:T.Color){
  const buttons=controllerKeys(root).slice(0,recordKeys.length).map(key=>motorButton(key,true));
  let stroke:{start:number,move:Motion,mode:RecordMode}|undefined;
  const from=new T.Color();
  let lit:RecordMode|undefined,armed=false;
  function press(mode:RecordMode,now:number){
    stroke?.move(1);
    const move=buttons.at(recordKeys.indexOf(mode));
    from.copy(lamp);
    stroke=move?{start:now,move,mode}:undefined;
    return !!move;
  }
  function update(now:number,mode:RecordMode,waiting:boolean){
    if(!stroke&&lit===mode&&armed===waiting)return false;
    let t=1;
    if(stroke){
      // A later direct player command can supersede a stop during the rebound.
      t=stroke.mode===mode?T.MathUtils.clamp((now-stroke.start)/BUTTON_MS,0,1):1;
      stroke.move(t);
      if(t===1)stroke=undefined;
    }
    motorLight(lamp,mode,waiting,t,from);
    lit=mode;armed=waiting;
    return true;
  }
  return {press,update};
}
