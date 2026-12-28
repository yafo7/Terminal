import * as T from 'three';
import { BINS, RadioSignal, type RadioBand, type Reception } from './radio-signal.ts';

export const SCOPE_HZ=24;
const W=BINS*2,H=480,HISTORY=54;
const digits=['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg'];

// The GLB stores UVs from the original camera projection, including a large
// border. Both exported versions need the raster to cover the local glass.
export function radioUV(geometry:T.BufferGeometry){
  geometry.computeBoundingBox();
  const {min,max}=geometry.boundingBox!;
  const p=geometry.getAttribute('position');
  const uv=new T.BufferAttribute(new Float32Array(p.count*2),2);
  for(let i=0;i<p.count;i++)uv.setXY(i,(p.getX(i)-min.x)/(max.x-min.x),(p.getY(i)-min.y)/(max.y-min.y));
  return uv;
}

function frequency(c:CanvasRenderingContext2D,value:string,label:'AM'|'FM',center:number){
  const number=/^[0-9.]+$/.test(value);
  const span=Array.from(value).reduce((n,char)=>n+(char==='.'?17:52),0);
  const scale=Math.min(1,215/span);
  c.save();
  c.translate(center-(span*scale+78)/2,19);
  c.fillStyle='#bcf7df';
  c.font='bold 42px Arial, sans-serif';
  c.textBaseline='middle';
  c.fillText(label,0,47,69);
  c.fillStyle='#edffe5';
  c.transform(scale,0,-.085,1,82,0);
  if(number){
    c.lineWidth=10;
    c.lineCap='butt';
    c.strokeStyle='#edffe5';
    for(const ch of value){
      if(ch==='.'){c.fillRect(-1,67,11,11);c.translate(17,0);continue}
      const mask=digits[Number(ch)];
      c.beginPath();
      function bar(id:string,x:number,y:number,u:number,v:number){
        if(mask.includes(id)){c.moveTo(x,y);c.lineTo(u,v)}
      }
      bar('a',6,5,38,5);bar('b',39,8,39,36);bar('c',39,42,39,70);
      bar('d',6,73,38,73);bar('e',5,42,5,70);bar('f',5,8,5,36);bar('g',6,39,38,39);
      c.stroke();
      c.translate(52,0);
    }
  }else{
    c.font='bold 80px Consolas, monospace';
    c.fillText(value,0,40,span);
  }
  c.restore();
}

// Radio phosphor is independent of the computer CRT and the desk countdown.
export function radioScope(geometry:T.BufferGeometry){
  geometry.setAttribute('uv',radioUV(geometry));
  const signal=new RadioSignal();
  const canvas=document.createElement('canvas');
  canvas.width=W;canvas.height=H;
  const c=canvas.getContext('2d',{alpha:false})!;
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  const material=new T.MeshBasicMaterial({map,toneMapped:false});
  const history=document.createElement('canvas');
  history.width=BINS;history.height=HISTORY;
  const buffer=history.getContext('2d',{alpha:false})!;
  const row=buffer.createImageData(BINS,HISTORY);
  const wash=c.createLinearGradient(0,0,0,H);
  wash.addColorStop(0,'#285559');wash.addColorStop(.28,'#103039');wash.addColorStop(.83,'#061e2b');
  const spectrum=c.createLinearGradient(0,248,0,373);
  spectrum.addColorStop(0,'#fff6a4');spectrum.addColorStop(.35,'#6fffd4');
  spectrum.addColorStop(1,'#118a9a60');
  const grid=c.createLinearGradient(0,100,0,380);
  grid.addColorStop(0,'#46757b');grid.addColorStop(1,'#284c5c');

  function header(band?:RadioBand){
    c.fillStyle=wash;c.fillRect(0,0,W,115);
    c.globalAlpha=band==='FM'?.48:1;
    frequency(c,signal.am,'AM',W*.25);
    c.globalAlpha=band==='AM'?.48:1;
    frequency(c,signal.fm,'FM',W*.75);
    c.globalAlpha=1;
    c.fillStyle='#74a9a7';
    c.fillRect(W/2-1,22,2,72);
    c.fillStyle='#95e7cd';
    c.fillRect(0,108,W,4);
    if(band){
      c.fillStyle='#ffce82';
      c.fillRect(band==='AM'?8:W/2+8,105,W/2-16,8);
    }
  }

  function addRow(){
    // Newest acquisition is the top row. Keep the old station's history
    // visible as the next channel moves down through the waterfall.
    const pixels=row.data;
    pixels.copyWithin(BINS*4,0,pixels.length-BINS*4);
    for(let i=0;i<BINS;i++){
      const power=signal.spectrum[i],hot=Math.max(0,power-.54);
      pixels[4*i]=6+power*19+hot*540;
      pixels[4*i+1]=22+power*277;
      pixels[4*i+2]=44+power*260-hot*510;
      pixels[4*i+3]=255;
    }
  }
  function traces(){
    c.fillStyle=wash;c.fillRect(0,115,W,260);
    c.fillStyle=grid;
    for(let x=0;x<W;x+=36)c.fillRect(x,115,1.6,260);
    for(let y=144;y<375;y+=32)c.fillRect(0,y,W,1.3);
    c.fillStyle='#719c9d';c.fillRect(0,176,W,2);
    c.fillRect(0,240,W,2);
    // A single continuous sweep, with vertical impulses bright enough
    // to survive the downsampling at the normal desk distance.
    c.beginPath();
    for(let i=0;i<BINS;i++)c.lineTo(i*2,177-55*signal.waveform[i]);
    c.lineJoin='round';c.strokeStyle='#8bffe841';c.lineWidth=7;c.stroke();
    c.strokeStyle='#e4fff5';c.lineWidth=3.2;c.stroke();
    c.beginPath();
    for(let i=0;i<BINS;i++)c.lineTo(i*2,371-signal.spectrum[i]*119);
    c.strokeStyle='#97ffe1';c.lineWidth=3;c.stroke();
    c.lineTo(W,375);c.lineTo(0,375);
    c.fillStyle=spectrum;c.fill();
    buffer.putImageData(row,0,0);
    c.drawImage(history,0,375,W,H-375);
    const x=signal.cursor*W;
    c.fillStyle='#ffbe74a8';c.fillRect(x-1.6,253,3.2,H-253);
    c.fillStyle='#ffce82';
    c.beginPath();c.moveTo(x-11,240);c.lineTo(x+11,240);c.lineTo(x,255);c.fill();
  }
  let previous=-1,active='',state:Reception|undefined,selected:RadioBand|undefined;
  function update(now:number,channel='',mode:Reception='idle',reduced=false,band?:RadioBand){
    const tick=Math.floor(now*SCOPE_HZ/1000);
    const changed=channel!==active||mode!==state||band!==selected;
    if(!changed&&(reduced||tick===previous))return false;
    // Populate a full history on first paint, after suspension or in
    // reduced-motion mode. Subsequent frames add only the missing rows.
    const reset=previous<0||reduced||tick-previous>=HISTORY;
    const first=reset?tick-HISTORY+1:Math.min(tick,previous+1);
    for(let i=first;i<=tick;i++){
      signal.sample(i,channel,mode,band);
      addRow();
    }
    if(changed)header(band);
    traces();
    active=channel;state=mode;previous=tick;selected=band;
    map.needsUpdate=true;
    return true;
  }
  return {material,map,update};
}
