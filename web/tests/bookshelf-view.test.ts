import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {ScenePropController} from '../desk3d/scene-props.ts';
import type {Stage} from '../desk3d/stage.ts';
import {folderLayout,shelfNotebook} from '../desk3d/shelf-notebook.ts';
import {BookshelfView} from '../desk3d/bookshelf-view.ts';
import {bayName,bookshelf,drawerBay,shelfDrawer,binderPath} from '../desk3d/shelf-path.ts';
import {DirectoryIndex} from '../desk3d/directory-index.ts';
import {SceneCommandBus,type SceneAction,type TerminalFrame} from '../desk3d/scene-command-bus.ts';
import {MemoryRoomStorage} from '../desk3d/room-storage.ts';
import rooms from '#rooms';

function lab(){
  const storage=new MemoryRoomStorage(rooms);
  const log:SceneAction[]=[], views:number[]=[];
  const index=new DirectoryIndex(52);
  let reply:TerminalFrame;
  const bus=new SceneCommandBus({
    storage,ids:{room:0,cabinet:1,lab:2,workbench:3,bookshelf:4,studio:5},
    getScene:()=>'Lab',select:id=>{views.push(id)},
    present:f=>{reply=f;index.set(f.cwd,f.entries)},
    action:a=>{log.push(a)}
  });
  const send=(s:string)=>{bus.handle(s);return reply};
  const complete=(s:string)=>index.complete(s,s.length,path=>bus.completionEntries(path))?.value;
  return {send,complete,log,index,views,storage};
}

test('shelf index includes every physical bay and the read-only hint, with completion across pages',()=>{
  const {send,complete,index,storage,log}=lab();
  send('echo 82460 > note');
  const frame=send('cd Bookshelf');
  assert.equal(frame.cwd,bookshelf);
  const names=['note67.txt','note68.txt','note69.txt'];
  assert.deepEqual(frame.entries.slice(0,4),['computer',...names]);
  assert.equal(frame.entries.length,60);
  for(let c=1;c<=7;++c)for(let r=1;r<=8;++r)assert.ok(frame.entries.includes(bayName(c,r)+'/'));
  assert.equal(index.label,'1/8');
  assert.equal(complete('cd x07-y08'),'cd x07-y08/');
  index.turn(1);
  let value='cat n';
  for(const name of names){
    value=complete(value)!;
    assert.equal(value,'cat '+name);
  }
  assert.equal(complete(value),'cat note67.txt');
  assert.equal(complete('cat note7'),undefined);
  assert.equal(complete('cat note69'),'cat note69.txt');
  assert.equal(complete('cd note7'),undefined);
  assert.equal(complete('run n'),undefined);
  assert.equal(complete('mount c'),'mount computer');
  const hint='使用mount将电脑拿起，便于翻阅资料。记得用完之后umount还回来';
  assert.equal(send('cat note67').description,hint);
  assert.equal(log.at(-1)?.kind,'read');
  assert.equal(log.at(-1)?.target,'note67');
  assert.equal(log.at(-1)?.description,hint);
  assert.equal(send('cat note67.txt').description,hint);
  assert.equal(send('mv note67 x01-y01').reply,'permission denied');
  const path=bookshelf+'/note67.txt';
  const rev=storage.snapshot.revision;
  assert.throws(()=>storage.importExternal(rev,[{type:'write',path,text:'123'}]),/Read-only/);
  assert.equal(send('cat note67').description,hint);
  assert.equal(send('cat /note').description,'82460');
});

