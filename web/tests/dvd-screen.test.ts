import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import rooms from '#rooms';
import {RoomFiles,rack,bench} from '../desk3d/room-files.ts';
import {slots} from '../desk3d/room-storage.ts';
import {DirectoryIndex} from '../desk3d/directory-index.ts';
import {DvdScreen} from '../desk3d/dvd-screen.ts';
import {SceneCommandBus,type SceneAction,type TerminalFrame} from '../desk3d/scene-command-bus.ts';
import {OpticalDrive} from '../desk3d/optical-drive.ts';

test('the authored Lab DVD directory, its run binding and its physical disc stay in sync',()=>{
  const actions:SceneAction[]=[];
  let frame:TerminalFrame;
  const bus=new SceneCommandBus({
    ids:{room:0,cabinet:1,lab:2,workbench:3,bookshelf:4,studio:5},
    getScene:()=>'Lab',select(){},present:f=>{frame=f},action:a=>{actions.push(a)}
  });
  bus.visit(3);
  const cmd=(line:string)=>{bus.handle(line);return frame};
  const index=new DirectoryIndex(52);
  index.set(bench,bus.entries());
  assert.equal(index.complete('run dv',6)?.value,'run DVD');
  assert.equal(index.complete('cd dv',5)?.value,'cd DVD/');
  assert.equal(cmd('run dvd').description,'开始读取');
  assert.equal(actions.length,1);
  assert.equal(actions[0].target,'dvd');
  assert.match(cmd('mv wrong/rain_window.mp4 DVD').reply,/No such/);
  assert.deepEqual(bus.dvdDisc,{name:'',path:undefined});
  cmd('cd cd-rack');
  const list=bus.entries();
  const file='rain_window.mp4';
  assert.ok(list.includes(file));
  assert.ok(!cmd('mv '+file+' ../DVD').entries.includes(file));
  assert.equal(actions.at(-1)?.media?.index,1);
  assert.deepEqual(cmd('cd dvd').entries,[file]);
  assert.equal(bus.cwd,slots.dvd);
  assert.equal(cmd('run DVD').description,'开始读取');
  assert.deepEqual(actions.at(-1)?.args,[file]);
  assert.equal(cmd('run Lab:/workbench/DVD/').description,'开始读取');
  assert.deepEqual(cmd('mv '+file+' ../cd-rack').entries,[]);
  assert.equal(actions.at(-1)?.media?.remove,true);
  assert.equal(cmd('run dvd').description,'开始读取');
  assert.deepEqual(cmd('cd ../cd-rack').entries,list);
  cmd('mv '+file+' ../DVD/');
  assert.deepEqual(cmd('mv ../DVD/ .').entries,list);
  cmd('mv '+file+' DVD');
  bus.resetFiles();
  assert.deepEqual(bus.dvdDisc,{name:'',path:undefined});
  assert.deepEqual(cmd('cd cd-rack').entries,list);
});

test('a packaged MP4 follows a move without changing the physical URL or duplicating the rack entry',()=>{
  const data=structuredClone(rooms);
  const file=data.media.dvd[0];
  data.files[rack][file]='';
  const files=new RoomFiles(data);
  files.move(files.lookup(rack,file)!,slots.dvd);
  assert.deepEqual(files.dvdDisc(),{name:file,path:'Lab/workbench/cd-rack/'+file});
  files.move(files.loaded('dvd')!,rack);
  assert.equal(files.dvdDisc(),undefined);
  assert.equal(files.names(rack).filter(n=>n===file).length,1);
  delete data.files[rack][file];
  data.files[slots.dvd][file]='';
  assert.ok(!new RoomFiles(data).names(rack).includes(file));
});

test('a catalogue-only DVD does not take over the CRT or synthesize a movie',()=>{
  const screen=new DvdScreen({} as HTMLVideoElement);
  screen.play({name:'rain_window.mp4'},0);
  assert.equal(screen.active,false);
  assert.equal(screen.clock,undefined);
  assert.equal(screen.paint({} as CanvasRenderingContext2D,100,80,1),false);
});

test('the DVD uses the decoder clock through buffering, end of stream and eject',()=>{
  const clip={src:'',currentTime:0,duration:7.5,ended:false,paused:true,
    play(){this.paused=false;return Promise.resolve()},pause(){this.paused=true},
    removeAttribute(){this.src=''},load(){}};
  const screen=new DvdScreen(clip as unknown as HTMLVideoElement);
  const root=new T.Group();
  for(const data of [{interaction:'slide'},{part:'cd_motor'},{part:'cd_disc'}]){
    const o=new T.Group();o.userData=data;root.add(o);
  }
  const drive=new OpticalDrive();
  drive.bind(root);
  const cues:string[]=[];
  drive.onCue=cue=>{
    cues.push(cue);
    if(cue==='spin')screen.play({name:'a b.mp4',path:'Lab/workbench/cd-rack/a b.mp4'},0);
    if(cue==='stop')screen.stop();
  };
  drive.mediaClock=()=>screen.clock;
  drive.play(0);
  drive.update(430);
  assert.equal(clip.src,'./Lab/workbench/cd-rack/a%20b.mp4');
  assert.equal(drive.seconds,8);
  clip.currentTime=3.1;
  drive.update(3500);
  assert.equal(drive.seconds,5);
  drive.update(241000);
  assert.equal(drive.seconds,5);
  clip.ended=true;
  drive.update(241100);
  assert.equal(drive.seconds,0);
  assert.ok(!drive.playing&&!screen.active&&clip.paused&&!clip.src);
  assert.deepEqual(cues,['press','spin','stop']);
  clip.ended=false;
  drive.play(242000);
  drive.update(242500);
  drive.eject(243000);
  assert.ok(!screen.active&&!drive.playing&&clip.paused);
  assert.deepEqual(cues.slice(-2),['stop','open']);
});
