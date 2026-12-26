import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { flatPanel, tube } from './crt';
import { atelierPicture, studioTexture } from './artwork';
import { rainSheet, seaSurface } from './atelier-weather';
import { cabinetId, inRoom, labDesk, root, setNumber, shotIndex, stageURL } from './shots';
import { radioLED } from './radio-led';
import { radioScope } from './radio-scope';
import { dialRotor, fingerFinish } from './radio-tuning';
import { microphone } from './microphone';
import { audioRack } from './lab-audio';
import { deskReceiver, drawerKey } from './desk-motion';
import { receiver,type Motion } from './prop-motion';

export const studioId=shotIndex(11);
export const atelierId=shotIndex(16);
export const number = (i:number)=>String(i+1).padStart(2,'0');

type XYZ = [number,number,number];
type Source = {type:string, position:XYZ, direction:XYZ, color:XYZ, power:number, angle:number, feather:number, size:number, height:number};
type View = {position:XYZ, rotation:[number,number,number,number], lens:number, width:number, shiftY?:number};
type Rig = {views:View[], lights:Source[], distance:number, box?:{scale:number,position:XYZ}};
type Cache = {vp:T.Matrix4, map:T.Texture, depth:T.DepthTexture, target:T.WebGLRenderTarget};
type Batch = {geos:T.BufferGeometry[], mat:T.MeshStandardMaterial, display:boolean, dial?:'cap'|'finger'|'rim'};
type InteractiveMaterial = {
  mat:T.MeshStandardMaterial;
  display:boolean;
  painting:boolean;
  card:boolean;
  drawerHome?:T.Matrix4;
};

// Secondary cameras are baked with a wider lens. Always use their own intrinsics
// and the size of the actual render, including the VHS camera's different gate.
function capture(renderer:T.WebGLRenderer,scene:T.Scene,view:View,map:T.Texture):Cache {
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
  const {width,height}=map.image as HTMLImageElement;
  const aspect=width/height;
  const camera=new T.PerspectiveCamera(T.MathUtils.radToDeg(2*Math.atan(view.width/(2*view.lens*aspect))),aspect,.14,16);
  if(view.shiftY)camera.setViewOffset(width,height,0,-view.shiftY*width,width,height);
  camera.position.fromArray(view.position);
  camera.quaternion.fromArray(view.rotation).normalize();
  camera.updateMatrixWorld();
  const scale=Math.min(1,renderer.capabilities.maxTextureSize/width);
  const w=Math.round(width*scale),h=Math.round(height*scale);
  const depth=new T.DepthTexture(w,h,T.UnsignedIntType);
  const target=new T.WebGLRenderTarget(w,h,{depthTexture:depth, format:T.RedFormat});
  renderer.setRenderTarget(target);
  renderer.render(scene,camera);
  const vp=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  return {vp,map,depth,target};
}

// The captured distribution already includes AgX, soft shadows, indirect light
// and depth of field. Only the unobserved areas need reconstructed PBR lights.
function addLights(scene:T.Scene,rig:Rig,id:number) {
  const sky=new T.HemisphereLight(0xb7d4df,0x9b7b76,.36);
  scene.add(sky);
  const sources=[...rig.lights].sort((a,b)=>b.power-a.power);
  // Same shader layout for all scenes. Approximate large emitters as broad cones.
  for(let n=0;n<6;n++){
    const s=sources[n];
    const lamp=new T.SpotLight();
    lamp.intensity=0;
    if(s){
      lamp.position.fromArray(s.position);
      lamp.color.fromArray(s.color);
      lamp.target.position.fromArray(s.direction).add(lamp.position);
      const area=s.type==='AREA';
      lamp.angle=s.angle?s.angle/2:Math.PI/2;
      lamp.penumbra=s.feather??(area ? .98 : .02);
      lamp.intensity=s.power*(area ? .16 : .11);
      if(s.type==='POINT')lamp.target.position.copy(lamp.position).multiplyScalar(.25);
      lamp.distance=6;
    }
    scene.add(lamp,lamp.target);
  }
  if(setNumber(id)===10)scene.fog=new T.FogExp2(0x0d7d88,0);
}

const projectFunctions=`
  uniform sampler2D mainMap,negMap,posMap,mainZ,negZ,posZ;
  uniform float cacheEnabled,displayMask,revealBehind;
  uniform vec2 angles;
  varying vec4 primaryCoord,leftCoord,rightCoord;
  // Sample only the frontmost visible surface from each capture. Fwidth covers
  // oblique surfaces; the comparison is bounded so distant walls don't bleed.
  vec4 sampleView(vec4 coord,sampler2D tex,sampler2D zbuf){
    vec3 q=coord.xyz/coord.w*.5+.5;
    vec2 edge=smoothstep(vec2(0.),vec2(.009),min(q.xy,1.-q.xy));
    float slope=min(.00023,1.22*fwidth(q.z));
    float diff=q.z-texture2D(zbuf,q.xy).r;
    float lit=(1.-smoothstep(.000018+slope,.000055+slope,diff))*edge.x*edge.y*step(0.,coord.w);
    return vec4(texture2D(tex,q.xy).rgb,lit);
  }
`;

