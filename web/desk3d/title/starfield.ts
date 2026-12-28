import * as T from 'three';
import {clamp,eye,Spring,type Layout,type Point} from './layout.ts';

// The renderer clears to black. Only these stars emit background fragments.
// Use the same sparse sky on each visit, in a volume behind the three cases.
function catalogue(){
  let seed=777;
  function next(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  }
  const positions:number[]=[],lights:number[]=[];
  for(let i=0;i<865;i++){
    const depth=16+15*next();
    positions.push((next()-.5)*3.2*depth,(next()-.5)*3.2*depth,-depth);
    lights.push(next(),next(),next());
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('light',new T.Float32BufferAttribute(lights,3));
  return geometry;
}

const vertex=`
  attribute vec3 light;
  uniform float age,scale;
  varying vec3 radiance;
  varying float spread;
  void main(){
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    float phase=light.z*6.283185;
    float pulse=.93+.07*sin(age*(.56+1.08*light.y)+phase);
    float rank=light.x,rare=pow(rank,10.);
    float power=.204+.486*rank*rank+.38*rare;
    vec3 tint=mix(vec3(.68,.81,1.),vec3(1.,.96,.85),light.y);
    radiance=tint*power*pulse;
    float radius=max(.67,(.55+.44*rank+.47*rare)*scale);
    gl_PointSize=ceil(radius*6.);
    spread=gl_PointSize/radius;
  }`;

const fragment=`
  varying vec3 radiance;
  varying float spread;
  void main(){
    vec2 p=(gl_PointCoord-.5)*spread;
    float r2=dot(p,p);
    float intensity=exp(-1.36*r2)+.087*exp(-.36*r2);
    gl_FragColor=vec4(radiance*intensity,1.);
  }`;

export function starfield(scene:T.Scene){
  const age={value:0},scale={value:1};
  const points=new T.Points(catalogue(),new T.ShaderMaterial({
    uniforms:{age,scale},vertexShader:vertex,fragmentShader:fragment,
    depthWrite:false,transparent:true,toneMapped:false,blending:T.AdditiveBlending
  }));
  points.renderOrder=-1;
  scene.add(points);
  const panX=new Spring(),panY=new Spring();
  return (f:Layout,dpr:number,p:Point|undefined,dt:number,t:number,still:boolean)=>{
    const unit=Math.max(Math.min(f.w,f.h),Math.max(f.w,f.h)/2.8);
    const k=unit/f.lens;
    points.scale.set(k,k,1);
    const count=points.geometry.getAttribute('position').count;
    points.geometry.setDrawRange(0,Math.round(count*clamp((unit/940)**1.35,.25,1)));
    scale.value=clamp(dpr*Math.sqrt(unit/900),.94,2.3);
    age.value=still?0:t;
    const dx=p&&!still?clamp(.5-p.x/f.w,-.5,.5):0;
    const dy=p&&!still?clamp(p.y/f.h-.5,-.5,.5):0;
    // Moving a single cloud of 3D points produces depth-dependent parallax.
    points.position.set(
      k*(.24*panX.follow(dx,dt,4.8,still)+.21*Math.sin(age.value*.091)),
      k*(.24*panY.follow(dy,dt,4.8,still)+.14*Math.sin(age.value*.127)),
      eye
    );
  };
}
