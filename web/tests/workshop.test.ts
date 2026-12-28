import {test} from 'node:test';
import assert from 'node:assert/strict';
import {statSync,readdirSync} from 'node:fs';
import rooms from '#rooms';
import {SceneCommandBus,type SceneKey,type TerminalFrame} from '../desk3d/scene-command-bus.ts';
import {MemoryRoomStorage} from '../desk3d/room-storage.ts';
import {archiveDiaryPath,board,linkRoom,linkLab} from '../desk3d/room-files.ts';
import {diaryPath} from '../desk3d/studio-files.ts';
import {HeardLines,Workshop,addressBook,type Guidance,type LineId} from '../desk3d/workshop.ts';
import {clearProgress} from '../desk3d/postgame.ts';
import {PUZZLE_CONFIG as p} from '../desk3d/puzzleConfig.ts';
import {playNow} from '../desk3d/play-clock.ts';
import script from '../desk3d/workshop-script.json' with {type:'json'};
import durations from '../desk3d/workshop-tracks.json' with {type:'json'};

function desk(start:SceneKey='Room',history?:HeardLines){
  const storage=new MemoryRoomStorage(rooms);
  const heard:string[]=[],rings:boolean[]=[];
  const guide:Guidance={heard:history,speak:(ids,kind)=>{heard.push(kind+' '+ids.join(' '))},ring:value=>rings.push(value)};
  let scene=start,last:TerminalFrame,lookups=0;
  const bus=new SceneCommandBus({
    storage,guide,ids:{room:0,cabinet:1,lab:2,workbench:3,bookshelf:4,studio:5},
    userName:()=>{lookups++;return 'local-test'},
    getScene:()=>scene,select:id=>{scene=id<2?'Room':id<5?'Lab':'Studio'},present:f=>{last=f}
  });
  const send=(...lines:string[])=>{
    for(const line of lines)assert.equal(bus.handle(line),true,line);
    return last;
  };
  const call=(number:string)=>{
    send('run phone',number);
    bus.finishCallback();
    return bus.workshop.conversation;
  };
  return {bus,send,call,storage,heard,rings,get lookups(){return lookups}};
}

test('workshop speech bank matches every authored cue, timing and packaged file',()=>{
  const dir=new URL('../desk3d/public/audio/workshop/',import.meta.url);
  const ids=Object.keys(script.lines).sort() as (keyof typeof script.lines)[];
  assert.equal(ids.length,62);
  assert.equal(Object.keys(script.hints).length,14);
  assert.deepEqual(Object.keys(durations).sort(),ids);
  assert.deepEqual(readdirSync(dir).filter(n=>n.endsWith('.mp3')).sort(),ids.map(id=>id+'.mp3').sort());
  for(const id of ids){
    const row=script.lines[id];
    assert.ok(row.zh.trim()&&row.speech.trim()&&row.end>row.start,id);
    assert.ok(durations[id]>200,id);
    assert.ok(Math.abs(statSync(new URL(id+'.mp3',dir)).size/12-durations[id])<200,id);
  }
});

test('practice does not spend the drawer line and help replays fyy without disturbing a pending number',()=>{
  const {bus,heard,send}=desk();
  bus.practice('cd fileroom');
  bus.practice('cd /');
  assert.deepEqual(heard,[]);
  bus.workshop.opening(2);
  send('cd fileroom');
  bus.update(playNow()+3100);
  send('cd cb2-2');
  bus.update(playNow()+3100);
  assert.deepEqual(heard,['voice drawer','voice foundCard takeCard']);
  assert.equal(bus.workshop.hint,script.hints.takeCard);
  send('cd ..');
  assert.equal(bus.workshop.hint,'');
  send('cd cb2-2','mount card','cd /');
  assert.equal(bus.workshop.hint,script.hints.placeCard);
  send('umount card');
  assert.equal(bus.workshop.hint,'');
  const frame=send('run phone');
  assert.equal(send('help'),frame);
  assert.equal(heard.at(-1),'help opening3');
  assert.ok(bus.awaitingAnswer);
  send(p.labPhone);
  assert.deepEqual(bus.workshop.conversation.before,['hello','otherSide','seven','askKey','agree']);
  assert.deepEqual(bus.workshop.conversation.after,['whereKey']);
});

