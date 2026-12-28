import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {drawerKey} from '../desk3d/desk-motion.ts';
import {cabinetId, inRoom, shots} from '../desk3d/shots.ts';

const base=new URL('../desk3d/public/',import.meta.url);
const read=(file:string)=>readFileSync(new URL(file,base));
const bytes=read('desk.glb');
const scene=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
type Part={name:string;children?:number[];extras?:Record<string,unknown>};
const parts:Part[]=scene.nodes;
const byName=(name:string)=>scene.nodes.find((o:Part)=>o.name===name);

test('01 and 02 share the original eye point and lens through a 90 degree right turn',()=>{
  assert.deepEqual(shots.map((_,i)=>i).filter(inRoom),[0,cabinetId]);
  assert.equal(scene.scenes.length,1);
  assert.equal(scene.cameras.length,2);
  const front=byName('Desk camera'),right=byName('Archive camera');
  assert.deepEqual(front.translation,right.translation);
  const cameras=[front,right].map(c=>scene.cameras[c.camera].perspective);
  assert.deepEqual(cameras[1],cameras[0]);
  for(const [i,key] of ['01','12'].entries()){
    const rig=JSON.parse(read('sets/'+key+'/rig.json').toString());
    assert.equal(rig.views.length,3);
    const v=rig.views[0];
    const q=i?[0,-Math.SQRT1_2,0,Math.SQRT1_2]:[0,0,0,1];
    assert.ok(v.position.every((a:number,n:number)=>Math.abs(a-front.translation[n])<1e-5));
    assert.ok(v.rotation.every((a:number,n:number)=>Math.abs(a-q[n])<1e-5));
    assert.equal(v.lens,36.5625);
    assert.equal(v.shiftY,0);
    const yfov=2*Math.atan(v.width/(2*v.lens*cameras[i].aspectRatio));
    assert.ok(Math.abs(yfov-cameras[i].yfov)<1e-6);
    for(const map of ['main','left','right',...i?[]:['paper','corner']])
      assert.equal(read('sets/'+key+'/'+map+'.webp').toString('ascii',8,12),'WEBP');
  }
});
test('archive tall stool supports the 54% symbol terminal on the camera axis',()=>{
  for(const name of ['Archive / Painting','Archive / Mat','Archive / Frame','Water jar','Paint tube'])
    assert.equal(byName(name),undefined);
  const stool=byName('Archive stool'),crt=byName('CRT terminal');
  assert.equal(stool.extras.library_id,'M-073');
  const model=read('library/M-073.glb');
  const asset=JSON.parse(model.toString('utf8',20,20+model.readUInt32LE(12)));
  for(const pieces of [stool.children.map((i:number)=>parts[i]),asset.nodes])
    assert.ok(!pieces.some((p:Part)=>/^Footrest(?:\.|$)/.test(p.name)));
  assert.equal(crt.extras.library_id,'M-024');
  assert.deepEqual(stool.scale??[1,1,1],[1,1,1]);
  assert.ok(crt.scale.every((s:number)=>Math.abs(s-.54)<1e-6));
  for(const [i,x] of [-1.637,-.949,.949,1.637].entries())
    assert.ok(Math.abs(byName('Cabinet '+(i+1)).translation[0]-x)<1e-5);
  assert.equal(byName('CRT / 06').extras.surface,'symbol');
  function height(parent:typeof stool,name:string,bound:'min'|'max'){
    const o=byName(name);
    const position=scene.meshes[o.mesh].primitives[0].attributes.POSITION;
    return parent.translation[1]+(parent.scale?.[1]??1)*(o.translation[1]+scene.accessors[position][bound][1]);
  }
  assert.ok(Math.abs(height(stool,'Seat','max')-height(crt,'Pedestal','min'))<.0001);
  const camera=byName('Archive camera'),wall=byName('Right wall');
  assert.deepEqual(camera.rotation,wall.rotation);
  const midY=(height(crt,'ABS housing','max')+height(crt,'Pedestal','min'))/2;
  const midX=crt.translation[0]+byName('ABS housing').translation[0]*crt.scale[0];
  assert.ok(Math.abs(midY+wall.translation[1]-camera.translation[1])<.0001);
  assert.ok(Math.abs(midX+wall.translation[2]-camera.translation[2])<.0001);
  const floor=byName('Archive / Floor');
  const floorY=floor.translation[1]+floor.scale[1]*scene.accessors[scene.meshes[floor.mesh].primitives[0].attributes.POSITION].max[1];
  const legs=stool.children.map((i:number)=>parts[i]).filter((o:Part)=>o.name.startsWith('Spindle'));
  assert.equal(legs.length,4);
  for(const leg of legs)assert.ok(Math.abs(height(stool,leg.name,'min')-floorY)<.0001);
  assert.ok(Math.abs(height(stool,'Seat','max')-floorY-.8609)<.0001);
  for(const i of [0,2])
    assert.ok(Math.abs(stool.translation[i]-(crt.translation[i]+byName('Pedestal').translation[i]*crt.scale[i]))<.0001);
});
test('archive stool sits 2.90 m from the eye and the monitor clears both inner drawer fronts',()=>{
  // The Right wall and the archive camera have matching axes and eye origins.
  const view=JSON.parse(read('sets/12/rig.json').toString()).views[0];
  function projectedWidth(part:string,parent:string){
    const object=byName(part),root=byName(parent);
    const bounds=scene.accessors[scene.meshes[object.mesh].primitives[0].attributes.POSITION];
    const width=(bounds.max[0]-bounds.min[0])*root.scale[0];
    const depth=-root.translation[2]-(object.translation[2]+bounds.max[2])*root.scale[2];
    return width*view.lens/(depth*view.width);
  }
  const stool=byName('Archive stool');
  assert.ok(Math.abs(-stool.translation[2]-2.90)<1e-5);
  assert.ok(Math.abs(projectedWidth('CRT / 06','CRT terminal')-.151)<.001);
  const cabinet=byName('Cabinet 3');
  const drawer=byName('Drawer 3.3');
  const front=drawer.children.map((i:number)=>parts[i]).find((p:Part)=>p.name.startsWith('Drawer front'));
  const edge=scene.accessors[scene.meshes[front.mesh].primitives[0].attributes.POSITION];
  const gap=2*(cabinet.translation[0]+edge.min[0])/(-cabinet.translation[2]-drawer.translation[2]-edge.max[2]);
  const clearance=(gap*view.lens/view.width-projectedWidth('ABS housing','CRT terminal'))/2;
  assert.ok(clearance>.018,'Keep a visible strip between the housing and the inner drawers');
});
test('the radio has one live UV face and no fixed digit geometry in both exports',()=>{
  const model=read('library/M-009.glb');
  for(const doc of [scene,JSON.parse(model.toString('utf8',20,20+model.readUInt32LE(12)))]){
    const faces=doc.nodes.filter((o:Part)=>o.extras?.surface==='countdown');
    assert.equal(faces.length,1);
    assert.equal(faces[0].extras.seconds,420);
    assert.ok(!doc.nodes.some((o:Part)=>/^(Segment|Colon)(\.|$)/.test(o.name)));
    const quad=doc.meshes[faces[0].mesh].primitives[0];
    assert.equal(doc.accessors[quad.indices].count,6);
    assert.ok(quad.attributes.TEXCOORD_0!==undefined);
    const tex=doc.materials[quad.material].emissiveTexture.index;
    assert.equal(doc.images[doc.textures[tex].source].name,'Radio LED atlas');
  }
});
test('four independent filing cabinets, no recorder rig',()=>{
  const cabinets=parts.filter(o=>o.extras?.bank);
  assert.deepEqual(cabinets.map(o=>o.extras?.bank),[1,1,2,2]);
  for(const cabinet of cabinets)
    assert.equal(cabinet.children?.filter(n=>parts[n].extras?.travel_axis).length,5);
  for(const name of ['Vacant chair','16 mm projector','Cassette recorder'])assert.equal(byName(name),undefined);
});
test('all twenty GLB drawers retain their command IDs after Three sanitizes cabinet names',()=>{
  const keys=new Set<string>();
  for(const cabinet of parts.filter(o=>o.extras?.bank)){
    const parent=new T.Group();
    parent.name=T.PropertyBinding.sanitizeNodeName(cabinet.name);
    for(const i of cabinet.children??[]){
      if(parts[i].extras?.part!=='drawer')continue;
      const drawer=new T.Group();
      drawer.userData={...parts[i].extras};
      parent.add(drawer);
      const key=drawerKey(drawer);
      assert.ok(key);
      keys.add(key);
    }
  }
  assert.equal(keys.size,20);
  for(let col=1;col<=4;col++)for(let row=1;row<=5;row++)
    assert.ok(keys.has(`drawer:cb${col}-${row}`));
});
test('UV ink, two photos and both Room monitor surfaces remain distinct',()=>{
  const card=byName('Sakura calling card');
  assert.deepEqual(card.extras,JSON.parse(read('sets/01/card.json').toString()));
  assert.equal(card.children.length,1);
  assert.equal(parts[card.children[0]].extras?.artwork,'calling-card');
  assert.equal(byName('CRT_Display').extras.surface,'screen');
  const terminal=parts.find(o=>o.extras?.library_id==='M-024');
  const glass=terminal?.children?.map(i=>parts[i]).filter(o=>o.extras?.surface==='symbol');
  assert.equal(glass?.length,1);
  assert.equal(glass?.[0].name,'CRT / 06');
  assert.ok(scene.images.some((i:{name:string})=>i.name==='impression'));
  for(const [slot,name] of [['photo-1','snow'],['photo-2','flowers']]){
    const photo=scene.nodes.find((n:Part)=>n.extras?.artwork===slot);
    const material=scene.materials[scene.meshes[photo.mesh].primitives[0].material];
    const texture=scene.textures[material.pbrMetallicRoughness.baseColorTexture.index];
    assert.equal(scene.images[texture.source].name,name);
  }
});

