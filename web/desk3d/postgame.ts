import {PUZZLE_CONFIG as puzzle} from './puzzleConfig.ts';
import {shots} from './shots.ts';

// Stable public entries: / starts the game, ?preview=1#NN browses scenes.
// Old direct #02–#16 links still work in the full Web build. A player-only
// distribution has no gallery or alternative scene assets.
export function isPreview(url:URL,playerOnly=import.meta.env?.MODE==='player'){
  if(playerOnly)return false;
  if(url.searchParams.get('preview')==='1')return true;
  const shot=Number(url.hash.slice(1));
  return url.searchParams.get('reset')!=='1'&&Number.isInteger(shot)&&shot>1&&shot<=shots.length;
}

// No progress, visit count or inventory survives a new run.
export function startMode(url:URL,storage:Pick<Storage,'getItem'|'removeItem'>){
  if(isPreview(url))return 'game';
  if(url.searchParams.get('reset')==='1'){
    storage.removeItem(puzzle.clearedKey);
    url.searchParams.delete('reset');
    url.hash='#01';
    return 'game';
  }
  return storage.getItem(puzzle.clearedKey)==='true'?'cats':'game';
}
export function recordFinish(storage:Pick<Storage,'setItem'>,address?:string){
  if(address===puzzle.finalDeleteAddress)storage.setItem(puzzle.clearedKey,'true');
}

export function catFrame(frame:number,cols=76,rows=23){
  const grid=Array.from({length:rows},()=>Array<string>(cols).fill(' '));
  const ink=(x:number,y:number,chars:string)=>{
    if(!grid[y])return;
    [...chars].forEach((c,i)=>{if(x+i>=0&&x+i<cols)grid[y][x+i]=c});
  };
  const step=frame%((cols-18)*2);
  const x=step<cols-18?step:2*(cols-18)-step;
  const y=rows-4;
  const jump=Math.round(3*Math.max(0,Math.sin(frame*.27)));
  ink(x+6,y-2-jump,frame%2?'*':'o');
  for(const side of [-1,1]){
    const cat=side<0?Math.floor(x*.82):Math.floor(cols-8-(cols-18-x)*.82);
    const h=y-(side<0?jump:Math.max(0,2-jump));
    ink(cat,h-2,' /\\_/\\ ');
    ink(cat,h-1,frame%33===1?'(=-.-=)':side<0?'(=^.^=)':'(=o.o=)');
    ink(cat,h,side<0?' (  )/ ':' \\(  ) ');
    ink(cat,h+1,frame%4<2?'  U u  ':'  u U  ');
  }
  ink(0,y+2,'_'.repeat(cols));
  return grid.map(row=>row.join('')).join('\n');
}

export function showCats(){
  const pre=document.createElement('pre');
  pre.className='cleared-cats';
  document.body.replaceChildren(pre);
  let frame=0;
  const draw=()=>{
    if(!document.hidden)pre.textContent=catFrame(frame++);
  };
  pre.textContent=catFrame(frame++);
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches)window.setInterval(draw,120);
}