// Rebind three captures without rebuilding the scene or allocating additional samplers.
function projections(views:Cache[]){
  const uniforms={
    revealBehind:{value:0},
    mainVP:{value:views[0].vp},negVP:{value:views[1].vp},posVP:{value:views[2].vp},
    mainMap:{value:views[0].map},negMap:{value:views[1].map},posMap:{value:views[2].map},
    mainZ:{value:views[0].depth},negZ:{value:views[1].depth},posZ:{value:views[2].depth}
  };
  const set=(next:Cache[])=>{
    if(views===next)return;
    views=next;
    for(const [i,k] of (['main','neg','pos'] as const).entries()){
      uniforms[`${k}VP`].value=views[i].vp;
      uniforms[`${k}Map`].value=views[i].map;
      uniforms[`${k}Z`].value=views[i].depth;
    }
  };
  return {uniforms,set};
}
function project(mat:T.MeshStandardMaterial, projection:ReturnType<typeof projections>, enabled:{value:number}, angles:T.Vector2, display:boolean,painting:boolean,card:boolean,bay?:T.Texture,drawerHome?:T.Matrix4,cap?:{center:T.Vector3;recess:T.Vector3}) {
  mat.customProgramCacheKey=()=>(painting?'lit-canvas':card?'printed-card':'projected')+(bay?'-studio':'')+(drawerHome?'-drawer':cap?'-dial-cap':'');
  mat.onBeforeCompile=shader=>{
    if(bay)shader.uniforms.bayMap={value:bay};
    if(drawerHome)shader.uniforms.drawerHome={value:drawerHome};
    if(cap){
      shader.uniforms.recess={value:cap.recess};
      shader.uniforms.fillOffset={value:cap.center.clone().sub(cap.recess).setY(0)};
    }
    Object.assign(shader.uniforms,projection.uniforms,{
      cacheEnabled:enabled,angles:{value:angles},displayMask:{value:Number(display)}
    });
    shader.vertexShader=`
      ${bay?'varying float outdoor;':''}
      varying vec4 primaryCoord,leftCoord,rightCoord;
      uniform mat4 mainVP,negVP,posVP;
      ${drawerHome?'uniform mat4 drawerHome;':''}
      ${cap?'uniform vec3 recess, fillOffset; varying vec3 fromRecess; varying vec4 cleanCap;':''}
    `+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      vec4 world=${drawerHome?'drawerHome':'modelMatrix'}*vec4(transformed,1.);
      ${bay?'outdoor=step(2.5,-world.z);':''}
      primaryCoord=mainVP*world;
      ${cap?'fromRecess=world.xyz-recess; cleanCap=mainVP*(world+vec4(fillOffset,0.));':''}
      leftCoord=negVP*world;
      rightCoord=posVP*world;
    `);
    shader.fragmentShader=(bay?'varying float outdoor; uniform sampler2D bayMap;':'')+
      (cap?'varying vec3 fromRecess; varying vec4 cleanCap;':'')+projectFunctions+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 live=outgoingLight/(.94+max(vec3(0.),outgoingLight)*.93);
      vec4 center=sampleView(primaryCoord,mainMap,mainZ);
      vec4 neg=sampleView(leftCoord,negMap,negZ);
      vec4 pos=sampleView(rightCoord,posMap,posZ);
      float favor=smoothstep(-.109,.109,angles.x);
      float wL=neg.a*(1.-.96*favor),wR=pos.a*(.04+.96*favor);
      vec3 sides=(neg.rgb*wL+pos.rgb*wR)/max(.00001,wL+wR);
      vec3 fill=mix(live,sides,max(neg.a,pos.a));
      ${bay?`
        vec2 bayUV=.5+primaryCoord.xy/primaryCoord.w*(.5/1.6);
        vec3 exterior=texture2D(bayMap,bayUV).rgb;
        fill=mix(fill,exterior,outdoor*(1.-max(neg.a,pos.a)));
      `:''}
      float moved=max(revealBehind,smoothstep(0.,.024,length(angles)));
      float sideWeight=smoothstep(.015,.159,length(angles*vec2(1.,.65)))*.58;
      sideWeight*=mix(neg.a,pos.a,favor);
      float weight=mix(1.,center.a,moved)*(1.-sideWeight);
      // The baked panel shows the original 25 mm finger recess. Fill just
      // that footprint from adjacent metal, keeping the reflection stationary.
      ${cap?`
        float hole=1.-smoothstep(.024,.033,length(fromRecess));
        vec3 metal=texture2D(mainMap,.5+.5*cleanCap.xy/cleanCap.w).rgb;
        fill=mix(fill,metal,hole);
        center.rgb=mix(center.rgb,metal,hole);
      `:''}
      outgoingLight=mix(live,mix(fill,center.rgb,weight),cacheEnabled);
      ${card?'outgoingLight*=mix(vec3(1.),texture2D(map,vMapUv).rgb,cacheEnabled);':''}
      ${painting?`
        // Neutral cloth capture supplies contact shadows and the room's colour.
        // Fit the pigment to the display-referred light without lighting it twice.
        vec3 dye=texture2D(map,vMapUv).rgb;
        vec2 weave=vMapUv*vec2(816.,459.);
        float fibre=sin(weave.x*6.283)*sin(weave.y*6.283);
        float attenuation=1.-smoothstep(.23,.67,max(fwidth(weave.x),fwidth(weave.y)));
        vec3 reflectance=.036+1.02*pow(dye,vec3(.82));
        outgoingLight*=mix(vec3(1.),reflectance*(1.+.063*fibre*attenuation),cacheEnabled);
      `:''}
      #include <opaque_fragment>
      gl_FragColor.a=displayMask;
    `);
  };
}

// Match the two large reflected sources in the desk render at close range.
// These soft boxes travel with the lens, so the glaze keeps its highlights
// as the prop leaves the pool of lamplight.
function deskFinish(source:T.MeshStandardMaterial){
  const mat=source.clone();
  mat.customProgramCacheKey=()=> 'desk-finish';
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 eyeDir=normalize(vViewPosition);
      vec3 reflectedDir=reflect(-eyeDir,normal);
      float edge=pow(1.-clamp(dot(eyeDir,normal),0.,1.),3.);
      float amber=max(dot(normal,normalize(vec3(-.67,.51,.47))),0.);
      float cyan=max(dot(normal,normalize(vec3(-.88,.13,-.41))),0.);
      float gloss=1.-roughnessFactor;
      float strip=(reflectedDir.x+.71)/(.045+.26*roughnessFactor);
      float sheen=exp(-strip*strip)*smoothstep(.0,.5,reflectedDir.z);
      vec3 fill=vec3(.30,.265,.25)+amber*vec3(.83,.63,.39)+cyan*vec3(.02,.47,.5);
      outgoingLight=.68*outgoingLight+diffuseColor.rgb*fill
        +gloss*gloss*sheen*vec3(1.25,1.03,.71)
        +gloss*edge*mix(vec3(.36,.22,.12),vec3(.03,.53,.59),cyan);
      outgoingLight=outgoingLight/(.93+.56*max(outgoingLight,vec3(0.)));
      #include <opaque_fragment>
      gl_FragColor.a=0.;`);
  };
  return mat;
}

// At the fixed eye point the three views agree on depth. Use one shared,
// unlit shader for the whole room. No need for six live lights or depth reads
// until the artist moves the eye with the orbit control.
function roomSurface(front:Cache,corner:Cache,right:Cache,lit?:T.Texture){
  return new T.ShaderMaterial({
    side:T.DoubleSide,
    uniforms:{a:{value:front.vp},b:{value:corner.vp},c:{value:right.vp},
      front:{value:front.map},corner:{value:corner.map},right:{value:right.map},
      night:{value:false},lit:{value:lit??front.map},cleared:{value:new T.Vector4(2,2,3,3)}},
    vertexShader:`
      uniform mat4 a,b,c;
      varying vec4 f,m,r;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        f=a*p;m=b*p;r=c*p;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`
      uniform sampler2D front,corner,right,lit;
      uniform bool night;
      uniform vec4 cleared;
      varying vec4 f,m,r;
      vec2 projected(vec4 p){return p.xy/max(.00001,p.w)*.5+.5;}
      void main(){
        vec2 l=projected(f),h=projected(r);
        vec3 color=texture2D(corner,projected(m)).rgb;
        vec2 gap=min(l-cleared.xy,cleared.zw-l);
        float reveal=smoothstep(-.014,0.,min(gap.x,gap.y));
        vec3 desk=mix(texture2D(lit,l).rgb,texture2D(front,l).rgb,reveal);
        // Keep the outer picture frame out of the neighbouring cabinet view.
        if(night)color*=vec3(.006,.013,.029);
        color=mix(color,desk,1.-smoothstep(.985,1.,l.x));
        color=mix(color,texture2D(right,h).rgb,smoothstep(0.,.015,h.x));
        gl_FragColor=vec4(color,0.);
      }`
  });
}

