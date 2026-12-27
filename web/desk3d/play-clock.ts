/** RAF timestamps and starts sampled between frames must share the same
 * timeline. Only menu time is excluded. A hidden tab still uses real time. */
export class PlayClock {
  private offset=0;
  private stoppedAt?:number;
  private readonly source:()=>number;
  constructor(source=()=>performance.now()){this.source=source}
  get paused(){return this.stoppedAt!==undefined}
  now=()=>this.frame(this.source());
  frame(timestamp:number){return (this.stoppedAt??timestamp)-this.offset}
  pause(){
    this.stoppedAt??=this.source();
  }
  resume(){
    if(this.stoppedAt===undefined)return;
    this.offset+=this.source()-this.stoppedAt;
    this.stoppedAt=undefined;
  }
}

export const playClock=new PlayClock();
export const playNow=playClock.now;
