import {isPreview,startMode} from './postgame.ts';

// A cleared run gets the orbital menu. Only the catalogue skips directly
// to the cat room. Neither route starts Room, its file mirror or its phone.
const url=new URL(location.href);
let mode='game';
try{mode=startMode(url,localStorage)}catch{/* Game is playable without storage. */}
if(url.href!==location.href)history.replaceState(null,'',url);
if(mode==='cats'){
  const {showCats}=await import('./cat-room.ts');
  await showCats();
}
else if(isPreview(url))await import('./main.ts');
else {
  const {showTitle,titleLoaded}=await import('./game-menu.ts');
  const cleared=mode==='cleared';
  showTitle(async()=>{
    try{
      if(cleared){
        const {showCats}=await import('./cat-room.ts');
        titleLoaded();
        await showCats();
      }else await import('./main.ts');
    }catch(error){
      titleLoaded();
      document.querySelector('output')!.value=String(error);
      console.error(error);
    }
  },cleared);
}
