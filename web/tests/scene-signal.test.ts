import assert from 'node:assert/strict';
import {test} from 'node:test';
import type {FramebufferTexture,WebGLRenderer} from 'three';
import {SceneSignal,signalFrame} from '../desk3d/scene-signal.ts';
import {lossFrame,lossDuration} from '../desk3d/signal-loss.ts';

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

test('expiry holds fields and advects individual fragments while deletion develops more slowly',()=>{
  assert.deepEqual(lossFrame(0),{field:0,strength:0,drift:0,done:false});
  for(const [a,b] of [[1320,1410],[3400,3650],[5160,5600],[7480,7620]])
    assert.deepEqual(lossFrame(a),lossFrame(b));
  assert.ok(lossFrame(1300).strength<lossFrame(3000).strength);
  assert.ok(lossFrame(3000).strength<lossFrame(5200).strength);
  assert.equal(lossFrame(100).drift,0);
  assert.ok(lossFrame(6500).drift>0);
  assert.equal(lossFrame(lossDuration).drift,1);
  assert.ok(lossFrame(3700,false,true).strength<lossFrame(3700).strength);
  assert.equal(lossFrame(7999,false,true).done,false);
  assert.equal(lossFrame(8000,false,true).done,true);
  assert.ok(lossFrame(lossDuration).strength>.45);
  assert.equal(lossFrame(lossDuration-1).done,false);
  assert.equal(lossFrame(lossDuration).done,true);
  assert.deepEqual(lossFrame(lossDuration),lossFrame(1e9));
  let previous=0;
  for(let t=0;t<=lossDuration;t+=10){
    const frame=lossFrame(t,true);
    assert.equal(frame.field,0);
    assert.ok(frame.drift===0&&frame.strength>=previous);
    previous=frame.strength;
  }
});

test('an alarm between frames captures once, survives scene reset and releases the final texture',async()=>{
  for(const cut of [false,true]){
    const {signal,count}=renderer();
    const waiting=cut?signal.begin():undefined;
    if(cut)signal.draw(0);
    let repaints=0;
    const loss=signal.lose(()=>repaints++,false);
    signal.cancel();
    await waiting;
    assert.equal(repaints,cut?0:1);
    assert.equal(count.copies,cut?2:1);
    assert.equal(signal.active,false);
    assert.equal(loss.draw(0),false);
    loss.visibilityChanged();
    assert.equal(loss.draw(100000),false,'a hidden tab must not skip the effect');
    let done=false;
    for(let t=100016;t<=110000&&!done;t+=16)done=loss.draw(t);
    assert.ok(done);
    assert.ok(count.draws>100&&count.draws<500);
    loss.dispose();
    assert.equal(count.disposals,count.copies);
  }
});

test('a desktop renderer limited to one frame per second still freezes on time',()=>{
  const {signal}=renderer();
  const loss=signal.lose(()=>{},false);
  for(let t=0;t<lossDuration;t+=1000)assert.equal(loss.draw(t),false);
  assert.equal(loss.draw(9000),true);
  loss.dispose();
});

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