test('drawer and shelf navigation keep the original location at edges and respect the padlock',()=>{
  const {send,bus,call}=desk();
  assert.equal(bus.neighbor('ArrowUp'),undefined);
  send('cd fileroom/cb2-2');
  assert.equal(bus.neighbor('ArrowRight'),'cd cb3-2');
  assert.equal(send(bus.neighbor('ArrowRight')!).cwd,linkRoom);
  send('cd cb1-1');
  assert.equal(bus.neighbor('ArrowUp'),'');
  assert.equal(bus.neighbor('ArrowLeft'),'');
  assert.equal(send(bus.neighbor('ArrowDown')!).cwd,'Room:/fileroom/cb1-2');
  call(p.labPhone);
  send('cd bookshelf','mount computer','cd x07-y08');
  assert.equal(bus.neighbor('ArrowDown'),'');
  assert.equal(bus.neighbor('ArrowRight'),'');
  assert.equal(send(bus.neighbor('ArrowLeft')!).cwd,'Lab:/bookshelf/x06-y08');
});

test('one hand cannot hold two items, even with shortened names, and the wall computer remains independent',()=>{
  const {send,bus}=desk('Lab');
  send('cd bookshelf','cd x07-y03','mount x07-y03-4');
  assert.equal(bus.carried?.name,'4.txt');
  assert.equal(send('cat 3').description,'请放回当前物品');
  assert.equal(send('mount 2').description,'请放回当前物品');
  send('mount computer','umount computer');
  assert.equal(bus.carried?.name,'4.txt');
  send('umount');
  assert.equal(bus.carried,undefined);
  assert.ok(send('cat 4').description.includes(p.finalDeleteAddress));
});

test('key and radio calls follow transfers, diary progress and re-reading rather than number of calls',()=>{
  const {bus,send,call,heard,rings}=desk();
  call(p.labPhone);
  assert.deepEqual(call(p.roomPhone).before,[]);
  assert.equal(call(p.labPhone).after[0],'whereKey');
  send('cd bookshelf/x02-y02/box');
  assert.equal(bus.workshop.hint,script.hints.inBox);
  send('mv key.obj cb2-2');
  assert.equal(heard.at(-1),'voice keySent');
  assert.deepEqual(call(p.roomPhone).before,['done','thanks']);
  send('cd fileroom/cb2-2');
  assert.equal(bus.workshop.hint,script.hints.useKey);
  send('run key','cd diary','cat 061223','q');
  assert.equal(heard.at(-1),'voice keepReading');
  assert.equal(bus.cwd,archiveDiaryPath);
  send('cat 061231','q');
  bus.update(playNow()+2900);
  assert.equal(heard.at(-1),'voice keepReading');
  bus.update(playNow()+3100);
  assert.equal(heard.at(-1),'voice memoir');
  assert.equal(bus.workshop.ringing,false);
  bus.update(playNow()+6900);
  assert.equal(bus.workshop.ringing,true);
  send('cd /','run phone');
  assert.deepEqual(rings,[true,false]);
  assert.equal(heard.at(-1),'incoming folio broadcast');
  send('help');
  assert.equal(heard.at(-1),'help folio broadcast');
  send('cd fileroom/cb4-1','cd sketch');
  assert.equal(heard.at(-1),'help folio broadcast');
  send('cat forest','cat road','cat forest','q');
  assert.equal(heard.at(-1),'voice keepAlbum');
  assert.equal(send('cd ..').cwd,'Room:/fileroom/cb4-1/sketchbook');
  send('cat tree');
  bus.update(playNow()+2900);
  assert.equal(heard.at(-1),'voice keepAlbum');
  bus.update(playNow()+3100);
  assert.equal(heard.at(-1),'voice missing readAgain');
  send('cd /fileroom/cb3-2/diary','cat 061223','cat 061231');
  assert.equal(heard.at(-1),'voice missing readAgain');
  bus.update(playNow()+3100);
  bus.update(playNow()+3200);
  assert.deepEqual(heard.slice(-2),['voice fm delivery','voice stranger callBack']);
  assert.deepEqual(call(p.labPhone).before,['askRadio','haveRadio','request','whatFor','urgent']);
  assert.equal(bus.workshop.hint,script.hints.tune);
  send('run radio','fm 97.5');
  assert.equal(bus.workshop.hint,script.hints.microphone);
  send('run mic','dream ur dream');
  assert.equal(bus.transmission?.matched,true);
  assert.equal(bus.cwd,'Studio:/');
  bus.workshop.studio();
  send('cd diary','q');
  assert.equal(heard.at(-1),'voice diary');
  send('cat 061225','q');
  assert.equal(bus.workshop.hint,script.hints.paint);
});

