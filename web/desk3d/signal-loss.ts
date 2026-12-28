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

export function lossFrame(elapsed:number,reduced=false){
  const time=Math.max(0,Math.min(elapsed,lossDuration));
  // Catch up after each held field and accelerate into the hard stop.
  let field=time;
  if(!reduced){
    for(const [at,length] of holds){
      if(time>=at&&time<at+length){field=at;break}
    }
  }
  const tearing=smooth(field/5600);
  const turn=Math.max(0,(field-5560)/(lossDuration-5560));
  const done=time===lossDuration;
  if(reduced){
    // Keep the damage and final tilt without a full spin or abrupt jumps.
    return {field:0,strength:.63*smooth(time/6600),roll:.14*smooth(turn),done};
  }
  const pulse=Math.sin(field*.006)*.048+Math.sin(field*.014)*.026;
  const strength=(.24*smooth(field/1400)+tearing*(.64+pulse))*(1-.32*smooth(turn));
  const roll=(Math.PI*2+.67)*turn*turn;
  return {field,strength,roll,done};
}
