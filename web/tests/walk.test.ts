import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import type {Stage} from '../desk3d/stage.ts';
import {route,stride,startWalk} from '../desk3d/walk.ts';

const near=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b);

test('walk only links viewpoints within the same room, never loads or broadcasts',()=>{
  assert.equal(route(-1,1),undefined);
  assert.equal(route(1,1),undefined);
  assert.equal(route(0,2),undefined);
  assert.equal(route(2,5),undefined);
  assert.equal(route(0,1),'archive');
  assert.equal(route(2,3),'bench');
  assert.equal(route(2,4),'library');
  assert.equal(route(4,3),'library');
});

test('rise before stepping, turn right to the archive and left to the library, then settle',()=>{
  for(const path of ['library','archive','bench'] as const){
    const up=stride(path,false,.15);
    assert.ok(up.rise>.6&&up.travel===0);
    let prev=0;
    for(let i=0;i<=100;i++){
      const p=stride(path,false,i/100);
      const back=stride(path,true,i/100);
      assert.ok(p.travel>=prev);
      near(p.travel+back.travel,1);
      if(path!=='bench'){
        const angle=path==='archive'?-Math.PI:Math.PI;
        near(p.yaw+back.yaw,angle);
        assert.ok(p.yaw*angle>=0);
      }
      prev=p.travel;
    }
    const end=stride(path,false,1);
    near(end.travel,1);
    near(end.settle,1);
    near(end.roll,0);
    near(end.bob,0);
    near(end.sway,0);
    near(end.blur,0);
  }
});

function set(id:number){
  const camera=new T.PerspectiveCamera(23.65,16/7,.14,16);
  const scene=new T.Scene();
  let disposed=false;
  function frame(_a=0,_b=0,_c=1,_d=0,_e=0,turn=0,_moving:boolean|number=false,viewId=id){
    const k=id<=1?turn:viewId;
    camera.position.fromArray([[0,.435,2.6],[0,.435,2.6],[-.012,.739,2.705],[-1.734,1.01,3.85],[4,1.337,2.78]][k]);
    camera.rotation.set(k===2?-.119:0,k===4||k===1?-Math.PI/2:0,0,'YXZ');
    camera.setViewOffset(2688,1176,0,k===3?324:0,2688,1176);
    camera.updateMatrixWorld();
  }
  frame(0,0,1,0,0,id===1?1:0);
  return {stage:{camera,scene,id,frame,dispose(){disposed=true}} as unknown as Stage,disposed:()=>disposed};
}
function sameLens(actual:T.PerspectiveCamera,expected:T.PerspectiveCamera){
  near(actual.position.distanceTo(expected.position),0);
  near(actual.quaternion.angleTo(expected.quaternion),0);
  near(actual.view!.offsetY,expected.view!.offsetY);
}

test('a shared Lab scene keeps both bench landmarks and switches only the light maps',()=>{
  for(const [start,end] of [[2,3],[3,2]]){
    const {stage,disposed}=set(start);
    stage.id=end;
    let bench=false;
    stage.useBench=on=>{bench=on};
    const walk=startWalk(stage,start,stage,'bench',0);
    sameLens(walk.frame(0)!.stage.camera,set(start).stage.camera);
    assert.equal(bench,start===3);
    const middle=walk.frame(walk.duration*.5)!;
    assert.ok(middle.blend!>0&&middle.blend!<1);
    assert.equal(middle.stage,middle.other);
    sameLens(walk.frame(walk.duration-.001)!.stage.camera,set(end).stage.camera);
    assert.equal(bench,end===3);
    walk.dispose();
    assert.equal(disposed(),false);
  }
});

