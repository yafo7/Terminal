import test from 'node:test';
import assert from 'node:assert/strict';
import {proofLayout} from '../desk3d/panel-layout.ts';
import {indexProofs} from '../scripts/copy-index.ts';
import rooms from '#rooms';

test('proof matches CRT cell widths, line breaks and the last visible line',()=>{
  for(const scene of ['Room','Lab','Studio'] as const){
    const layout=(s:string)=>proofLayout(scene,scene+':/',s);
    const {capacity,cols}=layout('');
    assert.equal(layout('').lines,0);
    assert.equal(layout('A'.repeat(cols)).lines,1);
    assert.equal(layout('A'.repeat(cols)+'汉').lines,2);
    assert.deepEqual(layout('A'.repeat(cols)+'。').breaks,[2]);
    assert.equal(layout(Array(capacity+1).fill('a').join('\n')).lines,capacity+1);
    const deep=proofLayout(scene,scene+':/'+'long-path/'.repeat(10),'a');
    assert.ok(deep.capacity<=capacity);
  }
});
test('one proof per packaged text and folder including empty drafts',()=>{
  const entries=indexProofs();
  assert.equal(entries.length,new Set(entries.map(r=>r.file)).size);
  assert.equal(entries.filter(r=>r.kind==='ls').length,Object.keys(rooms.files).length);
  for(const [path,items] of Object.entries(rooms.files)){
    for(const [name,body] of Object.entries(items)){
      if(!name.endsWith('.txt'))continue;
      assert.equal(entries.find(r=>r.cwd===path&&r.name===name)?.body,body);
    }
  }
});
