import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Object3D,Scene,Points,Vector3,Texture,Mesh} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {FloatDesk} from '../desk3d/title/float-desk.ts';
import {MenuPress} from '../desk3d/title/gesture.ts';
import {starfield} from '../desk3d/title/starfield.ts';
import {orbitalPose,orbitSeconds,type Motion} from '../desk3d/title/orbit.ts';
import {actions,credits,desks,eye,framing,idleLine,menuStudy,Spring,titleStudy,type Desk,type Point,type Layout} from '../desk3d/title/layout.ts';

const file=readFileSync(new URL('../desk3d/title/terminals.glb',import.meta.url));
const gltf=JSON.parse(file.toString('utf8',20,20+file.readUInt32LE(12)));

test('the title GLB only contains three bare housings with live glass and contact shadows',()=>{
  assert.equal(file.toString('ascii',0,4),'glTF');
  assert.equal(file.readUInt32LE(4),2);
  assert.equal(file.readUInt32LE(8),file.length);
  assert.doesNotMatch(JSON.stringify(gltf),/Adhesive tab|Canary|RadioLED|clock face|sticky note/i);
  const nodes=gltf.scenes[gltf.scene??0].nodes.map((id:number)=>gltf.nodes[id]);
  assert.deepEqual(nodes.map((n:{name:string})=>n.name).sort(),[...desks].sort());
  for(const {name,extras,children} of nodes){
    assert.equal(extras.desk,name);
    assert.ok(extras.extent.every((v:number)=>Number.isFinite(v)&&v>0));
    const [x0,y0,z,x1,y1]=extras.raster;
    assert.ok(x0<x1&&y0<y1&&z>0);
    const roles=new Map<string,number>();
    for(const id of children)roles.set(gltf.nodes[id].extras.panel,id);
    assert.deepEqual([...roles.keys()].sort(),['glass','housing']);
    const panels=(id:string)=>gltf.meshes[gltf.nodes[roles.get(id)!].mesh].primitives;
    for(const {material} of panels('glass')){
      const surface=gltf.materials[material];
      assert.equal(surface.emissiveTexture,undefined);
      assert.equal(surface.pbrMetallicRoughness?.baseColorTexture,undefined);
    }
    for(const p of panels('housing'))assert.ok(Number.isInteger(p.attributes.COLOR_0),'Missing contact occlusion');
  }
  assert.ok(gltf.images.every((i:{bufferView:number})=>Number.isInteger(i.bufferView)));
});

test('the desktop orbit loads all three computers without a runtime geometry decoder',async()=>{
  // Node lacks the browser's image decoder. Only stub WebP, leaving all
  // geometry to the same plain GLTFLoader as the sandboxed player.
  const loader=new GLTFLoader().register(()=>({name:'EXT_texture_webp',loadTexture:async()=>new Texture()}));
  const {scene}=await loader.parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),'');
  for(const desk of desks){
    const body=scene.getObjectByName(desk);
    assert.ok(body);
    let vertices=0;
    body.traverse(node=>{
      if(!(node instanceof Mesh))return;
      const geo=node.geometry;
      geo.computeBoundingSphere();
      assert.ok(Number.isFinite(geo.boundingSphere.radius)&&geo.boundingSphere.radius>0);
      vertices+=geo.attributes.position.count;
    });
    assert.ok(vertices>0,desk);
  }
});

function prototype(w=1600,h=900,still=false,mode:Motion='free'){
  const f=framing(w,h);
  const bodies={} as Record<Desk,Object3D>;
  for(const id of desks){
    const body=bodies[id]=new Object3D();
    body.userData=gltf.nodes.find((node:{name:string})=>node.name===id).extras;
  }
  const motion=new FloatDesk(bodies,mode);
  const step=(n=1,p?:Point)=>{
    for(let i=0;i<n;i++)motion.step(f,1/60,p,still);
  };
  function project(id:Desk,local:Vector3){
    const v=local.clone().applyMatrix4(bodies[id].matrixWorld);
    return {x:f.w/2+v.x*f.lens/(eye-v.z),y:f.cy-v.y*f.lens/(eye-v.z)};
  }
  function pick(id:Desk,local=new Vector3(0,0,bodies[id].userData.raster[2])){
    const p=project(id,local);
    motion.grab(id,p,local,0);
    return p;
  }
  step();
  return {bodies,f,motion,step,project,pick};
}

