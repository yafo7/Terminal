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
    if(!disc.path)return;
    this.disc=disc;
    this.start=now;
    this.failed=false;
    this.frame=-1;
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
    if(video.readyState>=2&&video.videoWidth&&video.videoHeight){
      const scale=Math.min(width/video.videoWidth,height/video.videoHeight);
      const w=video.videoWidth*scale,h=video.videoHeight*scale;
      ctx.drawImage(video,(width-w)/2,(height-h)/2,w,h);
    }
    return true;
  }
}