test('the two editable files resolve by name and extension even when empty',()=>{
  const {send,log,storage,complete}=lab();
  assert.equal(complete('cat bookshelf/note69'),'cat bookshelf/note69.txt');
  send('cd bookshelf');
  for(let i=68;i<=69;i++){
    const name='note'+i,path=bookshelf+'/'+name+'.txt';
    assert.equal(typeof rooms.files[bookshelf][name+'.txt'],'string');
    for(const text of ['',String(i)+'\n'+String(i+1)]){
      storage.importExternal(storage.snapshot.revision,[{type:'write',path,text}]);
      for(const file of [name,name.toUpperCase()+'.TXT']){
        assert.equal(send('cat '+file).description,text);
        assert.equal(log.at(-1)?.kind,'read');
        assert.equal(log.at(-1)?.target,name);
        assert.equal(log.at(-1)?.description,text);
        send('q');
      }
    }
  }
  storage.reset();
  assert.equal(send('cat note69').description,rooms.files[bookshelf]['note69.txt']);
});

test('only the existing shelf computer can mount, with correct aliases and scene boundaries',()=>{
  const {send,views,log,complete}=lab();
  assert.equal(complete('mount c'),undefined);
  assert.match(send('mount computer').reply,/No such device/);
  send('cd /Bookshelf');
  for(const name of ['tv','key','note67','computer key'])assert.match(send('mount '+name).reply,/No such device/);
  for(const cmd of ['mount','umount','mount computer','unmount computer','mount','umount computer','mount']){
    send(cmd);
    assert.equal(log.at(-1)?.kind,cmd.startsWith('m')?'mount':'unmount');
    assert.equal(log.at(-1)?.target,'computer');
  }
  send('cd x02-y02');
  assert.equal(log.at(-1)?.target,'x02-y02');
  send('cd box');
  assert.equal(complete('umount c'),'umount computer');
  assert.equal(complete('mount k'),undefined);
  assert.match(send('mount key').reply,/No such device/);
  send('cd /Bookshelf/x06-y03');
  assert.equal(log.at(-1)?.cwd,bookshelf+'/x06-y03');
  assert.deepEqual(views,[4]);
  send('cd ..');
  assert.deepEqual(views,[4]);
  send('cd /Workbench');
  assert.deepEqual(views,[4,3]);
  assert.match(send('mount computer').reply,/No such device/);
});