// Anchor the Cycles fabric lighting to the first pose, then let Three animate the
// exported shape keys. The room capture underneath never includes the curtains.
function drapery(mesh:T.Mesh,layer:T.Texture,view:T.Matrix4,enabled:{value:number}){
  const p=new T.Vector3();
  const rest=new T.BufferAttribute(new Float32Array(mesh.geometry.attributes.position.count*3),3);
  for(let i=0;i<rest.count;i++){
    mesh.getVertexPosition(i,p);
    rest.setXYZ(i,p.x,p.y,p.z);
  }
  mesh.geometry.setAttribute('rest',rest);
  layer.colorSpace=T.SRGBColorSpace;
  const mat=(mesh.material as T.MeshStandardMaterial).clone();
  mat.side=T.DoubleSide;
  mat.customProgramCacheKey=()=>'studio-cloth';
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{fabric:{value:layer},eye:{value:view},cached:enabled});
    shader.vertexShader='attribute vec3 rest; varying vec4 ref; uniform mat4 eye;\n'+shader.vertexShader
      .replace('#include <project_vertex>',`#include <project_vertex>
        ref=eye*modelMatrix*vec4(rest,1.);`);
    shader.fragmentShader='varying vec4 ref; uniform sampler2D fabric; uniform float cached;\n'+shader.fragmentShader
      .replace('#include <opaque_fragment>',`
        outgoingLight=mix(outgoingLight,texture2D(fabric,.5+.5*ref.xy/ref.w).rgb,cached);
        #include <opaque_fragment>
        gl_FragColor.a=0.;`);
  };
  mesh.material=mat;
}

