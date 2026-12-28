'use strict';
// Independent preview of the game's phosphor.ts / panel-layout.ts cells.
// Keep Latin runs together and move a trailing CJK stop with the previous glyph.
const DeskProof=(()=>{
  const splitter=new Intl.Segmenter('zh',{granularity:'grapheme'});
  const units=c=>/^[\x20-\x7e\u00a0\u00b7\u2026\u203a\u25b8]$/.test(c)?1:2;
  function wrap(text,cols){
    const lines=[''];let x=0,word=[],len=0;
    const next=()=>{lines.push('');x=0};
    function push(){
      if(x&&len<=cols&&x+len>cols)next();
      for(const [c,w] of word){
        if(x+w>cols)next();
        lines[lines.length-1]+=c==='\t'?' '.repeat(w):c;
        x+=w;
      }
      word=[];len=0;
    }
    for(const {segment:c} of splitter.segment(text)){
      if(/^[\r\n]+$/.test(c)){push();next();continue}
      const prev=word.at(-1)?.[0];
      if(prev&&!/^[，。？！：；、”’》）】…]$/.test(c)&&!(/^[!-~]$/.test(prev)&&/^[!-~]$/.test(c)))push();
      const w=c==='\t'?4-x%4:units(c);
      word.push([c,w]);len+=w;
    }
    push();
    return lines;
  }
  const width=text=>Array.from(splitter.segment(text)).reduce((n,g)=>n+units(g.segment),0);
  function layout(screen,cwd,text,guide='',reading=true){
    const studio=screen==='Studio',cols=studio?30:42,h=(100+22*cols)*.75;
    let n=1;
    for(const {segment:g} of splitter.segment(cwd+'$'))n+=units(g);
    const prompt=cwd+'$'+(n>=cols?'\n':' ');
    const input=Math.min(3,wrap(prompt,cols).length);
    const lower=h-Math.round(h*.062)-input*45-12-Math.round(h*.011);
    const top=Math.round(h*(studio?.092:.070));
    const upper=Math.round(lower-h*.205-Math.round(h*.011));
    const inset=cols-(studio?2:4),padding=Math.round(h*.043);
    const guideRows=guide?wrap(guide,inset):[];
    const wide=text?wrap(text,cols):[];
    const singleUpper=Math.round(upper+45*(input-1));
    const full=reading&&!guide&&wide.length>=Math.floor((singleUpper-2*padding-top)/45);
    const pad=full?10:padding,guideHeight=guideRows.length*45;
    const capacity=Math.max(1,Math.floor((upper-guideHeight-top-pad*(guide?3:2))/(guide?54:45)));
    const orphan=text.length<=cols&&!text.includes('\n')&&/^\p{Script=Han}.*\p{Script=Han}$/u.test(text)&&width(text)===inset+2;
    const use=full?cols:inset+(orphan?2:0);
    const rows=full?wide:text?wrap(text,use):[];
    return {cols:use,capacity,rows,guideRows,pages:Math.ceil(rows.length/capacity)};
  }
  return {wrap,layout};
})();
if(typeof module!=='undefined')module.exports=DeskProof;
