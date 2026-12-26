/** The radio measures elapsed time independently of animation frames and camera changes. */
export class Countdown {
  private readonly now:()=>number;
  private left=0;
  private deadline:number|null=null;
  readonly initial:number;
  private alarm?:ReturnType<typeof setTimeout>;
  onElapsed?:()=>void;
  // Both the regular clock and a background wake-up can see zero. Disarm
  // before notifying, so re-entrant draws cannot restore the room twice.
  checkElapsed(){
    if(this.deadline===null||this.milliseconds()>0)return false;
    this.cancelAlarm();
    this.deadline=null;
    this.left=0;
    this.onElapsed?.();
    return true;
  }
  private cancelAlarm(){
    clearTimeout(this.alarm);
    this.alarm=undefined;
  }
  private schedule(){
    this.cancelAlarm();
    if(this.deadline===null||!this.onElapsed)return;
    this.alarm=setTimeout(()=>{
      if(!this.checkElapsed())this.schedule();
    },Math.ceil(this.milliseconds()));
  }
  constructor(seconds:number,now=()=>performance.now()){
    this.now=now;
    this.initial=seconds;
    this.reset();
  }
  private milliseconds(){
    return this.deadline===null?this.left:Math.max(0,this.deadline-this.now());
  }
  get remaining(){return Math.ceil(this.milliseconds()/1000)}
  get halfSeconds(){return Math.ceil(this.milliseconds()/500)}
  get running(){return this.deadline!==null&&this.milliseconds()>0}
  start(){
    if(this.deadline===null&&this.left>0){
      this.deadline=this.now()+this.left;
      this.schedule();
    }
  }
  pause(){
    if(this.checkElapsed())return;
    this.cancelAlarm();
    this.left=this.milliseconds();
    this.deadline=null;
  }
  reset(seconds=this.initial){
    if(!Number.isInteger(seconds)||seconds<0||seconds>5999)throw new RangeError('MM:SS');
    this.cancelAlarm();
    this.left=seconds*1000;
    this.deadline=null;
  }
}

export function timecode(seconds:number){
  const two=(n:number)=>String(n).padStart(2,'0');
  return two(Math.floor(seconds/60))+':'+two(seconds%60);
}

export function parseTimecode(text:string){
  if(!/^\d{1,2}:[0-5]\d$/.test(text))return;
  return Number(text.split(':')[0])*60+Number(text.slice(-2));
}
