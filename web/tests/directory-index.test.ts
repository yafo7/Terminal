import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DirectoryIndex,directoryCols,directoryRows,pageStep,pagingHelp} from '../desk3d/directory-index.ts';
import {RoomFiles,fileRoom,roots} from '../desk3d/room-files.ts';
import {SceneCommandBus} from '../desk3d/scene-command-bus.ts';
import {cellWidth,wrap} from '../desk3d/phosphor.ts';

const files=new RoomFiles();
const cabinets=files.names(fileRoom);
const indexFor=(path:string)=>{
  const index=new DirectoryIndex(52);
  index.set(path,files.names(path));
  return index;
};
test('only page keys and Ctrl+U/D turn pages, leaving arrows for navigation and editing',()=>{
  for(const ctrl of [true,false]){
    assert.equal(pageStep('PageUp',ctrl),-1);
    assert.equal(pageStep('PageDown',ctrl),1);
    for(const key of ['a','A','ArrowDown','ArrowUp','ArrowLeft','ArrowRight','Tab'])assert.equal(pageStep(key,ctrl),0);
  }
  for(const key of ['u','U','d','D']){
    assert.equal(pageStep(key,false),0);
    assert.equal(pageStep(key,true),key.toLowerCase()==='d'?1:-1);
  }
});

test('cabinet order matches the two authored pages; edges stop silently',()=>{
  const index=indexFor(fileRoom);
  assert.equal(index.total,2);
  assert.equal(index.label,'1/2');
  assert.equal(index.turn(-1),false);
  assert.deepEqual(index.visible.map(line=>line.split(/\s+/)),[cabinets.slice(0,5),cabinets.slice(5,10)]);
  assert.equal(index.turn(1),true);
  assert.equal(index.label,'2/2');
  assert.deepEqual(index.visible.map(line=>line.split(/\s+/)),[cabinets.slice(10,15),cabinets.slice(15,20)]);
  assert.equal(index.turn(1),false);
  assert.equal(index.label,'2/2');
  assert.equal(index.set(fileRoom,[...cabinets]),false);
  assert.equal(index.label,'2/2');
  index.set('Elsewhere',cabinets);
  assert.equal(index.label,'1/2');
});

test('dynamic removal clamps the page and only multiple pages ever have a counter',()=>{
  const index=indexFor(roots.Room);
  assert.equal(index.label,'');
  index.set('Test:/',cabinets.concat(['other.txt','one more long filename.txt']));
  index.turn(2);
  assert.equal(index.label,'3/3');
  index.set('Test:/',cabinets);
  assert.equal(index.label,'2/2');
  index.set('Test:/',cabinets.slice(0,10));
  assert.equal(index.label,'');
  assert.equal(index.total,1);
  assert.equal(index.visible.length,2);
  index.set('Test:/',[]);
  assert.equal(index.label,'');
  assert.deepEqual(index.visible,[]);
});

test('width uses CRT cells and a long filename always stays whole',()=>{
  const long='very-long-'.repeat(7)+'report.txt';
  for(const cols of [40,52]){
    const names=['business-card.txt','drafting-board/','画册中保存的文件.png',long,'a.txt','b.txt'];
    const rows=directoryRows(names,cols);
    assert.deepEqual(rows.flatMap(item=>item.split(/ {2,}/)),names);
    assert.ok(rows.every(row=>cellWidth(row)<=cols||row===long));
    assert.ok(rows.includes(long));
  }
});

// Check actual glyph origins after wrapping. A two-cell character takes only
// one string index, and filenames can contain single spaces.
function checkColumns(names:string[],cols:number){
  const rows=directoryRows(names,cols);
  const starts:number[]=[];
  const seen:string[]=[];
  for(const row of rows){
    assert.equal(row,row.trim());
    assert.ok(cellWidth(row)<=cols);
    const drawn=wrap([{text:row,ink:''}],undefined,cols);
    assert.equal(drawn.length,1);
    let offset=0;
    for(const [col,name] of row.split(/ {2,}/).entries()){
      const index=row.indexOf(name,offset);
      const {x}=drawn[0].cells.find(cell=>cell.index===index)!;
      starts[col]??=x;
      assert.equal(x,starts[col],name+' in '+row);
      offset=index+name.length;
      seen.push(name);
    }
  }
  assert.deepEqual(seen,names);
  return rows;
}

test('column starts match on all CRTs and across cabinet, shelf and media pages',()=>{
  for(const scene of ['Room','Lab','Studio'] as const){
    const rows=checkColumns(files.names(roots[scene]),directoryCols(scene));
    assert.equal(rows.length,scene==='Lab'?3:2);
    const index=new DirectoryIndex(directoryCols(scene));
    index.set(roots[scene],files.names(roots[scene]));
    assert.equal(index.label,'');
    assert.deepEqual(index.visible,rows);
    assert.ok(rows[1].split(/ {2,}/).length>=2);
  }
  for(const path of [fileRoom,'Lab:/bookshelf','Lab:/workbench/cd-rack']){
    const names=files.names(path);
    const rows=checkColumns(names,52);
    const index=new DirectoryIndex(52);
    index.set(path,names);
    for(let i=0;i<rows.length;i+=2){
      assert.deepEqual(index.visible,rows.slice(i,i+2));
      index.turn(1);
    }
  }
});

