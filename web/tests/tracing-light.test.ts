import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { TracingLight } from '../desk3d/tracing-light.ts';
import { SceneSound } from '../desk3d/scene-sound.ts';
import { mix } from '../desk3d/sound-mix.ts';

test('the board fades in and out, reversing smoothly on early quit',()=>{
  const light=new TracingLight();
  assert.equal(light.update(100,false),false);
  light.update(110,true);
  light.update(305,true);
  assert.equal(light.level.value,.5);
  light.update(305,false);
  assert.equal(light.level.value,.5);
  light.update(460,false);
  assert.equal(light.level.value,.25);
  light.update(615,false);
  assert.equal(light.level.value,0);
  light.update(620,true);
  light.update(1010,true);
  assert.equal(light.level.value,1);
  assert.equal(light.update(9000,true),false);
});

test('all board surfaces use one live brightness uniform after the baked projection',()=>{
  const light=new TracingLight();
  const origin=new T.Vector3(2,3,4);
  for(const surface of ['paper','replacement','diffuser','pilot','rim','table'] as const){
    const mat=surface==='replacement'?new T.MeshBasicMaterial():new T.MeshStandardMaterial();
    mat.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',
        'outgoingLight=projection;\n#include <opaque_fragment>');
    };
    light.bind(mat,surface,origin);
    const shader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'#include <opaque_fragment>'} as
      Parameters<typeof mat.onBeforeCompile>[0];
    mat.onBeforeCompile(shader,{} as T.WebGLRenderer);
    assert.equal(shader.uniforms.boardPower,light.level);
    assert.match(shader.fragmentShader,/projection;[\s\S]+boardPower[\s\S]+#include <opaque_fragment>/);
    if(surface==='table')assert.equal(shader.uniforms.boardOrigin.value,origin);
    if(surface==='replacement')assert.match(shader.fragmentShader,/vMapUv/);
    mat.dispose();
  }
});

test('only powering the board plays the switch, even with a drawing already loaded',t=>{
  const heard:string[]=[];
  t.mock.method(mix,'play',(name:string)=>{heard.push(name)});
  const sound=new SceneSound();
  const board={kind:'run',scene:'Lab',cwd:'Lab:/workbench/drafting-board',target:'board'} as const;
  sound.action(board);
  assert.deepEqual(heard.splice(0),['switch','scan']);
  sound.action({...board,args:['drafting1'],placingDrawing:true});
  assert.deepEqual(heard.splice(0),['card']);
  sound.action({...board,args:['drafting1']});
  assert.deepEqual(heard,['switch','scan']);
});
