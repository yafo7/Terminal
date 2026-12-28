import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {angle, ramp} from './prop-motion.ts';
import {timed, type StudioSequence} from './studio-motion.ts';

export type LockCue='lift'|'travel'|'insert'|'turn'|'release'|'land'|'rest';
export type LockInventory={open:boolean, inLink:boolean, inDrawer:boolean, hasLock:boolean};
type Finish=(material:T.MeshStandardMaterial)=>T.MeshStandardMaterial;
const point=(x:number,y:number,z:number)=>new T.Vector3(x,y,z);
// Drawer-local +Z points at the player. The M-104 heel and core carry the
// seat measurements from Blender; the M-078 shaft points along local +X.
const ledgeY=-.145,pegX=.193,pegY=.103,pegRadius=.00965;
const stored=point(-.046,-.146,-.18),parked=point(.049,ledgeY+.01955,.067);
const keySize=2.78;
const storePose=angle('y',.27);
const restPose=angle('z',-.077).multiply(angle('x',-Math.PI/2));
const displayPose=angle('z',-.41).multiply(angle('x',Math.PI/2-.19));
const insertion=angle('z',-Math.PI/2).multiply(angle('y',Math.PI/2));
const tip=point(.01824,.001596,0).multiplyScalar(keySize);
const turnAngle=-Math.PI*.485;
const lockLength=4350;
const releaseAt=2210;
const landAt=3400;
const pulse=(t:number,a:number,b:number)=>Math.sin(Math.PI*ramp(t,a,b));

function mechanisms(model:T.Object3D){
  const part=(name:string)=>{
    let node:T.Object3D|undefined;
    model.traverse(o=>{if(o.userData.part===name)node=o});
    if(!node)throw Error('M-104 missing '+name);
    return node;
  };
  const shackle=part('shackle'),core=part('core');
  const {rise_m,swing_rad,seat_m}=shackle.userData;
  const {mouth_m,seat_m:inserted}=core.userData;
  const halfHeight=shackle.parent?.userData.half_height_m;
  if(![rise_m,swing_rad,seat_m,mouth_m,inserted,halfHeight].every(Number.isFinite))
    throw Error('M-104 missing mechanical dimensions');
  const hanging=point(pegX,pegY+pegRadius-seat_m,.054);
  const sill=point(.166,ledgeY+halfHeight,.055);
  function pose(turn:number,rise:number,swing:number){
    core.rotation.z=turnAngle*turn;
    shackle.position.y=rise_m*rise;
    shackle.rotation.y=swing_rad*swing;
  }
  return {pose,shackle,core,hanging,sill,mouth:mouth_m,inserted};
}

// The preview reverses the same joint motion when the author closes the lock.
export function inspectLock(model:T.Object3D){
  const {pose}=mechanisms(model);
  return (t:number)=>pose(ramp(t,0,.32)*(1-ramp(t,.55,.81)),
    ramp(t,.32,.5)+.052*pulse(t,.47,.59),ramp(t,.55,.94)+.038*pulse(t,.88,1));
}

// cb3-2 has baked lighting, so there is no live reflection probe for the
// added metal. Use the room's cool window and warm strip in reflection space.
function cabinetFinish(mat:T.MeshStandardMaterial){
  const steel=mat.name==='Polished shackle steel';
  if(!steel&&mat.name!=='Brushed cabinet brass')return mat;
  const coat=mat.onBeforeCompile;
  const cache=mat.customProgramCacheKey();
  mat.customProgramCacheKey=()=>cache+(steel?'-bow':'-housing');
  mat.onBeforeCompile=(shader,renderer)=>{
    coat.call(mat,shader,renderer);
    const fragment=steel?`
      vec3 ray=reflect(-normalize(vViewPosition),normal);
      float r=ray.x+.17*ray.y;
      float window=smoothstep(-.97,-.68,r)*(1.-smoothstep(-.48,-.12,r));
      float jamb=smoothstep(-.06,.11,r)*(1.-smoothstep(.11,.34,r));
      float warm=smoothstep(.49,.84,r)*(1.-smoothstep(.85,1.,r));
      vec3 light=vec3(.029,.039,.055)+vec3(.10,.13,.16)*smoothstep(.13,.85,ray.y)
        +vec3(.43,.51,.56)*window+vec3(.24,.28,.32)*jamb+vec3(.43,.32,.22)*warm;
      outgoingLight=.22*outgoingLight+light*(.45+diffuseColor.rgb);
    `:`
      // The pinned face has a broad brushed highlight and a narrow glint
      // along each rolled lip. Keep the fine, object-locked grain below it.
      float line=(casting.x+.29*casting.y)*22.+normal.x*2.8+.78*normalize(vViewPosition).x;
      float band=exp(-2.9*line*line);
      float phase=casting.y*8780.+sin(casting.x*180.)*.17;
      float brush=.5+.5*sin(phase)*(1.-smoothstep(.8,3.,fwidth(phase)));
      float rim=smoothstep(.032,.040,abs(casting.y));
      outgoingLight*=.70+.29*band+.084*brush+.09*rim;
      outgoingLight+=vec3(.153,.105,.053)*band*(.65+.35*brush);
    `;
    if(!steel){
      shader.vertexShader='varying vec3 casting;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\ncasting=position;');
      shader.fragmentShader='varying vec3 casting;\n'+shader.fragmentShader;
    }
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',fragment+'\n#include <opaque_fragment>');
  };
  return mat;
}