test('mixed-width names align on the glass when files change without breaking completion',()=>{
  const index=new DirectoryIndex(40);
  const names=['笔记.txt','a/','coast.png','7.txt','画室笔记/','last item.txt'];
  for(const entries of [names,['x',...names],names.slice(1)]){
    const rows=checkColumns(entries,40);
    index.set('Studio:/',entries);
    assert.deepEqual(index.visible,rows.slice(0,2));
    assert.equal(index.complete('cat last i',10)?.value,'cat last item.txt');
  }
});

test('a new argument or path segment needs its own prefix before preview or Tab can search',()=>{
  const index=indexFor(fileRoom);
  const noLookup=()=>assert.fail('searched without a name prefix');
  for(const value of ['', ' ', 'cat ', 'cd   ', 'run ', 'mount ', 'umount ', 'cat "', "cd '",
    'mv ', 'mv file.txt ', 'mv file.txt "', 'echo hi >', 'echo hi >  ',
    'cd /', 'cat ../', 'cd Room:/', 'cat fileroom/cb1-2/', 'cat cb1-2\\', 'mv file.txt ../']){
    assert.equal(index.preview(value,value.length,noLookup),'',value);
    assert.equal(index.complete(value,value.length,noLookup),undefined,value);
  }
  assert.equal(index.complete('mv  player',3,noLookup),undefined);
  assert.equal(index.complete('cat cb1-2/note020501.txt','cat cb1-2/'.length,noLookup),undefined);
});

test('a completed match does not preview a longer sibling until the player cycles explicitly',()=>{
  const index=new DirectoryIndex(52);
  index.set('Room:/',['one.txt','one.txt.bak']);
  const first=index.complete('cat o',5)!;
  assert.equal(first.value,'cat one.txt');
  assert.equal(index.preview(first.value,first.caret),'');
  assert.equal(index.complete(first.value,first.caret)?.value,'cat one.txt.bak');
});

test('Tab cycles across invisible matches without turning the page and preserves the other mv operand',()=>{
  const index=indexFor(fileRoom);
  let input='cd cB3';
  for(const slot of [1,2,3,4,5,1]){
    const next=index.complete(input,input.length)!;
    assert.equal(next.value,'cd cb3-'+slot+'/');
    assert.equal(next.caret,next.value.length);
    assert.equal(index.label,'1/2');
    input=next.value;
  }
  index.turn(1);
  assert.equal(index.complete('cd cb1-4',8)?.value,'cd cb1-4/');
  assert.equal(index.label,'2/2');
  index.set('Test:/',['sample.mp3','never shown.txt','player/']);
  assert.deepEqual(index.complete('mv sam player',6),{value:'mv sample.mp3 player',caret:13});
  assert.equal(index.complete('mv sample.mp3 pl',16)?.value,'mv sample.mp3 player/');
  assert.equal(index.complete('cat never sh',12)?.value,'cat never shown.txt');
  assert.equal(index.complete('cd cb1',6),undefined);
  index.set(roots.Room,files.names(roots.Room));
  assert.equal(index.complete('cat ph',6)?.value,'cat photo1.png');
  assert.equal(index.complete('run ph',6)?.value,'run phone');
  assert.equal(index.complete('run mi',6),undefined);
});

test('scoped completion respects locks and cd restores the parent listing page',()=>{
  const index=new DirectoryIndex(52);
  let body='';
  const bus=new SceneCommandBus({
    ids:{room:0,cabinet:1,lab:2,workbench:3,bookshelf:4,studio:5},
    getScene:()=>'Room',select(){},
    present:frame=>{body=frame.description;index.set(frame.cwd,frame.entries)}
  });
  bus.handle('cd fileroom');index.turn(1);
  const original=body;
  bus.handle('help');
  assert.equal(body,original);
  assert.equal(index.label,'2/2');
  bus.handle('ls');
  assert.equal(index.label,'2/2');
  const complete=(s:string)=>index.complete(s,s.length,path=>bus.completionEntries(path))?.value;
  assert.equal(complete('cat cb1-2/no'),'cat cb1-2/note020501.txt');
  assert.equal(complete('cat cb2-2/ca'),'cat cb2-2/card.txt');
  assert.equal(complete('cat Lab:/no'),undefined);
  assert.equal(complete('cd cb3-2/di'),undefined);
  assert.equal(complete('cat card'),undefined);
  assert.equal(index.label,'2/2');
  assert.equal(bus.cwd,fileRoom);
  bus.handle('cd cb1-2');
  assert.equal(index.label,'1/2');
  assert.equal(complete('cat no'),'cat note020501.txt');
  bus.handle('cd ..');
  assert.equal(index.label,'2/2');
  index.set(fileRoom,['only.txt'],fileRoom+'/cb1-2');
  index.set(fileRoom,cabinets);
  assert.equal(index.label,'2/2');
  index.set('',[]);
  index.set(fileRoom,cabinets);
  assert.equal(index.label,'1/2');
});
