// Standalone samples have no game callbacks or access to the active session.
import {idleLine,titleStudy} from './layout.ts';
import {createPlayer} from './player.ts';

const study=titleStudy(new URL(location.href).searchParams);
const output=document.querySelector('output')!;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
try{
  const show=await createPlayer(study);
  output.textContent=idleLine;
  show(document.body,study,{
    still:()=>reduced.matches,
    select:id=>{output.textContent=id?study.words[id]:idleLine}
  });
}catch(error){
  output.className='error';
  output.textContent=String(error);
}
