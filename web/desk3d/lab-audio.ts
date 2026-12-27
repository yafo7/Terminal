import { playNow } from './play-clock.ts';
import * as T from 'three';
import { propSurface } from './prop-surface.ts';
import { timecode } from './countdown.ts';
import type { OpticalDrive } from './optical-drive.ts';
import { motorPanel } from './motor-controller.ts';
import { spinRadians } from './prop-motion.ts';

export function remainingCD(audio:Pick<HTMLMediaElement,'duration'|'currentTime'|'ended'>){
  if(audio.ended||!Number.isFinite(audio.duration))return 0;
  return Math.max(0,Math.ceil(audio.duration-audio.currentTime));
}

// A single transport survives scene reloads. Neither playback nor platter speed
// depends on the compositor clock, which can be frozen for reduced motion.
export function labAudio(report:(message:string)=>void, onMedia?:(active:boolean)=>void){
  const audio=new Audio();
  audio.onplaying=()=>onMedia?.(true);
  audio.onpause=audio.onended=()=>onMedia?.(false);
  const choose=document.createElement('input');
  choose.type='file';
  choose.accept='audio/*';
  let source='';
  let running=false;
  let elapsed=0,start=0;
  function play(){
    const track=source;
    report('');
    void audio.play().catch(error=>{
      if(track!==source||error.name==='AbortError')return;
      if(error.name==='NotAllowedError')return;
      URL.revokeObjectURL(source);
      source='';
      audio.removeAttribute('src');
      audio.load();
      report('音频无法播放');
    });
  }
  function load(file:File){
    audio.pause();
    if(source)URL.revokeObjectURL(source);
    source=URL.createObjectURL(file);
    audio.src=source;
    play();
  }
  choose.onchange=()=>{
    const file=choose.files?.[0];
    if(file)load(file);
    choose.value='';
  };
  function press(device:'motor'|'cd'){
    if(device==='motor'){
      const now=playNow();
      if(running)elapsed+=now-start;
      else start=now;
      running=!running;
    }else if(!source)choose.click();
    else if(audio.paused)play();
    else audio.pause();
  }
  return {load,press,audio,get running(){return running},get seconds(){return remainingCD(audio)},
    motorTime:(now:number)=>elapsed+(running?Math.max(0,now-start):0)};
}

export function vfd(){
  const canvas=document.createElement('canvas');
  canvas.width=384;
  canvas.height=112;
  const ctx=canvas.getContext('2d')!;
  const texture=new T.CanvasTexture(canvas);
  texture.flipY=false;
  texture.colorSpace=T.SRGBColorSpace;
  const strokes=['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg'];
  const segments=[[0,-39,37,8],[21,-20,8,33],[21,20,8,33],[0,39,37,8],[-21,20,8,33],[-21,-20,8,33],[0,0,37,8]];
  let last=-1;
  function display(seconds:number){
    if(seconds===last)return false;
    last=seconds;
    ctx.fillStyle='#09181f';
    ctx.fillRect(0,0,384,112);
    ctx.fillStyle='#76e4ff';
    const code=timecode(seconds);
    const spacing=384/(code.length+.55);
    for(const [i,char] of [...code].entries()){
      const x=192+(i-(code.length-1)/2)*spacing;
      if(char===':'){
        for(const y of [33,69])ctx.fillRect(x-5,y,10,10);
      }else for(const s of strokes[Number(char)]){
        const [dx,dy,w,h]=segments[s.charCodeAt(0)-97];
        ctx.fillRect(x+dx-w/2,56+dy-h/2,w,h);
      }
    }
    texture.needsUpdate=true;
    return true;
  }
  display(0);
  return {texture,display};
}

function unlit(color:number,map:T.Texture|null=null){
  const material=new T.MeshBasicMaterial({color,map,toneMapped:false});
  // Alpha in the optics pass selects the CRT scanline mask.
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',
      '#include <opaque_fragment>\ngl_FragColor.a=0.;');
  };
  return material;
}

export function audioRack(scene:T.Scene,camera:T.Camera,textures:Set<T.Texture>){
  const targets=new Map<T.Mesh,'motor'|'cd'>();
  const ray=new T.Raycaster();
  const rotor=new T.Group();
  const lamp=unlit(0x991708);
  let pilot:T.MeshBasicMaterial|undefined;
  const remaining=vfd();
  textures.add(remaining.texture);
  scene.add(rotor);
  let rpm=0;
  function take(mesh:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>){
    const {surface,control}=mesh.userData;
    if(control==='motor'||(mesh.parent?.userData.library_id==='M-075'&&mesh.name==='Fascia')){
      // A detached pick mesh avoids retaining the entire original GLTF hierarchy.
      const target=new T.Mesh(mesh.geometry,mesh.material);
      target.matrixWorld.copy(mesh.matrixWorld);
      targets.set(target,control==='motor'?'motor':'cd');
    }
    // The removable record and the two-material platter each have a glTF group.
    const parent=mesh.parent;
    const drive=parent?.userData.part==='vinyl'||parent?.userData.part==='platter_base'?parent.parent:parent;
    if(drive?.userData.rpm){
      rpm=drive.userData.rpm;
      rotor.position.setFromMatrixPosition(drive.matrixWorld);
      const material=mesh.material.clone();
      // Keep the moving label and grooves out of the static lighting capture.
      material.emissive.copy(material.color).multiplyScalar(.21);
      material.emissiveIntensity=1;
      const part=new T.Mesh(mesh.geometry,propSurface(material));
      part.applyMatrix4(mesh.matrixWorld);
      part.position.sub(rotor.position);
      rotor.add(part);
      return true;
    }
    const jewel=parent?.userData.library_id==='M-075'&&/^Pilot[ _]jewel/.test(mesh.name);
    if(surface!=='cd_remaining'&&surface!=='motor_led'&&!jewel)return false;
    if(jewel)pilot=unlit(0x8a3217);
    const face=new T.Mesh(mesh.geometry,jewel?pilot:surface==='cd_remaining'?unlit(0xffffff,remaining.texture):lamp);
    face.applyMatrix4(mesh.matrixWorld);
    scene.add(face);
    return true;
  }
  function hit(x:number,y:number){
    ray.setFromCamera(new T.Vector2(2*x-1,1-2*y),camera);
    for(const [mesh,device] of targets)if(ray.intersectObject(mesh,false).length)return device;
  }
  let panel:ReturnType<typeof motorPanel>|undefined;
  function bindController(root:T.Object3D){
    panel=motorPanel(root,lamp.color);
  }
  function pressMotor(on:boolean,now:number){
    return panel?.press(on,now);
  }
  let previous=-1;
  let lastPlaying=false;
  function update(transport:ReturnType<typeof labAudio>,now:number,active=false,dvd?:OpticalDrive){
    const external=!transport.audio.paused&&!transport.audio.ended;
    const playing=external||!!dvd?.playing;
    const digits=remaining.display(external?transport.seconds:dvd?.seconds??transport.seconds);
    const change=digits||lastPlaying!==playing;
    lastPlaying=playing;
    if(change&&pilot)pilot.color.setHex(playing?0xff6622:0x8a3217).multiplyScalar(playing?3:1);
    const time=transport.motorTime(now);
    const pressing=panel?.update(now,transport.running,active);
    if(previous===time)return !!pressing||change;
    previous=time;
    rotor.rotation.y=spinRadians(time,rpm)%(2*Math.PI);
    return true;
  }
  return {take,hit,update,bindController,pressMotor};
}
