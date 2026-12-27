import {isPreview,showCats,startMode} from './postgame.ts';

// Decide before loading Three, the room files, sound or the opening phone.
const url=new URL(location.href);
let mode='game';
try{mode=startMode(url,localStorage)}catch{/* Game is playable without storage. */}
if(url.href!==location.href)history.replaceState(null,'',url);
if(mode==='cats')showCats();
else if(isPreview(url))await import('./main.ts');
else {
  const {showTitle,titleLoaded}=await import('./game-menu.ts');
  showTitle(()=>{
    void import('./main.ts').catch(error=>{
      titleLoaded();
      document.querySelector('progress')!.hidden=true;
      document.querySelector('output')!.value=String(error);
      console.error(error);
    });
  });
}
