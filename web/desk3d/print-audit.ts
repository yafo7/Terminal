import {methods,plates} from './print-plates.ts';
import {readPrint} from './print-read.ts';

export async function audit(canvas:HTMLCanvasElement,render:(i:number,m:number,on:boolean)=>Promise<void>){
  const ctx=canvas.getContext('2d')!;
  const out=document.createElement('pre');
  out.style.cssText='position:fixed;top:5px;right:12px;font:12px monospace;color:white;background:#123;padding:9px';
  document.body.append(out);
  function digest(){
    const pixels=ctx.getImageData(0,0,Math.round(canvas.width*.36),canvas.height).data;
    let hash=17;
    for(let i=0;i<pixels.length;i+=64)hash=(Math.imul(hash,31)+pixels[i])|0;
    return hash;
  }
  for(const [index,entry] of plates.entries()){
    const hashes=new Set<number>();
    out.textContent+=entry.file+' ';
    for(let id=0;id<methods.length;id++){
      await render(index,id,true);
      hashes.add(digest());
      if(id<=1)out.textContent+=methods[id].id+'='+(await readPrint(canvas,id===1)||'—')+' ';
    }
    await render(index,0,false);
    const dark=digest();
    await render(index,5,false);
    out.textContent+=' lit='+hashes.size+' off='+(dark===digest())+'\n';
  }
  out.textContent+='done';
}
