// Display-only signal model. The command bus owns the frequency check.
// Use a stable profile for each pair, including mistuned channels. Time moves
// the samples through the scope without redrawing unrelated random frames.
export type Reception='idle'|'search'|'noise'|'tuned';
export type RadioBand='AM'|'FM';
export const TUNING_MS=1000;
export const BINS=324;
export const INITIAL_CHANNEL='1930,106.1';
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
function hash(n:number){
  n=Math.imul(n^(n>>>16),0x7feb352d);
  n=Math.imul(n^(n>>>15),0x846ca68b);
  return ((n^(n>>>16))>>>0)/4294967296;
}
function seed(s:string){
  let n=17;
  for(const c of s)n=Math.imul(n,31)+c.codePointAt(0)!|0;
  return n;
}

export class RadioSignal {
  readonly waveform=new Float32Array(BINS);
  readonly spectrum=new Float32Array(BINS);
  private readonly carriers=new Float32Array(BINS);
  private channel='';
  private mode?:Reception;
  private salt=0;
  // Keep the original AM inscription and the authored default FM station.
  private band?:RadioBand;
  am=INITIAL_CHANNEL.split(',')[0];
  fm=INITIAL_CHANNEL.split(',')[1];
  cursor=.5;
  private tune(channel:string,mode:Reception,band?:RadioBand){
    this.channel=channel;
    this.mode=mode;
    this.band=band;
    [this.am,this.fm]=(channel||INITIAL_CHANNEL).split(',');
    this.salt=seed(band?band+(band==='AM'?this.am:this.fm):this.am+','+this.fm);
    const a=this.salt,b=this.salt+97;
    this.cursor=mode==='tuned'?.5:.12+.76*hash(this.salt);
    this.carriers.fill(0);
    // Narrow and broad sidebands give the two dials distinct signatures.
    const peak=(x:number,width:number,gain:number)=>{
      for(let i=0;i<BINS;i++){
        const d=(i-x*(BINS-1))/width;
        this.carriers[i]+=gain/(1+d*d);
      }
    };
    for(let i=0;i<7;i++){
      peak(hash(a+i),1.1+hash(a+i+70),.12+.46*hash(a+i+43));
      peak(hash(b+i),2+hash(b+i+30)*6,.07+.28*hash(b+i+77));
    }
    peak(this.cursor,mode==='tuned'?4:2,mode==='tuned'?.91:.64);
  }

  sample(tick:number,channel:string,mode:Reception,band?:RadioBand){
    if(channel!==this.channel||mode!==this.mode||band!==this.band)this.tune(channel,mode,band);
    const lock=mode==='tuned',noise=mode==='noise',search=mode==='search';
    const phase=hash(this.salt)*Math.PI*2;
    const floor=lock?.035:noise?.19:.10;
    // Four samples enter at the right each tick. The rest are exactly
    // the same samples seen four columns further right in the last frame.
    for(let i=0;i<BINS;i++){
      const x=i+tick*4;
      const env=.19+.45*Math.pow(Math.sin(.037*x+phase),4)+.32*Math.pow(Math.cos(.081*x),8);
      const signal=.65*Math.sin(x*(.45+phase*.1))+.35*Math.sin(.24*x+Math.sin(x*.085));
      const air=hash(this.salt+x)*2-1;
      const amplitude=lock?env*signal:env*(air*.95+.32*signal)+(noise?.27:.08)*air;
      this.waveform[i]=Math.max(-1,Math.min(1,amplitude));
      const scatter=hash(this.salt+i+tick*BINS);
      const fade=.8+.14*Math.sin(tick*.28+i*.11+phase)+.06*Math.cos(tick*.55-i*.21);
      const power=this.carriers[i]*fade*(noise?.62:1);
      this.spectrum[i]=clamp(floor*(.4+scatter*1.55)+power+(search?.15*scatter:0));
    }
    if(search)this.cursor=.5-.46*Math.cos(tick*.132);
  }
}
