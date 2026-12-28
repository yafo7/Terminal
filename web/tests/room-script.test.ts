import test from 'node:test';
import assert from 'node:assert/strict';
import { SceneCommandBus, type SceneCommandBusOptions, type SceneKey, type TerminalFrame } from '../desk3d/scene-command-bus.ts';
import { PhoneHandoff, type PhoneRole } from '../desk3d/phone-handoff.ts';
import { PUZZLE_CONFIG as puzzle } from '../desk3d/puzzleConfig.ts';
import room from '../desk3d/room-script.json' with {type:'json'};

function desk(options:Partial<SceneCommandBusOptions>={}){
  let scene:SceneKey='Room';
  let frame!:TerminalFrame;
  const bus=new SceneCommandBus({
    ids:{room:0,cabinet:1,lab:2,workbench:3,bookshelf:4,studio:5},
    getScene:()=>scene, select:id=>{scene=id<2?'Room':id<5?'Lab':'Studio'},
    present:f=>{frame=f},...options,
  });
  const read=(...lines:string[])=>{
    for(const line of lines)assert.ok(bus.handle(line));
    return frame.description;
  };
  return {bus,read};
}

test('Room descriptions override old prop defaults, while the timer reads the radio on every run',()=>{
  let seconds=369,off=false;
  const {read}=desk({remainingSeconds:()=>seconds,lampOff:()=>off,action:a=>{
    if(a.target==='light')off=!off;
    return {description:'old prop caption'};
  }});
  assert.equal(read('run light'),room.lampOff);
  assert.equal(read('run light'),room.lampOn);
  assert.equal(read('run keyboard'),room.keyboard);
  assert.equal(read('run computer'),room.computer);
  assert.equal(read('run clock'),'时间还剩下06min,09s\n加油');
  seconds=4;
  assert.equal(read('run clock'),'时间还剩下00min,04s\n加油');
  assert.equal(read('cat photo1.png'),'和最爱之人的合照');
  assert.equal(read('q','cat photo2.png'),'多么可爱的孩子，拯救这个世界吧，就当是为了她');
  assert.equal(read('quit','cd fileroom'),room.fileRoom);
  assert.equal(read('cd cb4-1'),room.drawer);
  assert.equal(read('cd sketchbook'),room.book);
});

test('Room closes the inspected object or file, even after a busy command, without changing quit for a call',()=>{
  let viewing=false;
  const {read,bus}=desk({viewing:()=>viewing,openBook:()=>viewing?'Room:/fileroom/cb4-1/sketchbook':undefined,action:a=>{
    if(a.kind==='read')viewing=true;
    if(a.kind==='quit'&&viewing){
      viewing=false;
      return {description:'old return animation'};
    }
  }});
  read('cd cb2-2','mount card.txt','cd /','umount card.txt');
  assert.equal(read('cat card'),'这是谁的名片？研究员？\nSakura Selected Repetitive\n'+puzzle.labPhone);
  assert.equal(read('cat cup'),'请放回当前物品');
  assert.equal(read('q'),'放回原位');
  assert.equal(read('q'),'');
  for(const name of ['photo1.png','photo2','card.txt','cup']){
    assert.equal(read('cat '+name,'quit'),'放回原位',name);
  }
  assert.equal(read('cat fileroom/cb1-2/note020501.txt','q'),'合上');
  assert.equal(read('cat missing.txt','quit'),'');
  assert.equal(read('run phone','q'),'');
  assert.equal(read('cd fileroom/cb4-1/sketchbook','quit'),room.book);
  assert.equal(read('cat road','cat tree','cat forest','quit'),'放回原位');
  assert.equal(read('cd ..','cd sketchbook','quit'),'合上');
  read('cd /','cat card','q');
  bus.visit(1);
  assert.equal(read('q'),'');
});

