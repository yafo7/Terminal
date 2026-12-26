import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fitPicture, sizes } from '../desk3d/artwork.ts';
import { root, shotIndex, stageURL } from '../desk3d/shots.ts';

test('06 has four animated panels, a portrait picture and a matching portfolio',()=>{
  const id=shotIndex(16);
  assert.equal(id,5);
  const path=new URL('../desk3d/public/',import.meta.url);
  const raw=readFileSync(new URL(stageURL(id),path));
  const doc=JSON.parse(raw.toString('utf8',20,20+raw.readUInt32LE(12)));
  const clip=doc.animations[0];
  assert.equal(clip.channels.length,4);
  const panels=new Set<string>();
  for(const {target,sampler} of clip.channels){
    assert.equal(target.path,'weights');
    const node=doc.nodes[target.node];
    panels.add(node.extras.drape);
    assert.equal(doc.meshes[node.mesh].primitives[0].targets.length,4);
    const keys=doc.accessors[clip.samplers[sampler].input];
    assert.equal(keys.max[0]-keys.min[0],12);
  }
  assert.deepEqual([...panels].sort(),['East velvet','East voile','West velvet','West voile']);
  const painting=doc.nodes.find((n:{extras?:{artwork:string}})=>n.extras?.artwork==='painting');
  const book=doc.nodes.find((n:{extras?:{surface:string}})=>n.extras?.surface==='sketchbook');
  const rect=doc.accessors[doc.meshes[painting.mesh].primitives[0].attributes.POSITION];
  const w=rect.max[0]-rect.min[0],h=rect.max[1]-rect.min[1];
  assert.ok(Math.abs(w/h-sizes.atelier[0]/sizes.atelier[1])<1e-5);
  assert.ok(book.extras.page_size[0]>=w&&book.extras.page_size[1]>=h);
  for(const map of ['room','left','right','voile','velvet','water','main','thumb'])
    assert.equal(readFileSync(new URL(root(id)+map+'.webp',path)).toString('ascii',8,12),'WEBP');
});

test('06 keeps its tape, flat display, water and falling rain separate from static meshes',()=>{
  const raw=readFileSync(new URL('../desk3d/public/'+stageURL(shotIndex(16)),import.meta.url));
  const doc=JSON.parse(raw.toString('utf8',20,20+raw.readUInt32LE(12)));
  const extras=doc.nodes.map((n:{extras?:Record<string,unknown>})=>n.extras??{});
  assert.deepEqual(extras.map((e:{tape_edge?:string})=>e.tape_edge).filter(Boolean).sort(),
    ['bottom','left','right','top']);
  assert.deepEqual(extras.map((e:{rain_layer?:number})=>e.rain_layer).filter(Boolean).sort(),[1,2,3]);
  assert.equal(extras.filter((e:{surface?:string})=>e.surface==='studio_sea').length,1);
  const panel=doc.nodes.find((n:{extras?:{surface:string}})=>n.extras?.surface==='studio_lcd');
  const attributes=doc.meshes[panel.mesh].primitives[0].attributes;
  const pos=doc.accessors[attributes.POSITION];
  assert.equal(pos.min[2],pos.max[2]);
  assert.ok(Math.abs(pos.max[0]/pos.max[1]-4/3)<1e-5);
  assert.equal(doc.accessors[attributes.TEXCOORD_0].count,pos.count);
});

test('studio book exports keep the cover hinge, removable ties and baked surface maps',()=>{
  type Node = {children?:number[],extras?:{book_part?:string,library_id?:string,open_radians?:number}};
  for(const [id,stock] of [['M-096','wax'],['M-102','hide']] as const){
    for(const file of [stageURL(shotIndex(16)),`library/${id}.glb`]){
      const data=readFileSync(new URL('../desk3d/public/'+file,import.meta.url));
      const doc=JSON.parse(data.toString('utf8',20,20+data.readUInt32LE(12)));
      const nodes:Node[]=doc.nodes;
      const book=nodes.find(o=>o.extras?.library_id===id);
      assert.ok(book,`${file} ${id}`);
      const parts=(node:Node):Node[]=>[node,...(node.children??[]).flatMap(i=>parts(nodes[i]))];
      const hierarchy=parts(book);
      const cover=hierarchy.find(o=>o.extras?.book_part==='cover');
      const strap=hierarchy.find(o=>o.extras?.book_part==='fastening');
      assert.ok(cover?.children?.length&&strap?.children?.length);
      assert.equal(cover.extras?.open_radians,Math.PI);
      assert.ok(!parts(strap).includes(cover)&&!parts(cover).includes(strap));
      const images=doc.images.map((img:{name:string})=>img.name);
      for(const material of id==='M-102'?[stock,'paper']:[stock]){
        for(const suffix of ['color','normal']){
          assert.ok(images.includes(`${material}_${suffix}`),`${file} ${material}_${suffix}`);
        }
      }
    }
  }
});

test('a 16:9 painting covers the canvas and portrait pictures keep their aspect ratio',()=>{
  assert.deepEqual(fitPicture(1600,900,2048,1152),[0,0,2048,1152]);
  assert.deepEqual(fitPicture(900,1200,2048,1152),[592,0,864,1152]);
});

test('oversize panoramas are centred without cropping',()=>{
  assert.deepEqual(fitPicture(8192,2048,2048,1152),[0,320,2048,512]);
});

test('Studio and catalogue use matching artwork, paper, radio pivots and curtain loops',()=>{
  const read=(file:string)=>{
    const b=readFileSync(new URL('../desk3d/public/'+file,import.meta.url));
    return JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));
  };
  const stage=read(stageURL(shotIndex(16)));
  type Part={extras?:{part?:string,slot?:number,atelier_owned?:boolean}};
  for(const [id,roles] of [['092',['easel_sheet']],['096',['folio_sheet']],
    ['101',['tuning','tuner_pointer']],['102',['entry','diary_page']]] as const){
    const model=read(`library/M-${id}.glb`);
    for(const key of roles){
      const entries=(doc:{nodes:Part[]})=>doc.nodes.filter(n=>n.extras?.part===key)
        .map(n=>{
          const {atelier_owned,...rig}=n.extras!;
          return rig;
        }).sort((a,b)=>(a.slot??0)-(b.slot??0));
      assert.ok(entries(model).length>0,key);
      assert.deepEqual(entries(stage),entries(model));
    }
    if(id==='092')for(const doc of [stage,model])
      assert.ok(doc.images.some((m:{name:string})=>m.name==='Storm study'));
  }
  const curtains=read('library/M-103.glb'),clip=curtains.animations[0];
  assert.equal(clip.channels.length,2);
  for(const {target,sampler} of clip.channels){
    assert.equal(target.path,'weights');
    const keys=curtains.accessors[clip.samplers[sampler].input];
    assert.equal(keys.max[0]-keys.min[0],12);
  }
});
