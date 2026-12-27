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

export function clearProgress(storage:Pick<Storage,'removeItem'>){
  storage.removeItem(puzzle.clearedKey);
  storage.removeItem(puzzle.openingCallKey);
}

// A normal new game keeps the opening call order. An explicit reset clears it.
export function startMode(url:URL,storage:Pick<Storage,'getItem'|'removeItem'>){
  if(isPreview(url))return 'game';
  if(url.searchParams.get('reset')==='1'){
    clearProgress(storage);
    url.searchParams.delete('reset');
    url.hash='#01';
    return 'game';
  }
  return storage.getItem(puzzle.clearedKey)==='true'?'cats':'game';
}
export function recordFinish(storage:Pick<Storage,'setItem'>,address?:string){
  if(address===puzzle.finalDeleteAddress)storage.setItem(puzzle.clearedKey,'true');
}

// A playable round has already queued the file reset in the desktop mirror.
// The post-credits scene starts before the room system, so it has no queue.
export async function restartClean(mirror?:{flush():Promise<void>;close():void}){
  if(mirror){
    await mirror.flush();
    mirror.close();
  }else if(window.terminalFiles){
    await window.terminalFiles.exchange({reset:true});
  }
  try{clearProgress(localStorage)}catch{/* Storage may be disabled. */}
  if(window.terminalFiles){
    window.close();
    return;
  }
  // An ordinary browser tab belongs to the player. End the current session
  // and load the clean title in place, including from a scene preview.
  const url=new URL(location.href);
  url.searchParams.delete('preview');
  url.searchParams.delete('reset');
  url.hash='';
  history.replaceState(null,'',url);
  location.reload();
}

// The ending and the cleared-game cats have no terminal. Accept the same
// standalone command there without adding a second visible input or menu.
export function endingCommand(reset:()=>void){
  let line='';
  return (event:Pick<KeyboardEvent,'key'|'ctrlKey'|'altKey'|'metaKey'|'isComposing'>)=>{
    if(event.ctrlKey||event.altKey||event.metaKey||event.isComposing)return;
    const key=event.key;
    if(key==='Enter'){
      const confirmed=line.trim().toLowerCase()==='reset';
      line='';
      if(confirmed)reset();
    }else if(key==='Escape')line='';
    else if(key==='Backspace')line=line.slice(0,-1);
    else if(key.length===1&&line.length<64)line+=key;
  };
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
  const listen=endingCommand(()=>{
    window.removeEventListener('keydown',listen);
    void restartClean();
  });
  window.addEventListener('keydown',listen);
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