test('Room ls distinguishes the archive, its 20 drawers, nested books and locked paths',()=>{
  const {read}=desk();
  assert.equal(read('cd fileroom','ls'),'面前有四个金属档案柜，金属抽屉上各自贴着编号标签；\nreadme.txt放在cb1-1，cb2-2是特殊的抽屉；\n而cb3-2则挂着一把锁，看来必须找到钥匙\n中间是控制终端。');
  assert.equal(read('cd cb3-2'),'上锁了...');
  assert.equal(read('cd cb1-2','ls'),'在抽屉中翻找资料');
  assert.equal(read('cd ../cb1-3','ls'),'在抽屉中翻找资料');
  assert.equal(read('ls ../cb3-2/diary'),room.errors.lockedDirectory);
  assert.equal(read('ls ../cb4-1/sketchbook'),'这里放着许多画作');
  assert.equal(read('cd ../cb4-1/sketchbook'),room.book);
  assert.equal(read('ls'),'这里放着许多画作');
  read('cat forest','cat tree','cat road');
  assert.equal(read('cd ..','ls'),'在抽屉中翻找资料');
});

test('successful Room and Lab moves use the shared authored line and preserve the entered names',()=>{
  let blocked=false;
  const {read}=desk({action:a=>{
    if(a.kind==='move')return blocked?{handled:false,description:'busy'}:{description:'old arrow'};
  }});
  read('cd cb2-2','mount card.txt','cd /','umount card.txt');
  assert.equal(read('mv card.txt abc'),"mv: cannot move 'card.txt' to 'abc': No such file or directory");
  blocked=true;
  assert.equal(read('mv card.txt fileroom/cb1-3'),'busy');
  blocked=false;
  assert.equal(read('mv card.txt fileroom/cb1-3'),'把card.txt移动到了fileroom/cb1-3');
  assert.equal(read('cd fileroom/cb1-3','mv card ../cb1-4'),'把card移动到了Room:/fileroom/cb1-4');
  assert.equal(read('mv ../cb1-4/card .'),'把card移动到了Room:/fileroom/cb1-3');
  assert.equal(read('cd /','run phone',puzzle.labPhone,'cd bookshelf/x02-y02/box','mv key.obj ../cb2-2'),'把key.obj移动到了Lab:/bookshelf/x02-y02/cb2-2');
  assert.equal(read('run phone',puzzle.roomPhone,'cd fileroom/cb2-2','run key'),'拿起钥匙，打开了cb3-2的锁');
  assert.equal(read('cd ../cb3-2','ls'),'在抽屉中翻找资料');
  assert.equal(read('cat key.obj','quit'),'放回原位');
  assert.equal(read('cat lock.obj','q'),'放回原位');
  assert.equal(read('ls diary'),'这里有许多随笔日记');
  assert.equal(read('cd diary'),room.book);
  assert.equal(read('ls'),'这里有许多随笔日记');
  assert.equal(read('cat 061225.txt','q'),room.book);
  assert.equal(read('cat 061231.txt','q'),'合上');
  assert.equal(read('ls'),'这里有许多随笔日记');
});

test('cat cup changes after 1 s, run cup waits for return, and later inputs cancel stale lines',t=>{
  let now=0,viewing=false;
  t.mock.method(performance,'now',()=>now);
  const {bus,read}=desk({viewing:()=>viewing});
  assert.equal(read('cat cup'),room.cupInspect);
  viewing=true;
  bus.update(now=999);
  assert.equal(read(),room.cupInspect);
  bus.update(++now);
  assert.equal(read(),room.cupThought);
  read('q');
  viewing=false;
  assert.equal(read('run cup'),room.cupLift);
  viewing=true;
  bus.update(now+=6000);
  assert.equal(read(),room.cupLift);
  viewing=false;
  bus.update(now+=40);
  assert.equal(read(),room.cupReturn);
  bus.update(now+=2999);
  assert.equal(read(),room.cupReturn);
  bus.update(++now);
  assert.equal(read(),'');
  read('cat cup','quit','pwd');
  bus.update(now+=2000);
  assert.equal(read(),'Room:/');
  read('run cup','reset');
  bus.update(now+=60000);
  assert.equal(read(),'');
});

