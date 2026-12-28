import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import terminals from './terminals.glb?url';
import {desks,eye,ink,type Desk,type Layout,type Point,type titleStudy} from './layout.ts';
import {raster} from './rasters.ts';
import {FloatDesk} from './float-desk.ts';
import {starfield} from './starfield.ts';
import {catFace} from '../cat-ink.ts';

type Body=T.Object3D;

// Very little light reaches the side of a CRT. Give each bezel its own
// nearby spill and make the glass cast a faint halo across just the trim.
function bezel(body:Body,key:Desk){
  const [x0,y0,z0,x1,y1]=body.userData.raster;
  const width=x1-x0,height=y1-y0;
  const light=new T.PointLight(ink[key],0,width*1.56,2);
  light.position.set((x1+x0)/2,(y0+y1)/2,z0+.22*width);
  const tint=new T.Color(ink[key]);
  // A narrow rim follows each case, including portrait arrangements. The
  // intensity compensates for scaling and the inverse square light falloff.
  const [sx,sy,sz]=body.userData.extent;
  const rim=new T.PointLight(key==='room'?0xff7f35:key==='lab'?0x43bdff:0xcebeff,0);
  const side=key==='lab'?-1:key==='studio'?1:0;
  if(key==='lab')rim.position.set(-sx*.51,sy*.71,sz*.59);
  else rim.position.set(side*sx*.67,sy*.61,sz*(side?.07:-.11));
  const material=new T.ShaderMaterial({
    uniforms:{tint:{value:tint},energy:{value:0}},
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false,
    vertexShader:`varying vec2 p;
      void main(){ p=uv-.5; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`
      varying vec2 p;
      uniform vec3 tint;
      uniform float energy;
      void main(){
        vec2 d=max(abs(p)-.264,0.);
        float glow=exp(-length(d)*19.);
        float edge=smoothstep(.19,.31,max(abs(p.x),abs(p.y)));
        gl_FragColor=vec4(tint,energy*glow*(.26+.74*edge));
      }`
  });
  const plane=new T.Mesh(new T.PlaneGeometry(width*1.78,height*1.78),material);
  plane.position.set((x0+x1)*.5,(y0+y1)*.5,z0+.048*width);
  body.add(plane,light,rim);
  return (brightness:number)=>{
    const size=body.scale.x;
    light.intensity=(width*size)**2*((key==='room'?.236:.164)+.38*brightness);
    light.distance=width*size*2.6;
    rim.intensity=(sx*size)**2*((key==='lab'?.19:key==='room'?.234:.084)+.138*brightness);
    rim.distance=sx*size*1.38;
    material.uniforms.energy.value=.061+.126*brightness;
  };
}

export async function projector({words,motion:mode,screen:style}:ReturnType<typeof titleStudy>){
  if(!window.WebGL2RenderingContext)return;
  const [gltf]=await Promise.all([
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(terminals),
    document.fonts.load('142px "'+catFace+'"')
  ]);
  const root=gltf.scene;
  const pickable:T.Mesh[]=[];
  const pointer=new T.Vector2(),ray=new T.Raycaster();
  const bodies={} as Record<Desk,Body>,glass={} as Record<Desk,ReturnType<typeof raster>>;
  const glow={} as Record<Desk,ReturnType<typeof bezel>>;
  for(const name of desks){
    const body=bodies[name]=root.getObjectByName(name)!;
    const screen=body.children.find(o=>o.userData.panel==='glass') as T.Mesh;
    glass[name]=raster(name,body.userData.raster,words[name],style);
    screen.material=glass[name].material;
    body.traverse(o=>{
      if(!(o instanceof T.Mesh))return;
      o.userData.cabinet=name;
      if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
      pickable.push(o);
      if(!(o.material instanceof T.MeshStandardMaterial))return;
      const mat=o.material;
      if(mat.map)mat.map.anisotropy=4;
      if(mat.normalMap)mat.normalMap.anisotropy=4;
      if(name==='room'&&mat.map)mat.color.multiplyScalar(1.96);
    });
    glow[name]=bezel(body,name);
  }
  const scene=new T.Scene();
  scene.add(root);
  const camera=new T.PerspectiveCamera(34,1,.035,35);
  camera.position.z=eye;
  const canvas=document.createElement('canvas');
  canvas.className='menu-stage';
  canvas.setAttribute('aria-hidden','true');
  const context=canvas.getContext('webgl2',{antialias:true,alpha:false,stencil:false});
  if(!context)return;
  const renderer=new T.WebGLRenderer({canvas,context,antialias:true,alpha:false,stencil:false});
  renderer.setClearColor(0x000000,1);
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.02;
  function sun(rgb:number,level:number,x:number,y:number,z:number){
    const light=new T.DirectionalLight(rgb,level);
    light.position.set(x,y,z);
    scene.add(light);
  }
  sun(0xecf0ff,.68,-2,4,3.4);
  sun(0x63c5ff,2.12,-3,1.2,-2.1);
  sun(0xd7bdff,2.04,2,1.5,-2.4);
  sun(0xffbf86,.22,.18,.34,3.2);
  sun(0x90beff,.39,1.8,-1.9,1.0);
  scene.add(new T.HemisphereLight(0xe4f4ff,0x604880,.23));
  const sky=starfield(scene);
  const newMotion=()=>new FloatDesk(bodies,mode,(p,f)=>hit(p,f)?.id);
  let motion=newMotion();
  await renderer.compileAsync(scene,camera);
  let previous:Layout|undefined;
  function hit(p:Point,f:Layout){
    if(!previous)return;
    pointer.set(p.x/f.w*2-1,1-p.y/f.h*2);
    ray.setFromCamera(pointer,camera);
    const first=ray.intersectObjects(pickable,false)[0];
    if(!first)return;
    const id=first.object.userData.cabinet as Desk;
    return {id,local:bodies[id].worldToLocal(first.point)};
  }
  return {
    canvas,
    get motion(){return motion},
    configure(labels:Record<Desk,string>,reset:boolean){
      if(reset)motion=newMotion();
      for(const id of desks)glass[id].label(labels[id]);
    },
    // One context per document, including repeated sleep/resume cycles.
    // Release the full multisample buffer while the game owns the screen.
    suspend(){
      previous=undefined;
      renderer.setSize(1,1,false);
    },
    dispose(){
      renderer.dispose();
      if(!context.isContextLost())renderer.forceContextLoss();
    },
    lost:()=>context.isContextLost(),
    hit,
    draw(f:Layout,p:Point|undefined,dt:number,still:boolean,tempo:number,keyboard?:Desk){
      if(f!==previous){
        previous=f;
        camera.fov=2*Math.atan(f.h/(2*f.lens))*180/Math.PI;
        camera.aspect=f.w/f.h;
        camera.updateProjectionMatrix();
        const resolution=Math.min(2,Math.max(devicePixelRatio,1.16),3200/f.w,1920/f.h);
        renderer.setSize(Math.max(1,Math.round(f.w*resolution)),Math.max(1,Math.round(f.h*resolution)),false);
      }
      const time=motion.step(f,dt,p,still,tempo,keyboard);
      sky(f,canvas.height/f.h,p,dt,time,still);
      for(const name of desks){
        const power=motion.machines[name].power.value;
        glass[name].draw(time,power);
        const star=mode==='orbit'&&name==='room';
        glow[name](star?.23+.77*power:power);
      }
      renderer.render(scene,camera);
    }
  };
}