// The peg, lip and their contact shadows all share the drawer's runner.
function hardware(drawer:T.Object3D,lock:T.Object3D,shackle:T.Object3D,finish:Finish){
  const rim=finish(new T.MeshStandardMaterial({color:0x647b8a,roughness:.41,metalness:.73}));
  const dark=finish(new T.MeshStandardMaterial({color:0x25343e,roughness:.58,metalness:.52}));
  function add(shape:T.BufferGeometry,mat:T.Material,x:number,y:number,z:number){
    const m=new T.Mesh(shape,mat);
    m.position.set(x,y,z);
    drawer.add(m);
    return m;
  }
  function pin(r:number,z:number,h:number,mat:T.Material){
    const m=add(new T.CylinderGeometry(r,r,h,32),mat,pegX,pegY,z);
    m.rotation.x=Math.PI/2;
    return m;
  }
  pin(.021,.022,.007,dark);
  pin(.018,.026,.003,rim);
  pin(pegRadius,.0475,.042,dark).name='Archive hanger';
  pin(.014,.070,.006,rim);
  pin(.010,.073,.003,dark);
  add(new T.TorusGeometry(.0115,.0015,8,32),rim,pegX,pegY,.073);
  add(new RoundedBoxGeometry(.012,.002,.002,1,.0006),rim,pegX,pegY,.074).rotation.z=.58;
  const depth=.066,face=.020;
  const ledge=add(new RoundedBoxGeometry(.244,.006,depth,2,.0015),dark,.115,ledgeY-.003,0);
  ledge.name='Archive return ledge';
  const extension={value:0};
  // The archive light is baked. Project the square foot and the open space
  // inside the bow separately, without writing to the lens mask in alpha.
  const shade=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.CustomBlending,
    blendSrc:T.ZeroFactor,blendDst:T.OneMinusSrcAlphaFactor,
    blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,
    uniforms:{lockAt:{value:lock.position},strength:{value:1},extension,ledgeAt:{value:ledge.position},
      pegAt:{value:new T.Vector2(pegX,pegY)},bow:{value:new T.Vector2(0,1)}},
    vertexShader:`
      varying vec2 panel;
      void main(){
        panel=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform vec3 lockAt,ledgeAt;
      uniform float strength,extension;
      uniform vec2 pegAt,bow;
      varying vec2 panel;
      void main(){
        vec2 p=panel-lockAt.xy-vec2(.004,-.006);
        float base=length(max(abs(p)-vec2(.038,.035),vec2(0.)));
        float contact=1.-smoothstep(.0,.019,base);
        vec2 q=vec2((p.x+.030)/bow.y-.030,p.y-bow.x);
        float arc=abs(length(vec2(q.x,max(q.y-.156,0.)))-.030);
        float wire=(1.-smoothstep(.0,.016,arc))*smoothstep(.028,.045,q.y);
        float peg=1.-smoothstep(.013,.029,distance(panel,pegAt+vec2(.002,-.003)));
        vec2 delta=panel-ledgeAt.xy;
        float ledge=1.-smoothstep(.0,.011,length(vec2(max(abs(delta.x)-.121,0.),delta.y)));
        gl_FragColor=vec4(0.,0.,0.,strength*max(.58*contact,.32*wire)+.35*peg+.32*ledge*extension);
      }`
  });
  const patch=add(new T.PlaneGeometry(.558,.305),shade,0,0,.021);
  patch.onBeforeRender=()=>{
    shade.uniforms.strength.value=lock.visible&&lock.parent===drawer?1-ramp(lock.position.z,.055,.123):0;
    shade.uniforms.bow.value.set(shackle.position.y,Math.cos(shackle.rotation.y));
  };
  return (amount:number)=>{
    extension.value=amount;
    ledge.visible=amount>0;
    ledge.position.z=face+depth*(amount-.5);
  };
}

