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
  storage.removeItem(puzzle.heardLinesKey);
}

// A normal new game keeps the opening call order. An explicit reset clears it.
export function startMode(url:URL,storage:Pick<Storage,'getItem'|'removeItem'>,playerOnly=import.meta.env?.MODE==='player'){
  if(isPreview(url,playerOnly))return 'game';
  if(url.searchParams.get('reset')==='1'){
    clearProgress(storage);
    url.searchParams.delete('reset');
    url.searchParams.delete('preview');
    url.hash='#01';
    return 'game';
  }
  if(!playerOnly&&url.searchParams.get('preview')==='cats')return 'cats';
  return storage.getItem(puzzle.clearedKey)==='true'?'cleared':'game';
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

export const isResetLine=(line:string)=>line.trim().toLowerCase()==='reset';

// The 404 screen has no terminal. The cat room uses its own native CRT input.
export function endingCommand(reset:()=>void){
  let line='';
  return (event:Pick<KeyboardEvent,'key'|'ctrlKey'|'altKey'|'metaKey'|'isComposing'>)=>{
    if(event.ctrlKey||event.altKey||event.metaKey||event.isComposing)return;
    const key=event.key;
    if(key==='Enter'){
      const confirmed=isResetLine(line);
      line='';
      if(confirmed)reset();
    }else if(key==='Escape')line='';
    else if(key==='Backspace')line=line.slice(0,-1);
    else if(key.length===1&&line.length<64)line+=key;
  };
}
