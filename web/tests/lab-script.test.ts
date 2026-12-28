import {test} from 'node:test';
import assert from 'node:assert/strict';
import rooms from '#rooms';
import {MemoryRoomStorage} from '../desk3d/room-storage.ts';
import {SceneCommandBus,type SceneCommandBusOptions,type SceneKey,type TerminalFrame,type SceneAction} from '../desk3d/scene-command-bus.ts';
import {PUZZLE_CONFIG as config} from '../desk3d/puzzleConfig.ts';
import {binderPath,bookshelf,drawerBay,shelfDrawer} from '../desk3d/shelf-path.ts';
import {localVoice} from '../desk3d/live-broadcast.ts';
import room from '../desk3d/room-script.json' with {type:'json'};

function lab(options:Partial<SceneCommandBusOptions>={}){
  let scene:SceneKey='Lab', view=2;
  const storage=new MemoryRoomStorage(rooms);
  const actions:SceneAction[]=[];
  let current!:TerminalFrame;
  const bus=new SceneCommandBus({
    ids:{room:0,cabinet:1,lab:2,workbench:3,bookshelf:4,studio:5},storage,
    getScene:()=>scene,select:id=>{view=id;scene=id<2?'Room':id<5?'Lab':'Studio'},
    present:frame=>{current=frame},action:a=>{actions.push(a)},...options,
  });
  const send=(...lines:string[])=>{
    for(const line of lines)assert.ok(bus.handle(line),line);
    return current;
  };
  const read=(...lines:string[])=>send(...lines).description;
  return {bus,storage,send,read,actions,view:()=>view};
}

test('Lab desktop reads two pinned PNG captions, preserves the pinned callback number and shares Room feedback',()=>{
  const {send,read,actions}=lab();
  const root=send('ls');
  assert.equal(root.description,'环顾四周：坐在一个摆满仪器的桌前\n左侧workbench是工作区，后方bookshelf是存放资料的地方；\n桌上的收音机可以调整频道收听广播，麦克风则用于发出广播；\n中间是一台电脑。');
  assert.deepEqual(root.entries.filter(x=>x.startsWith('photo')),['photo3.png','photo4.png']);
  assert.equal(read('cat photo3.png'),'今年圣诞旅游的照片');
  assert.equal(actions.at(-1)?.target,'photo3');
  assert.equal(read('cat PHOTO4'),'自拍ing');
  assert.equal(read('run computer'),room.computer);
  assert.equal(read('run keyboard'),room.keyboard);
  assert.equal(read('run phone'),room.phone);
  assert.equal(read('bad'),room.unanswered);
  assert.equal(read('q','echo 中文 00 > note'),'bash: echo: command not found');
  assert.equal(read('cat note'),'cat: note: Permission denied');
  assert.equal(read('echo 012345678901234 > note'),'bash: echo: command not found');
  assert.equal(read('echo 0123456789012345 > note'),'bash: echo: command not found');
  assert.equal(read('echo "$&" > note'),'bash: echo: command not found');
  assert.equal(read('cat note.txt'),'cat: note.txt: Permission denied');
});

test('mic shows only the active dial, adds the input cue one second later and cancels a stale cue',t=>{
  let now=30;
  t.mock.method(performance,'now',()=>now);
  const {bus,read,send,view}=lab();
  const initial='按下播音键，将在fm106.1播音';
  assert.equal(read('run mic'),initial);
  bus.update(now+=999);
  assert.equal(read(),initial);
  bus.update(++now);
  assert.equal(read(),initial+'\n输入想说的话');
  assert.equal(read('q','run radio','am 1070','run mic'),'按下播音键，将在am1070播音');
  read('q','pwd');
  bus.update(now+=5000);
  assert.equal(read(),'Lab:/');
  read('run mic');
  bus.visit(3);
  bus.update(now+=1000);
  assert.equal(read(),'');
  assert.equal(read('run radio','FM97.5','run mic'),'按下播音键，将在fm97.5播音');
  assert.equal(send('Draw  ur DREAM').description,'Draw  ur DREAM');
  assert.equal(view(),5);
  bus.update(now+=3000);
  assert.equal(read(),'Draw  ur DREAM');
});

test('only the receiving Studio prints the sent line until playback ends, never over a later command',async()=>{
  for(const interrupt of [false,true]){
    const {bus,read}=lab();
    assert.equal(read('run radio','FM97.5','run mic','Draw ur DREAM'),'Draw ur DREAM');
    let finish!:()=>void;
    const clearing=bus.showBroadcastUntil(new Promise<void>(resolve=>{finish=resolve}));
    assert.equal(read(),'Draw ur DREAM');
    if(interrupt)assert.equal(read('pwd'),'Studio:/');
    finish();
    await clearing;
    assert.equal(read(),interrupt?'Studio:/':'');
  }
});

