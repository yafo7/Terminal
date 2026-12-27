import assert from 'node:assert/strict';
import {test} from 'node:test';
import type {FramebufferTexture,WebGLRenderer} from 'three';
import {SceneSignal,signalFrame} from '../desk3d/scene-signal.ts';

function renderer(){
  const canvas={width:1600,height:712,style:{transform:''}};
  const count={copies:0,disposals:0,draws:0};
  const gpu={
    domElement:canvas,
    copyFramebufferToTexture(frame:FramebufferTexture){
      count.copies++;
      assert.equal(frame.image.width,canvas.width);
      frame.addEventListener('dispose',()=>count.disposals++);
    },
    render(){count.draws++}
  } as unknown as WebGLRenderer;
  return {signal:new SceneSignal(gpu),count};
}

test('the old frame holds until ready, then strips resolve once to an undisturbed destination',()=>{
  assert.equal(signalFrame(0).strength,0);
  assert.equal(signalFrame(150).covered,false);
  for(const delay of [260,420,32000]){
    assert.deepEqual(signalFrame(delay),{covered:true,strength:1,mix:0,done:false});
    let old=signalFrame(delay,delay);
    for(let t=delay;t<=delay+500;t+=10){
      const next=signalFrame(t,delay);
      assert.ok(next.mix>=old.mix&&next.strength<=old.strength);
      old=next;
    }
    assert.deepEqual(old,{covered:true,strength:0,mix:1,done:true});
  }
});

test('slow loads, repeated cuts and long frames keep only two GPU copies and release both',async()=>{
  const {signal,count}=renderer();
  const covered=signal.begin();
  assert.ok(signal.active&&!signal.cached);
  signal.draw(100);
  signal.draw(2900);
  for(let i=1;i<12;i++)signal.draw(2900+50*i);
  await covered;
  assert.ok(signal.cached);
  assert.equal(count.copies,1);
  signal.arrive();
  assert.ok(!signal.cached);
  signal.draw(4900);
  signal.draw(5500);
  assert.equal(signal.active,true);
  for(let i=1;i<=12;i++)signal.draw(5500+50*i);
  assert.equal(signal.active,false);
  assert.equal(count.copies,2);
  assert.equal(count.disposals,2);
  const calls=count.draws;
  signal.draw(6800);
  assert.equal(count.draws,calls);
  const again=signal.begin();
  signal.draw(7000);
  signal.cancel();
  await again;
  assert.ok(!signal.cached&&!signal.active);
  assert.equal(count.disposals,3);
});

test('superseding a scene before its first draw releases the waiter without a capture',async()=>{
  const {signal,count}=renderer();
  const first=signal.begin();
  const second=signal.begin();
  await first;
  signal.cancel();
  await second;
  signal.arrive();
  signal.draw(20);
  assert.ok(!signal.active);
  assert.deepEqual(count,{copies:0,disposals:0,draws:0});
});
