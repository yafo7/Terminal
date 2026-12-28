export const motionKey='terminal-ok.reduced-motion';
export const systemMotion=matchMedia('(prefers-reduced-motion: reduce)');
export function readMotion(){
  try{return localStorage.getItem(motionKey)==='true'}catch{return false}
}
