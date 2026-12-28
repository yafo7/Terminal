import * as T from 'three';
import { propSurface } from './prop-surface.ts';
import { sceneTarget } from './optics';
import { warmWall } from './walk';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TracingLight } from './tracing-light';
import { tracingPrint } from './tracing-print';
import { barTexture,gamePrint,gameHeader,gameStrip } from './print-emulsion';
import {paperAge} from './paper-age';
import { PUZZLE_CONFIG as puzzle } from './puzzleConfig';
import { BookshelfView } from './bookshelf-view';
import { shelfFinish } from './shelf-finish';
import {batchTrim,shelfColumns} from './geometry-batches';
import { surfaceLighting } from './surface-light';
import { shelfNotebook } from './shelf-notebook';
import { shelfVolumes } from './shelf-volumes';
import { flatPanel, tube } from './crt';
import { studioTexture, portfolioPicture, loadPuzzleArt } from './artwork';
import { studioDesk } from './studio-desk';
import { archiveAlbum,archiveDiary } from './archive-painting';
import { preparePages } from './sonnet-pages';
import { ArchiveLock } from './archive-lock';
import { assetRoot } from './asset-root';
import { studioRadio } from './studio-radio';
import { rainSheet, seaSurface } from './atelier-weather';
import { cabinetId, inRoom, labDesk, labTable, root, setNumber, shotIndex, stageURL } from './shots';
import { radioLED } from './radio-led';
import { radioScope } from './radio-scope';
import { bandPilot, dialRotor, fingerFinish } from './radio-tuning';
import { microphone } from './microphone';
import { audioRack } from './lab-audio';
import { labelDrawers } from './drawer-labels';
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
  const {width,height}=map.image as HTMLImageElement|ImageBitmap;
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
  uniform vec4 revealRect;
  uniform vec2 angles;
  varying vec4 primaryCoord,leftCoord,rightCoord;
  // A filtered colour texel covers more than one depth texel. Discard the
  // *whole* footprint at a foreground silhouette, including the soft Cycles
  // edge. Checking its centre alone paints the foreground onto the back wall.
  float nearDepth(sampler2D zbuf,vec2 uv,vec2 r){
    vec2 other=vec2(r.x,-r.y);
    return min(min(textureLod(zbuf,uv+r,0.).r,textureLod(zbuf,uv-r,0.).r),
               min(textureLod(zbuf,uv+other,0.).r,textureLod(zbuf,uv-other,0.).r));
  }
  vec4 sampleView(vec4 coord,sampler2D tex,sampler2D zbuf){
    vec3 q=coord.xyz/max(coord.w,.0001)*.5+.5;
    vec2 edge=smoothstep(vec2(0.),vec2(.028,.048),min(q.xy,1.-q.xy));
    vec2 dx=dFdx(q.xy),dy=dFdy(q.xy);
    vec2 radius=1.45/vec2(textureSize(zbuf,0))+.45*min(abs(dx)+abs(dy),vec2(.003));
    float z=texture2D(zbuf,q.xy).r;
    float nearest=nearDepth(zbuf,q.xy,radius);
    float slope=min(.00033,1.3*fwidth(q.z));
    float diff=max(q.z-z-slope,q.z-nearest-.00022-3.*slope);
    float lit=(1.-smoothstep(.000018,.000075,diff))*edge.x*edge.y*step(.14,coord.w);
    return vec4(texture2D(tex,q.xy).rgb,lit);
  }

  // A raised eye can see a strip of wall or desk hidden in all three
  // photographs. Extend its local irradiance from the same plane, never
  // from the nearer object. Distances are in the original film gate.
  vec3 backgroundLight(vec3 live,vec3 q,vec3 plane,sampler2D tex,sampler2D zbuf){
    if(q.z<0.||q.z>1.)return live;
    vec2 gradient=-plane.xy/plane.z;
    vec2 guard=2.75/vec2(textureSize(zbuf,0));
    vec4 sum=vec4(0.);
    float d=.005;
    for(int i=0;i<5;i++){
      for(int j=0;j<4;j++){
        vec2 delta=(j<2?vec2(0.,d):vec2(d*.45,0.))*(j%2==0?1.:-1.);
        vec2 tap=q.xy+delta;
        vec2 edge=min(tap,1.-tap);
        float z=q.z+dot(gradient,delta);
        float error=abs(textureLod(zbuf,tap,0.).r-z);
        if(error>=.00038)continue;
        error=max(error,z-nearDepth(zbuf,tap,guard)-dot(abs(gradient),guard));
        float w=(1.-smoothstep(.00007,.00038,error))*smoothstep(.0,.003,min(edge.x,edge.y));
        sum+=vec4(textureLod(tex,tap,.65).rgb,1.)*w;
      }
      if(sum.a>.9)break;
      d*=2.05;
    }
    // Fade to local lighting near the outermost search radius. Otherwise
    // crossing the top of the capture draws a horizontal line on the wall.
    vec2 outside=max(abs(q.xy-.5)-.5,0.);
    float field=1.-smoothstep(0.,.085,max(outside.x/.45,outside.y));
    return mix(live,sum.rgb/max(sum.a,.001),field*smoothstep(.0,.9,sum.a));
  }
