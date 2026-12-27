import { assetRoot } from './asset-root.ts';

export type DvdDisc={name:string;path?:string};

// Use the same texture that normally carries the terminal. No DOM player,
// second CRT face or separate playback timer is added to the Lab.
export class DvdScreen {
  private disc?:DvdDisc;
  private start=0;
  private frame=-1;
  private failed=false;
  readonly video:HTMLVideoElement;
  constructor(video:HTMLVideoElement){
    this.video=video;
    video.playsInline=true;
    video.preload='auto';
  }
  get active(){return !!this.disc}
  get clock(){
    if(!this.disc?.path)return;
    const {currentTime,duration,ended,error}=this.video;
    return {ended:ended||!!error||this.failed,seconds:Number.isFinite(duration)?
      Math.max(0,Math.ceil(duration-currentTime)):0};
  }
  play(disc:DvdDisc,now:number){
    this.stop();
    this.disc=disc;
    this.start=now;
    this.failed=false;
    this.frame=-1;
    if(!disc.path)return;
    this.video.src=assetRoot+disc.path.split('/').map(encodeURIComponent).join('/');
    void this.video.play().catch(error=>{
      if(this.disc===disc&&error?.name!=='AbortError')this.failed=true;
    });
  }
  stop(){
    if(this.disc?.path){
      this.video.pause();
      this.video.removeAttribute('src');
      this.video.load();
    }
    this.disc=undefined;
  }
  paint(ctx:CanvasRenderingContext2D,width:number,height:number,now:number){
    if(!this.disc)return false;
    const t=(now-this.start)/1000;
    const frame=Math.floor(t*30);
    if(frame===this.frame)return false;
    this.frame=frame;
    ctx.fillStyle='#050d11';
    ctx.fillRect(0,0,width,height);
    const {video}=this;
    if(!this.disc.path){
      testSignal(ctx,width,height,t);
    }else if(video.readyState>=2&&video.videoWidth&&video.videoHeight){
      const scale=Math.min(width/video.videoWidth,height/video.videoHeight);
      const w=video.videoWidth*scale,h=video.videoHeight*scale;
      ctx.drawImage(video,(width-w)/2,(height-h)/2,w,h);
    }
    return true;
  }
}

// Silent alignment chart for catalogue entries without authored footage.
// Its moving sweep and cadence marks make a frozen signal visible in QA.
function testSignal(ctx:CanvasRenderingContext2D,w:number,h:number,t:number){
  const bars=['#bdc5bf','#c2b75b','#57b7bb','#4b9968','#ac6691','#b25345','#4e5c9a'];
  const x0=.085*w,y0=.095*h,width=.83*w;
  ctx.save();
  ctx.fillStyle='#253236';
  ctx.fillRect(0,0,w,h);
  ctx.strokeStyle='#637476';
  ctx.lineWidth=1.5;
  ctx.beginPath();
  for(let i=0;i<=16;i++){ctx.moveTo(i*w/16,0);ctx.lineTo(i*w/16,h)}
  for(let i=0;i<=12;i++){ctx.moveTo(0,i*h/12);ctx.lineTo(w,i*h/12)}
  ctx.stroke();
  for(const [i,color] of bars.entries()){
    ctx.fillStyle=color;
    ctx.fillRect(x0+i*width/7,y0,width/7+1,h*.515);
    ctx.fillStyle=bars[6-i];
    ctx.fillRect(x0+i*width/7,y0+h*.515,width/7+1,h*.049);
  }
  for(let i=0;i<12;i++){
    const v=16+17*i;
    ctx.fillStyle='rgb('+v+','+v+','+v+')';
    ctx.fillRect(x0+i*width/12,h*.66,width/12+1,h*.14);
  }
  ctx.fillStyle='#0c171b';
  ctx.fillRect(x0,h*.80,width,h*.105);
  for(let i=0;i<30;i++){
    ctx.fillStyle=i===Math.floor(t*30)%30?'#e3e9dd':'#46585c';
    ctx.fillRect(x0+(i+.19)*width/30,h*.827,width*.020,h*.05);
  }
  ctx.strokeStyle='#f3f2d9';
  ctx.lineWidth=3;
  ctx.beginPath();
  ctx.arc(w/2,h*.43,h*.234,0,Math.PI*2);
  ctx.moveTo(w/2,h*.43);
  ctx.lineTo(w/2+Math.sin(t*Math.PI)*h*.234,h*.43-Math.cos(t*Math.PI)*h*.234);
  ctx.stroke();
  ctx.restore();
}
