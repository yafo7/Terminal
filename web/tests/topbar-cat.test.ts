import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TopBarCatState } from '../desk3d/topbar-cat.ts';
import { SceneCommandBus } from '../desk3d/scene-command-bus.ts';

const sleep='(=-.-=) ',awake='(=o.o=) ';
function rig(extended=false){
  let time=0;
  const cat=new TopBarCatState({not:extended,music:extended},()=>time,()=>.5);
  const read=(ms=0)=>{
    time+=ms;
    cat.update();
    return cat.getTopBarText();
  };
  const run=(target:string,lightOff=false)=>cat.onCommandSuccess('run',target,{lightOff});
  return {cat,read,run};
}

test('P3 blinks for 300 ms, vinyl uses the safe glyph and P1 restores the underlying expression',()=>{
  const {cat,read,run}=rig();
  assert.equal(read(14999),sleep);
  assert.equal(read(1),awake);
  assert.equal(read(300),sleep);
  cat.onVinylPlayingChange(true);
  assert.equal(read(),'~ (=^.^=) ');
  run('clock');
  assert.equal(read(),'(=O.O=)! ');
  cat.onWaitLockChange(true);
  assert.equal(read(449),'(=-.-=)~ ');
  cat.onWaitLockChange(true);
  assert.equal(read(1),'(=-.-=)_ ');
  assert.equal(read(450),'(=-.-=)~ ');
  cat.onWaitLockChange(false);
  assert.equal(read(1599),'(=O.O=)! ');
  assert.equal(read(1),'~ (=^.^=) ');
  cat.onVinylPlayingChange(false);
  assert.equal(read(),sleep);
});

test('P2 holds the lamp reaction, observes the 15 s window and 12 s cooldown',()=>{
  const {cat,run,read}=rig();
  run('light',true);assert.equal(read(2499),awake);
  assert.equal(read(1),sleep);
  run('light');read(12501);
  run('light',true);assert.equal(read(),awake);
  run('light');assert.equal(read(),'POWER BILL +1 (=-_-=) ');
  assert.equal(read(2999),'POWER BILL +1 (=-_-=) ');
  assert.equal(read(1),sleep);
  run('light',true);run('light');assert.equal(read(1499),awake);
  assert.equal(read(1),sleep);
  read(7500);run('light',true);
  assert.equal(read(),'POWER BILL +1 (=-_-=) ');
  cat.onLoopReset();
  run('light',true);run('light');cat.onCommandSuccess('pwd');run('light',true);
  assert.equal(read(),awake);
});

test('extended glyphs and the action-specific bubbles keep a single right cell',()=>{
  const {cat,run,read}=rig(true);
  cat.onVinylPlayingChange(true);
  assert.equal(read(),'♪ (=^.^=) ');
  run('keyboard');assert.equal(read(2999),'LOOK DOWN (=-.-=) ');
  assert.equal(read(1),'♪ (=^.^=) ');
  run('light',true);run('light');run('light',true);
  assert.equal(read(),'POWER BILL +1 (=¬_¬=) ');
  cat.onCommandSuccess('sudo');
  assert.equal(read(),'NICE TRY ^-^ (=^.^=) ');
});

test('idle time excludes long reading and WAIT and can be interrupted by a single key',()=>{
  const {cat,read}=rig();
  cat.onReadingChange(true);
  assert.equal(read(62000),sleep);
  cat.onReadingChange(false);
  assert.equal(read(29999),sleep);
  assert.equal(read(1),'STILL THERE? (=o.o=) ');
  cat.onUserKeyActivity();
  assert.equal(read(),sleep);
  cat.onWaitLockChange(true);
  assert.equal(read(60000),'(=-.-=)_ ');
  cat.onWaitLockChange(false);
  assert.equal(read(),sleep);
  assert.equal(read(30000),'STILL THERE? (=o.o=) ');
  assert.equal(read(4999),'STILL THERE? (=o.o=) ');
  assert.equal(read(1),sleep);
  assert.equal(read(24999),sleep);
  assert.equal(read(1),'STILL THERE? (=o.o=) ');
});

test('P0 overrides WAIT, vinyl, idle and commands, never reappearing during a final deletion',()=>{
  const {cat,read,run}=rig();
  cat.onVinylPlayingChange(true);
  run('keyboard');
  cat.onWaitLockChange(true);
  for(const [sec,prefix] of [[20,7],[19,7],[18,6],[16,5],[14,4],[12,3],[10,2],[8,1],[6,0],[0,0]] as const){
    cat.onCountdownTick(sec);run('keyboard');
    assert.equal(read(2000),prefix?sleep.slice(0,prefix)+' ':'');
  }
  cat.onEndingDeleteTriggered();
  assert.equal(read(),'');
  cat.onLoopReset();
  assert.equal(read(),sleep);
  run('keyboard');
  const duration=cat.onEndingDeleteTriggered();
  assert.equal(read(),sleep);
  assert.equal(read(65),'(=-.-= ');
  cat.onCommandError();
  assert.equal(read(duration),'');
  assert.equal(read(60000),'');
});

test('real shell events count spelling errors, never mistake a prompt answer for a command and preserve sudo',()=>{
  const {cat,read}=rig();
  let body='';
  const bus=new SceneCommandBus({
    ids:{room:0,cabinet:1,lab:2,workbench:3,bookshelf:4,studio:5},getScene:()=>'Room',select(){},
    present:frame=>{body=frame.description},
    onCommandError:()=>cat.onCommandError(),
    onCommandSuccess:(cmd,target,emptyDirectory)=>cat.onCommandSuccess(cmd,target,{emptyDirectory})
  });
  const send=(line:string)=>{bus.handle(line);return read()};
  assert.equal(send('ls'),sleep);
  assert.equal(send('cd fileroom'),sleep);
  assert.equal(send('cd cb1-1'),sleep);
  assert.equal(send('cd ../cb2-2'),sleep);
  send('mount card.txt');
  assert.equal(send('ls'),sleep);
  assert.equal(send('ls'),'STILL EMPTY (=-_-=) ');
  read(3000);assert.equal(send('ls'),sleep);
  read(7000);assert.equal(send('ls'),'STILL EMPTY (=-_-=) ');
  assert.equal(send('lsz'),'(=?.?=) ');
  assert.equal(send('cd oops'),'(=?.?=) ');
  assert.equal(send('run kyboard'),'TYPO? (=?.?=) ');
  assert.equal(send('cat bad'),'...OK (=-_-=) ');
  send('cd /');assert.equal(send('lsz'),'(=?.?=) ');
  assert.equal(send('SuDo ls'),'NICE TRY ^-^ (=^.^=) ');
  assert.equal(body,'sudo并非万能的，你才是呀^-^');
  read(3000);
  send('run phone');
  assert.equal(send('run keyboard'),sleep);
  send('quit');
  assert.equal(send('run keyboard.device'),'LOOK DOWN (=-.-=) ');
});