test('shell diagnostics reach the visible body, preserve case, and treat rm as read-only',()=>{
  const {bus,read}=desk();
  read('cd cb2-2','mount card.txt','cd /','umount card.txt');
  for(const [line,body] of [
    ['Oops','bash: Oops: command not found'],
    ['cat None.txt','cat: None.txt: No such file or directory'],
    ['cat fileroom','cat: fileroom: Is a directory'],
    ['cd photo1.png','bash: cd: photo1.png: Not a directory'],
    ['cd Missing','bash: cd: Missing: No such file or directory'],
    ['mv gone .',"mv: cannot stat 'gone': No such file or directory"],
    ['mv gone nowhere',"mv: cannot stat 'gone': No such file or directory"],
    ['mv card.txt',"mv: missing destination file operand after 'card.txt'"],
    ['cd fileroom/cb3-2','上锁了...'],
    ['run key','上锁了...'],
    ['mv card.txt fileroom/cb3-2','上锁了...'],
    ['run MyRadio','run: MyRadio: No such device'],
    ['mv Card.txt NoSuch/$&',"mv: cannot move 'Card.txt' to 'NoSuch/$&': No such file or directory"],
    ['cat fileroom/cb3-2/diary/061225','cat: fileroom/cb3-2/diary/061225: Permission denied'],
    ['rm card.txt','权限不足，请在运行世界的电脑上进行此操作'],
  ])assert.equal(read(line),body,line);
  for(const cmd of ['cat','cd','run','mv'])assert.equal(read(cmd),cmd+': missing file operand');
  assert.ok(!bus.suggestions().includes('rm'));
  assert.match(read('cat card'),/11098/);
});

test('echo is retired in every room and never changes the Lab note',()=>{
  let typos=0;
  const {read,bus}=desk({onCommandError:()=>typos++});
  for(const line of ['echo','echo 123','echo 123 > other','echo 123 >> note']){
    assert.equal(read(line),'bash: echo: command not found');
  }
  assert.equal(read('EchO 123'),'bash: EchO: command not found');
  assert.equal(read('ehco 123 > note'),'bash: ehco: command not found');
  assert.equal(read('echo 123 > note'),'bash: echo: command not found');
  assert.equal(typos,7);
  read('run phone',puzzle.labPhone);
  assert.equal(read('echo 2712 > note'),'bash: echo: command not found');
  assert.equal(read('echo 9000 > wrong'),'bash: echo: command not found');
  assert.equal(read('cat note'),'cat: note: Permission denied');
  read('run phone',puzzle.roomPhone);
  assert.equal(read('echo 1111 > note.txt'),'bash: echo: command not found');
  assert.equal(read('run phone',puzzle.labPhone,'cat note'),'cat: note: Permission denied');
  assert.equal(bus.awaitingAnswer,false);
  const studio=desk({getScene:()=>'Studio'});
  assert.equal(studio.read('echo 123 > note'),'bash: echo: command not found');
  assert.equal(studio.read('echo 123'),'bash: echo: command not found');
});

test('a rejected lift cannot display the next object description or schedule its second line',t=>{
  let now=0;
  t.mock.method(performance,'now',()=>now);
  const {bus,read}=desk({action:a=>a.kind==='read'
    ?{handled:false,reply:'[busy]',description:room.putBackFirst}:undefined});
  assert.equal(read('cat cup'),'请放回当前物品');
  bus.update(now=2000);
  assert.equal(read(),'请放回当前物品');
  assert.equal(read('q'),'');
  const textOnly=desk({action:a=>a.kind==='read'
    ?{handled:false,reply:'[error]',description:'missing prop'}:undefined});
  assert.equal(textOnly.read('cat photo1.png'),'和最爱之人的合照');
});

test('regular sudo keeps the existing help and does not enter a prompt',()=>{
  const {bus,read}=desk();
  assert.equal(read('sudo'),'sudo并非万能的，你才是呀^-^');
  assert.equal(bus.awaitingAnswer,false);
  assert.equal(read('help'),'sudo并非万能的，你才是呀^-^');
});