test('the return walk starts on the stationary panorama and parks the shelf',()=>{
  const shelf=set(4),lab=set(2);
  const wideEye=new T.Vector3(-.012,.739,2.705);
  const frame=shelf.stage.frame;
  shelf.stage.frame=(...args)=>{frame(...args);shelf.stage.camera.position.copy(wideEye)};
  let parked:Stage|undefined;
  const walk=startWalk(shelf.stage,4,lab.stage,'library',0,stage=>{parked=stage});
  const wide=set(4).stage.camera;
  wide.position.copy(wideEye);
  sameLens(walk.frame(0)!.stage.camera,wide);
  assert.equal(shelf.stage.scene.children.length,1);
  assert.ok(Math.abs(walk.frame(1160)!.stage.camera.position.x-wideEye.x)<.13);
  sameLens(walk.frame(3999.999)!.stage.camera,set(2).stage.camera);
  walk.dispose();
  assert.equal(parked,shelf.stage);
  assert.ok(!shelf.disposed()&&!lab.disposed());
  assert.equal(shelf.stage.scene.children.length+lab.stage.scene.children.length,0);
});

test('the last subpixel of the return turn uses the seated desk material and the final grade',()=>{
  const {stage}=set(1);
  stage.id=0;
  const frame=stage.frame;
  let moving:boolean|number=true;
  stage.frame=(...args)=>{moving=args[6]??false;frame(...args)};
  const walk=startWalk(stage,1,stage,'archive',0);
  walk.frame(3600);
  assert.ok(moving);
  const last=walk.frame(walk.duration*.999999)!;
  assert.equal(moving,false);
  assert.equal(last.light?.amount,0);
  assert.equal(last.blur,0);
  sameLens(last.stage.camera,set(0).stage.camera);
  walk.dispose();
});

test('turning interpolates the colour grade through the wall handover',()=>{
  for(const [i,j] of [[0,1],[1,0],[2,4],[4,2]]){
    const from=set(i).stage,to=i<2?from:set(j).stage;
    to.id=j;
    const walk=startWalk(from,i,to,route(i,j)!,0);
    const first=walk.frame(0)!.light!;
    const last=walk.frame(3999)!.light!;
    assert.equal(first.amount,i===0||i===2?0:1);
    near(first.amount+last.amount,1);
    const middle=walk.frame(1554)!.light!;
    near(middle.amount,.5);
    walk.dispose();
  }
});

test('all walks preserve both authored lenses, cover the turn and release only the departing set',()=>{
  for(const [i,j] of [[0,1],[1,0],[2,3],[3,2],[2,4],[4,2],[3,4],[4,3]]){
    const path=route(i,j)!;
    const from=set(i),to=path==='archive'?from:set(j);
    to.stage.id=j;
    const walk=startWalk(from.stage,i,to.stage,path,100);
    assert.equal(walk.duration,path==='bench'?3250:4000);
    sameLens(walk.frame(100)!.stage.camera,set(i).stage.camera);
    if(path==='bench'){
      const mid=walk.frame(100+walk.duration*.55)!;
      assert.ok(mid.other&&mid.blend!>0&&mid.blend!<1);
      sameLens(mid.stage.camera,mid.other.camera);
      assert.ok(mid.stage.camera.position.x<-.2&&mid.stage.camera.position.x>-1.6);
    }else{
      for(const point of [.387,.39]){
        const {stage}=walk.frame(100+walk.duration*point)!;
        stage.scene.updateMatrixWorld(true);
        const ray=new T.Raycaster();
        for(const x of [-1,1])for(const y of [-1,1]){
          ray.setFromCamera(new T.Vector2(x,y),stage.camera);
          const hit=ray.intersectObjects(stage.scene.children)[0];
          assert.ok(hit,'exposed edge during '+i+' to '+j);
          const mat=(hit.object as T.Mesh<T.BufferGeometry,T.Material>).material;
          assert.ok(mat.depthWrite&&mat.depthTest);
        }
      }
    }
    sameLens(walk.frame(100+walk.duration-.001)!.stage.camera,set(j).stage.camera);
    assert.equal(walk.frame(100+walk.duration),undefined);
    walk.dispose();
    assert.equal(from.stage.scene.children.length+to.stage.scene.children.length,0);
    assert.equal(from.disposed(),from!==to);
    assert.ok(!to.disposed());
  }
});
