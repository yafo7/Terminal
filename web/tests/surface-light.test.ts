import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {surfaceKind,surfaceLighting} from '../desk3d/surface-light.ts';

test('CRT, active displays and player artwork keep their own materials',()=>{
  const textures=new Set<T.Texture>();
  const light=surfaceLighting(13,{value:0},textures,[])!;
  for(const name of ['CRT / 07','Waterfall','Orange digits','Artwork | gesso','Printed type','Green indicator']){
    const mat=new T.MeshStandardMaterial({name});
    const original=mat.onBeforeCompile;
    light.coat(mat);
    assert.equal(mat.onBeforeCompile,original,name);
  }
  assert.notEqual(surfaceKind('Brushed aluminium'),surfaceKind('Bone ABS'));
  assert.ok(surfaceKind('Baked enamel'));
  assert.equal(surfaceLighting(15,{value:0},textures,[]),undefined);
  assert.equal(textures.size,1);
});

test('seated and moving finishes share the same lamp, grain and material without changing the mesh',()=>{
  const lamp={value:0};
  const textures=new Set<T.Texture>();
  const light=surfaceLighting(1,lamp,textures,[])!;
  const mat=new T.MeshStandardMaterial({name:'Varnished desk'});
  const mesh=new T.Mesh(new T.BoxGeometry(),mat);
  mesh.position.set(1,2,3);
  const positions=mesh.geometry.attributes.position.array.slice();
  const fixed=new T.ShaderMaterial({
    vertexShader:'#include <finish_vertex>',fragmentShader:'#include <finish_fragment>'
  });
  light.seated(fixed,new Map([[mesh,mat]]));
  const id=surfaceKind(mat.name);
  assert.ok(id);
  assert.ok(mesh.geometry.attributes.surfaceIndex.array.every(v=>v===id));
  assert.deepEqual(mesh.geometry.attributes.position.array,positions);
  assert.deepEqual(mesh.position.toArray(),[1,2,3]);
  assert.doesNotMatch(fixed.vertexShader+fixed.fragmentShader,/#include <finish_/);
  let calls=0;
  mat.onBeforeCompile=()=>{calls++};
  mat.customProgramCacheKey=()=>'projected';
  light.coat(mat);
  light.coat(mat);
  const shader={...T.ShaderLib.standard,uniforms:{}} as Parameters<typeof mat.onBeforeCompile>[0];
  mat.onBeforeCompile(shader,{} as T.WebGLRenderer);
  assert.equal(calls,1);
  assert.match(mat.customProgramCacheKey(),/^projected/);
  assert.equal(shader.uniforms.surfaceIndex.value,id);
  assert.equal(shader.uniforms.grainMap.value,fixed.uniforms.grainMap.value);
  assert.ok(textures.has(shader.uniforms.grainMap.value));
  lamp.value=1;
  assert.equal(shader.uniforms.lampOut.value,1);
  assert.equal(fixed.uniforms.lampOut.value,1);
});
