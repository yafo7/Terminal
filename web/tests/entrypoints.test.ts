import {test} from 'node:test';
import assert from 'node:assert/strict';
import {isPreview,startMode,recordFinish} from '../desk3d/postgame.ts';
import {playableShot,shots,stageURL} from '../desk3d/shots.ts';
import {palettes} from '../desk3d/phosphor.ts';
import {PUZZLE_CONFIG as puzzle} from '../desk3d/puzzleConfig.ts';
import {playerFiles} from '../scripts/game-assets.ts';

const url=(path:string)=>new URL(path,'https://example.test/');

test('game, old scene bookmarks and the isolated player have distinct entry rules',()=>{
  for(const path of ['/','/index.html','#01','#00','#100','#invalid','?reset=1#05']){
    assert.equal(isPreview(url(path)),false,path);
  }
  for(const path of ['?preview=1#01','?preview=1#03','#05','#16']){
    assert.ok(isPreview(url(path)),path);
    assert.ok(!isPreview(url(path),true),path);
  }
});

test('previewing any scene leaves the cleared game intact',()=>{
  const data=new Map<string,string>();
  const storage={setItem:(k:string,v:string)=>data.set(k,v),getItem:(k:string)=>data.get(k)??null,
    removeItem:(k:string)=>data.delete(k)};
  recordFinish(storage,puzzle.finalDeleteAddress);
  storage.setItem(puzzle.openingCallKey,'2');
  storage.setItem(puzzle.heardLinesKey,'["drawer"]');
  for(const shot of shots.keys()){
    const link=url('?preview=1&reset=1#'+(shot+1));
    assert.equal(startMode(link,storage),'game');
  }
  assert.equal(startMode(url('index.html'),storage),'cleared');
  assert.equal(data.get(puzzle.openingCallKey),'2');
  assert.equal(data.get(puzzle.heardLinesKey),'["drawer"]');
  assert.equal(startMode(url('?reset=1'),storage),'game');
  assert.equal(data.size,0);
});

test('the cat room has a read-only Web preview route, and the player requires an actual clear',()=>{
  const link=url('?preview=cats');
  const data=new Map<string,string>([[puzzle.openingCallKey,'2']]);
  const storage={getItem:(key:string)=>data.get(key)??null,removeItem:(key:string)=>data.delete(key)};
  assert.equal(startMode(link,storage,false),'cats');
  assert.equal(startMode(link,storage,true),'game');
  assert.deepEqual([...data],[[puzzle.openingCallKey,'2']]);
  data.set(puzzle.clearedKey,'true');
  assert.equal(startMode(url('/'),storage,true),'cleared');
  assert.equal(startMode(link,storage,false),'cats');
  assert.equal(startMode(link,storage,true),'cleared');
  const reset=url('?preview=cats&reset=1');
  assert.equal(startMode(reset,storage),'game');
  assert.equal(reset.search,'');
  assert.equal(data.size,0);
});

test('playable cameras resolve their GLBs in the stripped player without gallery thumbnails',()=>{
  const included=new Set(playerFiles);
  for(const file of ['title.mp3','approach.wav','lab.mp3','cats.mp3','cats-tap.wav','cats-bat.wav','cats-kiss.wav','cats-hop.wav'])
    assert.ok(included.has('audio/'+file),file);
  for(const take of puzzle.openingAudio)assert.ok(included.has('audio/'+take.file+'.wav'));
  for(const id of shots.keys()){
    if(playableShot(id))assert.ok(included.has(stageURL(id).replace(/^\.\//,'')),shots[id]);
  }
  for(const model of ['M-078','M-096','M-102'])assert.ok(included.has('library/'+model+'.glb'));
  assert.ok(!playerFiles.some(n=>n.endsWith('thumb.webp')||n.endsWith('index.json')));
});

test('Studio text, header, directory rules, cursor and input share one ivory ink',()=>{
  const p=palettes.Studio;
  for(const color of [p.ink,p.stripe,p.prompt,p.command])assert.equal(color,'#fff5de');
  assert.equal(palettes.Room.prompt,palettes.Room.ink);
  assert.equal(palettes.Lab.stripe,'#87ebe4');
});