// Dimensions and non-centred pivot of the catalogue computer in scene 15.
// Model the shelf openings with their floor pivots, as exported by Blender.
function setup(){
  const camera=new T.PerspectiveCamera(23.65,16/7,.14,16);
  camera.position.set(-.012,.739,2.705);
  camera.rotation.y=-Math.PI/2;
  const wall=new T.Group();
  const floors=[1.184,.896,.637,.467,.306,.136,-.04,-.24];
  const heights=[.312,.264,.235,.146,.137,.146,.152,.176];
  for(let c=1;c<=7;++c)for(let r=1;r<=8;++r){
    const cell=new T.Group();
    cell.position.set(4.918,floors[r-1],.806+(c-1)*.633);
    cell.userData={column:c,row:r,clear_width:.606,clear_height:heights[r-1]};
    wall.add(cell);
  }
  const computer=new T.Group();
  computer.userData={column:4,row:1};
  computer.position.set(4.887,1.184,2.589);
  computer.rotation.y=-Math.PI/2;
  const shell=new T.Mesh(new T.BoxGeometry(.374,.306,.207));
  shell.position.set(.011,.153,-.0815);
  computer.add(shell);
  const view=new BookshelfView(wall,computer,camera);
  const rest=computer.position.clone(),rotation=computer.quaternion.clone();
  const step=(t:number)=>{
    view.update(t);
    view.frame(camera,0,0);
    return new T.Box3().setFromObject(computer,true).applyMatrix4(
      new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  };
  return {view,step,computer,rest,rotation,camera,wall};
}

test('entering the wall holds the wide lens until a click in the computer opening',()=>{
  const {view,step,camera,computer,rest}=setup();
  view.enterWall();
  view.focus(bookshelf,0);
  step(4500);
  assert.ok(view.wide&&!view.moving&&camera.position.equals(view.wideEye));
  const cell=view.computerCell!;
  const hit=(dx:number,dy:number)=>{
    const p=cell.getWorldPosition(new T.Vector3());
    p.y+=cell.userData.clear_height/2+dy;
    p.z+=dx;
    p.project(camera);
    return view.hitComputerBay(camera,(p.x+1)/2,(1-p.y)/2);
  };
  for(const pan of [0,.04,-.05]){
    view.frame(camera,pan,-pan);
    assert.ok(hit(0,0)&&hit(.24,0)&&hit(-.24,0));
    assert.ok(!hit(0,-.25)&&!hit(-.42,0)&&!hit(.42,0));
  }
  step(4600);
  view.approachComputer(4600);
  assert.ok(view.moving&&!hit(0,0));
  let last=camera.position.x;
  for(let ms=4600;ms<=6360;ms+=10){
    step(ms);
    assert.ok(camera.position.x>=last&&camera.position.x-last<.08);
    assert.ok(computer.position.equals(rest));
    last=camera.position.x;
  }
  const close=camera.position.clone();
  assert.ok(!view.wide&&!view.moving&&!view.mounted&&close.x>3.5);
  view.mount(bookshelf,6400);
  step(7800);
  view.putBack(7800);
  step(9200);
  assert.ok(computer.position.equals(rest)&&camera.position.equals(close));
  view.enterWall();
  step(9300);
  assert.ok(view.wide);
  view.approachComputer(9300,true);
  step(9300);
  assert.ok(!view.moving&&!view.wide&&camera.position.equals(close));
});

test('the exit dolly exactly retraces the click approach before a walk can turn',()=>{
  const {view,step,camera}=setup();
  view.enterWall();
  view.leaveWall(0);
  assert.ok(view.wide);
  view.approachComputer(0);
  const incoming:T.Vector3[]=[];
  for(let t=0;t<=1760;t+=10){step(t);incoming.push(camera.position.clone())}
  const lens=camera.quaternion.clone();
  view.leaveWall(2000);
  for(let t=0;t<=1760;t+=10){
    step(2000+t);
    assert.ok(camera.position.distanceTo(incoming.pop()!)<1e-8);
    assert.ok(camera.quaternion.equals(lens));
    assert.equal(view.wide,t===1760);
  }
});

test('exit finishes the drawer and CRT return before pulling out, including reduced motion',()=>{
  for(const instant of [false,true]){
    const {view,step,computer,rest,camera}=setup();
    const drawer=new T.Group();
    view.bindDrawer(drawer);
    const events:boolean[]=[];
    view.onDrawer=open=>events.push(open);
    step(0);
    const close=camera.position.clone();
    view.mount(bookshelf,0);
    step(1500);
    view.focus(shelfDrawer,1500);
    step(6000);
    assert.ok(view.mounted&&!view.moving);
    view.leaveWall(6000,instant);
    assert.equal(view.wide,instant);
    let docked=instant;
    for(let t=6000;t<=14000;t+=10){
      step(t);
      if(camera.position.distanceTo(close)<.0001&&computer.position.equals(rest))docked=true;
      if(camera.position.x<close.x-1.5)assert.ok(docked);
    }
    if(!instant)assert.deepEqual(events,[true,false]);
    assert.ok(view.wide&&!view.mounted&&computer.position.equals(rest)&&camera.position.equals(view.wideEye));
  }
});

test('the first and last part of mount stay on the offset shelf rails, including a right-side return',()=>{
  for(const col of [2,6]){
    const {view,step,computer,rest}=setup();
    step(0);
    view.mount(bookshelf+'/'+bayName(col,3),0);
    for(const ms of [1,25,150,300,380]){
      step(ms);
      assert.ok(Math.abs(computer.position.z-rest.z)<1e-6);
      assert.ok(computer.position.x<=rest.x+1e-6);
    }
    step(4000);
    view.putBack(4000);
    let last=computer.position.clone(),moved=false;
    for(let ms=4000;ms<=7120;ms+=5){
      step(ms);
      assert.ok(last.distanceTo(computer.position)<.04,'jump at '+ms);
      if(view.moving&&computer.position.distanceTo(rest)<.015){
        assert.ok(Math.abs(computer.position.z-rest.z)<1e-6);
        moved=true;
      }
      last.copy(computer.position);
    }
    assert.ok(moved&&computer.position.equals(rest));
  }
});

test('held CRT clears the shelf, stays in frame through a side change, and docks exactly',()=>{
  const {view,step,computer,rest,rotation}=setup();
  const seated=step(0);
  assert.ok(seated.min.x<0&&seated.max.x>0);
  view.mount(bookshelf,0);
  assert.ok(view.moving);
  const visible=(t:number)=>{
    const b=step(t);
    assert.ok(b.min.x>-1&&b.max.x<1&&b.min.y>-1&&b.max.y<1&&b.min.z>-1,'clipped at '+t);
    return b;
  };
  for(let t=0;t<=1300;t+=20)visible(t);
  assert.ok(!view.moving&&view.mounted);
  let now=1400;
  for(const col of [2,4,5,6,7,1]){
    view.focus(bookshelf+'/'+bayName(col,3)+'/folder1',now);
    for(let delta=0;delta<1700;delta+=20)visible(now+delta);
    now+=1700;
    const bounds=visible(now);
    assert.ok(col<=4?bounds.max.x<0:bounds.min.x>0);
    assert.ok(col<=4?view.readingPosition>0:view.readingPosition<0);
  }
  view.putBack(now);
  assert.ok(view.moving);
  for(let delta=0;delta<=3000;delta+=20)visible(now+delta);
  assert.ok(!view.moving&&!view.mounted&&!view.away);
  assert.ok(computer.position.equals(rest)&&computer.quaternion.equals(rotation));
});

test('each of the 56 clear openings fits the close lens and clears the carried CRT',()=>{
  for(const carry of [true,false]){
    const {wall,view,step,camera}=setup();
    if(carry)view.mount(bookshelf,0);
    let now=2000;
    step(now);
    for(const bay of wall.children){
      const {column,row,clear_width,clear_height}=bay.userData;
      const key=bayName(column,row);
      view.focus(bookshelf+'/'+key,now);
      const tv=step(now+=2000);
      const center=bay.position.clone().add(new T.Vector3(0,clear_height/2,0));
      const frame=new T.Box3().setFromCenterAndSize(center,new T.Vector3(0,clear_height,clear_width))
        .applyMatrix4(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      assert.ok(Math.max(frame.max.x,frame.max.y,-frame.min.x,-frame.min.y)<1,key);
      if(!carry)continue;
      assert.ok(column<=4?tv.max.x<frame.min.x:tv.min.x>frame.max.x,key);
      assert.ok(Math.max(tv.max.x,tv.max.y,-tv.min.x,-tv.min.y)<1,key);
    }
  }
});

test('unmounted camera returns for input, and resetting mid-flight restores the original computer',()=>{
  const {view,step,computer,rest,rotation}=setup();
  view.focus(bookshelf+'/x02-y02',0);
  step(2000);
  assert.ok(view.away&&computer.position.equals(rest));
  view.backToScreen(2000);
  step(4100);
  assert.ok(!view.away&&!view.moving);
  assert.ok(view.readingPosition>0);
  view.mount(bookshelf+'/x02-y02',4100);
  step(6000);
  assert.ok(!computer.position.equals(rest));
  view.reset();
  assert.ok(!view.mounted&&!view.moving&&!view.away);
  assert.ok(computer.position.equals(rest)&&computer.quaternion.equals(rotation));
});

// M-085 is hinged along local X. Measure the transformed vertices rather
// than the axis-aligned box, which overestimates the sweep of its cover.
function archiveBox(){
  const rig=setup();
  const body=new T.Group(),lid=new T.Group();
  lid.name='Binder_lid';
  lid.position.set(0,.061,-.002);
  body.position.set(4.875,1.11172,1.29968);
  body.scale.setScalar(.7);
  body.rotation.y=-Math.PI/2;
  const base=new T.Mesh(new T.BoxGeometry(.390,.061,.298));
  const cover=new T.Mesh(new T.BoxGeometry(.390,.004,.294));
  base.position.set(0,.0305,-.146);
  cover.position.z=-.147;
  lid.add(cover);
  body.add(lid,base);
  new T.Group().add(body);
  body.updateMatrixWorld(true);
  const rest=body.matrixWorld.clone(),sounds:boolean[]=[];
  let live=0;
  rig.view.onBinder=open=>sounds.push(open);
  rig.view.bindBox(body,()=>{live++;return ()=>{live--}});
  const bounds=()=>{
    const b=new T.Box3(),v=new T.Vector3();
    body.updateMatrixWorld(true);
    for(const mesh of [base,cover]){
      const p=mesh.geometry.getAttribute('position');
      for(let i=0;i<p.count;i++)b.expandByPoint(v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld).project(rig.camera));
    }
    return b;
  };
  const seated=()=>{
    body.updateMatrixWorld(true);
    assert.ok(rest.equals(body.matrixWorld));
    assert.equal(lid.rotation.x,0);
    assert.equal(live,0);
  };
  return {...rig,body,lid,seated,sounds,bounds};
}

function withDrawer(){
  const rig=archiveBox();
  const housing=new T.Group(),tray=new T.Group();
  housing.scale.setScalar(.7);
  tray.userData={travel_m:.1584,travel_axis:'-Y'};
  housing.add(tray);
  const cues:boolean[]=[];
  rig.view.bindDrawer(tray);
  rig.view.onDrawer=open=>cues.push(open);
  return {...rig,cues,travel:()=>tray.position.z*housing.scale.z};
}

test('x02-y02 and folder1 leave the drawer shut, cb2-2 alone pulls it and cd .. closes it',()=>{
  const {view,step,cues,travel}=withDrawer();
  const {send,log,complete}=lab();
  view.mount(bookshelf,0);
  step(2000);
  send('cd bookshelf');
  const cd=(path:string,t:number)=>{
    const answer=send('cd '+path);
    const action=log.at(-1)!;
    assert.equal(action.kind,'change-directory');
    assert.equal(action.cwd,answer.cwd);
    view.focus(action.cwd,t);
    return action.target;
  };
  assert.equal(cd('x02-y02',2000),'x02-y02');
  step(4000);
  assert.equal(complete('cd cb'),'cd cb2-2/');
  cd('folder1',4000);
  step(4700);
  cd('..',4700);
  step(5500);
  assert.equal(travel(),0);
  assert.deepEqual(cues,[]);
  assert.equal(cd('cb2-2',5500),'cb2-2');
  step(5825);
  const half=travel();
  assert.ok(half>0&&half<.1584);
  step(6150);
  assert.ok(Math.abs(travel()-.1584)<1e-7);
  assert.deepEqual(cues,[true]);
  assert.equal(cd('..',6300),'x02-y02');
  step(6625);
  assert.equal(travel(),half);
  step(6950);
  assert.equal(travel(),0);
  assert.deepEqual(cues,[true,false]);
});

test('a direct drawer cd waits for the camera, then box and drawer take turns with no double cues',()=>{
  const {view,step,cues,travel,seated}=withDrawer();
  view.focus(shelfDrawer,0);
  step(300);
  assert.equal(travel(),0);
  step(2400);
  assert.ok(travel()>.15);
  view.backToScreen(2400);
  step(4400);
  assert.ok(!view.away&&travel()>.15);
  view.mount(shelfDrawer,4400);
  step(9000);
  assert.deepEqual(cues,[true]);
  view.focus(binderPath,9000);
  step(9325);
  seated();
  assert.ok(travel()>0&&travel()<.1584);
  step(11900);
  assert.ok(view.boxOpen&&travel()===0);
  view.focus(shelfDrawer,11900);
  step(13600);
  assert.equal(travel(),0);
  step(15000);
  seated();
  assert.ok(travel()>.15);
  view.putBack(15000,true);
  step(19000);
  assert.equal(travel(),0);
  assert.deepEqual(cues,[true,false,true,false]);
  view.focus(shelfDrawer,19000);
  step(21500);
  view.reset();
  assert.ok(!view.moving&&travel()===0);
  assert.equal(shelfDrawer,drawerBay+'/cb2-2');
});

test('cd box slides out before opening, clears the handheld CRT and exactly retraces on cd ..',()=>{
  const {view,step,body,lid,bounds,seated,sounds}=archiveBox();
  const bay=bookshelf+'/x02-y02';
  view.mount(bookshelf,0);
  step(1500);
  view.focus(bay,1500);
  const screen=step(3500);
  view.focus(bay+'/box',3500);
  const forward:T.Matrix4[]=[];
  let minX=Infinity,maxY=-Infinity,maxX=-Infinity,minY=Infinity;
  for(let t=0;t<=1960;t+=10){
    step(3500+t);
    const b=bounds();
    minX=Math.min(b.min.x,minX);
    minY=Math.min(b.min.y,minY);
    maxX=Math.max(b.max.x,maxX);
    maxY=Math.max(b.max.y,maxY);
    if(t<=1250)assert.equal(lid.rotation.x,0);
    forward.push(body.matrixWorld.clone());
  }
  assert.ok(minX>screen.max.x+.025&&maxX<.99&&minY>-.99&&maxY<.99,JSON.stringify({minX,maxX,minY,maxY,screen:screen.max.x}));
  step(20000);
  assert.ok(view.boxOpen&&!view.moving&&lid.rotation.x>2);
  view.focus(bay,20000);
  for(let t=0;t<=1960;t+=10){
    step(20000+t);
    body.updateMatrixWorld(true);
    const expected=forward.pop()!;
    assert.ok(expected.elements.every((n,i)=>Math.abs(n-body.matrixWorld.elements[i])<1e-7));
  }
  seated();
  assert.deepEqual(sounds,[true,false]);
});

test('unmounted binder stays in frame above the extended drawer and resets mid-turn',()=>{
  const {view,step,body,bounds,seated}=archiveBox();
  const bay=bookshelf+'/x02-y02';
  view.focus(bay,0);
  step(2000);
  view.focus(bay+'/box',2000);
  for(let time=2000;time<=3960;time+=10){
    step(time);
    const b=bounds();
    assert.ok(Math.max(b.max.x,b.max.y,-b.min.x,-b.min.y)<.99,'clipped at '+time+JSON.stringify(b));
    const physical=new T.Box3().setFromObject(body,true);
    assert.ok(physical.max.x<4.672||physical.min.y>1.071,'drawer collision at '+time);
  }
  view.focus(bay,4000);
  step(4300);
  assert.ok(view.moving&&view.boxOpen);
  view.reset();
  seated();
  assert.ok(!view.boxOpen&&!view.moving);
});

test('direct nested entry waits for the camera and leaving the shelf docks the binder first',()=>{
  const {view,step,seated,lid}=archiveBox();
  const path=bookshelf+'/x02-y02/box';
  view.focus(path,0);
  step(400);
  seated();
  step(4200);
  assert.ok(view.away&&lid.rotation.x>2);
  view.backToScreen(4200);
  step(6250);
  assert.ok(!view.away&&view.boxOpen);
  view.focus(bookshelf+'/x02-y02',6250);
  step(10500);
  seated();
  view.backToScreen(10500);
  step(12500);
  view.mount(path,12500);
  step(18000);
  assert.ok(view.boxOpen&&view.mounted);
  view.putBack(18000);
  step(20000);
  seated();
  assert.ok(view.moving);
  step(24500);
  assert.ok(!view.moving&&!view.boxOpen&&!view.mounted);
});

test('three files fit to the right of the left-docked computer',()=>{
  const {view,computer}=setup();
  const bay=view.computerCell!,width=bay.userData.clear_width;
  const poses=folderLayout(bay.position,width,new T.Vector3(.7,.7,.7),.171);
  const crt=new T.Box3().setFromObject(computer,true);
  const files=poses.map(item=>item.matrix);
  assert.deepEqual(poses.map(p=>p.key),['note67','note68','note69']);
  assert.equal(files.length,3);
  const shape=new T.Box3(new T.Vector3(-.128,-.171,-.0072),new T.Vector3(.128,.171,.0072));
  const boxes=files.map(pose=>shape.clone().applyMatrix4(pose));
  for(const b of boxes){
    assert.ok(Math.abs(b.min.y-bay.position.y)<.0001);
    assert.ok(b.max.y<bay.position.y+bay.userData.clear_height);
    assert.ok(b.min.z>bay.position.z-width/2&&b.max.z<bay.position.z+width/2);
    assert.ok(!b.intersectsBox(crt));
  }
  assert.ok(boxes.every(b=>b.min.z>crt.max.z));
});

// Simplified geometry of the second file of M-086 with the original pivots.
function notebookRig(bay:T.Object3D,preHinged:boolean){
  const stack=new T.Group(),file=new T.Group();
  file.name='Kraft file.001';
  stack.scale.setScalar(.7);
  stack.add(file);
  const piece=(name:string,x:number,z:number,w:number,d:number)=>{
    const mesh=new T.Mesh(new T.BoxGeometry(w,.342,d));
    mesh.name=name;
    mesh.position.set(x,.171,z);
    file.add(mesh);
  };
  piece('Fold',0,-.2528,.0134,.0038);
  piece('Pressboard',-.0066,-.1264,.0012,.2528);
  piece('Pressboard.001',.0066,-.1264,.0012,.2528);
  piece('Stationery',0,-.1264,.011,.245);
  if(preHinged){
    const hinge=new T.Group();
    hinge.userData.part='folder_lid';
    hinge.position.set(-.0066,0,-.2528);
    file.add(hinge);
    hinge.attach(file.getObjectByName('Pressboard')!);
  }
  // Capture ink rather than requiring a browser canvas in Node.
  let ink='';
  const noop=()=>{};
  const ctx={createImageData:()=>({data:[]}),createLinearGradient:()=>({addColorStop:noop}),
    getImageData:noop,putImageData:()=>{ink=''},fillRect:noop,strokeRect:noop,
    save:noop,beginPath:noop,rect:noop,clip:noop,restore:noop,
    measureText:()=>({width:32}),fillText:(s:string)=>{ink+=s}};
  const old=Object.getOwnPropertyDescriptor(globalThis,'document');
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>ctx})}});
  try{
    const notebook=shelfNotebook(stack,bay,new Set())!;
    new T.Group().add(notebook.root,notebook.neighbours);
    return {notebook,ink:()=>ink};
  }finally{
    if(old)Object.defineProperty(globalThis,'document',old);
    else Reflect.deleteProperty(globalThis,'document');
  }
}