test('free speech uses only an on-device voice in the matching language',()=>{
  const voice=(name:string,lang:string,localService:boolean)=>({name,lang,localService} as SpeechSynthesisVoice);
  const remote=voice('George','en-GB',false),us=voice('David','en-US',true),uk=voice('George','en-GB',true);
  assert.equal(localVoice('test',[remote]),undefined);
  assert.equal(localVoice('test',[us,remote,uk]),uk);
  assert.equal(localVoice('中文',[us,remote,uk]),undefined);
});

test('named ls reads the requested location without moving the camera, changing cwd, or reusing stale names',()=>{
  const {bus,read,send,view}=lab();
  assert.equal(read('cd workbench'),'向左边，移动到工作区');
  assert.equal(read('ls'),'平时工作的地方：左侧是拓图板，将图纸放上去再运行就可以被照亮；\n中间放着dvd和唱片机，可以听听音乐，看dvd；\n如果还有时间的话');
  assert.equal(read('ls cd-rack'),'唱片架，上面放着许多cd');
  assert.ok(send().entries.includes('lp1.mp3'));
  assert.equal(read('ls drafting-board'),'拓图板，上面已经有一张图纸了');
  assert.equal(read('ls board'),read('ls drafting-board'));
  assert.equal(read('ls x02-y02'),'这里放着许多资料，一个蓝色的文件盒；\n还有一个显眼的档案柜抽屉，明显在哪里见过。');
  assert.ok(send().entries.includes('box/'));
  assert.equal(bus.cwd,'Lab:/workbench');
  assert.equal(view(),3);
  assert.ok(send('pwd').entries.includes('cd-rack/'));
  assert.match(read('ls nonexistent'),/^ls: nonexistent: No such file or directory/);
});

test('the board lights the installed sheet directly for both aliases without a second prompt',()=>{
  for(const alias of ['board','drafting-board']){
    const {bus,read,send}=lab();
    read('cd workbench','mv /photo3.png '+alias);
    assert.equal(bus.boardActive,false);
    assert.equal(read('run board'),'将图纸放上去，并打开灯光');
    assert.equal(bus.awaitingAnswer,false);
    assert.equal(bus.boardActive,true);
    assert.equal(bus.boardDrawing,'photo3.png');
    assert.equal(bus.revealingCode,false);
    assert.ok(send('ls '+alias).entries.includes('photo3.png'));
    assert.equal(read('unknown'),'bash: unknown: command not found');
    assert.equal(bus.cwd,'Lab:/workbench');
  }
});

test('DVD has separate read and ready frames, starts exactly once and cannot start after an eject or reset',t=>{
  let now=10,played=0;
  t.mock.method(performance,'now',()=>now);
  const {read,bus}=lab({onDvdReady:()=>{played++}});
  read('cd workbench');
  assert.equal(read('mv lp1.mp3 dvd'),'DVD只接受.mp4视频文件');
  assert.equal(read('mv RAIN_WINDOW.MP4 dvd'),'从cd架上取出光盘，放入了dvd中');
  assert.equal(read('cd dvd'),'dvd，里面有一张光盘');
  assert.equal(read('ls'),'dvd，里面有一张光盘');
  assert.equal(read('run DVD'),'开始读取');
  bus.update(now+=1999);
  assert.equal(read(),'开始读取');
  bus.update(++now);
  assert.equal(read(),'读取完毕，即将播放');
  bus.update(now+=999);
  assert.equal(played,0);
  bus.update(++now);
  assert.equal(played,1);
  assert.equal(read(),'');
  bus.update(now+=500);
  assert.equal(played,1);
  read('run dvd','mv rain_window.mp4 ../cd-rack');
  bus.update(now+=4000);
  assert.equal(played,1);
  read('cd ..','mv rain_window.mp4 dvd','run dvd');
  bus.resetFiles();
  bus.update(now+=4000);
  assert.equal(played,1);
  assert.equal(bus.readingDvd,false);
});

test('direct player command toggles the same motor as the external controller; invalid choices do nothing',()=>{
  const {bus,read,actions}=lab();
  assert.equal(read('cd workbench','mv rain_window.mp4 player'),'player 只接受 .mp3 音频文件');
  assert.equal(read('mv lp1.MP3 player'),'从cd架上取出唱片，放入了唱片机中');
  assert.equal(read('cd player'),'唱片机，上面有一张唱片');
  assert.equal(read('ls player'),'唱片机，上面有一张唱片');
  assert.equal(read('run player'),'唱片开始旋转，唱臂抬起并移动');
  assert.deepEqual(actions.at(-1)?.args,['play']);
  assert.equal(read('run player'),'唱片停止旋转，唱臂抬起');
  assert.deepEqual(actions.at(-1)?.args,['stop']);
  assert.equal(read('run controller','reverse'),'开始倒放');
  assert.equal(read('run player'),'唱片停止旋转，唱臂抬起');
  assert.equal(read('run controller','play'),'开始播放');
  assert.equal(read('run controller','stop'),'停止播放');
  const count=actions.length;
  assert.equal(read('run controller','x'),'');
  assert.equal(bus.controllerActive,false);
  assert.equal(actions.length,count);
});

