// Cell coordinates on the glass. Console columns stay stable across CSS resize,
// camera movement, font fallback, and composition of CJK text.
export const COLS=42;
export const colors={
  paper:'#ffce7c', dir:'#8ce9df', prompt:'#98ebb0', key:'#fff2ca',
  dim:'#d49d60', error:'#ff876c', accent:'#ffb951', command:'#c2f6ed'
};
export type Run={text:string,ink:string,selected?:boolean};
export type Cell={x:number,width:number,char:string,ink:string,selected?:boolean,index:number};
export type Row={cells:Cell[], action?:HTMLElement};
const segmenter=new Intl.Segmenter('zh',{granularity:'grapheme'});

const glyphWidth=(c:string)=>/^[\x20-\x7e\u00a0\u00b7\u2026\u203a\u25b8]$/.test(c)?1:2;
const narrowWord=(c:string)=>/^[!-~]$/.test(c);
const trailing=(c:string)=>/^[，。？！：；、”’》）】…]$/.test(c);

export function commandPrefix(prompt:string,raw:string,cols=COLS){
  let width=1;
  for(const g of segmenter.segment(prompt+raw)){
    width+=glyphWidth(g.segment);
    if(width>=cols)return prompt+'\n';
  }
  return prompt+' ';
}

// Keep filenames and Latin words intact when possible. Punctuation travels
// with the preceding glyph. Indices are UTF-16 offsets, as in selectionStart.
export function wrap(runs:Run[],action?:HTMLElement,cols=COLS):Row[]{
  const rows:Row[]=[{cells:[],action}];
  let x=0,index=0;
  let word:Cell[]=[];
  let length=0;
  const next=()=>{rows.push({cells:[],action});x=0};
  function flush(){
    if(x&&length<=cols&&x+length>cols)next();
    for(const g of word){
      if(x+g.width>cols)next();
      g.x=x;
      rows.at(-1)!.cells.push(g);
      x+=g.width;
    }
    length=0;word=[];
  }
  for(const {text,ink,selected} of runs){
    for(const {segment:char} of segmenter.segment(text)){
      const at=index;
      index+=char.length;
      if(/^[\r\n]+$/.test(char)){flush();next();continue}
      const prev=word.at(-1)?.char;
      if(prev&&!trailing(char)&&!(narrowWord(prev)&&narrowWord(char)))flush();
      const width=char==='\t'?4-x%4:glyphWidth(char);
      word.push({x:0,width,char,ink,selected,index:at});
      length+=width;
    }
  }
  flush();
  return rows;
}

export function caretAt(rows:Row[],at:number,cols=COLS){
  for(const [row,line] of rows.entries()){
    const glyph=line.cells.find(c=>c.index+c.char.length>at);
    if(glyph)return {row,col:glyph.x};
  }
  const last=rows.at(-1)?.cells.at(-1);
  const x=last?last.x+last.width:0;
  return {row:rows.length-1+Math.floor(x/cols),col:x%cols};
}

export const left=50, cell=22, top=86, pitch=45;
export function text(ctx:CanvasRenderingContext2D,row:Row,y:number,lcd=false){
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  for(const {x,width,char,ink,selected} of row.cells){
    const px=left+x*cell;
    if(selected){
      ctx.fillStyle=colors.dir;
      ctx.fillRect(px,y,width*cell,pitch);
    }
    if(char===' '||char==='\t')continue;
    ctx.font=width===1?'bold 40px Consolas, monospace':'600 38px "Microsoft YaHei UI","PingFang SC",sans-serif';
    ctx.fillStyle=selected?'#1e3333':lcd&&ink===colors.paper?'#d9e6ed':ink;
    ctx.fillText(char,px+width*cell/2,y+pitch*.53,width*cell);
  }
}

