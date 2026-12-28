import {mix} from '../sound-mix.ts';

// The black hold belongs to the menu. Never let a network or shader delay
// expose an empty stage between the credit and the first rendered Room frame.
export function introTiming(still:boolean){
  return still
    ? {dark:620,credit:1790,light:690,beeps:[.18,.37]}
    : {dark:2110,credit:2550,light:1530,beeps:[.56,.75,1.49,1.68]};
}

const frame=()=>new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));

export function beginIntro(menu:HTMLDialogElement,still:boolean){
  const timing=introTiming(still);
  const shot=menu.querySelector<HTMLElement>('.menu-room')!;
  const tube=shot.querySelector<HTMLElement>('.menu-glass')!.getBoundingClientRect();
  const origin=shot.getBoundingClientRect();
  const x=tube.left+tube.width/2,y=tube.top+tube.height/2;
  const dx=innerWidth/2-x,dy=innerHeight/2-y;
  const zoom=Math.min(2.24,1.22*innerHeight/tube.height);
  shot.style.transformOrigin=(x-origin.left)+'px '+(y-origin.top)+'px';
  menu.dataset.intro='darken';
  const byline=document.createElement('div');
  byline.className='intro-credit';
  byline.textContent='yafo777 present';
  menu.append(byline);

  // Use the same time base as the suspended audio context on tab switches.
  const animations=new Set<Animation>();
  let disposed=false;
  const visibility=()=>{
    for(const a of animations)document.hidden?a.pause():a.play();
  };
  document.addEventListener('visibilitychange',visibility);
  function play(el:HTMLElement,keys:Keyframe[],duration:number,easing='linear'){
    const a=el.animate(keys,{duration,easing,fill:'forwards'});
    animations.add(a);
    if(document.hidden)a.pause();
    return a.finished.then(()=>{animations.delete(a)},()=>{animations.delete(a)});
  }
  mix.level('score',.16,timing.dark*.0016);
  if(!still)mix.play('approach',{level:.37});
  for(const delay of timing.beeps)mix.effect('beep',.20,-.12,delay);
  if(!still){
    void play(shot,[{transform:'none'},
      {transform:'translate('+dx+'px,'+dy+'px) scale('+zoom+')'}],
      timing.dark,'cubic-bezier(.38,.02,.48,1)');
  }
  const black=play(shot,[{opacity:1},{opacity:1,offset:still?0:.16,easing:'ease-in-out'},{opacity:0}],timing.dark);
  const credit=black.then(async()=>{
    if(disposed)return;
    menu.dataset.intro='credit';
    await play(byline,[
      {opacity:0},{offset:.055,opacity:0,easing:'ease-in-out'},
      {offset:.29,opacity:1},{offset:.66,opacity:1,easing:'ease-in-out'},
      {offset:.94,opacity:0},{opacity:0}
    ],timing.credit);
    if(!disposed)menu.dataset.intro='black';
  });
  return {
    black,credit,
    async reveal(){
      // Wait for the actual scene to be submitted, including the reduced
      // motion renderer which only draws when marked dirty.
      await frame();
      await frame();
      menu.dataset.intro='room';
      await play(menu,[{opacity:1},{opacity:0}],timing.light,'ease-in-out');
    },
    dispose(){
      disposed=true;
      document.removeEventListener('visibilitychange',visibility);
      for(const a of menu.getAnimations({subtree:true}))a.cancel();
      delete menu.dataset.intro;
    }
  };
}
