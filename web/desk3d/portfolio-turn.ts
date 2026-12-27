import * as T from 'three';
import { ramp } from './prop-motion.ts';
import { studioPaper } from './studio-paper.ts';
import { timed,type StudioCue } from './studio-motion.ts';

// M-096 has one fixed right-hand insert. Carry the outgoing print forward
// over the binding, or bring the incoming print back from the left. Only
// the turning leaf is temporary; the original mesh stays in the open book.
export function turnPrint(insert:T.Object3D,sheet:ReturnType<typeof studioPaper>,
  next:T.Texture,backwards:boolean,play:(cue:StudioCue)=>void,release?:(map:T.Texture)=>void){
  const old=sheet.mat.map!;
  const paper=studioPaper(backwards?next:old);
  paper.lift.value=sheet.lift.value;
  paper.age.value=sheet.age.value;
  paper.pigment.value=1;
  const strips=40;
  const mesh=new T.Mesh(new T.PlaneGeometry(1,1,strips,1),paper.mat);
  mesh.name='Turning portfolio print';
  mesh.frustumCulled=false;
  insert.add(mesh);
  const {position,uv}=mesh.geometry.attributes;
  if(position instanceof T.BufferAttribute)position.setUsage(T.DynamicDrawUsage);
  for(let i=0;i<uv.count;i++)uv.setY(i,1-uv.getY(i));
  if(!backwards)sheet.mat.map=next;
  function step(t:number){
    const phase=ramp(backwards?1-t:t);
    const bend=paper.curl.value=Math.sin(Math.PI*phase);
    // Integrate a curved strip at constant arc length. The gutter rises
    // onto the left stack, and the two corners trail the middle slightly.
    let x=-.368,y=.0087+.026*phase;
    for(let i=0;i<=strips;i++){
      if(i){
        const angle=Math.PI*phase-.0195+.69*bend*(.58-(i-.5)/strips);
        x+=.736/strips*Math.cos(angle);
        y+=.736/strips*Math.sin(angle);
      }
      const twist=bend*i/strips;
      position.setXYZ(i,x+.016*twist,y-.021*twist,-.547);
      position.setXYZ(i+strips+1,x-.016*twist,y+.021*twist,.547);
    }
    position.needsUpdate=true;
  }
  step(0);
  return timed({duration:690,step,finish(){
    sheet.mat.map=next;
    mesh.removeFromParent();
    mesh.geometry.dispose();
    paper.mat.dispose();
    if(old!==next)release?.(old);
  }},play,[[.08,'page']]);
}
