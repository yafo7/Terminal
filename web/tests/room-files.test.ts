import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readRooms } from '../scripts/room-index.ts';
import { PUZZLE_CONFIG as puzzle } from '../desk3d/puzzleConfig.ts';
import source from '#rooms';
import { RoomFiles, fileRoom, linkLab, linkRoom, bench, rack, roots } from '../desk3d/room-files.ts';
import { binderPath, drawerBay } from '../desk3d/shelf-path.ts';
import { directoryRows } from '../desk3d/directory-index.ts';
import { SceneCommandBus, type SceneKey } from '../desk3d/scene-command-bus.ts';

test('the game index mirrors all three author folders and excludes production notes',()=>{
  const authored=readRooms();
  for(const [dir,entries] of Object.entries(authored)){
    for(const [name,text] of Object.entries(entries))assert.equal(source.files[dir][name],text);
  }
  assert.deepEqual(Object.keys(authored).filter(p=>p.endsWith(':/')),Object.values(roots));
  const files=new RoomFiles();
  for(const [dir,entries] of Object.entries(authored)){
    for(const [name,body] of Object.entries(entries)){
      assert.doesNotMatch(name,/^[._]|说明\.txt|\.meta\.txt/);
      assert.doesNotMatch(body,/交互备忘|待作者填写|核心信息：|待作者扩充/);
      if(name.endsWith('/')){
        const child=files.directory(dir,name,false)!;
        assert.ok(Object.hasOwn(authored,child),dir+name);
        assert.equal(files.directory(child,'..'),dir);
      }
    }
  }
  assert.equal(files.lookup(linkRoom,'card')?.text,'这是谁的名片？研究员？\nSakura Selected Repetitive\n'+puzzle.labPhone);
  for(const name of ['photo1','photo1.txt','photo1.png','PHOTO1.PNG']){
    assert.equal(files.lookup(roots.Room,name)?.text,'和最爱之人的合照');
  }
  assert.match(files.lookup(binderPath,'cabinet_link_note')!.text,/此处的钥匙/);
  assert.deepEqual(files.names(fileRoom+'/cb2-2'),['card.txt']);
  assert.deepEqual(files.names(fileRoom+'/cb4-1'),['sketchbook/','conclusion040807.txt','conclusion050220.txt','conclusion060920.txt','readme.txt']);
});

test('absolute and relative lookups stay inside their active room',()=>{
  const files=new RoomFiles();
  for(const root of Object.values(roots)){
    assert.equal(files.directory(root,'../../..'),root);
    assert.equal(files.directory(root,'World'),undefined);
    assert.equal(files.directory(root,'../00_全局流程文本'),undefined);
    for(const other of Object.values(roots))if(other!==root)assert.equal(files.directory(root,other),undefined);
  }
  assert.equal(files.directory(rack,'LAB:/Workbench/../bookshelf/X02-Y02'),drawerBay);
  assert.equal(files.directory(roots.Lab,'workbench/cd-rack/'),rack);
  assert.equal(files.directory(roots.Lab,'player/'),bench+'/player');
  assert.equal(files.directory(roots.Lab,'/bad/player'),undefined);
  assert.equal(files.lookup(rack,'Room:/card.txt'),undefined);
  assert.equal(files.lookup(fileRoom,'cb1-2/note020501')?.name,'note020501.txt');
});

