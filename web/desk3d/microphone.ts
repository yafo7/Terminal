import * as T from 'three';

export const MIC_TRAVEL=.012;
export const MIC_PRESS_MS=165;

// The Lab stays on screen during the first voice clip. The second clip
// continues in Studio, where the Lab mesh may already have been released.
export class MicrophoneSwitch {
  private relay?:Promise<void>;
  private last=0;
  private pressed=false;
  private progress=0;

  holdThrough(voice:Promise<void>|undefined){
    this.relay=voice;
    const release=()=>{if(this.relay===voice)this.relay=undefined};
    void voice?.then(release,release);
  }

  update(now:number,held:boolean,reduced=false){
    const down=held||!!this.relay;
    if(this.pressed!==down){
      this.pressed=down;
      this.last=now;
    }
    const dt=Math.max(0,now-this.last)/MIC_PRESS_MS;
    this.last=now;
    this.progress=reduced?Number(down):T.MathUtils.clamp(this.progress+(down?dt:-dt),0,1);
    return this.progress;
  }
}

// Both M-026 exports have the same local scale. The catalogue puts the
// translations into the vertices while the Lab keeps the original pivots.
export function microphone(root:T.Object3D){
  const key=root.children.find(o=>/^PTT\d*$/.test(o.name));
  const lens=root.children.find(o=>o.name.startsWith('Pilot_jewel'));
  if(!(key instanceof T.Mesh)||!(lens instanceof T.Mesh))return;
  const rest=key.position.y;
  const original=lens.material;
  const ruby=new T.MeshBasicMaterial({toneMapped:false});
  lens.material=ruby;
  const off=new T.Color(0x541118),on=new T.Color(3.6,.024,.009);
  const power={value:0};
  const halo=new T.Mesh(new T.PlaneGeometry(.080,.080),new T.ShaderMaterial({
    uniforms:{power},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      varying vec2 p;
      void main(){
        p=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform float power;
      varying vec2 p;
      void main(){
        float r=dot(p,p);
        float glow=.48*exp(-14.*r)+.07*exp(-4.5*r);
        gl_FragColor=vec4(1.,.012,.005,power*glow);
      }`
  }));
  lens.geometry.computeBoundingBox();
  lens.geometry.boundingBox!.getCenter(halo.position);
  lens.updateMatrix();
  halo.position.applyMatrix4(lens.matrix);
  halo.position.z+=.0032;
  root.add(halo);
  let previous=-1;
  const set=(progress:number)=>{
    if(previous===progress)return false;
    previous=progress;
    // The contact closes during the last part of the key's travel.
    key.position.y=rest-MIC_TRAVEL*T.MathUtils.smoothstep(progress,0,.86);
    power.value=T.MathUtils.smoothstep(progress,.58,.91);
    ruby.color.copy(off).lerp(on,power.value);
    halo.visible=power.value>0;
    return true;
  };
  set(0);
  const dispose=()=>{
    set(0);
    lens.material=original;
    ruby.dispose();
    halo.removeFromParent();
    halo.geometry.dispose();
    halo.material.dispose();
  };
  return {key,lens,halo,set,dispose};
}