test('idle credits read left to right with open space around the floating cases',()=>{
  assert.deepEqual(credits,{room:'yafo',lab:'777',studio:'present'});
  assert.equal(idleLine,'yafo 777 present');
  for(const [width,height] of [[390,844],[830,820],[1366,768],[2549,1135],[2560,720]]){
    const {motion,step,bodies,f}=prototype(width,height);
    const {lab,room,studio}=motion.machines;
    const start={x:room.x,y:room.y,z:room.z};
    let displacement=0,depth=0;
    for(let i=0;i<45;i++){
      step(26);
      const order=[...desks].sort((a,b)=>motion.machines[a].x-motion.machines[b].x);
      assert.equal(order.map(id=>credits[id]).join(' '),idleLine);
      assert.equal(motion.selected,undefined);
      assertInside(motion,f,bodies);
      if(width/height>1.4){
        assert.ok(room.right-room.left<width*.26);
        assert.ok(lab.left-room.right>f.span*.042);
        assert.ok(studio.left-lab.right>f.span*.042);
      }else if(width/height<.7){
        assert.ok(room.bottom<lab.top&&lab.bottom<studio.top);
      }
      displacement=Math.max(displacement,Math.hypot(room.x-start.x,room.y-start.y));
      depth=Math.max(depth,Math.abs(room.z-start.z));
    }
    assert.ok(displacement>height*.035&&depth>.15);
  }
});

test('the two CRT treatments share orbital motion, menu words and tempo',()=>{
  const defaults=titleStudy(new URLSearchParams());
  assert.equal(defaults.motion,'orbit');
  assert.equal(defaults.screen,'cat');
  for(const mode of ['title','sleep']){
    const cat=titleStudy(new URLSearchParams({mode,screen:'cat'}));
    const text=titleStudy(new URLSearchParams({mode,screen:'text'}));
    assert.equal(cat.motion,'orbit');
    assert.equal(cat.screen,'cat');
    assert.deepEqual(menuStudy(mode==='sleep'),cat);
    assert.equal(cat.words,mode==='sleep'?actions.sleep:actions.cleared);
    assert.deepEqual(text,{...cat,screen:'text'});
  }
});

test('a short press needs the original visible machine and tolerates small pointer jitter',()=>{
  for(const id of desks){
    const press=()=>new MenuPress(id,{x:412,y:211},{timeStamp:500,pointerId:1,pointerType:'mouse'});
    assert.ok(press().release({x:415,y:213},650,id));
    assert.ok(!press().release({x:412,y:211},620,desks.find(other=>other!==id)));
    assert.ok(!press().release({x:412,y:211},620,undefined));
    assert.ok(!press().release({x:412,y:211},1200,id));
    assert.ok(!press().release({x:412,y:211},480,id));
  }
});

test('a drag cannot become an action, even after returning to the exact press point',()=>{
  for(const pointerType of ['mouse','pen','touch'])for(const id of desks){
    const p={x:800,y:450};
    const press=()=>new MenuPress(id,p,{timeStamp:80,pointerId:3,pointerType});
    const path=press();
    for(const offset of [3,15,235,-70,3,0])path.track({x:p.x+offset,y:p.y});
    assert.ok(!path.release(p,323,id));
    // Some devices only report the final displacement on pointerup.
    assert.ok(!press().release({x:800,y:483},145,id));
    assert.ok(press().release(p,320,id));
  }
});

test('keyboard focus can select any moving CRT without stopping the orbits',()=>{
  const {motion,f}=prototype(1600,900,false,'orbit');
  for(const id of desks){
    const start=motion.machines.lab.x;
    for(let i=0;i<60;i++)motion.step(f,1/60,undefined,false,1,id);
    assert.equal(motion.selected,id);
    assert.equal(motion.machines[id].power.value,1);
    assert.ok(Math.abs(start-motion.machines.lab.x)>10);
  }
  motion.step(f,1/60,undefined,false);
  assert.equal(motion.selected,undefined);
});

