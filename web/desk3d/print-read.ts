// Both readers get a copy of the finished frame. Neither has access to the
// source plates, expected address or the selected drawing's registration.
export async function readPrint(canvas:HTMLCanvasElement,bars:boolean,scaled=false):Promise<string>{
  const ctx=canvas.getContext('2d')!;
  const w=Math.floor(canvas.width*.45),h=canvas.height;
  const data=ctx.getImageData(0,0,w,h).data;
  const grey=new Uint8ClampedArray(w*h);
  for(let i=0;i<grey.length;i++)grey[i]=.2126*data[4*i]+.7152*data[4*i+1]+.0722*data[4*i+2];
  if(!bars){
    const {default:jsQR}=await import('jsqr');
    const decode=()=>jsQR(data,w,h,{inversionAttempts:'dontInvert'})?.data;
    const direct=decode();
    if(direct)return direct;
    for(const middle of [176,168,184,160,192,152,144,128,112,96,80]){
      for(let i=0;i<grey.length;i++)
        data[4*i]=data[4*i+1]=data[4*i+2]=128+12*(grey[i]-middle);
      const code=decode();
      if(code)return code+' · 增强对比度';
    }
    if(!scaled){
      const plate=document.createElement('canvas');
      for(const width of [1600,1240]){
        plate.width=width;plate.height=Math.round(h*width/canvas.width);
        plate.getContext('2d')!.drawImage(canvas,0,0,plate.width,plate.height);
        const code=await readPrint(plate,false,true);
        if(code)return code+' · 重采样';
      }
    }
    return '';
  }
  return readColumns(grey,w,h);
}

// Average adjacent samples across the width of each stroke. Threshold along
// the other axis, following the board's falloff instead of its absolute glow.
export async function readColumns(grey:Uint8ClampedArray,w:number,h:number){
  const {Code128Reader,BitArray}=await import('@zxing/library');
  const reader=new Code128Reader();
  const column=new Float32Array(h),middle=new Float32Array(h);
  for(let x=4;x<w-4;x+=4){
    for(let y=0;y<h;y++){
      let total=0;
      for(let k=-3;k<=3;k++)total+=grey[y*w+x+k];
      column[y]=total/7;
    }
    for(let y=0;y<h;y++){
      let lo=255,hi=0;
      for(let k=Math.max(0,y-17);k<=Math.min(h-1,y+17);k++){
        lo=Math.min(lo,column[k]);hi=Math.max(hi,column[k]);
      }
      middle[y]=hi-lo<8?-1:(lo+hi)*.5;
    }
    for(const offset of [0,3,-3,6,-6]){
      let blank=0;
      for(let i=0;i<h;i++){
        if(column[i]>=middle[i]+offset){blank++;continue}
        // Ignore background edges before the leading quiet zone. Each
        // candidate still has to pass ZXing's start, stop and checksum tests.
        if(blank>=14&&i<h*.65){
          const start=i-blank;
          const row=new BitArray(h-start);
          for(let j=i;j<h;j++)if(column[j]<middle[j]+offset)row.set(j-start);
          try{return reader.decodeRow(x,row).getText()}catch{/* Continue after the next clear zone. */}
        }
        blank=0;
      }
    }
  }
  return '';
}
