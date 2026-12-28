import {bodyCols,directoryCols} from './directory-index.ts';
import type {SceneKey} from './room-package.ts';
import {caretAt,cell,cellWidth,left,pitch,commandPrefix,wrap} from './phosphor.ts';

// Keep paper proofs, the installed game and all CRTs on the same grid.
export function panelSize(display:SceneKey){
  const cols=bodyCols(display);
  const width=left*2+cols*cell;
  // Keep the input and index on their original grids. Inset prose by about
  // nine percent on each side, snapping to whole pairs of terminal cells.
  const textCols=cols-(display==='Studio'?2:4);
  return {cols,width,height:width*.75,textCols,textInset:(width-textCols*cell)/2};
}

// Give the tutorial a natural line break at a clause boundary. Only insert
// display breaks here: scrolling a document relies on the original offsets.
export function lessonLayout(description:string,guide:string,hint:string,cols:number){
  const body=[description,guide].filter(Boolean).join('\n').split('\n').map(line=>{
    let used=0;
    return line.split(/(?<=[，。！？；])/u).map(phrase=>{
      const width=cellWidth(phrase);
      const next=used>0&&used+width>cols;
      used=(next?0:used)+width;
      return (next?'\n':'')+phrase;
    }).join('');
  }).join('\n');
  const commands=hint.split(/\s+或者\s+/);
  const width=Math.max(...commands.map(cellWidth));
  return {body,hints:commands.map(cmd=>'> '+cmd+' '.repeat(width-cellWidth(cmd)+4)+'[Enter]')};
}

export function panelLayout(display:SceneKey,h:number,baseline:number,guideRows=0,bodyRows=0,full=false){
  const height=Math.round(h*(display==='Studio'?.092:.070));
  const rule=Math.round(h*.011);
  const lower=baseline-12-rule;
  const gap=h*.205;
  const upper=Math.round(lower-gap-rule);
  const padding=full?10:Math.round(h*.043);
  const end=upper-padding-guideRows*pitch;
  const available=end-height-padding-(guideRows?padding:0);
  const linePitch=guideRows?pitch+9:pitch;
  const capacity=Math.max(1,Math.floor(available/linePitch));
  // Give short passages air under the cat strip. Long pages share a stable
  // origin, including their final scroll position and a multi-line input.
  const spare=Math.max(0,available-Math.min(capacity,bodyRows)*linePitch);
  const top=full?height+12:height+padding+Math.round(Math.min(h*.07,spare/2));
  // Keep the same rows per page. Tighten only the leading on multi-page
  // prose so the page number has its own space above the directory rule.
  const pageHeight=bodyRows>capacity&&!guideRows?pitch*(bodyCols(display)+1)/directoryCols(display):0;
  const bodyPitch=pageHeight?Math.min(linePitch,(upper-top-pageHeight-5)/capacity):linePitch;
  return {height,rule,lower,gap,upper,top,end,capacity,linePitch:bodyPitch,pageHeight};
}

export function prosePage(rows:number,capacity:number,offset:number){
  if(rows<=capacity)return '';
  const total=Math.ceil(rows/capacity);
  const current=offset+capacity>=rows?total:1+Math.floor(offset/capacity);
  return current+'/'+total;
}

// Choose once per document. Typing a draft, scrolling or reaching a short
// final page must not change the wrap width underneath the reader.
export function panelProse(display:SceneKey,body:string,ink:string,reading:boolean,help=false){
  const {cols,height,textCols,textInset}=panelSize(display);
  const runs=[{text:body,ink}];
  if(reading){
    const baseline=height-Math.round(height*.062)-pitch;
    const rows=wrap(runs,undefined,cols);
    if(rows.length>=panelLayout(display,height,baseline).capacity)
      return {rows,cols,inset:left,full:true};
  }
  // Use the spare margins for a single orphaned Chinese character.
  const width=body.length<=cols&&!body.includes('\n')?cellWidth(body):0;
  const lineCols=help?Math.max(textCols,...body.split('\n').map(cellWidth)):
    width===textCols+2&&width<=cols&&/^\p{Script=Han}.*\p{Script=Han}$/u.test(body)?width:textCols;
  return {rows:wrap(runs,undefined,lineCols),cols:lineCols,
    inset:help?textInset:textInset-(lineCols-textCols)*cell/2,full:false};
}

// Pages start on a row boundary even if the wheel left us between pages.
// The last page may be shorter than a viewport.
export function lastPageStart(rows:number,capacity:number){
  return Math.max(0,Math.floor((rows-1)/capacity)*capacity);
}
export function pageStart(offset:number,capacity:number,step:number,lastPage:number){
  const page=step>0?Math.floor(offset/capacity)+1:Math.ceil(offset/capacity)-1;
  return Math.min(lastPage,Math.max(0,page*capacity));
}

export function proofLayout(display:SceneKey,cwd:string,body:string,reading=true){
  const {cols:inputCols,height}=panelSize(display);
  const prompt=commandPrefix(cwd+'$','',inputCols);
  const lines=wrap([{text:prompt,ink:''}],undefined,inputCols);
  const inputRows=Math.max(lines.length,caretAt(lines,prompt.length,inputCols).row+1);
  const baseline=height-Math.round(height*.062)-Math.min(3,inputRows)*pitch;
  const {rows,cols,full}=panelProse(display,body,'',reading);
  const {capacity}=panelLayout(display,height,baseline,0,rows.length,full);
  const breaks:number[]=[],overflow:number[]=[];
  rows.forEach(({cells},index)=>{
    if(/^[，。、！？；：）》】”’]/u.test(cells[0]?.char??''))breaks.push(index+1);
    const last=cells.at(-1);
    if(last&&last.x+last.width>cols)overflow.push(index+1);
  });
  return {cols,capacity,lines:body?rows.length:0,breaks,overflow};
}