test('both errors keep the phone off hook, only the callback clue and authored replay print on the CRT',()=>{
  const {bus,read}=desk();
  assert.equal(read('run phone'),room.phone);
  for(const number of ['x','000','abc','99999']){
    assert.equal(read(number),room.unanswered);
    assert.equal(bus.awaitingAnswer,true);
  }
  assert.equal(read(puzzle.labPhone),'Lab:/ · 调查员号码：82460');
  assert.equal(bus.awaitingAnswer,false);
  assert.equal(read('run phone','0','q','pwd'),'Lab:/');
  assert.equal(read('run phone',puzzle.roomPhone),'欢迎回来，看看还剩多少时间');
  bus.finishCallback();
  assert.equal(read(),'欢迎回来，看看还剩多少时间');
  assert.equal(read('run phone',puzzle.roomPhone),room.returnCall);
  assert.equal(read('run phone','0','quit','pwd'),'Room:/');
});

test('two seconds of tones precede the Room line, then the Lab line waits for arrival and playing audio',async()=>{
  const call=new PhoneHandoff(0,true),lines:PhoneRole[]=[];
  let dialDone!:()=>void,voiceDone!:()=>void;
  const dial=new Promise<void>(resolve=>{dialDone=resolve});
  const voice=new Promise<void>(resolve=>{voiceDone=resolve});
  const say=(role:PhoneRole)=>{lines.push(role);return role==='investigator'?voice:undefined};
  call.waitFor(dial);
  assert.equal(call.canLeave(400,true,say),false);
  dialDone();await dial;
  assert.equal(call.canLeave(1999,true,say),false);
  assert.deepEqual(lines,[]);
  assert.equal(call.canLeave(2000,true,say),false);
  assert.equal(call.canLeave(4800,true,say),false);
  voiceDone();await voice;
  assert.equal(call.canLeave(4801,true,say),true);
  assert.equal(call.settle(5900,say),false);
  assert.deepEqual(lines,['investigator']);
  call.arrived=true;
  assert.equal(call.settle(6100,say),false);
  assert.equal(call.settle(6100+puzzle.phoneLineMs.researcher-1,say),false);
  assert.equal(call.settle(6100+puzzle.phoneLineMs.researcher,say),true);
  assert.deepEqual(lines,['investigator','researcher']);
});

test('silent outbound and callback both wait for their full lines and the receiver lift',()=>{
  const call=new PhoneHandoff(100,true);
  const lines:PhoneRole[]=[];
  const say=(role:PhoneRole)=>{lines.push(role);return undefined};
  call.canLeave(1000,true,say);
  call.canLeave(2100,true,say);
  assert.equal(call.canLeave(2100+puzzle.phoneLineMs.investigator-1,true,say),false);
  assert.equal(call.canLeave(2100+puzzle.phoneLineMs.investigator,true,say),true);
  call.arrived=true;
  assert.equal(call.settle(8000,say),false);
  assert.equal(call.settle(10000,say),true);
  const back=new PhoneHandoff(10000,false);
  assert.equal(back.canLeave(11000,false,say),false);
  assert.equal(back.canLeave(11100,true,say),false);
  assert.equal(back.canLeave(11560,true,say),false);
  assert.equal(back.canLeave(11560+puzzle.phoneLineMs['researcher-return']-1,true,say),false);
  assert.equal(back.canLeave(11560+puzzle.phoneLineMs['researcher-return'],true,say),true);
  back.arrived=true;
  assert.equal(back.settle(13500,say),false);
  assert.equal(back.settle(13500+puzzle.phoneLineMs['investigator-return']-1,say),false);
  assert.equal(back.settle(13500+puzzle.phoneLineMs['investigator-return'],say),true);
  assert.deepEqual(lines,['investigator','researcher','researcher-return','investigator-return']);
});