function terminal(){
  let scene:SceneKey='Room',entries:string[]=[],prompt='',body='',reply='';
  const bus=new SceneCommandBus({
    ids:{room:0,cabinet:1,lab:2,workbench:3,bookshelf:4,studio:5},
    getScene:()=>scene,select:id=>{scene=id<2?'Room':id<5?'Lab':'Studio'},
    present:frame=>{prompt=frame.cwd+'$';entries=frame.entries;body=frame.description;reply=frame.reply}
  });
  const send=(...commands:string[])=>{
    for(const command of commands)bus.handle(command);
    assert.equal(prompt,bus.cwd+'$');
    assert.deepEqual(entries,bus.entries());
    return {prompt,entries,body,reply};
  };
  return {send,bus};
}
test('index stays in sync with the path, locks, cap-free device names and the authored cup text',()=>{
  const {send}=terminal();
  const room=send('run cup');
  assert.equal(room.body,'举杯喝水');
  assert.deepEqual(room.entries,['clock','computer','keyboard','light','phone','fileroom/','photo1.png','photo2.png']);
  assert.equal(directoryRows(room.entries).length,2);
  assert.equal(send('cd fileroom/cb3-2/diary').reply,'permission denied');
  assert.equal(send('cd fileroom').entries.length,20);
  assert.equal(send('cd cb1-2','cat note020501').body.startsWith('真是活见鬼'),true);
  assert.match(send('cat 说明.txt').reply,/No such file/);
  assert.equal(send('cd ..','cd ..','cd ..','cd World').prompt,'Room:/$');
  const lab=send('run phone','11098');
  assert.equal(lab.prompt,'Lab:/$');
  assert.deepEqual(lab.entries,['computer','keyboard','mic','phone','radio','bookshelf/','workbench/','note.txt','photo3.png','photo4.png']);
  const studio=send('run radio','FM97.5','run mic','draw ur dream');
  assert.deepEqual(studio.entries,['computer','easel','keyboard','radio','diary/','sketchbook/']);
  assert.equal(studio.prompt,'Studio:/$');
  assert.deepEqual(send('cd sketchbook').entries,puzzle.portfolio);
});

test('the Lab bay is ordinary storage, only its metal drawer transfers the key to Room',()=>{
  const {send}=terminal();
  const box=send('run phone','11098','cd bookshelf/x02-y02/box');
  assert.deepEqual(box.entries,['cabinet_link_note.txt','key.obj']);
  assert.deepEqual(send('mv key.obj ..').entries,['cabinet_link_note.txt']);
  assert.match(send('mv key.obj ..').reply,/No such file/);
  const bay=send('cd ..');
  assert.equal(bay.prompt,drawerBay+'$');
  assert.deepEqual(bay.entries,['box/','cb2-2/','folder1/','key.obj']);
  assert.deepEqual(send('mv key.obj cb2-2').entries,['box/','cb2-2/','folder1/']);
  assert.deepEqual(send('cd cb2-2').entries,[]);
  const other=send('run phone','82460','cd fileroom/cb2-2');
  assert.equal(other.prompt,linkRoom+'$');
  assert.deepEqual(other.entries,['card.txt','key.obj']);
  const opened=send('run key');
  assert.equal(opened.body,'拿起钥匙，打开了cb3-2的锁');
  assert.equal(opened.prompt,'Room:/fileroom/cb3-2$');
  assert.deepEqual(opened.entries,['diary/','lock.obj','note060507.txt','note061114.txt','note061226.txt','key.obj']);
  assert.equal(send('cd diary').body,'翻开查阅');
  assert.deepEqual(terminal().send('cd fileroom/cb2-2').entries,['card.txt']);
});

test('cb2-2 sends either way immediately and never duplicates the original in the parent bay',()=>{
  const {send}=terminal();
  send('run phone','11098','cd bookshelf/x02-y02/box','mv key.obj ../cb2-2');
  assert.deepEqual(send('cd ../cb2-2').entries,[]);
  assert.deepEqual(send('run phone','82460','cd fileroom/cb2-2').entries,['card.txt','key.obj']);
  assert.deepEqual(send('mv key.obj .').entries,['card.txt']);
  assert.deepEqual(send('run phone','11098','cd bookshelf/x02-y02').entries,['box/','cb2-2/','folder1/']);
  const received=send('cd cb2-2');
  assert.equal(received.prompt,linkLab+'$');
  assert.deepEqual(received.entries,['key.obj']);
  assert.deepEqual(send('mv key.obj ../box','cd ../box').entries,['cabinet_link_note.txt','key.obj']);
});

test('media swaps update the persistent index even without a second ls',()=>{
  const {send}=terminal();
  const shelf=send('run phone','11098','cd workbench/cd-rack');
  assert.equal(shelf.entries.length,10);
  assert.ok(!send('mv lp2.mp3 ../player').entries.includes('lp2.mp3'));
  assert.deepEqual(send('cd ../player').entries,['lp2.mp3']);
  assert.deepEqual(send('mv lp2.mp3 ../cd-rack').entries,[]);
  assert.deepEqual(send('cd ../cd-rack').entries,shelf.entries);
});
