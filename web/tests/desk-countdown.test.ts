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