test('each folder leaves its own gap, opens in frame and retraces the path with or without the CRT',t=>{
  let now=0;
  t.mock.method(performance,'now',()=>now);
  for(const carry of [false,true]){
    const {view,step,camera}=setup();
    if(carry)view.mount(bookshelf,0);
    const screen=step(2000);
    const bay=view.computerCell!;
    const {notebook,ink}=notebookRig(bay,carry);
    const {root,neighbours}=notebook;
    const cover=root.getObjectByName('Pressboard') as T.Mesh;
    const hinge=cover.parent!;
    const fixed=neighbours.children[0] as T.InstancedMesh;
    const at=(i:number)=>{const m=new T.Matrix4();fixed.getMatrixAt(i,m);return m};
    const slots=folderLayout(bay.position,bay.userData.clear_width,new T.Vector3(.7,.7,.7),.171);
    const original=slots.map((_,i)=>at(i));
    const props=new ScenePropController();
    props.attach({notebook,camera,shelf:view,interactive:new Map(),setInteractiveLive(){}} as unknown as Stage);
    const {send,log,storage}=lab();
    send('cd bookshelf');
    storage.subscribe(({after})=>notebook.sync(after.files[bookshelf]));
    // Exercise a blank page immediately after the tutorial even once the
    // author has populated both texts.
    storage.importExternal(storage.snapshot.revision,[{type:'write',path:bookshelf+'/note68.txt',text:''}]);
    const p=new T.Vector3();
    const bounds=()=>{
      root.updateMatrixWorld(true);
      const b=new T.Box3();
      for(const mesh of [cover,root.getObjectByName('Pressboard.001') as T.Mesh,root.getObjectByName('Fold') as T.Mesh]){
        const vertices=mesh.geometry.getAttribute('position');
        for(let i=0;i<vertices.count;++i)b.expandByPoint(p.fromBufferAttribute(vertices,i).applyMatrix4(mesh.matrixWorld).project(camera));
      }
      return b;
    };
    for(let i=0;i<slots.length;i++){
      const {key,matrix}=slots[i];
      const body=send('cat '+key).description;
      now=0;
      props.handleAction(log.at(-1)!);
      assert.equal(root.name,key);
      if(key==='note67'||key==='note68')assert.equal(ink(),body);
      assert.ok(root.visible&&fixed.count===2);
      assert.deepEqual(Array.from({length:2},(_,j)=>at(j)),original.filter((_,j)=>i!==j));
      const path:T.Box3[]=[];
      for(now=0;now<=1650;now+=10){
        props.update(now);
        const b=bounds();
        path.push(b);
        assert.ok(b.min.x>screen.max.x,'overlap '+JSON.stringify({key,now,b,screen}));
        assert.ok(b.min.x>-1&&b.max.x<1&&b.min.y>-1&&b.max.y<1,
          'clipped '+JSON.stringify({key,now,carry,b}));
      }
      props.update(now=30000);
      assert.ok(props.viewing&&!props.executing&&hinge.rotation.y<-3);
      if(key==='note68'){
        storage.importExternal(storage.snapshot.revision,[{type:'write',path:bookshelf+'/note68.txt',text:'68\n68'}]);
        assert.equal(ink(),'6868');
        assert.ok(props.viewing&&!props.executing);
      }
      send(i%2?'quit':'q');
      props.handleAction(log.at(-1)!);
      for(let j=0;j<=165;j++){
        props.update(now=30000+j*10);
        const b=bounds(),out=path[165-j];
        assert.ok(b.min.distanceTo(out.min)<1e-7&&b.max.distanceTo(out.max)<1e-7);
      }
      assert.ok(!props.viewing&&!root.visible&&hinge.rotation.y===0);
      assert.equal(fixed.count,3);
      assert.deepEqual(slots.map((_,j)=>at(j)),original);
      assert.ok(matrix.elements.every((v,j)=>Math.abs(root.matrix.elements[j]-v)<1e-8));
    }
    send('mv note69 x01-y01');
    assert.equal(fixed.count,2);
    assert.deepEqual(Array.from({length:2},(_,j)=>at(j)),original.filter((_,j)=>slots[j].key!=='note69'));
    send('mv x01-y01/note69 .');
    assert.equal(fixed.count,3);
    send('cat note68');
    props.handleAction(log.at(-1)!);
    props.update(now+=600);
    assert.ok(root.visible&&props.viewing);
    props.resetFiles();
    assert.equal(fixed.count,3);
    assert.ok(!root.visible&&!props.viewing);
  }
});