export class ArchiveLock{
  private inventory?:LockInventory;
  private playing=false;
  private magnification=0;
  private readonly focus=new T.Vector3();
  private readonly project=new T.Vector3();
  private readonly rig:ReturnType<typeof mechanisms>;
  private readonly extend:ReturnType<typeof hardware>;
  get closed(){return this.inventory?.open===false}
  readonly source:T.Object3D;
  readonly drawer:T.Object3D;
  readonly key:T.Object3D;
  readonly lock:T.Object3D;
  constructor(source:T.Object3D,drawer:T.Object3D,key:T.Object3D,lock:T.Object3D,finish:Finish){
    this.source=source;
    this.drawer=drawer;
    this.key=key;
    this.lock=lock;
    this.rig=mechanisms(lock);
    this.extend=hardware(drawer,lock,this.rig.shackle,finish);
    for(const root of [lock,key]){
      root.traverse(n=>{
        if(!(n instanceof T.Mesh))return;
        const mat=finish(n.material);
        n.material=root===lock?cabinetFinish(mat):mat;
      });
    }
    this.drawer.add(lock);
    this.settle();
  }

  sync(files:LockInventory){
    const old=this.inventory;
    this.inventory=files;
    // The game commits its move once, before the first frame. Do not snap a
    // moving or inspected prop to a file slot on unrelated disk events.
    if(this.playing)return;
    this.restLedge();
    if(!old||old.open!==files.open||old.hasLock!==files.hasLock)this.setLock();
    if(!old||old.inDrawer!==files.inDrawer||old.inLink!==files.inLink)this.setKey();
  }
  private setKey(){
    const there=this.inventory?.inDrawer;
    (there?this.drawer:this.source).add(this.key);
    this.key.position.copy(there?parked:stored);
    this.key.quaternion.copy(there?restPose:storePose);
    this.key.scale.setScalar(keySize);
    this.key.visible=!!(there||this.inventory?.inLink);
  }
  private setLock(){
    const opened=!!this.inventory?.open;
    this.lock.visible=this.inventory?.hasLock??true;
    this.lock.position.copy(opened?this.rig.sill:this.rig.hanging);
    this.lock.rotation.set(0,opened?-.064:0,0);
    this.rig.pose(0,+opened,+opened);
  }
  private restLedge(){
    const files=this.inventory;
    this.extend(files?.open&&(files.hasLock||files.inDrawer)?1:0);
  }
  settle(){
    this.playing=false;
    this.magnification=0;
    this.restLedge();
    this.setLock();
    this.setKey();
  }

  // Apply a short lens push to the frame just computed by stage.frame.
  // No change to the walk rig, its home pose, or the CRT projection caches.
  frame(camera:T.PerspectiveCamera){
    const v=camera.view;
    if(!v?.enabled||!this.magnification)return;
    const focus=this.drawer.localToWorld(this.project.copy(this.focus)).project(camera);
    if(Math.abs(focus.x)>1.1||Math.abs(focus.y)>1.1||focus.z>1)return;
    const z=1+5.35*this.magnification,crop=1-1/z;
    const centre=ramp(this.magnification)*.99;
    camera.setViewOffset(v.fullWidth,v.fullHeight,
      v.offsetX+v.width*(crop+centre*focus.x)/2,v.offsetY+v.height*(crop-centre*focus.y)/2,v.width/z,v.height/z);
  }

