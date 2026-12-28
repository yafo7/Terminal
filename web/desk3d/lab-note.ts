// This is a paper surface in the Lab, never a path on the host computer.
export const noteCapacity=15;

export function noteText(line:string):string|undefined {
  if(/[\r\n]/.test(line))return;
  const match=/^\s*echo(?=\s|>)([^>]*)>\s*note(?:\.txt)?\s*$/iu.exec(line);
  if(!match)return;
  const value=match[1].trim();
  const literal=/^(?:"([^"]*)"|'([^']*)')$/u.exec(value);
  if(literal)return literal[1]??literal[2];
  if(!/[<"'|;&]/.test(value))return value;
}

export function notePaper(){
  const bitmap=document.createElement('canvas');
  bitmap.width=688;bitmap.height=612;
  const c=bitmap.getContext('2d',{alpha:false})!;
  function write(value:string){
    // White multiplies through the existing paper lighting. Only the ink changes.
    c.fillStyle='#fff';
    c.fillRect(0,0,bitmap.width,bitmap.height);
    if(!value)return;
    c.save();
    c.translate(344,298);
    c.rotate(-.055);
    c.fillStyle='#242839';
    c.font='bold 208px "Segoe Print", "KaiTi", "Comic Sans MS", sans-serif';
    c.textBaseline='middle';
    c.textAlign='center';
    const chars=Array.from(value);
    const count=Math.max(1,Math.round(Math.sqrt(c.measureText(value).width/620)));
    const stride=Math.ceil(chars.length/count);
    const rows=Math.ceil(chars.length/stride);
    const step=Math.min(215,510/rows);
    for(let i=0;i<rows;i++){
      const line=chars.slice(i*stride,(i+1)*stride).join('');
      const scale=Math.min(step/215,624/Math.max(1,c.measureText(line).width));
      c.save();
      c.translate(0,(i-(rows-1)/2)*step);
      c.scale(scale,scale);
      c.fillText(line,0,0);
      c.restore();
    }
    c.restore();
  }
  return {bitmap,write};
}
export function labNote(initial='',preview=false){
  const key='desk3d.lab.note';
  const {bitmap,write}=notePaper();
  let last=initial;
  // Only the scene catalogue carries a handwritten preview across reloads.
  // A new round must start from its RoomStorage, including desktop edits.
  if(preview)try{last=sessionStorage.getItem(key)??initial}catch{ /* Memory only. */ }
  last=Array.from(last).slice(0,noteCapacity).join('');
  write(last);
  return {
    bitmap,
    initial:last,
    reset(value:string){
      write(value);
      if(!preview)return;
      try{sessionStorage.removeItem(key)}catch{ /* Storage disabled. */ }
    },
    write(value:string){
      write(value);
      if(!preview)return;
      try{sessionStorage.setItem(key,value)}catch{ /* The two views still share the bitmap. */ }
    }
  };
}