test('reading the two dates in reverse, duplicates and leaving early keep the authored alternate exchange',()=>{
  const {bus,send,heard}=desk();
  bus.unlockCb32();
  send('cd /fileroom/cb3-2/diary','cat 061231','q');
  bus.update(playNow()+7100);
  send('cd /','run phone','cd /fileroom/cb3-2/diary','cat 061231','cat 061231');
  bus.update(playNow()+2900);
  assert.equal(heard.at(-1),'incoming folio broadcast');
  bus.update(playNow()+3100);
  assert.equal(heard.at(-1),'voice radioFirst');
  send('q');
  assert.equal(bus.cwd,archiveDiaryPath);
  assert.equal(heard.at(-1),'voice keepJournal');
  send('cat 061223');
  bus.update(playNow()+2900);
  assert.equal(heard.at(-1),'voice keepJournal');
  bus.update(playNow()+3100);
  assert.equal(heard.at(-1),'voice fm callBack');
  send('cat 061231','cat 061223','q','cd ..');
  bus.update(playNow()+7000);
  assert.equal(heard.filter(v=>v.includes('radioFirst')).length,1);
  assert.ok(!heard.some(v=>/delivery|stranger/.test(v)));
  assert.equal(bus.cwd,'Room:/fileroom/cb3-2');
});

test('speech waits for a quiet channel, skips outdated hints, and never reads over a lit sheet or book',t=>{
  let now=0,busy=true;
  t.mock.method(performance,'now',()=>now);
  const heard:string[]=[];
  const guide=new Workshop({speaking:()=>busy,speak:ids=>heard.push(ids.join(' '))});
  guide.returned(p.dreamPaintingFile);
  guide.move(p.dreamPaintingFile,linkLab);
  guide.pickup(p.dreamPaintingFile,linkLab);
  guide.move(p.dreamPaintingFile,board,true);
  assert.equal(guide.hint,'');
  assert.deepEqual(heard,['tell']);
  guide.update(now=4999);
  busy=false;
  guide.update(now);
  assert.equal(heard.at(-1),'tell');
  busy=true;
  guide.update(now=5000);
  assert.equal(heard.at(-1),'tell');
  busy=false;
  guide.update(now=5100);
  assert.deepEqual(heard,['tell','pattern']);
  guide.read('Lab:/bookshelf/x07-y03','4.txt');
  guide.update(now=10099);
  assert.ok(!guide.ringing);
  assert.equal(heard.at(-1),'pattern');
  guide.update(now=10100);
  assert.equal(heard.at(-1),'address really');
  guide.backlit();
  guide.update(now=30000);
  assert.ok(!guide.ringing&&!guide.thinking);
});

test('painting handoff, lamp, address, final callback and replay are separate beats',()=>{
  const said:string[]=[],rings:boolean[]=[];
  const guide=new Workshop({speak:(ids,kind)=>said.push(kind+' '+ids.join(' ')),ring:v=>rings.push(v)});
  assert.ok(!guide.canLeaveBook(diaryPath,['061225.txt']));
  guide.read(diaryPath,'061225.txt');
  assert.ok(guide.canLeaveBook(diaryPath,['061225.txt']));
  guide.painted();
  assert.equal(guide.hint,script.hints.finished);
  guide.returned(p.dreamPaintingFile);
  assert.equal(guide.hint,script.hints.marks);
  guide.move(p.dreamPaintingFile,linkLab);
  guide.dial(true,true);
  assert.deepEqual(guide.conversation.before,['sent','okay']);
  assert.deepEqual(guide.conversation.after,['fetch']);
  guide.arrive();
  guide.enter(linkLab,n=>n===p.dreamPaintingFile);
  assert.equal(guide.hint,script.hints.lift);
  guide.pickup(p.dreamPaintingFile,linkLab);
  assert.equal(guide.hint,script.hints.board);
  guide.enter('Lab:/workbench',()=>false,p.dreamPaintingFile);
  assert.equal(guide.hint,script.hints.placePaper);
  guide.move(p.dreamPaintingFile,board);
  assert.equal(guide.hint,script.hints.light);
  guide.backlit();
  guide.update(playNow()+4700);
  assert.equal(said.at(-1),'voice light');
  assert.equal(guide.ringing,false);
  guide.update(playNow()+5100);
  assert.equal(said.at(-1),'voice pattern');
  assert.equal(guide.ringing,false);
  guide.update(playNow()+10100);
  guide.answer();
  assert.equal(said.at(-1),'incoming scan');
  assert.equal(addressBook,'Lab:/bookshelf/x07-y03/4.txt');
  guide.read('Lab:/bookshelf/x07-y03','4.txt');
  assert.equal(said.at(-1),'incoming scan');
  guide.update(playNow()+4900);
  assert.equal(said.at(-1),'incoming scan');
  guide.update(playNow()+5100);
  assert.equal(said.at(-1),'voice address really');
  guide.dial(false,true);
  assert.deepEqual(guide.conversation.before,['virtual','knew','paper']);
  guide.arrive();
  guide.update(playNow()+500);
  guide.answer();
  guide.help();
  assert.deepEqual(said.slice(-2),['incoming finish act','help finish act']);
  assert.deepEqual(rings,[true,false,true,false]);
});

