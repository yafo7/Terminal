import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PUZZLE_CONFIG as puzzle} from '../desk3d/puzzleConfig.ts';
import {encodeBars,frameCrop,plates,methods} from '../desk3d/print-plates.ts';
import {readColumns} from '../desk3d/print-read.ts';
import {roomPackage} from '../scripts/room-index.ts';

test('the comparison uses the four original prints, including the preserved alternate QR registration',()=>{
  const files=roomPackage();
  const images=plates.map(entry=>entry.src.startsWith('Studio/')?files.get(entry.src):
    readFileSync(new URL('../desk3d/public/'+entry.src,import.meta.url)));
  assert.equal(images.length,4);
  assert.ok(images.every(image=>image&&image.length>1000));
  assert.equal(new Set(images.map(image=>image!.length)).size,4);
  assert.deepEqual(plates[3].qr,puzzle.printRegistration);
  assert.equal(plates[3].qrGain??1,1);
  assert.equal(new Set(methods.map(m=>m.id)).size,7);
  assert.deepEqual(frameCrop(1920,840,false),[0,0,1920,840]);
  const [x,y,w,h]=frameCrop(1920,840,true);
  assert.ok(x>0&&y>0&&w+x<1920&&h+y<840);
});

test('an independent Code 128 reader recovers the printed value despite stray strokes and changing brightness',async()=>{
  for(const value of [puzzle.qrDecodeText,'06-02-1']){
    const bits='110010100100'+encodeBars(value)+'1001001001';
    const w=40,h=3*bits.length;
    const image=Uint8ClampedArray.from({length:w*h},(_,k)=>{
      const y=Math.floor(k/w);
      return (bits[Math.floor(y/3)]==='1'?90:145)+y*.13+3*Math.sin(k);
    });
    assert.equal(await readColumns(image,w,h),value);
    assert.equal(await readColumns(image.fill(130),w,h),'');
  }
});