`;

// Rebind three captures without rebuilding the scene or allocating additional samplers.
function projections(views:Cache[],bench?:Cache[],occupied?:Cache){
  const desk=occupied&&{
    deskLit:{value:occupied.map},deskZ:{value:occupied.depth},deskVisible:{value:true},
    cardHole:{value:new T.Vector4(2,2,3,3)},heldHole:{value:new T.Vector4(2,2,3,3)},deskLift:{value:0},deskBounds:{value:new T.Vector4(2,2,3,3)}
  };
  // The two Lab photographs share geometry, lens and all dynamic props.
  // Interpolate their lighting in a single rasterization during the step.
  const cross=bench&&{
    benchBlend:{value:0},benchReveal:{value:new T.Vector4()},
    benchVP:{value:bench[0].vp},benchLeftVP:{value:bench[1].vp},benchRightVP:{value:bench[2].vp},
    benchMap:{value:bench[0].map},benchNegMap:{value:bench[1].map},benchPosMap:{value:bench[2].map},
    benchZ:{value:bench[0].depth},benchNegZ:{value:bench[1].depth},benchPosZ:{value:bench[2].depth}
  };
  const uniforms={
    revealBehind:{value:0},revealRect:{value:new T.Vector4(-1,-1,2,2)},
    mainVP:{value:views[0]?.vp},negVP:{value:views[1]?.vp},posVP:{value:views[2]?.vp},
    mainMap:{value:views[0]?.map},negMap:{value:views[1]?.map},posMap:{value:views[2]?.map},
    mainZ:{value:views[0]?.depth},negZ:{value:views[1]?.depth},posZ:{value:views[2]?.depth}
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
  return {uniforms,set,cross,desk};
}
function project(mat:T.MeshStandardMaterial, projection:ReturnType<typeof projections>, enabled:{value:number}, angles:T.Vector2, display:boolean,painting:boolean,card:boolean,bay?:T.Texture,drawerHome?:T.Matrix4,cap?:{center:T.Vector3;recess:T.Vector3}) {
  const {cross,desk}=projection;
  const benchCoords=cross?'varying vec4 benchCenter,benchLeft,benchRight;'+(cap?'varying vec4 benchCap;':''):'';
  mat.customProgramCacheKey=()=>(painting?'lit-canvas':card?'printed-card':'projected')+(bay?'-studio':'')+(drawerHome?'-drawer':cap?'-dial-cap':'')+(cross?'-bench':desk?'-desk':'');
  mat.onBeforeCompile=shader=>{
    if(bay)shader.uniforms.bayMap={value:bay};
    if(drawerHome)shader.uniforms.drawerHome={value:drawerHome};
    if(cap){
      shader.uniforms.recess={value:cap.recess};
      shader.uniforms.fillOffset={value:cap.center.clone().sub(cap.recess).setY(0)};
    }
    Object.assign(shader.uniforms,projection.uniforms,cross,desk,{
      cacheEnabled:enabled,angles:{value:angles},displayMask:{value:Number(display)}
    });
    shader.vertexShader=`
      ${bay?'varying float outdoor;':''}
      varying vec4 primaryCoord,leftCoord,rightCoord;
      uniform mat4 mainVP,negVP,posVP;
      ${benchCoords}
      ${cross?'uniform mat4 benchVP,benchLeftVP,benchRightVP;':''}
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
      ${cross?'benchCenter=benchVP*world;benchLeft=benchLeftVP*world;benchRight=benchRightVP*world;':''}
      ${cross&&cap?'benchCap=benchVP*(world+vec4(fillOffset,0.));':''}
    `);
    shader.fragmentShader=(bay?'varying float outdoor; uniform sampler2D bayMap;':'')+
      (cap?'varying vec3 fromRecess; varying vec4 cleanCap;':'')+projectFunctions+benchCoords+`
      ${cross?`
        uniform float benchBlend;
        uniform vec4 benchReveal;
        uniform sampler2D benchMap,benchNegMap,benchPosMap,benchZ,benchNegZ,benchPosZ;
      `:''}
      ${desk?`
        uniform sampler2D deskLit,deskZ;
        uniform bool deskVisible;
        uniform float deskLift;
        uniform vec4 deskBounds,cardHole,heldHole;
      `:''}
      vec3 projectedColour(vec3 live,vec4 primaryCoord,vec4 leftCoord,vec4 rightCoord,
        sampler2D mainMap,sampler2D negMap,sampler2D posMap,
        sampler2D mainZ,sampler2D negZ,sampler2D posZ,vec4 revealRect${cap?',vec4 cleanCap':''}){
      // Exactly the centre photo at rest. Avoid sampling two extra images
      // and three depth buffers until parallax or a lifted object needs them.
      // Give ANGLE a single initialized return value, including on the
      // uniform fast path. Both branches preserve the same sampler derivatives.
      vec3 projected=live;
      ${cap?'':`if(revealBehind==0.&&dot(angles,angles)==0.)
        projected=mix(live,texture2D(mainMap,primaryCoord.xy/primaryCoord.w*.5+.5).rgb,cacheEnabled);
      else`} {
      vec4 center=sampleView(primaryCoord,mainMap,mainZ);
      vec4 neg=sampleView(leftCoord,negMap,negZ);
      vec4 pos=sampleView(rightCoord,posMap,posZ);
      float favor=smoothstep(-.109,.109,angles.x);
      float wL=neg.a*(1.-.96*favor),wR=pos.a*(.04+.96*favor);
      vec3 sides=(neg.rgb*wL+pos.rgb*wR)/max(.00001,wL+wR);
      vec3 q=primaryCoord.xyz/max(primaryCoord.w,.0001)*.5+.5;
      vec3 plane=cross(dFdx(q),dFdy(q));
      float side=max(neg.a,pos.a);
      // Evaluate the plane before the visibility branch. Derivatives inside
      // divergent fragments are undefined at the very edges we must repair.
      if(abs(plane.z)>1e-12&&center.a<1.&&side<1.&&primaryCoord.w>.14&&cacheEnabled>0.)
        live=backgroundLight(live,q,plane,mainMap,mainZ);
      vec3 fill=mix(live,sides,side);
      ${bay?`
        vec2 bayUV=.5+primaryCoord.xy/primaryCoord.w*(.5/1.6);
        vec3 exterior=texture2D(bayMap,bayUV).rgb;
        fill=mix(fill,exterior,outdoor*(1.-max(neg.a,pos.a)));
      `:''}
      vec2 uvp=primaryCoord.xy/primaryCoord.w*.5+.5;
      vec2 bounds=min(uvp-revealRect.xy,revealRect.zw-uvp);
      float liftMask=revealBehind*smoothstep(-.009,0.,min(bounds.x,bounds.y));
      // The side photographs fill disocclusions only. Never dissolve an
      // offset copy of a visible object into a vertical camera movement.
      float moved=max(liftMask,smoothstep(0.,.002,length(angles)));
      float weight=mix(1.,center.a,moved);
      ${desk?`
        // Keep the shadows of the cup, frames and handset across the
        // first pixel of motion. Only their exposed footprints go clean.
        if(deskVisible){
          vec4 lit=sampleView(primaryCoord,deskLit,deskZ);
          vec2 gap=min(uvp-deskBounds.xy,deskBounds.zw-uvp);
          float reveal=deskLift*smoothstep(-.014,0.,min(gap.x,gap.y));
          vec2 paper=min(uvp-cardHole.xy,cardHole.zw-uvp);
          vec2 held=min(uvp-heldHole.xy,heldHole.zw-uvp);
          reveal=max(reveal,smoothstep(-.009,0.,min(held.x,held.y)));
          reveal=max(reveal,smoothstep(-.005,0.,min(paper.x,paper.y)));
          center.rgb=mix(center.rgb,lit.rgb,mix(1.,lit.a,moved)*(1.-reveal));
        }
      `:''}
      // The baked panel shows the original 25 mm finger recess. Fill just
      // that footprint from adjacent metal, keeping the reflection stationary.
      ${cap?`
        float hole=1.-smoothstep(.024,.033,length(fromRecess));
        vec3 metal=texture2D(mainMap,.5+.5*cleanCap.xy/cleanCap.w).rgb;
        fill=mix(fill,metal,hole);
        center.rgb=mix(center.rgb,metal,hole);
      `:''}
      projected=mix(live,mix(fill,center.rgb,weight),cacheEnabled);
      }
      return projected;
      }
    `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 live=outgoingLight/(.94+max(vec3(0.),outgoingLight)*.93);
      outgoingLight=projectedColour(live,primaryCoord,leftCoord,rightCoord,mainMap,negMap,posMap,
        mainZ,negZ,posZ,revealRect${cap?',cleanCap':''});
      ${cross?`
        if(benchBlend>0.){
          vec3 other=projectedColour(live,benchCenter,benchLeft,benchRight,benchMap,benchNegMap,benchPosMap,
            benchZ,benchNegZ,benchPosZ,benchReveal${cap?',benchCap':''});
          outgoingLight=mix(outgoingLight,other,benchBlend);
        }
      `:''}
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
      cardHole:{value:new T.Vector4(2,2,3,3)},heldHole:{value:new T.Vector4(2,2,3,3)},liftMask:{value:0},night:{value:false},lit:{value:lit??front.map},cleared:{value:new T.Vector4(2,2,3,3)}},
    vertexShader:`
      uniform mat4 a,b,c;
      varying vec4 f,m,r;
      void main(){
        #include <finish_vertex>
        vec4 p=modelMatrix*vec4(position,1.);
        f=a*p;m=b*p;r=c*p;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`
      uniform sampler2D front,corner,right,lit;
      uniform bool night;
      uniform float liftMask;
      uniform vec4 cleared,cardHole,heldHole;
      varying vec4 f,m,r;
      vec2 projected(vec4 p){return p.xy/max(.00001,p.w)*.5+.5;}
      void main(){
        vec2 l=projected(f),h=projected(r);
        vec3 color=texture2D(corner,projected(m)).rgb;
        vec2 gap=min(l-cleared.xy,cleared.zw-l);
        float reveal=liftMask*smoothstep(-.014,0.,min(gap.x,gap.y));
        vec2 paper=min(l-cardHole.xy,cardHole.zw-l);
        vec2 held=min(l-heldHole.xy,heldHole.zw-l);
        reveal=max(reveal,smoothstep(-.009,0.,min(held.x,held.y)));
        reveal=max(reveal,smoothstep(-.005,0.,min(paper.x,paper.y)));
        vec3 desk=mix(texture2D(lit,l).rgb,texture2D(front,l).rgb,reveal);
        // Keep the outer picture frame out of the neighbouring cabinet view.
        if(night)color*=vec3(.006,.013,.029);
        color=mix(color,desk,1.-smoothstep(.985,1.,l.x));
        color=mix(color,texture2D(right,h).rgb,smoothstep(0.,.015,h.x));
        #include <finish_fragment>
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

// The comparison page supplies its own test plates. The game only needs bars.
type PrintProof={header:string;fragment:string;uniforms:Record<string,T.IUniform>};
// Return control to the active scene between synchronous setup passes.
const nextTask=()=>new Promise<void>(resolve=>setTimeout(resolve,0));

// compileAsync resolves when programs link. On a cold driver the uploads
// and first draw can still be queued for hundreds of milliseconds. Let them
// drain before starting the timed camera move, without blocking the UI.
async function waitForWarmFrame(renderer:T.WebGLRenderer){
  const gl=renderer.getContext();
  if(!('fenceSync' in gl))return;
  const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
  if(!fence)return;
  try{
    gl.flush();
    const start=performance.now();
    while(gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED&&performance.now()-start<1200){
      await new Promise<void>(resolve=>setTimeout(resolve,12));
    }
  }finally{gl.deleteSync(fence)}
}

export async function loadStage(renderer:T.WebGLRenderer,id:number,clock:{value:number},screen:HTMLCanvasElement,note?:HTMLCanvasElement,proof?:PrintProof) {
  const room=inRoom(id);
  const atelier=id===atelierId;
  const lab=labDesk(id);
  const glass=lab?new T.Vector2(.755,.595):new T.Vector2(.792,.586);
  // Shots 13 and 14 are two cameras on one GLB with identical lamps.
  // Retain both sets of projection maps and one set of working mechanisms.
  const table=labTable(id);
  const dir=root(room?0:table?shotIndex(13):id);
  const benchDir=root(shotIndex(14));
  const texture=new T.TextureLoader();
  // Unlike the QR mask, lighting plates use WebGL's normal bottom-up UVs.
  // ImageBitmap has to perform the flip at decode time, not on upload.
  const decoder=typeof createImageBitmap==='function'?new T.ImageBitmapLoader().setOptions({
    imageOrientation:'flipY',premultiplyAlpha:'none',colorSpaceConversion:'none'
  }):undefined;
  async function loadPlate(url:string){
    if(!decoder)return texture.loadAsync(url);
    const bitmap=await decoder.loadAsync(url);
    const map=new T.Texture(bitmap);
    map.needsUpdate=true;
    return map;
  }
  const getRig=async(folder:string)=>{
    const res=await fetch(folder+'rig.json');
    if(!res.ok)throw Error('灯光文件读取失败');
    return res.json() as Promise<Rig>;
  };
  const [,model,albumModel,diaryModel,keyModel,lockModel,rig,painting,bay,rightRig,corner,rest,night,coast,deskClear,benchRig,benchMaps,reverse,...maps]=await Promise.all([
    room||atelier||setNumber(id)===15?preparePages(setNumber(id)===15):undefined,
    new GLTFLoader().loadAsync(stageURL(id)),
    room?new GLTFLoader().loadAsync(assetRoot+'library/M-096.glb'):undefined,
    room?new GLTFLoader().loadAsync(assetRoot+'library/M-102.glb'):undefined,
    room?new GLTFLoader().loadAsync(assetRoot+'library/M-078.glb'):undefined,
    room?new GLTFLoader().loadAsync(assetRoot+'library/M-104.glb'):undefined,
    getRig(dir),
    id===studioId?studioTexture(dir):undefined,
    id===studioId?loadPlate(dir+'bay.webp'):undefined,
    room?getRig(root(cabinetId)):undefined,
    room?loadPlate(dir+'corner.webp'):undefined,
    room?loadPlate(dir+'desk-lit.webp'):undefined,
    room?Promise.all(['lit','clear','left','right'].map(name=>loadPlate(dir+'night-'+name+'.webp'))):undefined,
    atelier?portfolioPicture():undefined,
    atelier?loadPlate(dir+'desk-clear.webp'):undefined,
    table?getRig(benchDir):undefined,
    table?Promise.all(['main','left','right'].map(name=>loadPlate(benchDir+name+'.webp'))):undefined,
    table?Promise.all([proof?texture.loadAsync(assetRoot+puzzle.dreamQrLitTexture.slice(1)):barTexture(),loadPuzzleArt()]):undefined,
    ...(setNumber(id)===15?[]:room?['desk-clear','desk-left','desk-right']:[id===studioId?'canvas-light':atelier?'room':'main','left','right']).map(name=>loadPlate(dir+name+'.webp')),
    ...(atelier?['velvet','voile','water'].map(name=>loadPlate(dir+name+'.webp')):[]),
    ...(room?['main','left','right'].map(name=>loadPlate(root(cabinetId)+name+'.webp')):[])
  ]);
  await nextTask();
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
  if(reverse){
    reverse[0].flipY=false;
    // This is a coverage mask. Mip averaging destroys its narrow clear gaps.
    reverse[0].generateMipmaps=false;
    reverse[0].minFilter=reverse[0].magFilter=T.NearestFilter;
    textures.add(reverse[0]);
  }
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
  const pilot=lab?bandPilot(model.scene):undefined;
  if(pilot)scene.add(pilot.mount);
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
    propSurface(mic.lens.material);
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
    if(setNumber(id)===15&&data.library_id==='M-024')return 'computer';
    if(data.library_id==='M-078')return 'key';
    if(data.library_id==='M-085')return 'box';
    if(data.library_id==='M-086')return 'papers';
    if(data.library_id==='M-092')return 'easel';
    if(data.library_id==='M-096')return 'sketchbook';
    if(data.library_id==='M-102')return 'diary';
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
  let pickupArm:T.Object3D|undefined;
  for(const root of interactiveRoots){
    root.updateWorldMatrix(true,true);
    scene.attach(root);
    batchTrim(root);
    root.traverse(o=>{
      if(table&&o.userData.interaction==='tonearm')pickupArm=o;
      if(!(o instanceof T.Mesh))return;
      if(o.userData.surface==='catalogue'&&root.userData.library_id==='M-024'){
        // The live CRT, housing and knobs share the original computer transform.
        ink=new T.CanvasTexture(screen);
        textures.add(ink);
        o.material=tube(clock,ink,glass);
        panel=o as Panel;
        return;
      }
      // These GLB nodes have been lifted out of the static batch. Keep the
      // existing controller's hit target and indicator wired to the motor.
      if((root.userData.library_id==='M-090'||root.userData.library_id==='M-075')&&rack?.take(o)){
        o.visible=false;
        return;
      }
      const source=o.material;
      const optical=root.userData.library_id==='M-075';
      const trayFront=optical&&/^(Eject_face|Inset_line)/.test(o.name);
      if(optical&&!trayFront&&!Array.isArray(source)&&
          (o.parent?.userData.interaction==='slide'||/^cd_(well|motor|disc)$/.test(o.parent?.userData.part)||o.name==='Slot')){
        // The closed light capture contains neither the open slot nor the
        // moving surfaces. Keep the optical assembly under the live Lab lights.
        const surface=source.clone();
        surface.emissive.copy(surface.color).multiplyScalar(.26);
        surface.emissiveIntensity=1;
        o.material=propSurface(surface);
        return;
      }
      if(root.userData.library_id==='M-089'&&!Array.isArray(source)&&
        (o.parent?.userData.part==='vinyl'||o.parent?.userData.interaction==='tonearm'||/^Low[ _]platter/.test(o.name))){
        // Neither the moving arm nor the rotating label can use a fixed room projection.
        const record=source.clone();
        record.emissive.copy(record.color).multiplyScalar(.21);
        record.emissiveIntensity=1;
        o.material=propSurface(record);
        for(const p of Object.values(record))if(p instanceof T.Texture)textures.add(p);
        return;
      }
      // Keep the handles, labels and steel front registered to the closed
      // pose while the drawer slides out of the side wall.
      const shelfPart=setNumber(id)===15&&['M-024','M-083'].includes(root.userData.library_id);
      const binding=atelier&&['M-096','M-102'].includes(root.userData.library_id);
      const drawerHome=binding||trayFront||shelfPart||(room&&root.userData.part==='drawer')?o.matrixWorld.clone():undefined;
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
  const portable=interactive.get('computer')?.[0];
  const shelf=portable?new BookshelfView(model.scene,portable,camera):undefined;
  const finishShelf=shelf&&portable?shelfFinish(model.scene,portable):undefined;
  const volumes=finishShelf?shelfVolumes(model.scene,scene,finishShelf,textures):undefined;
  // Preserve the handset frame and morph targets separately from the static
  // material batches. Both rooms use the single-asset motion in local space.
  let setReceiver:Motion|undefined;
  const handsetMeshes=new Set<T.Mesh>();
  const liveHandset=new Map<T.Mesh,T.Material>();
  const receiverLift={value:0};
  let movingSleeve=false;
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
        receiverLift.value=T.MathUtils.smoothstep(t,0,.34);
        if(room)for(const [mesh,mat] of liveHandset)mesh.material=offHook?mat:batches.get(mesh)!;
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
    if(lab&&o.userData.surface==='tracing'){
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
      // Always bind the live canvas. Keyboard focus must never reveal the GLB's reference image.
      // Both Room monitors sample the same texture, including while turning.
      ink??=new T.CanvasTexture(screen);
      textures.add(ink);
      const shader=atelier?flatPanel(ink):tube(clock,ink,size,room);
      const face=new T.Mesh(o.geometry,shader);
      face.applyMatrix4(o.matrixWorld);
      scene.add(face);
      if(archive)cabinetPanel=face;
      else panel=face;
      return;
    }
    const display=!!((o.userData.screen && setNumber(id)!==2)||o.userData.surface==='screen');
    const onDial=dial?.part(o);
    const g=o.geometry.clone().applyMatrix4(onDial?o.matrix:o.matrixWorld);
    // The source objects stay editable. Merge static meshes only in this viewer.
    const isNote=lab&&o.userData.surface==='lab_note';
    const binding=shelf&&(o.parent?.name.startsWith('Volume')||o.name.startsWith('Volume'));
    if(binding)g.userData={shelfColumn:o.userData.column??o.parent?.userData.column,shelfLabel:volumes?.label(o)};
    const key=mat.uuid+(binding?'-binding':'')+Number(display)+Object.keys(g.attributes).sort().join()+(g.index?'i':'n')+(isNote?'-note':onDial??'');
    if(!groups.has(key)){
      const copy=mat.clone();
      if(binding)copy.userData.binding=true;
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
  const bookRanges:((volume:T.Frustum)=>void)[]=[];
  for(const {geos,mat,dial:onDial} of groups.values()){
    const range=shelf&&mat.userData.binding&&shelfColumns(geos);
    const geo=mergeGeometries(geos);
    if(!geo)throw Error('网格合并失败');
    if(mat.userData.binding)volumes?.register(geos,geo);
    if(range)bookRanges.push(volume=>range(geo,volume));
    if(onDial==='finger')fingerFinish(mat,geo);
    const batch=new T.Mesh(geo,mat);
    batch.matrixAutoUpdate=false;
    batches.set(batch,mat);
    batch.name=mat.name;
    (onDial?dial!.rotor:scene).add(batch);
    geos.forEach(g=>g.dispose());
  }
  if(bookRanges.length){
    const volume=new T.Frustum(),vp=new T.Matrix4(),previous=new T.Matrix4();
    scene.onBeforeRender=(_renderer,_scene,lens)=>{
      vp.multiplyMatrices(lens.projectionMatrix,lens.matrixWorldInverse);
      if(previous.equals(vp))return;
      previous.copy(vp);
      volume.setFromProjectionMatrix(vp);
      for(const crop of bookRanges)crop(volume);
    };
  }
  await nextTask();
  const depthMaterial=new T.MeshBasicMaterial({colorWrite:false,side:T.DoubleSide});
  scene.overrideMaterial=depthMaterial;
  const old=renderer.getRenderTarget();
  // The clean plates were baked without the portable objects or the handset.
  const loose=room?[...interactiveRoots,...liveHandset.keys()]:[];
  for(const o of loose)o.visible=false;
  const caches=maps.slice(0,3).map((m,i)=>capture(renderer,scene,rig.views[i],m));
  for(const o of loose)o.visible=true;
  const occupied=rest&&capture(renderer,scene,rig.views[0],rest);
  if(pickupArm)pickupArm.visible=false; // Only the bench captures omit the arm.
  const benchCaches=benchRig&&benchMaps?.map((m,i)=>capture(renderer,scene,benchRig.views[i],m));
  if(pickupArm)pickupArm.visible=true;
  const benchOrigin=benchRig&&new T.Vector3().fromArray(benchRig.views[0].position);
  const benchPose=benchRig&&new T.Quaternion().fromArray(benchRig.views[0].rotation).normalize();
  // Keep the movable files out of the original baked depth buffers.
  const stack=interactive.get('papers')?.[0];
  const bayFloor=shelf?.computerCell;
  const notebook=stack&&bayFloor?shelfNotebook(stack,bayFloor,textures):undefined;
  if(notebook)scene.add(notebook.root,notebook.neighbours);
  const right=rightRig?maps.slice(3).map((m,i)=>capture(renderer,scene,rightRig.views[i],m)):[];
  const mid=corner?capture(renderer,scene,{
    position:rig.views[0].position,rotation:pose.clone().slerp(rightPose,.5).toArray(),
    width:36,lens:18
  },corner):undefined;
  const fixed=mid?roomSurface(caches[0],mid,right[0],rest):undefined;
  let clean:Cache|undefined;
  if(deskClear){
    const books=[interactive.get('diary')![0],interactive.get('sketchbook')![0]];
    for(const obj of books)obj.visible=false;
    clean=capture(renderer,scene,rig.views[0],deskClear);
    for(const obj of books)obj.visible=true;
  }
  // 12 projection samplers + grain + up to 2 GLB maps fit WebGL 2's 16 units.
  const projection=projections(clean?[clean,...caches.slice(1)]:caches,benchCaches,occupied);
  // Day and night share geometry, camera transforms and the same depth buffers.
  // A portable object's own front rim must not reject the colour of its
  // interior. The occupied depth is only for the surfaces behind it.
  const dayProps=rest?[{...caches[0],map:rest},...caches.slice(1)]:caches;
  const nightRoom=night?caches.map((cache,i)=>({...cache,map:night[i+1]})):caches;
  const nightProps=night?[{...dayProps[0],map:night[0]},...nightRoom.slice(1)]:dayProps;
  const atRest=rest||clean?projections(dayProps):projection;
  // This wall has its own cameras. Never sample the desk (day or night)
  // for drawers, even halfway through the turn between the two screens.
  const archiveProps=right.length?projections(right):atRest;
  if(right.length)archiveProps.uniforms.revealBehind.value=1;
  renderer.setRenderTarget(old);
  scene.overrideMaterial=null;
  depthMaterial.dispose();
  await nextTask();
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
    if(finishShelf){finishShelf(mat);continue}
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
  for(const [mesh,mat] of movingParts){
    project(mat,atRest,enabled,angles,false,false,false,undefined,room?undefined:mesh.matrixWorld.clone());
    if(room)continue;
    // Pin the colour of the Lab receiver to its cradle pose, even on the
    // coiled cord's morph targets. Ease into room light over the initial lift.
    const compile=mat.onBeforeCompile;
    mat.customProgramCacheKey=()=> 'lab-receiver';
    mat.onBeforeCompile=(shader,renderer)=>{
      compile.call(mat,shader,renderer);
      shader.uniforms.receiverLift=receiverLift;
      shader.vertexShader=shader.vertexShader.replace('drawerHome*vec4(transformed','drawerHome*vec4(position');
      shader.fragmentShader='uniform float receiverLift;\n'+shader.fragmentShader
        .replace('#include <opaque_fragment>',`
          float windowLight=.36+.35*max(0.,dot(normal,normalize(vec3(-.66,.5,.51))));
          vec3 body=diffuseColor.rgb*vec3(.68,.90,.91)*windowLight+.57*live;
          outgoingLight=mix(outgoingLight,mix(body,outgoingLight,.25),receiverLift);
          #include <opaque_fragment>`);
    };
  }
  for(const item of interactiveMaterials)
    if(finishShelf)finishShelf(item.mat);
    else project(item.mat,item.drawerHome?archiveProps:atRest,enabled,angles,item.display,item.painting,item.card,bay,item.drawerHome);
  const controller=interactive.get('M-090')?.[0];
  if(controller)rack?.bindController(controller);
  const board=interactive.get('M-074')?.[0];
  const backlight=board&&vellum?new TracingLight():undefined;
  if(vellum){
    project(vellum,projection,enabled,angles,false,false,false);
    backlight?.bind(vellum,'paper');
  }
  if(backlight&&board){
    board.traverse(o=>{
      if(!(o instanceof T.Mesh)||Array.isArray(o.material))return;
      if(o.name==='Diffuser')backlight.bind(o.material,'diffuser');
      if(/^Pilot[ _]jewel/.test(o.name))backlight.bind(o.material,'pilot');
      if(/^Aluminium[ _]surround/.test(o.name))backlight.bind(o.material,'rim');
    });
    const origin=board.getWorldPosition(new T.Vector3());
    for(const {mat} of groups.values()){
      if(mat.name.startsWith('Powdered laminate'))backlight.bind(mat,'table',origin);
    }
  }
  const album=albumModel?archiveAlbum(camera,interactive.get('drawer:cb4-1')![0],albumModel.scene.children[0],textures):undefined;
  const journal=diaryModel?archiveDiary(camera,interactive.get('drawer:cb3-2')![0],diaryModel.scene.children[0],textures):undefined;
  const padlock=keyModel&&lockModel?new ArchiveLock(interactive.get('drawer:cb2-2')![0],
    interactive.get('drawer:cb3-2')![0],keyModel.scene,lockModel.scene,mat=>{
      if(mat.map)textures.add(mat.map);
      return deskFinish(mat);
    }):undefined;
  if(padlock){
    padlock.key.name='Archive key';
    padlock.lock.name='Archive padlock';
    interactive.set('key',[padlock.key]);
    interactive.set('lock',[padlock.lock]);
  }
  const portableRadio=atelier?studioRadio(interactive.get('M-101')![0]):undefined;
  const studio=coast?studioDesk(interactive,camera,textures,coast,rig.lights.find(s=>s.type==='SPOT')):undefined;
  const finishes=surfaceLighting(setNumber(id),nightMode,textures,rig.lights);
  if(finishes){
    if(fixed)finishes.seated(fixed,batches);
    for(const mat of batches.values())finishes.coat(mat);
    for(const {mat,display} of interactiveMaterials)if(!display)finishes.coat(mat);
    for(const curtain of drapes)for(const mat of [curtain.material].flat())finishes.coat(mat);
    for(const base of micBase)finishes.coat(base.material);
  }
  const syncPrint=backlight?tracingPrint(replaceSheet):undefined;
  function replaceSheet(bitmap?:HTMLCanvasElement){
    if(studio&&bitmap){studio.replace(bitmap);return}
    if(!sheet||!vellum)return;
    if(!bitmap){sheet.material=vellum;return}
    if(!replacement){
      const tex=new T.CanvasTexture(bitmap);
      tex.flipY=false;
      tex.colorSpace=T.SRGBColorSpace;
      tex.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
      textures.add(tex);
      replacement=new T.MeshBasicMaterial({map:tex,toneMapped:false});
      replacement.customProgramCacheKey=()=>proof?'tracing-proof':'tracing-sheet';
      replacement.onBeforeCompile=shader=>{
        shader.uniforms.agedPrint=syncPrint!.aged;
        shader.uniforms.reverseLight=syncPrint!.exposure;
        if(proof){
          shader.uniforms.reverseMask={value:reverse![0]};
          shader.uniforms.printWidth=syncPrint!.width;
          shader.uniforms.printDensity=syncPrint!.density;
          shader.uniforms.printSmallDensity=syncPrint!.smallDensity;
          shader.uniforms.printRegistration=syncPrint!.registration;
          Object.assign(shader.uniforms,proof.uniforms);
          shader.fragmentShader='uniform float printWidth, printDensity, printSmallDensity; uniform vec3 printRegistration; uniform sampler2D reverseMask;\n'+proof.header+shader.fragmentShader;
        }else{
          shader.uniforms.bars={value:reverse![0]};
          shader.uniforms.proofStrip={value:gameStrip};
          shader.fragmentShader=gameHeader+shader.fragmentShader;
        }
        shader.fragmentShader='uniform float agedPrint, reverseLight;\n'+paperAge+shader.fragmentShader;
        // A replacement inherits the opal panel falloff, but keeps its own inks.
        shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
          #include <map_fragment>
          vec2 span=abs(vMapUv-.5);
          ${proof?.fragment??gamePrint}
          float contact=1.-.34*smoothstep(.469,.5,max(span.x,span.y));
          float panel=1.-.69*smoothstep(.13,.72,distance(vMapUv,vec2(.49,.47)));
          vec3 transmitted=diffuseColor.rgb*(2.44*panel*contact);
          diffuseColor.rgb=.011+transmitted/(1.+transmitted*.79);
        `).replace('#include <opaque_fragment>','#include <opaque_fragment>\ngl_FragColor.a=0.;');
      };
      backlight?.bind(replacement,'replacement');
    }else{
      replacement.map!.image=bitmap;
      replacement.map!.needsUpdate=true;
    }
    sheet.material=replacement;
  }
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
  // The missing card and a lifted receiver can expose two footprints at
  // once. Both property paths sample the clean day/night desk plates.
  const deskCard=interactive.get('card')?.[0];
  const drawer=interactive.get('drawer:cb2-2')?.[0];
  const filedCard=drawer&&deskCard?.clone();
  const inks:T.MeshBasicMaterial[]=[];
  if(filedCard&&drawer){
    filedCard.name='Card in linked drawer';
    filedCard.position.set(.038,-.122,-.16);
    filedCard.rotation.set(.38,-.18,.015);
    filedCard.scale.setScalar(1.15);
    filedCard.traverse(mesh=>{
      if(!(mesh instanceof T.Mesh))return;
      const src=mesh.material as T.MeshStandardMaterial;
      const mat=new T.MeshBasicMaterial({map:src.map,color:src.color,side:T.DoubleSide,toneMapped:false});
      if(src===card)inks.push(mat);
      mat.color.multiplyScalar(.65);
      mesh.material=mat;
    });
    interactive.set('filed-card',[filedCard]);
    drawer.add(filedCard);
  }
  // Carried props persist after a turn. Do not let the day/night plate put
  // them back, or let picking up the phone reveal a second copy.
  function carriedDeskProp(name?:string){
    if(!fixed)return;
    const mask=fixed.uniforms.heldHole.value;
    mask.set(2,2,3,3);
    const key=name?.split('.')[0];
    for(const type of ['cup','photo1','photo2']){
      const object=interactive.get(type)?.[0];
      if(!object)continue;
      object.visible=type!==key;
      const rect=reveals.get(object);
      if(type===key&&rect)mask.copy(rect);
    }
  }
  function locateCard(atDesk:boolean,inDrawer:boolean){
    if(!fixed||!deskCard||!filedCard)return;
    const mask=fixed.uniforms.cardHole.value;
    if(atDesk)mask.set(2,2,3,3);
    else mask.copy(reveals.get(deskCard)!);
    deskCard.visible=atDesk;
    filedCard.visible=inDrawer;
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
  if(rest)for(const [mesh,mat] of liveHandset){
    pickup(mat,mesh);
    finishes?.coat(mat);
  }
  let returnPrint:(()=>void)|undefined;
  function setInteractiveLive(active:boolean,object?:T.Object3D){
    if(!active||object)uncover(active?object:undefined);
    if(!active||object){returnPrint?.();returnPrint=undefined}
    if(!active||!object)return;
    // M-104 is already lit as a moving prop, with its own brass and steel
    // reflections. It has no image on the desk's baked pickup plate.
    if(object===padlock?.lock)return;
    returnPrint=carryMaterial(object);
  }
  // A directory can hold an open container while a child is inspected.
  // Give each pickup its own material lifetime.
  // Cache a portable variant for each original mesh/material pair. A
  // nested key can be picked up independently of its open box.
  const variants=new Map<T.Mesh,Map<T.Material,T.Material>>();
  function carryMaterial(object:T.Object3D){
    // Moving props must carry their own UVs, never the image of the wall
    // behind them. Keep the entire GLB hierarchy including backing and trim.
    const saved=new Map<T.Mesh,T.Material|T.Material[]>();
    const create=(src:T.MeshStandardMaterial,mesh:T.Mesh)=>{
      if(src===card||mesh.userData.artwork?.startsWith('photo-')){
        return pickup(new T.MeshBasicMaterial({
          map:src.map,color:src===card?src.color:new T.Color(.93,.89,.81),
          side:T.DoubleSide,toneMapped:false
        }),mesh,src===card);
      }
      if(room)return pickup(deskFinish(src),mesh);
      const mat=src.clone();
      if(finishShelf&&src.userData.binding){finishShelf(mat);return mat}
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
    const portable=(src:T.MeshStandardMaterial,mesh:T.Mesh)=>{
      let cache=variants.get(mesh);
      if(!cache)variants.set(mesh,cache=new Map());
      let mat=cache.get(src);
      if(!mat){
        mat=create(src,mesh);
        if(room)finishes?.coat(mat,src.name);
        cache.set(src,mat);
      }
      if(src===card&&(mat instanceof T.MeshBasicMaterial))mat.map=src.map;
      return mat;
    };
    object.traverse(node=>{
      if(!(node instanceof T.Mesh))return;
      const src=node.material;
      saved.set(node,src);
      node.material=Array.isArray(src)?src.map(m=>portable(m,node)):portable(src,node);
    });
    return ()=>{
      for(const [mesh,original] of saved){
        mesh.material=original;
      }
    };
  }
  if(room||shelf)labelDrawers(interactive,textures);
  const tray=interactive.get('M-083')?.[0]?.children.find(o=>o.userData.travel_axis==='-Y');
  if(shelf&&tray)shelf.bindDrawer(tray);
  const binder=interactive.get('box')?.[0];
  if(shelf&&binder)shelf.bindBox(binder,()=>carryMaterial(binder));

  // Opening a case or lifting the phone can only reveal surfaces behind
  // that prop. Don't switch depth rejection over the entire desk.
  function footprint(obj:T.Object3D|undefined,view:Cache){
    if(!obj)return new T.Vector4(-1,-1,2,2);
    const box=new T.Box3().setFromObject(obj,true).applyMatrix4(view.vp);
    return new T.Vector4(box.min.x,box.min.y,box.max.x,box.max.y).multiplyScalar(.5).addScalar(.5);
  }
  const regions=benchCaches&&[caches[0],benchCaches[0]].map(view=>({
    phone:footprint(receiverBody?.parent??undefined,view),
    rack:footprint(interactive.get('M-091')?.[0],view)
  }));
  function useBench(active:boolean,blend=0){
    if(!benchCaches||!regions)return;
    if(projection.cross){
      projection.cross.benchBlend.value=blend;
      projection.cross.benchReveal.value=movingSleeve?regions[1].rack:regions[1].phone;
    }
    projection.set(active?benchCaches:caches);
    const rect=regions[active?1:0];
    projection.uniforms.revealBehind.value=movingSleeve?1:receiverLift.value;
    projection.uniforms.revealRect.value=movingSleeve?rect.rack:rect.phone;
  }
  let lastSeated:boolean|undefined;
  function frame(yaw:number,pitch:number,zoom:number,u:number,v:number,turn:number,walking:boolean|number=false,viewId=id){
    const worktop=table&&viewId===shotIndex(14);
    mixer?.setTime(clock.value);
    // The Cycles pass for shot 10 already includes the volume.
    if(scene.fog instanceof T.FogExp2)scene.fog.density=enabled.value ? 0 : .24;
    angles.set(yaw,walking?.22*Number(walking):pitch);
    rotation.setFromEuler(delta.set(-pitch,yaw,0,'YXZ'));
    const side=room&&turn===1;
    facingCabinet=room&&turn>=.5;
    const off=!!deskLamp?.off;
    if(table)useBench(worktop);
    else if(!clean)projection.set(side?right:off?nightRoom:caches);
    if(fixed){
      // Live projection keeps the baked room surface from leaving a ghost
      // behind while a movable prop is lifted or transferred.
      const seated=!walking&&!yaw&&!pitch&&!!enabled.value;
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
        fixed.uniforms.liftMask.value=T.MathUtils.smoothstep(travelDistance.value,0,.034);
        lifted.value=seated?T.MathUtils.smoothstep(travelDistance.value,0,.112):1;
      }
      const desk=projection.desk!;
      desk.deskVisible.value=!side;
      desk.deskLit.value=fixed.uniforms.lit.value;
      desk.deskLift.value=fixed.uniforms.liftMask.value;
      desk.deskBounds.value=fixed.uniforms.cleared.value;
      desk.cardHole.value=fixed.uniforms.cardHole.value;
      desk.heldHole.value=fixed.uniforms.heldHole.value;
      if(seated!==lastSeated){
        lastSeated=seated;
        for(const [mesh,mat] of batches)
          if(!liveHandset.has(mesh))mesh.material=seated?fixed:mat;
      }
    }
    if(worktop)heading.copy(benchPose!);
    else heading.slerpQuaternions(pose,rightPose,room?turn:0);
    const lens=worktop?benchRig!:rig;
    const distance=side?rightRig!.distance:lens.distance;
    center.set(0,0,-distance).applyQuaternion(heading).add(worktop?benchOrigin!:origin);
    camera.quaternion.copy(heading).multiply(rotation);
    camera.position.set(0,0,distance).applyQuaternion(camera.quaternion).add(center);
    const {width:w,height:h}=maps[0]?.image??{width:2688,height:1176};
    let shift=(lens.views[0].shiftY??0)*w;
    if(rightRig){
      const view=rightRig.views[0];
      camera.zoom=T.MathUtils.lerp(1,view.lens/rig.views[0].lens,turn);
      shift=T.MathUtils.lerp(shift,(view.shiftY??0)*w,turn);
    }
    camera.setViewOffset(w,h,w*u,h*v-shift,w/zoom,h/zoom);
    if(shelf)shelf.frame(camera,yaw,pitch);
    else camera.updateMatrixWorld();
    studio?.frame();
    if(album?.holding)album.frame();
    if(journal?.holding)journal.frame();
  }
  // Prepare the variants against the same offscreen colour space as optics.
  // Restoring the renderer before awaiting compilation lets the old stage
  // continue to draw until the next set is ready.
  // Reference views can have more material variants than the playable sets.
  // Give them the same preparation instead of linking on the first live draw.
  await prepareView();
  async function prepareView(){
    await nextTask();
    const warm=sceneTarget(renderer);
    const wall=room||table?warmWall(room):undefined;
    if(wall)scene.add(wall);
    const old=renderer.getRenderTarget();
    const release:(()=>void)[]=[];
    async function uploadPlates(){
      await nextTask();
      let slice=performance.now();
      for(const map of new Set([...maps,...night??[],...benchMaps??[],rest,deskClear,corner])){
        if(!map)continue;
        renderer.initTexture(map);
        if(performance.now()-slice>8){
          await nextTask();
          slice=performance.now();
        }
      }
    }
    try{
      renderer.setRenderTarget(warm);
      // A prop at rest and the same prop in hand use different shaders.
      // Queue *both* before waiting; the first return to the desk otherwise
      // links the resting shaders synchronously in render().
      const resting=room||lab?renderer.compileAsync(scene,camera):undefined;
      if(room||lab)for(const key of ['cup','card','photo1','photo2','box','papers','key']){
        for(const root of interactive.get(key)??[])release.push(carryMaterial(root));
      }
      if(room)for(const [mesh,mat] of liveHandset)mesh.material=mat;
      if(mic)mic.halo.visible=true;
      const held=renderer.compileAsync(scene,camera);
      renderer.setRenderTarget(old);
      await Promise.all([resting,held,uploadPlates()]);
      await nextTask();
      renderer.setRenderTarget(warm);
      renderer.render(scene,camera);
      wall?.removeFromParent();
      if(room||benchRig){
        renderer.setRenderTarget(old);
        await nextTask();
        renderer.setRenderTarget(warm);
      }
      while(release.length)release.pop()!();
      if(room)for(const [mesh] of liveHandset)mesh.material=batches.get(mesh)!;
      // The radio and the board share one GLB but have disjoint frusta.
      // Compile alone doesn't upload off-camera buffers or exercise the
      // second projection. Visit both poses before the first camera walk.
      if(benchRig){
        const other=id===shotIndex(13)?shotIndex(14):shotIndex(13);
        frame(0,0,1,0,0,0,true,other);
        renderer.render(scene,camera);
        frame(0,0,1,0,0,0,false,id);
      }else if(room){
        frame(0,0,1,0,0,1,true,cabinetId);
        renderer.render(scene,camera);
        frame(0,0,1,0,0,0,false,0);
      }
      if(room||lab)renderer.render(scene,camera);
    }finally{
      renderer.setRenderTarget(old);
      wall?.removeFromParent();
      warm.dispose();
      if(mic)mic.halo.visible=false;
      for(const [mesh] of liveHandset)mesh.material=batches.get(mesh)!;
      for(const restore of release.reverse())restore();
    }
    await waitForWarmFrame(renderer);
  }
  function dispose(){
    returnPrint?.();returnPrint=undefined;
    volumes?.reset();
    shelf?.reset();
    for(const cache of variants.values())for(const mat of cache.values())mat.dispose();
    variants.clear();
    for(const mat of new Set(liveHandset.values()))mat.dispose();
    mixer?.stopAllAction();
    mixer?.uncacheRoot(curtains);
    if(sheet?.material!==vellum)vellum?.dispose();
    if(sheet?.material!==replacement)replacement?.dispose();
    for(const [mesh,mat] of batches)mesh.material=mat;
    fixed?.dispose();
    occupied?.target.dispose();
    for(const c of [...caches,...benchCaches??[],...right,...clean?[clean]:[],...mid?[mid]:[]]){c.target.dispose();textures.add(c.map)}
    scene.traverse(o=>{
      if(o instanceof T.InstancedMesh)o.dispose();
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
    return {x:.5+u*curve,y:.5+v*(curve+(room?.104*u*u:0))};
  }
  function caretPoint(x:number,y:number){
    const face=facingCabinet?cabinetPanel:panel;
    const size=facingCabinet?cabinetGlass:glass;
    if(!face)return;
    const u=x-.5,v=.5-y;
    const curve=atelier?1:1+(room?.062:.104)*(u*u+v*v);
    const p=face.localToWorld(new T.Vector3(size.x*u/curve,size.y*v/(curve+(room?.104*u*u:0)),0)).project(camera);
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
    for(const ink of inks)ink.map=tex;
  }
  function invalidateNote(){if(pencil)pencil.needsUpdate=true}
  // Only the rack footprint needs the clean depth pass during a swap.
  function exposeRack(moving:boolean){
    movingSleeve=moving;
  }
  const setReceiverMotion=(amount:number)=>setReceiver?.(amount);
  return {get id(){return id},set id(value:number){id=value},scene,camera,frame,useBench,shelf,notebook,volumes,studio,album,journal,padlock,portableRadio,enabled,wire,flare,dispose,refreshScreen,screenPoint,caretPoint,invalidateScreen,painting,reprint,radio,scope,turnDial:dial?.turn,setBand:pilot?.set,pressMic:mic?.set,
    carriedDeskProp,locateCard,invalidateNote,replaceSheet,syncPrint,backlight,rack,exposeRack,setReceiver,setReceiverMotion,setInteractiveLive,interactive,deskLamp};
}
export type Stage=Awaited<ReturnType<typeof loadStage>>;

