import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { type Model,modelURL } from './catalog';
import { Countdown } from './countdown';
import { radioLED } from './radio-led';
import { radioScope, SCOPE_HZ } from './radio-scope';
import { PropPreview } from './prop-preview';
import { preparePrints } from './studio-prints';

function release(root:T.Object3D){
  const maps=new Set<T.Texture>();
  root.traverse(node=>{
    if(!(node instanceof T.Mesh))return;
    node.geometry.dispose();
    for(const m of Array.isArray(node.material)?node.material:[node.material]){
      for(const field of Object.values(m))if(field instanceof T.Texture)maps.add(field);
      m.dispose();
    }
  });
  for(const map of maps){
    map.dispose();
    if(typeof ImageBitmap!=='undefined'&&map.image instanceof ImageBitmap)map.image.close();
  }
}

// Keep the studio lighting and GPU context between inspections.
export class ModelView{
  private renderer:T.WebGLRenderer;
  private scene=new T.Scene();
  private camera=new T.PerspectiveCamera(32,1,.01,65);
  private controls:OrbitControls;
  private wireMat=new T.MeshBasicMaterial({color:0xffb580,wireframe:true});
  private shadow=new T.Mesh(new T.PlaneGeometry(20,20),new T.ShadowMaterial({opacity:.26,transparent:true}));
  private model?:T.Group;
  private version=0;
  private frame=0;
  private secondTick=0;
  private clearScope?:()=>void;
  private yaw=0;
  private rise=0;
  private canvas:HTMLCanvasElement;
  preview?:PropPreview;
  constructor(canvas:HTMLCanvasElement){
    this.canvas=canvas;
    const r=this.renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'});
    r.setPixelRatio(Math.min(2,devicePixelRatio));
    r.setClearColor(0x000000,0);
    r.toneMapping=T.AgXToneMapping;
    r.toneMappingExposure=.96;
    r.shadowMap.enabled=true;r.shadowMap.type=T.PCFShadowMap;
    const studio=new RoomEnvironment(),generator=new T.PMREMGenerator(r);
    this.scene.environment=generator.fromScene(studio,.035).texture;
    this.scene.environmentIntensity=.32;
    studio.dispose();generator.dispose();
    const key=new T.DirectionalLight(0xffead0,2.36);
    key.position.set(-2.3,4,3.5);key.castShadow=true;
    Object.assign(key.shadow.camera,{top:2,bottom:-2,left:-2,right:2,near:.1,far:12});
    key.shadow.camera.updateProjectionMatrix();
    key.shadow.mapSize.set(1536,1536);key.shadow.normalBias=.002;
    key.shadow.bias=-.00016;key.shadow.radius=4;
    const rim=new T.DirectionalLight(0xc9e3ff,2.1);rim.position.set(1.4,2,-3);
    const side=new T.DirectionalLight(0xd7e6ff,.95);side.position.set(3,.65,1);
    this.shadow.rotation.x=-Math.PI/2;
    this.shadow.receiveShadow=true;
    this.scene.add(key,rim,side,this.shadow);
    this.controls=new OrbitControls(this.camera,canvas);
    this.controls.enablePan=false;
    this.controls.minDistance=.36;this.controls.maxDistance=12;
    this.controls.autoRotateSpeed=1.32;
    this.controls.addEventListener('change',()=>this.refresh());
    let down:PointerEvent|undefined;
    canvas.addEventListener('pointerdown',e=>{down=e.isPrimary&&e.button===0?e:undefined});
    canvas.addEventListener('pointercancel',()=>{down=undefined});
    canvas.addEventListener('pointermove',e=>{
      if(down&&Math.hypot(e.clientX-down.clientX,e.clientY-down.clientY)>5)down=undefined;
    });
    canvas.addEventListener('pointerup',e=>{
      if(!down||e.pointerId!==down.pointerId||!this.model||!this.preview?.label)return;
      down=undefined;
      const rect=canvas.getBoundingClientRect(),ray=new T.Raycaster();
      ray.setFromCamera(new T.Vector2((e.clientX-rect.left)*2/rect.width-1,1-(e.clientY-rect.top)*2/rect.height),this.camera);
      const hit=ray.intersectObject(this.model).find(item=>{
        for(let p:T.Object3D|null=item.object;p;p=p.parent)if(!p.visible)return false;
        return true;
      });
      if(hit)this.preview.act(hit.object);
    });
    new ResizeObserver(()=>this.resize()).observe(canvas.parentElement!);
  }
  clear(){
    this.version++;
    this.preview?.dispose();this.preview=undefined;
    this.clearScope?.();this.clearScope=undefined;
    window.clearInterval(this.secondTick);
    cancelAnimationFrame(this.frame);this.frame=0;
    if(this.model){
      this.scene.remove(this.model);
      release(this.model);this.model=undefined;
      this.renderer.renderLists.dispose();
    }
    this.renderer.clear();
  }
  async load(m:Model){
    const v=++this.version;
    const {scene:root,animations}=await new GLTFLoader().loadAsync(modelURL(m.id));
    root.animations=animations;
    const entries=await preparePrints(m.id,root).catch(err=>{console.warn(err);return []});
    if(v!==this.version){release(root);return}
    root.updateMatrixWorld(true);
    const box=new T.Box3().setFromObject(root,true),center=box.getCenter(new T.Vector3());
    const scale=1.65/box.getSize(new T.Vector3()).length();
    root.scale.setScalar(scale);
    root.position.copy(center).multiplyScalar(-scale);
    this.shadow.position.y=(box.min.y-center.y)*scale-.002;
    root.traverse(o=>{
      if(!(o instanceof T.Mesh))return;
      if(m.id==='M-007'&&o.userData.screen==='Waterfall'){
        const original=o.material;
        const scope=radioScope(o.geometry);
        o.material=scope.material;
        const reduced=matchMedia('(prefers-reduced-motion: reduce)');
        const paint=()=>{
          if(document.hidden)return;
          // The catalogue dial is a standalone demonstration. It never
          // submits a channel or changes the puzzle in the Lab.
          const pos=this.preview?.tuning??.5;
          const pair=this.preview?.on?`${Math.round(530+1180*pos)},${(87.5+20.5*pos).toFixed(1)}`:'';
          if(scope.update(performance.now(),pair,pair?'tuned':'idle',reduced.matches))this.refresh();
        };
        paint();
        const timer=window.setInterval(paint,1000/SCOPE_HZ);
        this.clearScope=()=>{
          window.clearInterval(timer);
          o.material=original;
          scope.map.dispose();scope.material.dispose();
        };
      }
      if(o.userData.surface==='countdown'){
        const led=radioLED(o,false);
        const timer=new Countdown(led.initial);
        timer.start();
        this.secondTick=window.setInterval(()=>{
          if(led.display(timer.remaining))this.refresh();
          if(!timer.running)window.clearInterval(this.secondTick);
        },1000);
      }
      o.castShadow=true;
      o.receiveShadow=true;
      // Opaque shadows need no colour texture. Keep Three's shared depth
      // material from carrying an already released bitmap into the next prop.
      o.onBeforeShadow=(_r,_scene,_cam,_light,_geometry,depth)=>{
        if(depth instanceof T.MeshDepthMaterial&&!depth.alphaTest)depth.map=null;
      };
      for(const mat of Array.isArray(o.material)?o.material:[o.material]){
        if(mat.userData.portable_tint&&mat.map){
          mat.color.fromArray(mat.userData.portable_tint);
          mat.map.anisotropy=8;
        }
      }
    });
    this.model=root;this.scene.add(root);
    this.yaw=T.MathUtils.degToRad(m.id==='M-008'?36:m.yaw);this.rise=T.MathUtils.degToRad(m.rise);
    this.home();
    this.preview=new PropPreview(m.id,root,this.camera,()=>this.refresh(),entries);
  }
  home(){this.fitModel()}
  private fitModel(){
    if(!this.model)return;
    const p=this.canvas.parentElement!;
    this.camera.aspect=p.clientWidth/p.clientHeight;
    const center=this.preview?.on&&[85,96,102].includes(this.preview.code)?
      new T.Box3().setFromObject(this.model,true).getCenter(new T.Vector3()):new T.Vector3();
    const {yaw:a,rise:b}=this;
    const direction=new T.Vector3(Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(a)*Math.cos(b));
    this.camera.position.copy(direction).multiplyScalar(4);
    this.camera.lookAt(0,0,0);
    const inv=this.camera.quaternion.clone().invert();
    const tan=Math.tan(T.MathUtils.degToRad(this.camera.fov*.5));
    let distance=1;
    const point=new T.Vector3();
    this.model.updateMatrixWorld(true);
    this.model.traverse(o=>{
      if(!(o instanceof T.Mesh))return;
      const pos=o.geometry.getAttribute('position');
      for(let i=0;i<pos.count;i++){
        point.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld).sub(center).applyQuaternion(inv);
        distance=Math.max(distance,point.z+Math.max(Math.abs(point.x)/(.78*this.camera.aspect),Math.abs(point.y)/.74)/tan);
      }
    });
    this.camera.position.copy(direction).multiplyScalar(distance).add(center);
    this.camera.updateProjectionMatrix();
    this.controls.target.copy(center);this.controls.update();this.refresh();
  }
  resize(){
    if(!this.model||this.canvas.hidden||!this.canvas.clientWidth)return;
    const w=this.canvas.clientWidth,h=this.canvas.clientHeight;
    this.renderer.setSize(w,h,false);
    // Resizing the preview should never interrupt cueing or playback.
    if(Math.abs(this.camera.aspect-w/h)>.05)this.fitModel();
    this.camera.aspect=w/h;this.camera.updateProjectionMatrix();this.refresh();
  }
  wire(on:boolean){this.scene.overrideMaterial=on?this.wireMat:null;this.refresh()}
  setSpin(on:boolean){this.controls.autoRotate=on;this.refresh()}
  private refresh(){
    if(this.frame||!this.model)return;
    this.frame=requestAnimationFrame(now=>{
      this.frame=0;
      if(!this.model||this.canvas.hidden)return;
      const changing=this.preview?.busy;
      const moving=this.preview?.update(now);
      if(changing&&this.preview&&!this.preview.busy&&[85,96,102].includes(this.preview.code)){
        // Orbit the opened prop, not the closed model's former centre.
        const center=new T.Box3().setFromObject(this.model,true).getCenter(new T.Vector3());
        this.controls.target.copy(center);
        this.controls.update();
      }else if(this.controls.autoRotate&&!changing)this.controls.update();
      this.shadow.visible=this.camera.position.y>this.shadow.position.y&&!this.scene.overrideMaterial;
      this.renderer.render(this.scene,this.camera);
      if(moving||this.controls.autoRotate)this.refresh();
    });
  }
}