export async function loadStage(renderer:T.WebGLRenderer,id:number,clock:{value:number},screen:HTMLCanvasElement,note?:HTMLCanvasElement) {
  const room=inRoom(id);
  const atelier=id===atelierId;
  const lab=labDesk(id);
  const glass=lab?new T.Vector2(.755,.595):new T.Vector2(.792,.586);
  const dir=root(room?0:id);
  const texture=new T.TextureLoader();
  const getRig=async(folder:string)=>{
    const res=await fetch(folder+'rig.json');
    if(!res.ok)throw Error('灯光文件读取失败');
    return res.json() as Promise<Rig>;
  };
  const [model,rig,painting,bay,rightRig,corner,rest,night,...maps]=await Promise.all([
    new GLTFLoader().loadAsync(stageURL(id)),
    getRig(dir),
    id===studioId?studioTexture(dir):undefined,
    id===studioId?texture.loadAsync(dir+'bay.webp'):undefined,
    room?getRig(root(cabinetId)):undefined,
    room?texture.loadAsync(dir+'corner.webp'):undefined,
    room?texture.loadAsync(dir+'desk-lit.webp'):undefined,
    room?Promise.all(['lit','clear','left','right'].map(name=>texture.loadAsync(dir+'night-'+name+'.webp'))):undefined,
    ...(room?['desk-clear','desk-left','desk-right']:[id===studioId?'canvas-light':atelier?'room':'main','left','right']).map(name=>texture.loadAsync(dir+name+'.webp')),
    ...(atelier?['velvet','voile','water'].map(name=>texture.loadAsync(dir+name+'.webp')):[]),
    ...(room?['main','left','right'].map(name=>texture.loadAsync(root(cabinetId)+name+'.webp')):[])
  ]);
  const scene=new T.Scene();
  // Use the calibrated room view regardless of the camera order in the GLB.
  const camera=(model.cameras[0] as T.PerspectiveCamera).clone();
  if(room)camera.fov=T.MathUtils.radToDeg(2*Math.atan(rig.views[0].width/(2*rig.views[0].lens*camera.aspect)));
  camera.position.fromArray(rig.views[0].position);
  camera.quaternion.fromArray(rig.views[0].rotation).normalize();
  camera.near=.14;
  camera.far=16;
  camera.updateProjectionMatrix();
  const origin=camera.position.clone();
  const pose=camera.quaternion.clone();
  const rightPose=rightRig?new T.Quaternion().fromArray(rightRig.views[0].rotation).normalize():pose;
  const angles=new T.Vector2();
  const enabled={value:1};
  const groups=new Map<string,Batch>();
  const curtains=new T.Group();
  const drapes:T.Mesh[]=[];
  const rain:T.Mesh[]=[];
  let water:T.Mesh|undefined;
  const mixer=atelier?new T.AnimationMixer(curtains):undefined;
  const textures=new Set<T.Texture>();
  const interactive=new Map<string,T.Object3D[]>();
  const interactiveRoots:T.Object3D[]=[];
  const interactiveMaterials:InteractiveMaterial[]=[];
  const rack=lab?audioRack(scene,camera,textures):undefined;
  for(const tex of [rest,...night??[]]){
    if(tex){tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;textures.add(tex)}
  }
  if(painting)textures.add(painting);
  if(bay){bay.colorSpace=T.SRGBColorSpace;textures.add(bay)}
  type Panel=T.Mesh<T.BufferGeometry,T.ShaderMaterial>;
  let panel:Panel|undefined,cabinetPanel:Panel|undefined;
  let ink:T.CanvasTexture|undefined;
  const cabinetGlass=new T.Vector2();
  let facingCabinet=false;
  let standby:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>|undefined;
  let sheet:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial|T.MeshBasicMaterial>|undefined;
  let vellum:T.MeshStandardMaterial|undefined;
  let replacement:T.MeshBasicMaterial|undefined;
  let sticky:T.MeshStandardMaterial|undefined;
  let pencil:T.CanvasTexture|undefined;
  let radio:ReturnType<typeof radioLED>|undefined;
  let scope:ReturnType<typeof radioScope>|undefined;
  let card:T.MeshStandardMaterial|undefined;
  let flare:T.Vector3|undefined;
  if(rig.box){
    const box=model.scene.getObjectByName('Box_assembly');
    if(!box)throw Error('录像带模型缺少盒套组件');
    box.position.fromArray(rig.box.position);
    box.scale.setScalar(rig.box.scale);
  }
  model.scene.updateMatrixWorld(true);
  // The radio shell, tick marks and buttons stay in the static batches.
  // Keep the VFO pivot so its 78 parts can be batched in local space.
  const dial=lab?dialRotor(model.scene):undefined;
  if(dial)scene.add(dial.rotor);
  const micBody=model.scene.children.find(o=>o.userData.library_id==='M-026'||
    (setNumber(id)===7&&o.name==='Intercom'));
  const mic=micBody&&microphone(micBody);
  const micBase=micBody?.children.filter((o):o is T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>=>
    o instanceof T.Mesh&&o.material instanceof T.MeshStandardMaterial&&/^(PTT_base|Foot)\d*$/.test(o.name))??[];
  if(micBody&&mic){
    // Keep the button, its base and the status light out of the backdrop.
    // Preserve the original scale and the local vertical travel.
    const mount=new T.Group();
    mount.applyMatrix4(micBody.matrixWorld);
    mic.key.material=mic.key.material.clone();
    mount.add(mic.key,mic.lens,mic.halo);
    for(const base of micBase){
      base.material=base.material.clone();
      mount.add(base);
    }
    scene.add(mount);
    mount.updateMatrixWorld(true);
  }
  const bulb=room&&model.scene.getObjectByName('Lamp_luminous_face');
  const deskLamp=bulb?{off:false,adaptation:1}:undefined;
  const nightMode={value:0},homeLight={value:rest};
  let phoneCord:T.MeshStandardMaterial|undefined;
  // Scene props that have authored interaction metadata must stay as real
  // hierarchy nodes. Static scenery can remain batched, while these roots are
  // reparented into the live scene without changing their calibrated pose.
  const interactiveIds=new Set([
    'M-074','M-075','M-078','M-083','M-085','M-086','M-089','M-090','M-091',
    'M-092','M-096','M-101','M-102'
  ]);
  const isInteractiveRoot=(o:T.Object3D)=>{
    const data=o.userData as Record<string,unknown>;
    if(room){
      if(o.name==='Mug')return 'cup';
      if(o.name==='Sakura_calling_card')return 'card';
      const print=o.children.find(c=>c.userData.artwork?.startsWith('photo-'));
      if(print)return print.userData.artwork==='photo-1'?'photo1':'photo2';
    }
    if(room&&data.part==='drawer')return drawerKey(o);
    if(data.library_id==='M-078')return 'key';
    if(data.library_id==='M-085')return 'box';
    if(data.library_id==='M-086')return 'papers';
    if(data.library_id==='M-092')return 'easel';
    if(data.library_id==='M-096')return 'sketchbook';
    if(data.library_id==='M-102')return 'diary';
    // Keep only the authored target cell out of the 1,336 static book meshes.
    if(o.name.startsWith('Volume')&&data.column===7&&data.row===3)return 'book:x07-y03';
    if(interactiveIds.has(String(data.library_id)))return String(data.library_id);
    return undefined;
  };
  model.scene.traverse(o=>{
    const key=isInteractiveRoot(o);
    if(!key)return;
    if(interactiveRoots.some(root=>root===o||root.getObjectById(o.id)!==undefined))return;
    interactiveRoots.push(o);
    const list=interactive.get(key)??[];
    list.push(o);
    interactive.set(key,list);
  });
  for(const root of interactiveRoots){
    root.updateWorldMatrix(true,true);
    scene.attach(root);
    root.traverse(o=>{
      if(!(o instanceof T.Mesh))return;
      // These GLB nodes have been lifted out of the static batch. Keep the
      // existing controller's hit target and indicator wired to the motor.
      if(root.userData.library_id==='M-090'&&rack?.take(o)){
        o.visible=false;
        return;
      }
      const source=o.material;
      if(root.userData.library_id==='M-089'&&o.parent?.userData.part==='vinyl'&&!Array.isArray(source)){
        // Projected room lighting would pin the label to its start angle.
        const record=source.clone();
        record.emissive.copy(record.color).multiplyScalar(.21);
        record.emissiveIntensity=1;
        o.material=record;
        for(const p of Object.values(record))if(p instanceof T.Texture)textures.add(p);
        return;
      }
      // Keep the handles, labels and steel front registered to the closed
      // pose while the drawer slides out of the side wall.
      const drawerHome=room&&root.userData.part==='drawer'?o.matrixWorld.clone():undefined;
      if(Array.isArray(source)){
        o.material=source.map(m=>m.clone()) as T.MeshStandardMaterial[];
        for(const mat of o.material as T.MeshStandardMaterial[]){
          for(const p of Object.values(mat))if(p instanceof T.Texture)textures.add(p);
          interactiveMaterials.push({mat,drawerHome,display:false,painting:false,card:false});
        }
      }else{
        const mat=(source as T.MeshStandardMaterial).clone();
        if(room&&mat.userData.portable_tint&&mat.map){
          card=mat;
          mat.color.fromArray(mat.userData.portable_tint);
          mat.map.anisotropy=Math.min(16,renderer.capabilities.getMaxAnisotropy());
        }
        if(atelier&&o.userData.artwork==='painting'&&painting){
          mat.map=painting;
          sheet=o as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
          vellum=mat;
        }
        if(lab&&o.userData.surface==='tracing'){
          sheet=o as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
          vellum=mat;
        }
        o.material=mat;
        for(const p of Object.values(mat))if(p instanceof T.Texture)textures.add(p);
        interactiveMaterials.push({
          mat,drawerHome,
          display:false,
          painting:false,
          card:mat===card
        });
      }
    });
    // A transferred prop can be nested inside a movable container, such as
    // the M-078 key inside the M-085 archive binder. Expose the child alias
    // without reparenting it a second time.
    root.traverse(o=>{
      if(o===root)return;
      const key=isInteractiveRoot(o);
      if(!key)return;
      const list=interactive.get(key)??[];
      if(!list.includes(o))list.push(o);
      interactive.set(key,list);
    });
  }
  // Preserve the handset frame and morph targets separately from the static
  // material batches. Both rooms use the single-asset motion in local space.
  let setReceiver:Motion|undefined;
  const handsetMeshes=new Set<T.Mesh>();
  const liveHandset=new Map<T.Mesh,T.Material>();
  let receiverBody:T.Object3D|undefined;
  if(room||lab){
    const phone=model.scene.children.find(node=>node.userData.library_id==='M-008')??model.scene.getObjectByName('Wall_intercom');
    const handle=phone?.children.find(o=>o.userData.part==='receiver');
    const cord=phone?.children.find(o=>o.userData.part==='cord');
    if(phone&&handle&&cord instanceof T.Mesh){
      const mount=new T.Group();
      mount.applyMatrix4(phone.matrixWorld);
      const moving=handle.clone(),coil=cord.clone();
      receiverBody=moving;
      mount.add(moving,coil);scene.add(mount);
      for(const node of [handle,cord])node.traverse(n=>{if(n instanceof T.Mesh)handsetMeshes.add(n)});
      mount.traverse(n=>{
        if(n instanceof T.Mesh&&(!room||n!==coil))liveHandset.set(n,room?deskFinish(n.material):n.material);
      });
      const animate=room?deskReceiver(moving,coil):receiver(moving,coil);
      if(room){
        coil.material=phoneCord=new T.MeshStandardMaterial({color:0xb18a68,roughness:.43,side:T.DoubleSide});
        // The lens reserves alpha for the CRT. Avoid treating the cable
        // as phosphor and remove the daylight highlights on the night rig.
        phoneCord.onBeforeCompile=shader=>{
          shader.uniforms.nightMode=nightMode;
          shader.fragmentShader='uniform float nightMode;\n'+shader.fragmentShader
            .replace('#include <opaque_fragment>',`
              outgoingLight=mix(outgoingLight,diffuseColor.rgb*(.32+.22*normal.y),nightMode);
              #include <opaque_fragment>
              gl_FragColor.a=0.;`);
        };
        animate(0);
      }
      setReceiver=t=>{
        animate(t);
        const offHook=t>0;
        if(room)uncover(offHook?moving:undefined);
        // Recheck the capture depths to reveal the cradle under the receiver.
        projection.uniforms.revealBehind.value=Number(offHook&&!room);
        for(const [mesh,mat] of liveHandset)mesh.material=offHook?mat:batches.get(mesh)!;
      };
    }
  }
  model.scene.traverse(o=>{
    if(!(o instanceof T.Mesh))return;
    const mat=o.material as T.MeshStandardMaterial;
    for(const p of Object.values(mat))if(p instanceof T.Texture)textures.add(p);
    if(handsetMeshes.has(o))return;
    if(atelier&&o.userData.drape){drapes.push(o);return}
    if(atelier&&o.userData.rain_layer){rain.push(o);return}
    if(atelier&&o.userData.surface==='studio_sea'){
      water=new T.Mesh(o.geometry,mat);
      water.applyMatrix4(o.matrixWorld);
      scene.add(water);
      return;
    }
    if(rack?.take(o))return;
    if(o.userData.artwork==='painting'&&painting)mat.map=painting;
    if(mat.name==='Projector beam'||o.userData.name==='Aperture 5')flare=o.getWorldPosition(new T.Vector3());
    if(o.userData.surface==='lab_radio'||o.userData.screen==='Waterfall'){
      scope=radioScope(o.geometry);
      const glass=new T.Mesh(o.geometry,scope.material);
      glass.applyMatrix4(o.matrixWorld);
      textures.add(scope.map);
      scene.add(glass);
      return;
    }
    if(room&&o.userData.surface==='countdown'){
      const face=new T.Mesh(o.geometry,mat);
      face.userData=o.userData;
      face.applyMatrix4(o.matrixWorld);
      radio=radioLED(face,true,nightMode);
      scene.add(face);
      return;
    }
    if((lab&&o.userData.surface==='tracing')||(atelier&&o.userData.artwork==='painting')){
      vellum=mat.clone();
      sheet=new T.Mesh(o.geometry,vellum);
      sheet.applyMatrix4(o.matrixWorld);
      scene.add(sheet);
      return;
    }
    // M-024 ships with a placeholder raster. Only replace the tube in this
    // room, keeping the model catalogue and the other symbol screens intact.
    const archive=room&&o.parent?.userData.library_id==='M-024'&&o.userData.surface==='symbol';
    if(archive||(room&&o.userData.surface==='screen')||(lab&&(o.userData.surface==='lab_crt'||o.userData.surface==='catalogue'))||
       (atelier&&o.userData.surface==='studio_lcd')){
      const size=archive?cabinetGlass:glass;
      if(atelier||archive){
        o.geometry.computeBoundingBox();
        const bounds=o.geometry.boundingBox!.getSize(new T.Vector3());
        size.set(bounds.x,bounds.y);
      }
      // Both Room monitors sample the same texture, including while turning.
      ink??=new T.CanvasTexture(screen);
      textures.add(ink);
      const shader=atelier?flatPanel(ink):tube(clock,ink,size,room);
      const face=new T.Mesh(o.geometry,shader);
      face.applyMatrix4(o.matrixWorld);
      scene.add(face);
      if(archive)cabinetPanel=face;
      else panel=face;
      if(lab){
        standby=new T.Mesh(o.geometry,mat.clone());
        standby.applyMatrix4(o.matrixWorld);
        scene.add(standby);
        face.visible=false;
      }
      return;
    }
    const display=!!((o.userData.screen && setNumber(id)!==2)||o.userData.surface==='screen');
    const onDial=dial?.part(o);
    const g=o.geometry.clone().applyMatrix4(onDial?o.matrix:o.matrixWorld);
    // The source objects stay editable. Merge static meshes only in this viewer.
    const isNote=lab&&o.userData.surface==='lab_note';
    const key=mat.uuid+Number(display)+Object.keys(g.attributes).sort().join()+(g.index?'i':'n')+(isNote?'-note':onDial??'');
    if(!groups.has(key)){
      const copy=mat.clone();
      if(isNote&&note){
        sticky=copy;
        pencil=new T.CanvasTexture(note);
        pencil.flipY=false;
        pencil.colorSpace=T.SRGBColorSpace;
        pencil.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
        textures.add(pencil);
        copy.map=pencil;
      }
      if((room||atelier)&&mat.userData.portable_tint&&mat.map){
        if(room)card=copy;
        copy.color.fromArray(mat.userData.portable_tint);
        mat.map.anisotropy=Math.min(16,renderer.capabilities.getMaxAnisotropy());
      }
      groups.set(key,{geos:[],mat:copy,display,dial:onDial});
    }
    groups.get(key)!.geos.push(g);
  });
  const batches=new Map<T.Mesh,T.MeshStandardMaterial>();
  const movingParts=new Map<T.Mesh,T.MeshStandardMaterial>();
  for(const [mesh,original] of liveHandset){
    const cached=(original as T.MeshStandardMaterial).clone();
    mesh.material=cached;
    movingParts.set(mesh,cached);
    batches.set(mesh,cached);
  }
  for(const {geos,mat,dial:onDial} of groups.values()){
    const geo=mergeGeometries(geos);
    if(!geo)throw Error('网格合并失败');
    if(onDial==='finger')fingerFinish(mat,geo);
    const batch=new T.Mesh(geo,mat);
    batches.set(batch,mat);
    batch.name=mat.name;
    (onDial?dial!.rotor:scene).add(batch);
    geos.forEach(g=>g.dispose());
  }
  const depthMaterial=new T.MeshBasicMaterial({colorWrite:false,side:T.DoubleSide});
  scene.overrideMaterial=depthMaterial;
  const old=renderer.getRenderTarget();
  // The clean plates were baked without the portable objects or the handset.
  const loose=room?[...interactiveRoots,...liveHandset.keys()]:[];
  for(const o of loose)o.visible=false;
  const caches=maps.slice(0,3).map((m,i)=>capture(renderer,scene,rig.views[i],m));
  for(const o of loose)o.visible=true;
  const right=rightRig?maps.slice(3).map((m,i)=>capture(renderer,scene,rightRig.views[i],m)):[];
  const mid=corner?capture(renderer,scene,{
    position:rig.views[0].position,rotation:pose.clone().slerp(rightPose,.5).toArray(),
    width:36,lens:18
  },corner):undefined;
  const fixed=mid?roomSurface(caches[0],mid,right[0],rest):undefined;
  const projection=projections(caches);
  // Day and night share geometry, camera transforms and the same depth buffers.
  const dayProps=rest?[{...caches[0],map:rest},...caches.slice(1)]:caches;
  const nightRoom=night?caches.map((cache,i)=>({...cache,map:night[i+1]})):caches;
  const nightProps=night?[{...nightRoom[0],map:night[0]},...nightRoom.slice(1)]:dayProps;
  const atRest=rest?projections(dayProps):projection;
  // This wall has its own cameras. Never sample the desk (day or night)
  // for drawers, even halfway through the turn between the two screens.
  const archiveProps=right.length?projections(right):atRest;
  if(right.length)archiveProps.uniforms.revealBehind.value=1;
  renderer.setRenderTarget(old);
  scene.overrideMaterial=null;
  depthMaterial.dispose();
  if(mixer){
    if(water){
      textures.add(maps[5]);
      water.material=seaSurface(maps[5],caches[0].vp,clock);
    }
    for(const mesh of rain){
      mesh.material=rainSheet(mesh.userData.rain_layer,clock);
      scene.attach(mesh);
    }
    for(const mesh of drapes){
      const layer=maps[mesh.userData.drape.endsWith('velvet')?3:4];
      textures.add(layer);
      drapery(mesh,layer,caches[0].vp,enabled);
      curtains.attach(mesh);
    }
    scene.add(curtains);
    for(const clip of model.animations)mixer.clipAction(clip).play();
  }
  addLights(scene,rig,id);
  // The cap and ridged rim stay lit from the fixed sources in the Lab.
  for(const {mat,display,dial:onDial} of groups.values()){
    if(onDial==='finger')continue;
    project(mat,projection,enabled,angles,display,!!painting&&mat.map===painting,mat===card||mat===sticky,bay,
      undefined,onDial==='cap'?dial?.capFill:undefined);
  }
  if(mic){
    project(mic.key.material,atRest,enabled,angles,false,false,false,undefined,mic.key.matrixWorld.clone());
    for(const base of micBase){
      project(base.material,atRest,enabled,angles,false,false,false);
      // In all three captures the raised key covers some of the socket
      // and the foot of the stem. Relight only this strip in local space.
      const mat=base.material;
      const offset=base.position.clone().sub(mic.key.position);
      const compile=mat.onBeforeCompile;
      mat.customProgramCacheKey=()=> 'mic-plinth';
      mat.onBeforeCompile=(shader,renderer)=>{
        compile.call(mat,shader,renderer);
        shader.uniforms.keyOffset={value:offset};
        shader.vertexShader='uniform vec3 keyOffset; varying vec3 underKey;\n'+shader.vertexShader.replace(
          '#include <project_vertex>','#include <project_vertex>\nunderKey=transformed+keyOffset;');
        shader.fragmentShader='varying vec3 underKey;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
          float width=1.-smoothstep(.078,.099,abs(underKey.x));
          float depth=1.-smoothstep(.009,.019,abs(underKey.y));
          float occlusion=smoothstep(.047,.074,abs(underKey.x))*.33+.67;
          vec3 plinth=(vec3(.002,.018,.028)+.48*live)*occlusion;
          outgoingLight=mix(outgoingLight,plinth,width*depth*cacheEnabled);
          #include <opaque_fragment>
        `);
      };
    }
  }
  for(const mat of movingParts.values())project(mat,atRest,enabled,angles,false,false,false);
  for(const item of interactiveMaterials)
    project(item.mat,item.drawerHome?archiveProps:atRest,enabled,angles,item.display,item.painting,item.card,bay,item.drawerHome);
  if(standby)project(standby.material,projection,enabled,angles,true,false,false);
  if(vellum)project(vellum,projection,enabled,angles,false,false,false);
  function setInput(active:boolean){
    if(!standby||!panel)return;
    standby.visible=!active;
    panel.visible=active;
  }
  function replaceSheet(bitmap:HTMLCanvasElement){
    if(!sheet)return;
    if(!replacement){
      const tex=new T.CanvasTexture(bitmap);
      tex.flipY=false;
      tex.colorSpace=T.SRGBColorSpace;
      tex.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
      textures.add(tex);
      replacement=new T.MeshBasicMaterial({map:tex,toneMapped:false});
      replacement.customProgramCacheKey=()=>atelier?'studio-picture':'tracing-sheet';
      replacement.onBeforeCompile=shader=>{
        if(atelier){
          // A new picture replaces the Cycles pass. Reproject the easel lamp
          // in world space so the light stays on the paper as the eye moves.
          const lamp=rig.lights.find(s=>s.type==='SPOT');
          const outer=Math.cos((lamp?.angle??Math.PI)/2);
          Object.assign(shader.uniforms,{
            lampOrigin:{value:new T.Vector3(...(lamp?.position??[0,0,0]))},
            lampAxis:{value:new T.Vector3(...(lamp?.direction??[0,-1,0]))},
            lampColor:{value:lamp?new T.Vector3(...lamp.color).multiplyScalar(lamp.power*.012):new T.Vector3()},
            lampCone:{value:new T.Vector2(outer,outer+(1-outer)*Math.max(.001,lamp?.feather??1))}
          });
          shader.vertexShader='varying vec3 paperWorld;\n'+shader.vertexShader.replace('#include <project_vertex>',`
            #include <project_vertex>
            paperWorld=(modelMatrix*vec4(transformed,1.)).xyz;`);
          shader.fragmentShader=`
            varying vec3 paperWorld;
            uniform vec3 lampOrigin,lampAxis,lampColor;
            uniform vec2 lampCone;
          `+shader.fragmentShader.replace('#include <opaque_fragment>',`
            vec2 border=min(vMapUv,1.-vMapUv);
            float edge=.82+.18*smoothstep(0.,.014,min(border.x,border.y));
            vec3 ray=paperWorld-lampOrigin;
            float cone=smoothstep(lampCone.x,lampCone.y,dot(normalize(ray),lampAxis));
            vec3 light=vec3(.56,.63,.69)+lampColor*cone/max(.01,dot(ray,ray));
            outgoingLight=(.006+diffuseColor.rgb*light)*edge;
            #include <opaque_fragment>
            gl_FragColor.a=0.;`);
          return;
        }
        // A replacement inherits the opal panel falloff, but keeps its own inks.
        shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
          #include <map_fragment>
          vec2 span=abs(vMapUv-.5);
          float contact=1.-.34*smoothstep(.469,.5,max(span.x,span.y));
          float panel=1.-.69*smoothstep(.13,.72,distance(vMapUv,vec2(.49,.47)));
          vec3 transmitted=diffuseColor.rgb*(2.44*panel*contact);
          diffuseColor.rgb=.011+transmitted/(1.+transmitted*.79);
        `).replace('#include <opaque_fragment>','#include <opaque_fragment>\ngl_FragColor.a=0.;');
      };
    }else{
      replacement.map!.image=bitmap;
      replacement.map!.needsUpdate=true;
    }
    sheet.material=replacement;
  }
  const restored=atelier&&atelierPicture();
  if(restored)replaceSheet(restored);
  const wire=new T.MeshBasicMaterial({color:0x7bcac9,wireframe:true});
  const rotation=new T.Quaternion();
  const delta=new T.Euler(0,0,0,'YXZ');
  const heading=new T.Quaternion(),center=new T.Vector3();
  // Only uncover the part of the clean plate behind the lifted assembly.
  // The shadows of neighbouring props remain in the full-resolution plate.
  const reveals=new Map<T.Object3D,T.Vector4>();
  const restPositions=new Map<T.Object3D,T.Vector3>();
  if(fixed){
    for(const obj of receiverBody?[...interactiveRoots,receiverBody]:interactiveRoots){
      const bounds=new T.Box3().setFromObject(obj,true).applyMatrix4(caches[0].vp);
      const {min,max}=bounds;
      restPositions.set(obj,obj.position.clone());
      reveals.set(obj,new T.Vector4(.5*min.x+.495,.5*min.y+.472,.5*max.x+.505,.5*max.y+.51));
    }
  }
  // Freeze the original projection in each mesh's local space. Fade out
  // that lighting over the first few centimetres of travel in either direction.
  const lifted={value:0},travelDistance={value:0};
  let movingRoot:T.Object3D|undefined;
  const home=new T.Vector3();
  function uncover(root?:T.Object3D){
    if(movingRoot===root||!fixed)return;
    movingRoot=root;
    const mask=root&&reveals.get(root);
    if(mask&&root){
      fixed.uniforms.cleared.value.copy(mask);
      home.copy(restPositions.get(root)!);
    }else fixed.uniforms.cleared.value.set(2,2,3,3);
  }
  function pickup(mat:T.Material,mesh:T.Mesh,ink=false){
    if(!rest)return mat;
    mesh.updateWorldMatrix(true,false);
    const uv=new T.Matrix4().multiplyMatrices(caches[0].vp,mesh.matrixWorld);
    const compile=mat.onBeforeCompile;
    mat.customProgramCacheKey=()=>ink?'paper-lift':'desk-lift';
    mat.onBeforeCompile=(shader,renderer)=>{
      compile.call(mat,shader,renderer);
      Object.assign(shader.uniforms,{homeVP:{value:uv},homeLight,nightMode,lifted,travelDistance});
      shader.vertexShader='uniform mat4 homeVP; varying vec4 resting;\n'+shader.vertexShader
        .replace('#include <project_vertex>',`
          #include <project_vertex>
          resting=homeVP*vec4(position,1.);`);
      shader.fragmentShader='uniform sampler2D homeLight; uniform float nightMode,lifted,travelDistance; varying vec4 resting;\n'+shader.fragmentShader
        .replace('#include <opaque_fragment>',`
          vec3 seated=texture2D(homeLight,.5+.5*resting.xy/resting.w).rgb;
          ${ink?`
            seated*=texture2D(map,vMapUv).rgb;
            outgoingLight*=mix(vec3(1.,.979,.945),vec3(.9,.87,.852),vMapUv.x*.56+vMapUv.y*.44);
          `:''}
          // A prop is close to the phosphor when held up for inspection.
          vec3 spill=mix(vec3(.036,.061,.11),vec3(.13,.25,.37),smoothstep(.15,1.25,travelDistance));
          outgoingLight=mix(seated,outgoingLight*mix(vec3(1.),spill,nightMode),lifted);
          #include <opaque_fragment>
          gl_FragColor.a=0.;`);
    };
    return mat;
  }
  if(rest)for(const [mesh,mat] of liveHandset)pickup(mat,mesh);
  let returnPrint:(()=>void)|undefined;
  function setInteractiveLive(active:boolean,object?:T.Object3D){
    if(!active||object)uncover(active?object:undefined);
    if(!active||object){returnPrint?.();returnPrint=undefined}
    if(!active||!object)return;
    // Moving props must carry their own UVs, never the image of the wall
    // behind them. Keep the entire GLB hierarchy including backing and trim.
    const saved=new Map<T.Mesh,T.Material|T.Material[]>();
    const portable=(src:T.MeshStandardMaterial,mesh:T.Mesh)=>{
      if(src===card||mesh.userData.artwork?.startsWith('photo-')){
        return pickup(new T.MeshBasicMaterial({
          map:src.map,color:src===card?src.color:new T.Color(.93,.89,.81),
          side:T.DoubleSide,toneMapped:false
        }),mesh,src===card);
      }
      if(room)return pickup(deskFinish(src),mesh);
      const mat=src.clone();
      mat.emissive.copy(src.color).multiplyScalar(.18);
      mat.emissiveMap=src.map;
      mat.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
          outgoingLight=outgoingLight/(.93+.65*max(outgoingLight,vec3(0.)));
          #include <opaque_fragment>
          gl_FragColor.a=0.;`);
      };
      return mat;
    };
    object.traverse(node=>{
      if(!(node instanceof T.Mesh))return;
      const src=node.material;
      saved.set(node,src);
      node.material=Array.isArray(src)?src.map(m=>portable(m,node)):portable(src,node);
    });
    returnPrint=()=>{
      for(const [mesh,original] of saved){
        for(const mat of [mesh.material].flat())mat.dispose();
        mesh.material=original;
      }
    };
  }
  function frame(yaw:number,pitch:number,zoom:number,u:number,v:number,turn:number){
    mixer?.setTime(clock.value);
    // The Cycles pass for shot 10 already includes the volume.
    if(scene.fog instanceof T.FogExp2)scene.fog.density=enabled.value ? 0 : .24;
    angles.set(yaw,pitch);
    rotation.setFromEuler(delta.set(-pitch,yaw,0,'YXZ'));
    const side=room&&turn===1;
    facingCabinet=room&&turn>=.5;
    const off=!!deskLamp?.off;
    projection.set(side?right:off?nightRoom:caches);
    if(fixed){
      // Live projection keeps the baked room surface from leaving a ghost
      // behind while a movable prop is lifted or transferred.
      const seated=!yaw&&!pitch&&enabled.value;
      if(night&&nightMode.value!==Number(off)){
        nightMode.value=Number(off);
        fixed.uniforms.night.value=off;
        atRest.set(off?nightProps:dayProps);
        fixed.uniforms.front.value=off?night[1]:caches[0].map;
        fixed.uniforms.lit.value=homeLight.value=off?night[0]:rest;
        phoneCord?.color.setHex(off?0x273941:0xb18a68);
      }
      if(movingRoot){
        travelDistance.value=movingRoot.position.distanceTo(home);
        lifted.value=seated?T.MathUtils.smoothstep(travelDistance.value,0,.112):1;
      }
      for(const [mesh,mat] of batches)
        if(!liveHandset.has(mesh))mesh.material=seated?fixed:mat;
    }
    heading.slerpQuaternions(pose,rightPose,room?turn:0);
    const distance=side?rightRig!.distance:rig.distance;
    center.set(0,0,-distance).applyQuaternion(heading).add(origin);
    camera.quaternion.copy(heading).multiply(rotation);
    camera.position.set(0,0,distance).applyQuaternion(camera.quaternion).add(center);
    const {width:w,height:h}=maps[0].image;
    let shift=(rig.views[0].shiftY??0)*w;
    if(rightRig){
      const view=rightRig.views[0];
      camera.zoom=T.MathUtils.lerp(1,view.lens/rig.views[0].lens,turn);
      shift=T.MathUtils.lerp(shift,(view.shiftY??0)*w,turn);
    }
    camera.setViewOffset(w,h,w*u,h*v-shift,w/zoom,h/zoom);
    camera.updateMatrixWorld();
  }
  function dispose(){
    returnPrint?.();returnPrint=undefined;
    for(const mat of new Set(liveHandset.values()))mat.dispose();
    mixer?.stopAllAction();
    mixer?.uncacheRoot(curtains);
    if(replacement)vellum?.dispose();
    for(const [mesh,mat] of batches)mesh.material=mat;
    fixed?.dispose();
    for(const c of [...caches,...right,...mid?[mid]:[]]){c.target.dispose();c.map.dispose()}
    scene.traverse(o=>{
      if(o instanceof T.Mesh){o.geometry.dispose();for(const mat of [o.material].flat())mat.dispose()}
    });
    for(const t of textures){t.dispose();if(t.image instanceof ImageBitmap)t.image.close()}
    wire.dispose();
  }
  const ray=new T.Raycaster();
  function screenPoint(x:number,y:number){
    const face=facingCabinet?cabinetPanel:panel;
    const size=facingCabinet?cabinetGlass:glass;
    if(!face||scene.overrideMaterial)return;
    ray.setFromCamera(new T.Vector2(2*x-1,1-2*y),camera);
    const hit=ray.intersectObject(face,false)[0];
    if(!hit)return;
    if(atelier&&hit.uv)return {x:hit.uv.x,y:hit.uv.y};
    const p=face.worldToLocal(hit.point);
    const u=p.x/size.x,v=-p.y/size.y;
    const curve=atelier?1:1+(room?.062:.104)*(u*u+v*v);
    return {x:.5+u*curve,y:.5+v*curve};
  }
  function caretPoint(x:number,y:number){
    const face=facingCabinet?cabinetPanel:panel;
    const size=facingCabinet?cabinetGlass:glass;
    if(!face)return;
    const u=x-.5,v=.5-y;
    const curve=atelier?1:1+(room?.062:.104)*(u*u+v*v);
    const p=face.localToWorld(new T.Vector3(size.x*u/curve,size.y*v/curve,0)).project(camera);
    return {x:p.x*.5+.5,y:.5-p.y*.5};
  }
  function refreshScreen(progress:number){
    for(const face of [panel,cabinetPanel]){
      if(!face)continue;
      const {sweep,rollStart}=face.material.uniforms;
      sweep.value=progress>=1?-1:progress;
      if(room&&progress>=1)rollStart.value=clock.value;
    }
  }
  function invalidateScreen(){
    if(ink)ink.needsUpdate=true;
  }
  function reprint(bitmap:HTMLCanvasElement){
    if(!card)return;
    const tex=new T.CanvasTexture(bitmap);
    tex.flipY=false;
    tex.colorSpace=T.SRGBColorSpace;
    tex.anisotropy=Math.min(16,renderer.capabilities.getMaxAnisotropy());
    if(card.map instanceof T.CanvasTexture){textures.delete(card.map);card.map.dispose()}
    textures.add(tex);
    card.map=tex;
  }
  function invalidateNote(){if(pencil)pencil.needsUpdate=true}
  const setReceiverMotion=(amount:number)=>setReceiver?.(amount);
  return {id,scene,camera,frame,enabled,wire,flare,dispose,refreshScreen,screenPoint,caretPoint,invalidateScreen,painting,reprint,radio,scope,turnDial:dial?.turn,pressMic:mic?.set,
    setInput,invalidateNote,replaceSheet,rack,setReceiver,setReceiverMotion,setInteractiveLive,interactive,deskLamp};
}
export type Stage=Awaited<ReturnType<typeof loadStage>>;