test('only the nearby computer reveals the matching postgame or sleep action',()=>{
  const {motion,step}=prototype();
  assert.equal(motion.selected,undefined);
  const words={room:['进入房间','继续游戏'],lab:['设置','设置'],studio:['退出','回到主页面']};
  for(const id of desks){
    const s=motion.machines[id];
    const edge=s.polygon.reduce((a,b)=>a.x<b.x?a:b);
    assert.equal(motion.near({x:edge.x-14,y:edge.y}),id);
    step(42,{x:s.x,y:s.y});
    assert.equal(motion.selected,id);
    assert.deepEqual(desks.filter(key=>motion.machines[key].power.value>.01),[id]);
    assert.deepEqual([actions.cleared[id],actions.sleep[id]],words[id]);
    step(40);
    assert.equal(motion.selected,undefined);
    assert.equal(s.power.value,0);
  }
});

test('the same off-centre point stays beneath the mouse through reversals and tilt',()=>{
  for(const id of desks){
    const {motion,step,bodies,project,pick}=prototype();
    const [x,y,z,right,top]=bodies[id].userData.raster;
    const local=new Vector3(x+(right-x)*.72,y+(top-y)*.8,z);
    const start=pick(id,local);
    for(let i=1;i<=90;i++){
      const p={x:start.x+(800-start.x)*.75+Math.sin(i*.15)*163,y:start.y+Math.sin(i*.11)*74};
      motion.move(p,i*16);
      step(1,p);
      const grabbed=project(id,local);
      assert.ok(Math.hypot(p.x-grabbed.x,p.y-grabbed.y)<.001,id);
      assert.equal(motion.selected,id);
      assert.equal(motion.holding,id);
    }
    motion.drop(true);
    step(70);
    assert.equal(motion.holding,undefined);
    assert.equal(motion.selected,undefined);
    assert.equal(motion.machines[id].lift.value,0);
  }
});

test('a quick drop keeps the final pointer position and comes to rest away from the initial slot',()=>{
  for(const still of [false,true]){
    const {motion,step,pick,f}=prototype(1600,900,still);
    pick('room');
    const p={x:460,y:585};
    motion.move(p,105);
    motion.drop();
    step();
    assert.equal(motion.holding,undefined);
    const s=motion.machines.room;
    assert.ok(Math.abs(s.x-p.x)<20&&Math.abs(s.y-p.y)<22);
    step(still?0:114);
    assert.ok(s.y-f.home.room.y>75);
    assert.ok(Math.hypot(s.vx,s.vy)<.1);
    assert.equal(s.lift.value,0);
    assert.equal(motion.selected,undefined);
    assert.equal(motion.near(s),'room');
  }
});

function assertInside(motion:FloatDesk,f:Layout,bodies:Record<Desk,Object3D>){
  const point=new Vector3();
  for(const id of desks){
    const body=bodies[id];
    const [w,h,d]=body.userData.extent;
    for(let k=0;k<8;k++){
      point.set(k&1?w:-w,k&2?h:-h,k&4?d:-d).multiplyScalar(.5).applyMatrix4(body.matrixWorld);
      const distance=eye-point.z;
      assert.ok(distance>.035&&distance<35);
      assert.ok(Math.abs(point.x*f.lens/distance)<f.w*.5);
      const y=f.cy-point.y*f.lens/distance;
      assert.ok(y>0&&y<f.h);
    }
    assert.ok(motion.machines[id].polygon.length>=4);
  }
}

// A projected overlap is intentional. Actual depth ranges must remain
// separated, so the nearer model occludes the complete rear case.
function layers(motion:FloatDesk){
  const {machines}=motion;
  let overlaps=0;
  for(const [i,id] of desks.entries())for(const key of desks.slice(i+1)){
    const a=machines[id],b=machines[key];
    if(a.right<=b.left||a.left>=b.right||a.top>=b.bottom||a.bottom<=b.top)continue;
    assert.ok(a.farthest<b.nearest||b.farthest<a.nearest,[id,key,a.z,b.z].join(' / '));
    overlaps++;
  }
  return overlaps;
}

