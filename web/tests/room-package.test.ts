import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roomPackage } from '../scripts/room-index.ts';
import { PUZZLE_CONFIG as puzzle } from '../desk3d/puzzleConfig.ts';
import { loadRooms, roots, type SceneKey } from '../desk3d/room-package.ts';
import { RoomFiles, fileRoom, linkRoom, linkLab } from '../desk3d/room-files.ts';
import { SceneCommandBus, type TerminalFrame } from '../desk3d/scene-command-bus.ts';

function load(files:ReturnType<typeof roomPackage>){
  return loadRooms(async name=>{
    const file=files.get(name);
    assert.equal(typeof file,'string',name);
    return file as string;
  });
}

test('published rooms reflect real paths, including empty cells, without dev notes or duplicate dialogue',async()=>{
  const output=roomPackage();
  const data=await load(output);
  const fs=new RoomFiles(data);
  for(const [path,entries] of Object.entries(data.files)){
    const folder=path.replace(':','').replace(/\/?$/,'/');
    assert.ok(output.has(folder+'_ls.txt'),folder);
    assert.match(fs.describe(path),/\p{Script=Han}/u,path);
    assert.ok(fs.names(path).every(name=>!name.startsWith('_')));
    for(const name of Object.keys(entries)){
      assert.ok(output.has(folder+name+(name.endsWith('/')?'_ls.txt':'')),folder+name);
    }
  }
  assert.deepEqual(fs.names(linkRoom),['card.txt']);
  assert.equal(linkLab,'Lab:/bookshelf/x02-y02/cb2-2');
  const bay='Lab:/bookshelf/x02-y02';
  assert.ok(fs.names(bay).includes('cb2-2/'));
  assert.equal(fs.transfer(bay),bay);
  assert.equal(fs.transfer(linkRoom),linkLab);
  assert.equal(fs.transfer(linkLab),linkRoom);
  assert.equal(fs.lock(fileRoom+'/cb3-2/diary'),'key.obj');
  const drawers=Object.keys(data.files).filter(p=>/^Room:\/fileroom\/cb[1-4]-[1-5]$/.test(p));
  assert.equal(drawers.length,20);
  for(const path of drawers)assert.equal(fs.describe(path),'在抽屉中翻找资料',path);
  assert.equal(fs.describe(fileRoom+'/cb3-2/diary'),'这里有许多随笔日记');
  assert.equal(fs.describe(fileRoom+'/cb4-1/sketchbook'),'这里放着许多画作');
  assert.equal(fs.describe(bay+'/folder1'),'这里放着许多资料');
  assert.equal(fs.mirror('Studio:/sketchbook'),fileRoom+'/cb4-1/sketchbook');
  assert.ok(fs.canRun('Room','phone'));
  assert.ok(fs.canRun('Studio','keyboard'));
  assert.ok(!fs.canRun('Studio','phone'));
  assert.ok(!String(output.get('Room/_index.json')).includes('Sakura'));
  const album=fs.mirror('Studio:/sketchbook')!;
  assert.deepEqual(fs.names(album),puzzle.portfolio);
  for(const name of puzzle.portfolio){
    assert.deepEqual([...output.get('Studio/sketchbook/'+name)!.slice(0,4)],[137,80,78,71]);
    assert.deepEqual(output.get(album.replace(':','')+'/'+name),output.get('Studio/sketchbook/'+name));
  }
  for(const [file,body] of output){
    assert.doesNotMatch(file,/说明\.txt|\.meta\.txt|\.png\.txt|全局流程/);
    if(typeof body==='string')assert.doesNotMatch(body,/【交互备忘】|待作者填写|^\[设备\]/m);
  }
});

test('edited package text, location, bindings and links actually drive the in-game tree',async()=>{
  const output=roomPackage();
  output.set('Room/fileroom/cb2-2/card.txt','12345');
  output.set('Room/_ls.txt','测试');
  output.set('Room/phone.device','{"run":false}');
  output.set('Room/_rules.json','{}');
  const fs=new RoomFiles(await load(output));
  assert.equal(fs.lookup(linkRoom,'card')?.text,'12345');
  assert.equal(fs.describe(roots.Room),'测试');
  assert.equal(fs.canRun('Room','phone'),false);
  assert.equal(fs.transfer(linkRoom),linkRoom);
  assert.equal(fs.lock(fileRoom+'/cb3-2'),undefined);
});

test('one complete frame per command, including moves and both directions of a call',()=>{
  let scene:SceneKey='Room';
  const frames:TerminalFrame[]=[];
  const bus=new SceneCommandBus({
    ids:{room:0,cabinet:1,lab:2,workbench:3,bookshelf:4,studio:5},
    getScene:()=>scene,select:id=>{scene=id<2?'Room':id<5?'Lab':'Studio'},
    present:frame=>frames.push(frame)
  });
  function send(cmd:string){
    const before=frames.length;
    assert.ok(bus.handle(cmd));
    assert.equal(frames.length,before+1,cmd);
    const frame=frames.at(-1)!;
    assert.equal(frame.command,cmd);
    assert.equal(frame.scene,scene);
    assert.equal(frame.cwd,bus.cwd);
    assert.deepEqual(frame.entries,bus.entries());
    return frame;
  }
  const first=send('ls');
  assert.equal(first.description,'环顾四周：在暖黄色的房间里，桌上摆着一台电视机和其他物品；另一侧是档案室，里面有许多重要的资料。');
  assert.deepEqual(send('ls'),first);
  assert.equal(send('pwd').description,'Room:/');
  assert.equal(send('wrong').description,'bash: wrong: command not found');
  assert.equal(send('run phone').description,'拿起电话，请输入号码');
  const lab=send('11098');
  assert.equal(lab.cwd,'Lab:/');
  assert.match(lab.description,/82460/);
  assert.ok(lab.entries.includes('mic'));
  assert.doesNotMatch(send('ls').description,/82460|电话号码/);
  send('cd workbench/cd-rack');
  assert.ok(!send('mv lp2.mp3 ../player').entries.includes('lp2.mp3'));
  send('run phone');
  const back=send('82460');
  assert.equal(back.cwd,'Room:/');
  assert.deepEqual(back.entries,first.entries);
  assert.equal(send('ls').description,first.description);
  send('cd fileroom');
  assert.match(send('ls').description,/档案柜/);
  assert.equal(send('cd cb1-3').entries.length,9);
  const drawer=send('ls');
  assert.equal(drawer.cwd,'Room:/fileroom/cb1-3');
  assert.equal(drawer.description,'在抽屉中翻找资料');
  scene='Studio';
  bus.visit(5);
  assert.match(send('ls').description,/日记本/);
  bus.update(performance.now()+10000);
  assert.match(frames.at(-1)!.description,/画室/);
});
