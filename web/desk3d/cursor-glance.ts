import type { PerspectiveCamera } from 'three';

// Keep the middle still while typing. Ease in, then saturate at the edge.
// Absolute pointer position, never integrated mouse deltas or a drag angle.
export function glanceAxis(position:number){
  const t=Math.max(0,Math.min(1,(Math.abs(position)-.18)/.82));
  return t===0?0:Math.sign(position)*t*t*(3-2*t);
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
