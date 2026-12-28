import { playNow } from './play-clock.ts';
const sleeping='(=-.-=)', awake='(=o.o=)', flat='(=-_-=)', happy='(=^.^=)';
const exitStep=65;
const idleTime=30000;

type Expression={text:string;until:number;kind?:'idle'|'light'|'bill'|'typo'};
type Glyphs={not:boolean;music:boolean};
type Context={lightOff?:boolean;emptyDirectory?:string};

// This controller receives only user, display and clock events. It never
// reads game data, dispatches commands or starts an animation loop of its own.
export class TopBarCatState {
  private now:()=>number;
  private random:()=>number;
  private glyphs:Glyphs;
  private expression?:Expression;
  private waitStart?:number;
  private vinyl=false;
  private reading=false;
  private blinkAt=Infinity;
  private idleAt=Infinity;
  private lampTimes:number[]=[];
  private nextBill=0;
  private errors=0;
  private empties=new Map<string,number>();
  private remaining=Infinity;
  private exit?:{start:number;length:number};

  constructor(glyphs:Glyphs={not:false,music:false},now=()=>playNow(),random=Math.random){
    this.now=now;
    this.random=random;
    this.glyphs=glyphs;
    this.onLoopReset();
  }

  onLoopReset(){
    this.expression=undefined;
    this.exit=undefined;
    this.remaining=Infinity;
    this.waitStart=undefined;
    this.reading=false;
    this.vinyl=false;
    this.errors=0;
    this.lampTimes=[];
    this.nextBill=0;
    this.empties.clear();
    this.idleAt=this.now()+idleTime;
    this.scheduleBlink();
  }
  private scheduleBlink(){
    this.blinkAt=this.now()+12000+this.random()*6000;
  }
  private show(text:string,ms=3000,kind?:Expression['kind']){
    this.expression={text,until:this.now()+ms,kind};
  }
  private get leaving(){return !!this.exit||this.remaining<=20}
  onUserKeyActivity(){
    this.idleAt=this.now()+idleTime;
    if(this.expression?.kind==='idle')this.expression=undefined;
  }
  onReadingChange(reading:boolean){
    if(this.reading===reading)return;
    this.reading=reading;
    this.onUserKeyActivity();
  }
  onWaitLockChange(wait:boolean){
    if(wait===(this.waitStart!==undefined))return;
    this.waitStart=wait?this.now():undefined;
    this.onUserKeyActivity();
  }
  onVinylPlayingChange(playing:boolean){this.vinyl=playing}
  onCountdownTick(seconds:number){
    this.remaining=seconds;
    if(this.leaving)this.expression=undefined;
  }
  // Keep the timed prefix reveal independent of the banner alignment.
  private visibleLength(){
    if(this.exit)return Math.max(0,this.exit.length-Math.floor((this.now()-this.exit.start)/exitStep));
    return Math.max(0,sleeping.length-Math.floor(Math.max(0,20-this.remaining)/2));
  }
  onEndingDeleteTriggered(){
    const length=this.visibleLength();
    this.expression=undefined;
    this.exit={start:this.now(),length};
    return (length+1)*exitStep;
  }

  onCommandError(){
    if(this.leaving)return;
    this.onUserKeyActivity();
    this.lampTimes=[];
    this.errors++;
    this.show(this.errors<3?'(=?.?=)':this.errors===3?'TYPO? (=?.?=)':'...OK '+flat,3000,'typo');
  }
  onCommandSuccess(cmd:string,target='',context:Context={}){
    if(this.leaving)return;
    this.onUserKeyActivity();
    this.errors=0;
    if(this.expression?.kind==='typo')this.expression=undefined;
    const now=this.now();
    if(cmd==='run'&&target==='light'){
      this.lampTimes=this.lampTimes.filter(t=>now-t<=15000);
      this.lampTimes.push(now);
      if(this.lampTimes.length>=3&&now>=this.nextBill){
        this.nextBill=now+12000;
        this.show('POWER BILL +1 '+(this.glyphs.not?'(=¬_¬=)':flat),3000,'bill');
      }else if(this.expression?.kind!=='bill'||now>=this.expression.until){
        if(context.lightOff)this.show(awake,2500,'light');
        else if(this.expression?.kind==='light'&&now<this.expression.until)this.show(awake,1500,'light');
      }
      return;
    }
    this.lampTimes=[];
    if(cmd==='panic')this.show('(=O.O=)!');
    else if(cmd==='cat'&&target==='photo2')this.show(happy);
    else if(cmd==='reverse')this.show('(=?.?=) ♪');
    else if(cmd==='meow'||cmd==='dog')this.show(cmd==='meow'?'meow?':'dog？');
    else if(cmd==='sudo')this.show('NICE TRY ^-^ '+happy);
    else if(cmd==='run'&&target==='keyboard')this.show('LOOK DOWN '+sleeping);
    else if(cmd==='run'&&target==='clock')this.show('(=O.O=)!',2500);
    else if(context.emptyDirectory){
      const key=context.emptyDirectory;
      const next=this.empties.get(key);
      if(next===undefined)this.empties.set(key,now);
      else if(now>=next){
        this.empties.set(key,now+10000);
        this.show('STILL EMPTY '+flat);
      }
    }
  }

  // Called on the existing render tick. No timeout callbacks can outlive a loop.
  update(){
    const now=this.now();
    if(now>=this.blinkAt+300)this.scheduleBlink();
    if(this.expression&&now>=this.expression.until)this.expression=undefined;
    if(this.leaving||this.waitStart!==undefined||this.reading||this.expression)return;
    if(now>=this.idleAt){
      this.show('STILL THERE? '+awake,5000,'idle');
      this.idleAt=now+idleTime;
    }
  }
  // Return only ink plus a single trailing cell, in P0 → P3 order.
  getTopBarText():string{
    if(this.leaving){
      const visible=sleeping.slice(0,this.visibleLength());
      return visible?visible+' ':'';
    }
    const now=this.now();
    if(this.waitStart!==undefined)return sleeping+(Math.floor((now-this.waitStart)/450)%2?'_ ':'~ ');
    if(this.expression&&now<this.expression.until)return this.expression.text+' ';
    if(this.vinyl)return (this.glyphs.music?'♪ ':'~ ')+happy+' ';
    return (now>=this.blinkAt&&now<this.blinkAt+300?awake:sleeping)+' ';
  }
}
