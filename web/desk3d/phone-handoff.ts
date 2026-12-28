import { PUZZLE_CONFIG as puzzle } from './puzzleConfig.ts';

export type PhoneRole=keyof typeof puzzle.phoneLineMs;

/** The outgoing handset, signal cut and incoming CRT run on different frames.
 * Wait for each line's actual playback and the same minimum time if muted. */
export class PhoneHandoff {
  private readonly dialledAt:number;
  readonly outbound:boolean;
  private raisedAt?:number;
  private audio?:Promise<void>;
  private speaking?:PhoneRole;
  private until=0;
  arrived=false;

  constructor(now:number,outbound:boolean){
    this.dialledAt=now;
    this.outbound=outbound;
  }

  waitFor(tail?:Promise<void>){
    this.audio=tail;
    if(!tail)return;
    const clear=()=>{if(this.audio===tail)this.audio=undefined};
    void tail.then(clear,clear);
  }

  private finished(role:PhoneRole,now:number,say:(role:PhoneRole)=>Promise<void>|undefined){
    if(this.speaking!==role){
      this.speaking=role;
      this.until=now+puzzle.phoneLineMs[role];
      this.waitFor(say(role));
    }
    return !this.audio&&now>=this.until;
  }

  canLeave(now:number,raised:boolean,say:(role:PhoneRole)=>Promise<void>|undefined){
    if(raised)this.raisedAt??=now;
    if(this.raisedAt===undefined||now-this.raisedAt<460||this.audio)return false;
    if(now-this.dialledAt<(this.outbound?puzzle.phoneDialMs:820))return false;
    return this.finished(this.outbound?'investigator':'researcher-return',now,say);
  }

  settle(now:number,say:(role:PhoneRole)=>Promise<void>|undefined){
    if(!this.arrived)return false;
    if(this.outbound)return this.finished('researcher',now,say);
    return this.finished('investigator-return',now,say);
  }
}
