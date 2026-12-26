// Cell coordinates on the glass. Console columns stay stable across CSS resize,
// camera movement, font fallback, and composition of CJK text.
export const COLS=42;
export const crtFamily='Terminal Adwaita Mono';
export const consoleFace='"'+crtFamily+'", "Adwaita Mono", Consolas, monospace';
// Leave a little air inside the original 22 px cells for the CRT's colour
// fringes. CJK uses the same two-cell advance, even with a system fallback.
const latinFont='400 36px '+consoleFace;
const cjkFont='400 34px "Microsoft YaHei UI","PingFang SC","Noto Sans Mono CJK SC","Noto Sans CJK SC",sans-serif';
// Check the actual raster, not just whether a fallback font can be loaded.
// A missing glyph often has the correct advance but draws the same .notdef box.
export function topBarGlyphs(){
  const canvas=document.createElement('canvas');
  canvas.width=64;canvas.height=64;
  const ctx=canvas.getContext('2d',{willReadFrequently:true})!;
  ctx.font=latinFont;
  const cell=ctx.measureText('M').width;
  function raster(char:string){
    ctx.clearRect(0,0,64,64);
    ctx.fillText(char,4,48);
    return ctx.getImageData(0,0,64,64).data;
  }
  const missing=raster('\u0378');
  function supported(char:string){
    if(Math.abs(ctx.measureText(char).width-cell)>.01)return false;
    const bytes=raster(char);
    return bytes.some(value=>value!==0)&&bytes.some((value,i)=>value!==missing[i]);
  }
  return {not:supported('¬'),music:supported('♪')};
}
export const colors={
  paper:'#ffce7c', dir:'#8ce9df', prompt:'#98ebb0', key:'#fff2ca',
  dim:'#d49d60', error:'#ff876c', accent:'#ffb951', command:'#c2f6ed'
};
// Keep the whole panel together, including selection and the input well.
export const palettes={
  Room:{paper:'#130f12',ink:'#ffdb94',stripe:'#ffdc65',prompt:'#ffdb94',command:'#ffdb94',band:['#483022','#311f19']},
  Lab:{paper:'#071e24',ink:'#aff7ef',stripe:'#87ebe4',prompt:'#a4f8ec',command:'#d7faff',band:['#375058','#263c41']},
  Studio:{paper:'#141310',ink:'#fff5de',stripe:'#fff5de',prompt:'#fff5de',command:'#fff5de',band:['#3c3830','#29261f']}
} as const;
export type Run={text:string,ink:string,selected?:boolean};
export type Cell={x:number,width:number,char:string,ink:string,selected?:boolean,index:number};
export type Row={cells:Cell[], action?:HTMLElement};
const segmenter=new Intl.Segmenter('zh',{granularity:'grapheme'});

const glyphWidth=(c:string)=>/^[\x20-\x7e\u00a0\u00b7\u2026\u203a\u25b8]$/.test(c)?1:2;
export function cellWidth(value:string){
  let width=0;
  for(const {segment} of segmenter.segment(value))width+=glyphWidth(segment);
  return width;
}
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
export function text(ctx:CanvasRenderingContext2D,row:Row,y:number,indent=left,distant=false,
  selection=colors.dir,inverse='#1e3333'){
  // Extra coverage before mipmapping keeps small counters open on the
  // distant archive and studio screens, without switching to a bold face.
  if(distant){
    ctx.save();
    ctx.lineJoin='round';
    ctx.lineWidth=.7;
  }
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  let font='';
  for(const {x,width,char,ink,selected} of row.cells){
    const px=indent+x*cell;
    if(selected){
      ctx.fillStyle=selection;
      ctx.fillRect(px,y,width*cell,pitch);
    }
    if(char===' '||char==='\t')continue;
    const face=width===1?latinFont:cjkFont;
    if(font!==face)ctx.font=font=face;
    const color=selected?inverse:ink;
    const cx=px+width*cell/2,cy=y+pitch*.53;
    const limit=width===1?cell-(distant?1:2):width*cell;
    if(distant){
      ctx.strokeStyle=color;
      ctx.strokeText(char,cx,cy,limit);
    }
    ctx.fillStyle=color;
    ctx.fillText(char,cx,cy,limit);
  }
  if(distant)ctx.restore();
}

