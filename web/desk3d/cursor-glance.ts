import type { PerspectiveCamera } from 'three';

// Normalised coordinates run from -1 to 1. Only the outer 7% on each side
// can turn the lens; the curve and maximum turn stay independent of DPI.
const edge=.86;
export function glanceAxis(position:number){
  const t=Math.max(0,Math.min(1,(Math.abs(position)-edge)/(1-edge)));
  return t===0?0:Math.sign(position)*t*t*(3-2*t);
}

// Entering a border only arms it. Increasing a turn requires a second,
// outward move on the same side. Sliding along a border never starts one.
export function outwardGlance(previous:number|undefined,position:number,held:number){
  if(previous===undefined||Math.abs(previous)<edge||previous*position<=0)return 0;
  const amount=glanceAxis(position);
  if(Math.abs(position)>Math.abs(previous))return amount;
  return Math.abs(amount)<Math.abs(held)?amount:held;
}

// Turn about the lens, not the inspection camera's distant orbit pivot.
// The eye and cached lighting remain at their authored positions. Normalise
// by the active lens so even a close-up has the same small screen travel.
export function glance(camera:PerspectiveCamera,x:number,y:number){
  if(!x&&!y)return;
  const p=camera.projectionMatrix.elements;
  camera.rotateY(-Math.atan(.029*x/p[0]));
  camera.rotateX(-Math.atan(.026*y/p[5]));
  camera.updateMatrixWorld();
}