test('all 56 shelf coordinates, the visible drawer bay, binder and linked drawer have independent text',()=>{
  const {read,send,bus}=lab();
  assert.equal(read('cd bookshelf'),'起身来到图书墙，这里存着七年来收集的所有资料');
  assert.equal(read('ls'),'巨大的书墙，恐怕有一千多本资料；\n便于查找资料，打开note67.txt查看书墙使用指南；\n值得注意的是x02-y02这个区域，它摆着一个格格不入的档案柜抽屉');
  assert.equal(read('mount computer'),'将终端抬了起来');
  assert.equal(read('umount computer'),'把终端放回去了');
  assert.equal(read('mount radio'),'mount: No such device');
  const bays=Object.keys(rooms.files).filter(p=>p.startsWith(bookshelf+'/')&&p.split('/').length===3);
  assert.equal(bays.length,56);
  for(const bay of bays){
    assert.equal(read('cd '+bay),'来到'+bay.split('/').at(-1)+'区域');
    assert.equal(read('ls'),bay===drawerBay?'这里放着许多资料，一个蓝色的文件盒；\n还有一个显眼的档案柜抽屉，明显在哪里见过。':'这里放着许多资料');
  }
  assert.equal(read('cd box'),'打开了文件盒，里面放着一把钥匙和些许资料');
  assert.equal(send().cwd,binderPath);
  assert.equal(read('ls'),'文件盒，里面放着一把钥匙和些许资料');
  assert.equal(read('cd ../cb2-2'),'拉开档案柜，空空荡荡的；似乎具有某种魔力');
  assert.equal(bus.cwd,shelfDrawer);
  assert.equal(read('ls'),'空空荡荡的档案柜，也许在哪里见过这个柜子');
  assert.equal(read('cd ../folder1'),room.book);
  assert.equal(read('cat draw_your_dream.txt'),config.targetMicPhrase);
  assert.equal(read('q'),room.closeFile);
  assert.equal(read('cd ..','cd ..','cd ..'),'回到了桌前，继续加油');
  assert.equal(read('cd bookshelf','cd /'),'回到了桌前，继续加油');
});

test('folder listings stay on the book copy before entry, inside and after reading a page',()=>{
  const {read,send}=lab();
  const folder=drawerBay+'/folder1';
  const files=['draw_your_dream.txt','lab_log_01.txt'];
  const listing='这里放着许多资料';
  read('cd '+drawerBay);
  const preview=send('ls folder1');
  assert.equal(preview.cwd,drawerBay);
  assert.deepEqual(preview.entries,files);
  assert.equal(preview.description,listing);
  assert.equal(read('cd folder1'),room.book);
  assert.equal(read('ls'),listing);
  assert.equal(read('cat draw_your_dream.txt'),config.targetMicPhrase);
  assert.equal(read('q'),room.closeFile);
  assert.equal(read('ls'),listing);
  assert.deepEqual(send().entries,files);
  assert.equal(read('pwd'),folder);
  assert.equal(read('ls .'),listing);
  assert.equal(read('cd ..','ls '+folder+'/'),listing);
  assert.equal(read('ls'),'这里放着许多资料，一个蓝色的文件盒；\n还有一个显眼的档案柜抽屉，明显在哪里见过。');
});

test('the key, the empty binder and the two sides of the same drawer use the supplied lines',()=>{
  const {send,read}=lab();
  assert.equal(read('cd box','cat key.obj'),'拿起钥匙仔细查看，好像对应着另外一个房间的锁');
  assert.equal(read('q'),room.putBack);
  read('mv key.obj ../cb2-2');
  assert.equal(read('ls'),'文件盒，里面放着些许资料');
  assert.deepEqual(send().entries,['cabinet_link_note.txt']);
  assert.equal(read('cd ../cb2-2'),'拉开档案柜，竟然空空荡荡的，key.obj已经不翼而飞');
  assert.equal(read('ls'),'空空荡荡的档案柜，也许在哪里见过这个柜子');
  assert.deepEqual(send().entries,[]);
  assert.equal(read('cd ../box'),'打开了文件盒，里面放着些许资料');
  assert.equal(read('run phone',config.roomPhone,'cd cb2-2'),'拉开档案柜，里面出现了card.txt、key.obj');
  assert.equal(read('ls'),'');
  assert.deepEqual(send().entries,['card.txt','key.obj']);
  assert.equal(read('cat key'),'从另外一个时空而来的钥匙');
});