test('free dragging permits a three-way stack, last one grabbed is in front',()=>{
  for(const still of [false,true]){
    const {motion,pick,step,bodies,f}=prototype(1600,900,still);
    const p={x:800,y:450};
    for(const id of ['studio','lab','room','studio'] as const){
      pick(id);
      motion.move(p,160);
      step(40,p);
      layers(motion);
      motion.drop();
      step(still?1:65);
      assert.equal(motion.near(p),id);
      assertInside(motion,f,bodies);
    }
    assert.equal(layers(motion),3);
    if(still)for(const id of desks){
      const s=motion.machines[id];
      assert.ok(Math.hypot(s.x-p.x,s.y-p.y)<18);
    }
  }
});

test('both studies keep the grabbed machine in view through extreme drags and resizing',()=>{
  for(const mode of ['free','orbit'] as const)for(const still of [false,true]){
    for(const ratio of [.43,.72,1,1.36,16/9,21/9,32/9]){
      const {motion,bodies,pick,step,f}=prototype(800*ratio,800,still,mode);
      for(const [x,y] of [[-1,-1],[.5,.5],[2,2],[2,-1],[-1,2]]){
        const p={x:x*f.w,y:y*f.h};
        for(const id of desks){
          pick(id);
          motion.move(p,70);
          step(8,p);
          assertInside(motion,f,bodies);
          layers(motion);
          motion.drop();
          step(still?1:75);
          assertInside(motion,f,bodies);
          layers(motion);
        }
      }
      const rotated=framing(f.h,f.w);
      motion.step(rotated,1/60,undefined,still);
      assertInside(motion,rotated,bodies);
    }
  }
});

test('the blue and white planets pass in front of and behind the yellow star, twice and once per cycle',()=>{
  for(const [w,h] of [[390,844],[800,800],[1600,900],[2549,1135]]){
    const {motion,f,bodies,step}=prototype(w,h,false,'orbit');
    const turns={lab:0,studio:0};
    const front=new Set<string>(),rear=new Set<string>();
    const previous={lab:0,studio:0};
    for(let i=0;i<=orbitSeconds*60;i++){
      const {room}=motion.machines;
      assert.ok(Math.abs(room.x-w/2)<.001&&Math.abs(room.y-h/2)<.001);
      assertInside(motion,f,bodies);
      layers(motion);
      for(const key of ['lab','studio'] as const){
        const s=motion.machines[key];
        const angle=Math.atan2(s.y-room.y,s.x-room.x);
        const change=angle-previous[key];
        if(i)turns[key]+=Math.atan2(Math.sin(change),Math.cos(change))/(2*Math.PI);
        previous[key]=angle;
        if(s.left<room.right&&s.right>room.left&&s.bottom>room.top&&s.top<room.bottom){
          (s.z<room.z?front:rear).add(key);
        }
      }
      step();
    }
    assert.ok(Math.abs(turns.lab-2)<.001&&Math.abs(turns.studio-1)<.001);
    assert.equal(front.size,2);
    assert.equal(rear.size,2);
  }
});

test('hover never changes either orbit, including during a transit or on the sleep screen',()=>{
  for(const mode of ['title','sleep']){
    const {tempo}=titleStudy(new URLSearchParams({mode}));
    const control=prototype(1600,900,false,'orbit');
    const guided=prototype(1600,900,false,'orbit');
    const selected=new Set<Desk>();
    for(let i=0;i<Math.ceil(60*orbitSeconds/tempo);i++){
      const target=desks[Math.floor(i/132)%3];
      const {x,y}=guided.motion.machines[target];
      control.motion.step(control.f,1/60,undefined,false,tempo);
      guided.motion.step(guided.f,1/60,{x,y},false,tempo);
      if(guided.motion.selected)selected.add(guided.motion.selected);
      for(const id of desks){
        const a=guided.motion.machines[id],b=control.motion.machines[id];
        assert.ok(Math.hypot(a.x-b.x,a.y-b.y)<.001,`${mode}: hover on ${target} moved ${id} at frame ${i}`);
      }
      layers(guided.motion);
    }
    assert.deepEqual(selected,new Set(desks));
  }
});