  // Sample the source drawer only once its rail stops. Until the last tooth
  // is outside the plug, solve the key in the moving cylinder's local frame.
  release(withKey:boolean,play:(cue:LockCue)=>void):StudioSequence{
    this.playing=true;
    const start=withKey?0:releaseAt-460;
    const duration=lockLength-start;
    const {key,lock}=this;
    const {hanging,sill,core,mouth,inserted,pose}=this.rig;
    if(!withKey)key.visible=false;
    const origin=new T.Vector3(),p=new T.Vector3(),q=new T.Quaternion(),offset=new T.Vector3();
    let raised=false;
    const step=(t:number)=>{
      const ms=start+duration*t;
      const reach=ramp(ms,440,1520),fit=ramp(ms,1530,1830);
      const turn=(.12*ramp(ms,1900,2010)+.88*ramp(ms,1990,releaseAt)+.023*pulse(ms,2180,2290))
        *(1-ramp(ms,2410,2620));
      const free=ramp(ms,releaseAt,2340),spring=pulse(ms,2300,2440);
      const pull=ramp(ms,2640,2900),place=ramp(ms,2920,3570);
      // First lift clear of the head, then draw the lock forward and swing
      // the free leg out around the left heel. It never pivots in its bore.
      const off=ramp(ms,2420,2730),swing=ramp(ms,2720,3090)+.044*pulse(ms,3040,3200);
      const drift=ramp(ms,2840,3300);
      const fall=T.MathUtils.clamp((ms-3170)/(landAt-3170),0,1)**2;
      const bounce=pulse(ms,landAt,3530);
      pose(withKey?turn:0,free+.056*spring,swing);
      this.extend(ramp(ms,2540,2950));
      lock.position.lerpVectors(hanging,sill,drift);
      lock.position.y=T.MathUtils.lerp(hanging.y-.014*free-.0015*spring,sill.y,fall)+.0031*bounce;
      lock.position.z+=.045*off*(1-ramp(ms,3160,landAt));
      lock.rotation.set(0,-.064*drift+.095*pulse(ms,2700,3290),
        -.029*pulse(ms,releaseAt,2460)-.064*pulse(ms,2820,landAt)+.021*bounce);
      if(withKey){
        if(!raised){
          this.drawer.worldToLocal(this.source.localToWorld(origin.copy(stored)));
          this.drawer.add(key);
          key.visible=true;
          raised=true;
        }
        const lift=ramp(ms,0,590);
        p.copy(origin);
        p.y+=.426*lift;
        p.z+=.034*lift;
        // Approach square to the front face. The final 24 mm of travel
        // disappear into the channel, then the bow and plug rotate together.
        offset.copy(core.position);
        offset.z+=T.MathUtils.lerp(mouth,inserted,ramp(ms,1640,1880))+.094*(1-fit)+.114*pull;
        offset.applyQuaternion(lock.quaternion).add(lock.position);
        q.copy(lock.quaternion).multiply(core.quaternion).multiply(insertion);
        offset.sub(this.project.copy(tip).applyQuaternion(q));
        p.lerp(offset,reach);
        const arc=Math.sin(Math.PI*reach);
        p.y+=.29*arc;
        p.z+=.68*arc;
        p.lerp(parked,place);
        p.z+=.055*Math.sin(Math.PI*place);
        p.y+=.032*Math.sin(Math.PI*place)+.002*pulse(ms,3570,3680);
        key.position.copy(p);
        key.quaternion.slerpQuaternions(storePose,displayPose,ramp(ms,230,840))
          .slerp(q,ramp(ms,970,1520)).slerp(restPose,place);
        key.scale.setScalar(keySize*(1+.43*arc));
      }
      // Keep the whole long shackle in frame, then include the parked key.
      this.focus.lerpVectors(hanging,sill,drift);
      this.focus.y+=.092+.013*free;
      this.focus.x-=.054*drift;
      this.magnification=(withKey?ramp(ms,890,1870):.65*ramp(ms,start,releaseAt+220))*
        (1-ramp(ms,3670,lockLength));
    };
    const cues:[number,LockCue][]=[];
    if(withKey)cues.push([35,'lift'],[710,'travel'],[1870,'insert'],[2020,'turn']);
    cues.push([releaseAt,'release'],[landAt,'land']);
    if(withKey)cues.push([3570,'rest']);
    return timed<LockCue>({duration,step,finish:()=>this.settle()},play,
      cues.map(([ms,sound])=>[(ms-start)/duration,sound]));
  }
}
