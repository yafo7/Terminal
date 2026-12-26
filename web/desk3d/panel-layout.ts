import {bodyCols} from './directory-index.ts';
import type {SceneKey} from './room-package.ts';
import {caretAt,cell,left,pitch,commandPrefix,wrap} from './phosphor.ts';

// Keep paper proofs, the installed game and all CRTs on the same grid.
export function panelSize(display:SceneKey){
  const cols=bodyCols(display);
  const width=left*2+cols*cell;
  return {cols,width,height:width*.75};
}
export function panelLayout(display:SceneKey,h:number,baseline:number,guideRows=0){
  const height=Math.round(h*(display==='Studio'?.092:.070));
  const rule=Math.round(h*.011);
  const lower=baseline-12-rule;
  const gap=h*.205;
  const upper=Math.round(lower-gap-rule);
  const top=height+12,end=upper-10-guideRows*pitch;
  return {height,rule,lower,gap,upper,top,end,capacity:Math.max(1,Math.floor((end-top)/pitch))};
}

export function proofLayout(display:SceneKey,cwd:string,body:string){
  const {cols,height}=panelSize(display);
  const prompt=commandPrefix(cwd+'$','',cols);
  const lines=wrap([{text:prompt,ink:''}],undefined,cols);
  const inputRows=Math.max(lines.length,caretAt(lines,prompt.length,cols).row+1);
  const baseline=height-Math.round(height*.062)-Math.min(3,inputRows)*pitch;
  const {capacity}=panelLayout(display,height,baseline);
  const rows=wrap([{text:body,ink:''}],undefined,cols);
  const breaks:number[]=[],overflow:number[]=[];
  rows.forEach(({cells},index)=>{
    if(/^[，。、！？；：）》】”’]/u.test(cells[0]?.char??''))breaks.push(index+1);
    const last=cells.at(-1);
    if(last&&last.x+last.width>cols)overflow.push(index+1);
  });
  return {cols,capacity,lines:body?rows.length:0,breaks,overflow};
}