test('holding one machine lets the unheld planet keep moving and returns to the live orbit',()=>{
  for(const held of desks){
    const base=prototype(1600,900,false,'orbit');
    const live=prototype(1600,900,false,'orbit');
    const other=held==='lab'?'studio':'lab';
    live.pick(held);
    const p={x:760,y:708};
    live.motion.move(p,100);
    for(let i=0;i<3*60;i++){
      live.step(1,p);
      base.step();
      const a=live.motion.machines[other],b=base.motion.machines[other];
      assert.ok(Math.hypot(a.x-b.x,a.y-b.y)<.001);
    }
    live.motion.drop();
    live.step(120);
    base.step(120);
    const a=live.motion.machines[held],b=base.motion.machines[held];
    assert.ok(Math.hypot(a.x-b.x,a.y-b.y)<.1);
  }
});

test('near-side planets grow in perspective, a held machine re-enters its moving orbit',()=>{
  const {motion,f,pick,step}=prototype(1600,900,false,'orbit');
  const near=orbitalPose(f,'studio',Math.PI/2);
  const far=orbitalPose(f,'studio',3*Math.PI/2);
  assert.ok(near.z<far.z&&near.width>far.width);
  assert.ok(Math.abs(near.width*near.z-far.width*far.z)<.001);
  for(const id of desks){
    pick(id);
    const p={x:880,y:632};
    motion.move(p,225);
    step(15,p);
    assert.equal(motion.selected,id);
    assert.equal(motion.holding,id);
    motion.drop();
    for(let i=0;i<126;i++){step();layers(motion)}
    assert.equal(motion.holding,undefined);
    const s=motion.machines[id];
    const distance=Math.hypot(s.x-f.w*.5,s.y-f.h*.5);
    assert.ok(id==='room'?distance<1:distance>75);
  }
});

test('starfield adds only a sparse set of 3D points with no background imagery',()=>{
  const scene=new Scene();
  const sky=starfield(scene);
  const f=framing(1600,900);
  sky(f,1,undefined,1/60,0,false);
  assert.equal(scene.background,null);
  assert.equal(scene.children.length,1);
  const stars=scene.children[0];
  assert.ok(stars instanceof Points);
  assert.doesNotMatch(stars.material.fragmentShader,/sampler|texture/);
  const attr=stars.geometry.getAttribute('position');
  let visible=0;
  for(let i=0;i<stars.geometry.drawRange.count;i++){
    const d=-attr.getZ(i);
    assert.ok(d>14&&d<35);
    if(Math.abs(attr.getX(i)*stars.scale.x*f.lens/d)<f.w*.5&&
       Math.abs(attr.getY(i)*stars.scale.y*f.lens/d)<f.h*.5)visible++;
  }
  assert.ok(visible>20&&visible<220);
  sky(f,1,{x:900,y:320},1/60,5,false);
  assert.notEqual(stars.position.x,0);
  sky(f,1,{x:900,y:320},1/60,5,true);
  assert.equal(stars.position.x,0);
  assert.equal(stars.position.y,0);
  stars.geometry.dispose();
  stars.material.dispose();
});

test('interrupting a move is frame-rate independent and reduced motion settles at once',()=>{
  const at=(hz:number)=>{
    const spring=new Spring();
    for(const target of [1,0,1]){
      for(let i=0;i<hz/10;i++)spring.follow(target,1/hz,12);
    }
    return spring;
  };
  const slow=at(30),fast=at(120);
  assert.ok(Math.abs(slow.value-fast.value)<1e-6&&Math.abs(slow.speed-fast.speed)<1e-6);
  assert.ok(slow.value>0&&slow.value<1);
  assert.equal(slow.follow(0,0,12,true),0);
  assert.equal(slow.speed,0);
  assert.equal(fast.follow(1,1,17),1);
});