test('a ringing phone takes priority over a stale device prompt and reset cancels queued speech',()=>{
  for(const command of ['run radio','run phone']){
    const {send,bus,rings,heard}=desk('Lab');
    send(command);
    bus.workshop.backlit();
    bus.update(playNow()+10100);
    send('run phone');
    assert.ok(!bus.awaitingAnswer);
    assert.equal(heard.at(-1),'incoming scan');
    assert.deepEqual(rings,[true,false]);
  }
  const {bus,rings,heard,send}=desk('Lab');
  bus.workshop.backlit();
  bus.resetFiles();
  bus.update(playNow()+20000);
  assert.deepEqual(rings,[]);
  send('help');
  assert.equal(heard.at(-1),'help opening1');
});

test('whoami reads the local profile only on the Room command, never for other roles',()=>{
  const game=desk();
  assert.equal(game.lookups,0);
  assert.equal(game.send('whoami').description,'local-test');
  assert.equal(game.send('rm -rf').description,'在这里简化为了del all <物理地址>');
  assert.equal(game.send('touch no.txt').reply,'permission denied');
  assert.equal(game.send('mkdir no').reply,'permission denied');
  game.call(p.labPhone);
  assert.equal(game.send('whoami').description,'研究员');
  assert.equal(game.lookups,1);
});

function save(){
  const data=new Map<string,string>();
  const storage={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>data.set(k,v),
    removeItem:(k:string)=>data.delete(k)};
  const listen=(...lines:LineId[])=>{
    const history=new HeardLines(storage);
    for(const id of lines)history.complete(id);
  };
  return {storage,listen,open:()=>new HeardLines(storage)};
}

test('completed observations last across rounds while hints, items and an interrupted line stay live',()=>{
  const {storage,listen,open}=save();
  listen('opening1','opening2','opening3');
  assert.equal(storage.getItem(p.heardLinesKey),null);
  listen('drawer','foundCard');
  const {bus,send,heard}=desk('Room',open());
  bus.workshop.opening(1);
  send('cd fileroom','cd cb2-2');
  assert.deepEqual(heard,[]);
  bus.update(playNow()+3100);
  assert.deepEqual(heard,['voice takeCard']);
  assert.equal(bus.workshop.hint,script.hints.takeCard);
  send('help','help');
  assert.deepEqual(heard.slice(-2),['help opening2','help opening2']);
  send('mount card','cd /');
  assert.equal(bus.workshop.hint,script.hints.placeCard);
  bus.resetFiles();
  assert.equal(bus.carried,undefined);
  assert.deepEqual(bus.entries(linkRoom),['card.txt']);
  listen('takeCard');
  const repeat=desk('Room',open());
  repeat.send('cd fileroom','cd cb2-2');
  assert.deepEqual(repeat.heard,[]);
  assert.equal(repeat.bus.workshop.hint,script.hints.takeCard);
  clearProgress(storage);
  const clean=desk('Room',open());
  clean.send('cd fileroom');
  clean.bus.update(playNow()+3100);
  clean.send('cd cb2-2');
  clean.bus.update(playNow()+3100);
  assert.deepEqual(clean.heard,['voice drawer','voice foundCard takeCard']);
});

