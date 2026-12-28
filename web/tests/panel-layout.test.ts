import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import lab from '../desk3d/lab-script.json' with {type:'json'};
import {lastPageStart,lessonLayout,pageStart,panelLayout,panelProse,panelSize,proofLayout,prosePage} from '../desk3d/panel-layout.ts';
import {cell,cellWidth,pitch,wrap} from '../desk3d/phosphor.ts';
import script from '../desk3d/opening-script.json' with {type:'json'};
import {indexProofs} from '../scripts/copy-index.ts';
import rooms from '#rooms';

test('every lesson keeps its original Chinese together, with only command examples beside Enter',()=>{
  const {height,textCols}=panelSize('Room');
  for(const frame of [...script.lessons,{...script.phone,info:'',hint:script.phone.command}]){
    const info=frame.info??'',hint=frame.hint??frame.command;
    const {body,hints}=lessonLayout(info,frame.title,hint,textCols);
    assert.equal(body.replaceAll('\n',''),info+frame.title);
    if(info&&frame.title)assert.ok(body.endsWith('\n'+frame.title));
    assert.equal(hints.map(line=>line.slice(2,-7).trim()).join(' 或者 '),hint);
    for(const line of hints){
      assert.match(line,/^> [\x20-\x7e]+ +\[Enter\]$/);
      assert.ok(cellWidth(line)<=textCols);
    }
    const rows=wrap([{text:body,ink:''}],undefined,textCols);
    for(const inputRows of [1,2,3]){
      const baseline=height-Math.round(height*.062)-inputRows*pitch;
      const box=panelLayout('Room',height,baseline,hints.length,rows.length);
      assert.ok(rows.length<=box.capacity);
      assert.ok(box.top+rows.length*box.linePitch<box.end);
      assert.ok(box.end+hints.length*pitch<box.upper);
    }
  }
  const first=script.lessons[0];
  assert.match(lessonLayout(first.info!,first.title,first.command,textCols).body,/，\n/);
});

test('prose has symmetric margins and short replies sit lower without displacing the file or input areas',()=>{
  for(const scene of ['Room','Lab','Studio'] as const){
    const {width,height,cols,textCols,textInset}=panelSize(scene);
    assert.ok(textCols<cols&&textInset>=width*.09);
    assert.equal(textCols*cell+2*textInset,width);
    for(const inputRows of [1,2,3]){
      const baseline=height-Math.round(height*.062)-inputRows*pitch;
      const brief=panelLayout(scene,height,baseline,0,2);
      const long=panelLayout(scene,height,baseline,0,500);
      if(inputRows===1)assert.ok(brief.top-brief.height>=height*.1);
      assert.ok(brief.top>=long.top);
      assert.equal(brief.upper,long.upper);
      assert.equal(brief.lower,long.lower);
      assert.ok(long.top+long.capacity*long.linePitch<=long.upper);
      assert.equal(proofLayout(scene,scene+':/','').cols,textCols);
    }
  }
});

test('short captions stay inset, but full-length readings regain the entire grid on every page',()=>{
  for(const scene of ['Room','Lab','Studio'] as const){
    const {width,cols,textCols,height}=panelSize(scene);
    const caption=panelProse(scene,'photo.png','',true);
    assert.equal(caption.full,false);
    assert.equal(caption.cols,textCols);
    const body='书'.repeat(cols*40);
    const long=panelProse(scene,body,'',true);
    assert.equal(long.full,true);
    assert.equal(long.cols,cols);
    assert.equal(long.inset*2+long.cols*cell,width);
    assert.ok(long.inset<caption.inset);
    const proof=proofLayout(scene,scene+':/',body);
    assert.equal(proof.lines,long.rows.length);
    assert.equal(proof.cols,cols);
    assert.equal(proof.capacity,scene==='Studio'?6:9);
    const baseline=height-Math.round(height*.062)-pitch;
    const full=panelLayout(scene,height,baseline,0,long.rows.length,true);
    assert.ok(full.top+proof.capacity*pitch<full.upper);
    assert.equal(full.top,panelLayout(scene,height,baseline,0,1,true).top);
  }
});

