import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Countdown,parseTimecode,timecode} from '../desk3d/countdown.ts';

test('07:00 uses elapsed time, surviving missed frames and a pause within a second',()=>{
  let now=350;
  const timer=new Countdown(420,()=>now);
  assert.equal(timecode(timer.remaining),'07:00');
  timer.start();
  now+=999;
  timer.start();
  assert.equal(timer.remaining,420);
  now+=1;
  assert.equal(timecode(timer.remaining),'06:59');
  now+=96250;
  timer.pause();
  now+=180000;
  assert.equal(timecode(timer.remaining),'05:23');
  timer.start();
  now+=750;
  assert.equal(timecode(timer.remaining),'05:22');
  now+=322000;
  assert.equal(timecode(timer.remaining),'00:00');
  assert.equal(timer.running,false);
  now+=10000;
  assert.equal(timer.remaining,0);
  timer.reset(3);
  assert.equal(timecode(timer.remaining),'00:03');
  timer.reset();
  assert.equal(timer.remaining,420);
  assert.equal(timer.running,false);
});
test('radio supports four-digit values and valid seconds only',()=>{
  for(let s=0;s<=5999;s++)assert.equal(parseTimecode(timecode(s)),s);
  assert.equal(parseTimecode('7:00'),420);
  for(const invalid of ['','-1:00','07:60','100:00','01:3','abc'])assert.equal(parseTimecode(invalid),undefined);
  for(const value of [-1,.5,NaN,6000])assert.throws(()=>new Countdown(value),RangeError);
});

test('forever disarms the alarm, keeps fractions of a second and resumes just once',t=>{
  let now=0,elapsed=0;
  t.mock.timers.enable({apis:['setTimeout']});
  const advance=(ms:number)=>{now+=ms;t.mock.timers.tick(ms)};
  const timer=new Countdown(420,()=>now);
  timer.onElapsed=()=>{elapsed++};
  timer.toggleFreeze();
  assert.ok(!timer.running,'cannot start the opening clock');
  timer.start();
  advance(53013);
  timer.toggleFreeze();
  timer.pause(); // Enter sleep while forever is active.
  advance(800000);
  assert.deepEqual([timer.running,timer.remaining,elapsed],[false,367,0]);
  timer.toggleFreeze();
  advance(986);
  assert.equal(timer.remaining,367);
  advance(1);
  assert.equal(timer.remaining,366);
  advance(365999);
  assert.equal(timer.remaining,1);
  timer.toggleFreeze();
  advance(420000);
  assert.equal(elapsed,0);
  timer.toggleFreeze();
  advance(1);
  assert.equal(elapsed,1);
  timer.toggleFreeze();
  advance(420000);
  assert.deepEqual([timer.running,timer.remaining,elapsed],[false,0,1]);
});

test('a new round loses forever, and an expired frame cannot be frozen or revived',()=>{
  let now=0,expired=0;
  const timer=new Countdown(420,()=>now);
  timer.onElapsed=()=>{expired++};
  timer.start();
  timer.toggleFreeze();
  timer.reset();
  timer.toggleFreeze();
  assert.ok(!timer.running);
  timer.start();
  now+=420000;
  timer.toggleFreeze();
  timer.toggleFreeze();
  assert.deepEqual([timer.running,timer.remaining,expired],[false,0,1]);
});
