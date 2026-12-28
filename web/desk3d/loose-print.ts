import * as T from 'three';
import type { CarriedPainting } from './archive-painting.ts';
import { studioPaper } from './studio-paper.ts';
import { angle,ramp } from './prop-motion.ts';

// This is a view of the original image. Neither the old portfolio nor the
// light table (and in particular its backlight mask) owns this sheet.
export function loosePrint(scene:T.Scene,camera:T.PerspectiveCamera,art:CarriedPainting,x:number){
  const map=new T.CanvasTexture(art.canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.flipY=false;
  map.anisotropy=4;
  const paper=studioPaper(map);
  paper.lift.value=paper.age.value=1;
  paper.pigment.value=art.pigment;
  const geom=new T.PlaneGeometry(2/3,1);
  const uv=geom.getAttribute('uv');
  for(let i=0;i<uv.count;i++)uv.setY(i,1-uv.getY(i));
  const sheet=new T.Mesh(geom,paper.mat);
  sheet.name='Loose print';
  scene.add(sheet);
  const tilt=angle('y',-.1*Math.sign(x)).multiply(angle('z',.024*Math.sign(x)));
  let raised=0,settled=1;
  function frame(){
    const e=camera.projectionMatrix.elements;
    const distance=.31;
    const height=T.MathUtils.lerp(.8/1.08,Math.min(.695,.55*camera.aspect),settled);
    const up=ramp(raised);
    sheet.position.set((e[8]+x*settled)*distance/e[0],(e[9]-1.84*(1-up))*distance/e[5],-distance)
      .applyQuaternion(camera.quaternion).add(camera.position);
    sheet.scale.setScalar(2*distance/e[5]*height*(.78+.22*up));
    sheet.quaternion.identity().slerp(tilt,settled).premultiply(camera.quaternion);
    sheet.rotateX(-.54*(1-up));
    sheet.visible=raised>0;
  }
  function step(t:number){raised=t;frame()}
  function arrive(t:number){settled=t;step(1)}
  function finish(){
    sheet.removeFromParent();
    geom.dispose();
    paper.mat.dispose();
    map.dispose();
  }
  step(0);
  return {step,arrive,frame,finish,duration:760};
}