test('reading pages never repeat or skip lines and return to the same start after a partial final page',()=>{
  for(const capacity of [4,5,6,7,8,9]){
    for(let rows=1;rows<=capacity*4+1;rows++){
      const last=lastPageStart(rows,capacity);
      const turn=(offset:number,step:number)=>pageStart(offset,capacity,step,last);
      assert.equal(turn(0,-1),0);
      assert.equal(turn(last,1),last);
      const seen:number[]=[];
      for(let first=0;;first=turn(first,1)){
        for(let i=first;i<Math.min(first+capacity,rows);i++)seen.push(i);
        if(first===last)break;
        assert.equal(turn(turn(first,1),-1),first);
      }
      assert.deepEqual(seen,Array.from({length:rows},(_,i)=>i));
    }
    const last=capacity*3;
    assert.equal(pageStart(capacity+2,capacity,-1,last),capacity);
    assert.equal(pageStart(capacity+2,capacity,1,last),capacity*2);
  }
});

test('the prose counter leaves the last line and the directory intact on all displays',()=>{
  assert.equal(panelProse('Lab',lab.openBox,'',false).rows.length,1);
  for(const scene of ['Room','Lab','Studio'] as const){
    const {height}=panelSize(scene);
    for(const input of [1,2,3]){
      const baseline=height-Math.round(height*.062)-pitch*input;
      const view=panelLayout(scene,height,baseline,0,100,true);
      const {capacity,top,upper,pageHeight,linePitch}=view;
      assert.ok(top+capacity*linePitch+pageHeight<upper);
      assert.ok(linePitch>=pitch*.83);
      assert.equal(panelLayout(scene,height,baseline,0,capacity,true).pageHeight,0);
      assert.equal(prosePage(capacity,capacity,0),'');
      const rows=capacity*4+1;
      for(let i=0;i<5;i++)assert.equal(prosePage(rows,capacity,i*capacity),(i+1)+'/5');
      assert.equal(prosePage(rows,capacity,rows-capacity),'5/5');
    }
  }
});

test('the independent writing desk uses the CRT breaks and page count for every authored text',()=>{
  const desk=createRequire(import.meta.url)('../../docs/TerminalOK_文案工作台/app/proof.js');
  for(const {file,scene,cwd,kind,body} of indexProofs()){
    if(kind==='device')continue;
    const preview=desk.layout(scene,cwd,body,'',kind==='cat');
    const game=proofLayout(scene,cwd,body,kind==='cat');
    assert.deepEqual([preview.cols,preview.capacity,preview.rows.length,preview.pages],
      [game.cols,game.capacity,game.lines,Math.ceil(game.lines/game.capacity)],file);
    if(body)assert.deepEqual(preview.rows,panelProse(scene,body,'',kind==='cat').rows.map(
      row=>row.cells.map(c=>c.char==='\t'?' '.repeat(c.width):c.char).join('')),file);
  }
});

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
test('one proof per readable file and directory, including photo captions and excluding the write-only note',()=>{
  const entries=indexProofs();
  assert.equal(entries.length,new Set(entries.map(r=>r.file)).size);
  assert.equal(entries.filter(r=>r.kind==='ls').length,Object.keys(rooms.files).length);
  for(const path of ['Room:/fileroom/cb3-2/diary','Room:/fileroom/cb4-1/sketchbook','Lab:/bookshelf/x02-y02/folder1']){
    const listing=entries.find(r=>r.cwd===path&&r.kind==='ls')!;
    assert.equal(listing.body,rooms.descriptions[path]);
    assert.deepEqual(listing.notes,['本子共用文案']);
  }
  for(const [path,items] of Object.entries(rooms.files)){
    for(const [name,body] of Object.entries(items)){
      if(name==='note.txt'&&path==='Lab:/'){
        assert.ok(!entries.some(r=>r.cwd===path&&r.name===name));
        continue;
      }
      if(/^photo[1-4]\.png$/i.test(name)){
        const caption=entries.find(r=>r.cwd===path&&r.name===name);
        assert.equal(caption?.file,path.slice(0,-2)+'/'+name.replace('.png','.txt'));
        assert.equal(caption?.body,body);
        continue;
      }
      if(!name.endsWith('.txt'))continue;
      assert.equal(entries.find(r=>r.cwd===path&&r.name===name)?.body,body);
    }
  }
});