test('a conversation can resume on either side of the cut and never skips another quest at the same number',()=>{
  const {listen,open}=save();
  listen('hello','otherSide');
  const next=()=>desk('Room',open()).call(p.labPhone);
  assert.deepEqual(next().before,['seven','askKey','agree']);
  listen('seven','askKey','agree');
  assert.equal(next().short,false);
  assert.deepEqual(next().before,[]);
  assert.deepEqual(next().after,['whereKey']);
  listen('whereKey');
  const {call,send,bus}=desk('Room',open());
  assert.equal(call(p.labPhone).short,true);
  send('cd bookshelf/x02-y02/box','mv key.obj cb2-2');
  assert.deepEqual(call(p.roomPhone).before,['done','thanks']);
  send('cd fileroom/cb2-2','run key');
  assert.deepEqual(call(p.labPhone).after,['tune']);
  assert.equal(bus.workshop.hint,script.hints.tune);
  listen('askRadio','haveRadio','request','whatFor','urgent','tune');
  const guide=new Workshop({heard:open()});
  guide.dial(true,true);
  assert.equal(guide.conversation.short,true);
  guide.arrive();
  assert.equal(guide.hint,script.hints.tune);
  guide.move(p.dreamPaintingFile,linkLab);
  guide.dial(true,true);
  assert.deepEqual(guide.conversation.before,['sent','okay']);
});

test('replayed fyy calls stay available via help without a ring, input lock or lost address',()=>{
  const {listen,open}=save();
  listen('memoir','folio','broadcast','pattern','scan','address','really','virtual','knew','paper','finish','act');
  const {bus,send,heard,rings,call}=desk('Lab',open());
  const guide=bus.workshop;
  guide.read(archiveDiaryPath,'061231.txt');
  assert.ok(guide.canLeaveBook(archiveDiaryPath,['061231.txt']));
  guide.update(playNow()+9000);
  send('help');
  guide.backlit();
  guide.update(playNow()+9000);
  send('help');
  send('cd bookshelf/x07-y03','cat 4','q','cd /');
  const plan=call(p.roomPhone);
  assert.ok(plan.final&&plan.short);
  bus.update(playNow()+9000);
  assert.ok(!bus.awaitingAnswer&&!guide.ringing);
  assert.equal(send('help').description,p.finalDeleteAddress);
  assert.deepEqual(heard,['help folio broadcast','help scan','help finish act']);
  assert.deepEqual(rings,[]);
});

test('a partial fyy call still rings for the missing line and explicit help replays both lines',()=>{
  const {listen,open}=save();
  listen('folio','keepReading','diary','paint','finished');
  const {bus,heard,send,rings}=desk('Room',open());
  const guide=bus.workshop;
  assert.ok(!guide.canLeaveBook(archiveDiaryPath,['061231.txt']));
  guide.read(archiveDiaryPath,'061231.txt');
  assert.ok(guide.canLeaveBook(archiveDiaryPath,['061231.txt']));
  guide.update(playNow()+7000);
  send('run phone','help');
  assert.ok(!guide.canLeaveBook(diaryPath,['061225.txt']));
  guide.read(diaryPath,'061225.txt');
  assert.ok(guide.canLeaveBook(diaryPath,['061225.txt']));
  assert.equal(guide.hint,script.hints.paint);
  guide.painted();
  assert.equal(guide.hint,script.hints.finished);
  assert.deepEqual(rings,[true,false]);
  assert.deepEqual(heard,['voice memoir','incoming broadcast','help folio broadcast']);
});

test('bad or unavailable local storage does not silence the game or stop playback',()=>{
  for(const raw of ['{','null','{}','["notALine",42,"__proto__"]']){
    const history=new HeardLines({getItem:()=>raw,setItem(){throw Error('quota')}});
    assert.deepEqual(history.remaining(['hello','drawer']),['hello','drawer']);
    history.complete('drawer');
    assert.deepEqual(history.remaining(['hello','drawer']),['hello']);
  }
  const blocked=new HeardLines({getItem(){throw Error('blocked')},setItem(){throw Error('blocked')}});
  blocked.complete('hello');
  assert.deepEqual(blocked.remaining(['hello','drawer']),['drawer']);
});
