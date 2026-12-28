import {test} from 'node:test';
import assert from 'node:assert/strict';
import {catFrame,pawContacts} from '../desk3d/cat-play.ts';
import {glass,roomSize} from '../desk3d/cat-ink.ts';
import {isResetLine,restartClean} from '../desk3d/postgame.ts';
import {PUZZLE_CONFIG as puzzle} from '../desk3d/puzzleConfig.ts';

test('cat foley triggers once per contact at different frame rates',()=>{
  for(const rate of [15,30,60]){
    let prev=catFrame(0);
    const counts=new Map<string,number>();
    for(let i=1;i<=rate*42;i++){
      const next=catFrame(i/rate);
      pawContacts(prev,next,(clip,level,pan)=>{
        assert.ok(level>0&&level<.2&&Math.abs(pan)<1);
        counts.set(clip,(counts.get(clip)??0)+1);
      });
      prev=next;
    }
    assert.equal(counts.get('cats-bat'),20);
    assert.equal(counts.get('cats-kiss'),6);
    assert.equal(counts.get('cats-hop'),11);
  }
});

test('the cat computer accepts a standalone reset and no other command',()=>{
  for(const line of ['reset','  RESET ','rEsEt'])assert.equal(isResetLine(line),true);
  for(const line of ['','res','reset 1','reset!','re set','cat','ls','run computer','sleep','preset','reset\npwd'])
    assert.equal(isResetLine(line),false);
});

test('desktop cat reset waits for GameFiles, drops only progress, then closes',async t=>{
  const events:string[]=[];
  let ack!:()=>void;
  const write=new Promise<void>(done=>{ack=done});
  const slots=new Set([puzzle.clearedKey,puzzle.openingCallKey,puzzle.heardLinesKey,'terminal-ok.reduced-motion','sound']);
  const globals={
    window:{
      terminalFiles:{exchange:(request:unknown)=>{
        assert.deepEqual(request,{reset:true});
        events.push('files');
        return write;
      }},
      close:()=>events.push('closed')
    },
    localStorage:{removeItem:(key:string)=>{slots.delete(key);events.push(key)}}
  };
  for(const [key,value] of Object.entries(globals)){
    const previous=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,value});
    t.after(()=>{
      if(previous)Object.defineProperty(globalThis,key,previous);
      else Reflect.deleteProperty(globalThis,key);
    });
  }
  const reset=restartClean();
  assert.deepEqual(events,['files']);
  ack();
  await reset;
  assert.deepEqual(events,['files',puzzle.clearedKey,puzzle.openingCallKey,puzzle.heardLinesKey,'closed']);
  assert.deepEqual([...slots],['terminal-ok.reduced-motion','sound']);
});

test('the cats stay visible in the room, clear of the CRT and one another for a full round',()=>{
  const samples=12;
  let smallest=Infinity;
  const {cats}=catFrame(0);
  assert.ok(cats.length>=8);
  const poses=new Set(cats.map(cat=>cat.pose));
  assert.ok(poses.has('sleep')&&poses.has('run')&&poses.has('pounce'));
  assert.notDeepEqual(catFrame(0),catFrame(1));
  for(let i=0;i<420*samples;i++){
    const {cats}=catFrame(i/samples);
    for(const [index,cat] of cats.entries()){
      const {x,lift,size}=cat,y=cat.y-lift;
      const w=49*size,h=34*size;
      assert.ok(x-w>=58&&x+w<=roomSize.w-58&&y-h>=30&&y+h<=roomSize.h-30);
      assert.ok(x+w<glass.x||x-w>glass.x+glass.w||y-h>glass.y+glass.h);
      for(let n=0;n<index;n++){
        const other=cats[n];
        const dx=Math.abs(other.x-x),dy=Math.abs(other.y-other.lift-y);
        const margin=Math.max(dx/(49*(size+other.size)),dy/(34*(size+other.size)));
        smallest=Math.min(smallest,margin);
      }
    }
  }
  assert.ok(smallest>=1,'Overlapping character cells: '+smallest);
});

test('the yarn changes direction at the paws, moves continuously and rests between taps',()=>{
  let previous=catFrame(0).ball,passes=0;
  for(let i=1;i<60*20;i++){
    const {ball,cats}=catFrame(i/60);
    assert.ok(Math.abs(ball.x-previous.x)<7);
    if(ball.dir!==previous.dir){
      const cat=cats.find(c=>c.pose==='bat'&&c.dir===ball.dir)!;
      assert.equal(ball.height,0);
      assert.ok(cat.reach>.99);
      assert.ok(Math.abs(ball.x-cat.x)<90);
      passes++;
    }
    previous=ball;
  }
  assert.ok(passes>=8);
});
