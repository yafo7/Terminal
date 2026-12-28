// A hold repeats one video field. The renderer stays responsive throughout,
// even on the final field, which is handed off to a still image.
const holds=[
  [1320,110],[2180,170],[2850,105],[3400,280],
  [3980,160],[4420,370],[5160,460],[5970,135],[6830,90],[7480,150],
] as const;
export const lossDuration=8250;
const smooth=(x:number)=>{
  const t=Math.max(0,Math.min(1,x));
  return t*t*(3-2*t);
};

export const deletionDuration=8000;
export function lossFrame(elapsed:number,reduced=false,deleting=false){
  const duration=deleting?deletionDuration:lossDuration;
  const time=Math.max(0,Math.min(elapsed,duration));
  const done=time===duration;
  if(reduced)return {field:0,strength:.72*smooth(time/duration),drift:0,done};
  let field=time;
  for(const [at,length] of holds){
    if(time>=at&&time<at+length){field=at;break}
  }
  const t=field/duration;
  const strength=smooth(t*(deleting?1.05:1.56))*.82+.16*smooth(t*(deleting?3:7));
  const drift=smooth((t-(deleting?.30:.14))/(deleting?.70:.86));
  return {field,strength,drift,done};
}
