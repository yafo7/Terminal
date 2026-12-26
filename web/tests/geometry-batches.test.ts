import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {batchTrim,shelfColumns} from '../desk3d/geometry-batches.ts';

test('batching drawer trim preserves its pose, material, and independent prop pivots',()=>{
  const drawer=new T.Group();
  drawer.position.set(-1,2,3);
  drawer.rotation.y=.35;
  drawer.userData.part='drawer';
  const material=new T.MeshStandardMaterial();
  const geometry=new T.BoxGeometry();
  const [left,right,key]=[-1,1,0].map(x=>{
    const m=new T.Mesh(geometry,material);
    drawer.add(m);
    m.position.x=x;
    return m;
  });
  key.userData.interaction='read';
  const before=new T.Box3().setFromObject(drawer,true);
  batchTrim(drawer);
  assert.equal(drawer.children.length,2);
  assert.equal(key.parent,drawer);
  assert.equal(left.parent,null);
  assert.equal(right.parent,null);
  const batch=drawer.children.find(m=>m!==key) as T.Mesh;
  assert.equal(batch.material,material);
  assert.equal(batch.geometry.index!.count,2*geometry.index!.count);
  drawer.position.z+=1;
  const after=new T.Box3().setFromObject(drawer,true);
  before.translate(new T.Vector3(0,0,1));
  assert.ok(before.min.distanceTo(after.min)<1e-6&&before.max.distanceTo(after.max)<1e-6);
});

test('a close lens skips only off-screen book columns and the panorama restores the entire batch',()=>{
  const parts=[3,1,2].map(c=>{
    const g=new T.BoxGeometry().translate(0,0,3*(c-2));
    g.userData.shelfColumn=c;
    return g;
  });
  const crop=shelfColumns(parts)!;
  assert.deepEqual(parts.map(p=>p.userData.shelfColumn),[1,2,3]);
  const batch=new T.BufferGeometry();
  const n=parts[0].index!.count;
  const draw=(scale:number,offset=0)=>{
    const matrix=new T.Matrix4().makeScale(scale,scale,scale).setPosition(0,0,offset);
    crop(batch,new T.Frustum().setFromProjectionMatrix(matrix));
    return batch.drawRange;
  };
  assert.deepEqual(draw(1),{start:n,count:n});
  assert.deepEqual(draw(1,3),{start:0,count:n});
  assert.equal(draw(1,10).count,0);
  assert.deepEqual(draw(.1),{start:0,count:3*n});
});
