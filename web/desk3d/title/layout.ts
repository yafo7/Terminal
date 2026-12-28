import actions from '../menu-words.json' with {type:'json'};

export const desks=['room','lab','studio'] as const;
export type Desk=typeof desks[number];
export type ScreenStyle='cat'|'text';
export const ink={room:'#ffcc63',lab:'#72ceff',studio:'#fff8ed'};
// Bind each credit to its hardware even when the machines trade places.
export const credits={room:'yafo',lab:'777',studio:'present'} as const;
export const idleLine=desks.map(id=>credits[id]).join(' ');
export {actions};

export function menuStudy(paused:boolean){
  return {motion:'orbit',screen:'cat',words:paused?actions.sleep:actions.cleared,tempo:paused?.53:1} as const;
}

export function titleStudy(params:URLSearchParams){
  const motion=params.get('motion')==='free'?'free':'orbit';
  const screen:ScreenStyle=params.get('screen')==='text'?'text':'cat';
  return {...menuStudy(params.get('mode')==='sleep'),motion,screen} as const;
}

export class Spring {
  value=0;
  speed=0;

  follow(target:number,dt:number,rate:number,still=false){
    const gap=this.value-target;
    const slope=this.speed+rate*gap;
    const decay=Math.exp(-rate*dt);
    this.value=target+(gap+slope*dt)*decay;
    this.speed=(this.speed-slope*rate*dt)*decay;
    if(still||Math.abs(this.value-target)<.0001&&Math.abs(this.speed)<.001){
      this.value=target;
      this.speed=0;
    }
    return this.value;
  }
}

export const eye=6;
export const clamp=(x:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,x));
export type Point={x:number;y:number};
export type Layout=ReturnType<typeof framing>;

export function framing(width:number,height:number){
  const w=Math.max(1,width),h=Math.max(1,height);
  const span=Math.min(w,h*1.94);
  const portrait=clamp((1.42-w/h)/.73,0,1);
  const lens=Math.max(span*1.36,h*1.08);
  const initial=(u:number,v:number,s:number)=>({x:w*.5+u*span,y:v*h,width:s*span});
  return {
    w,h,span,portrait,lens,cy:h*.5,
    home:{
      room:initial(-.309+.083*portrait,.38-.168*portrait,.193+.171*portrait),
      lab:initial(.008*(1-portrait),.583-.08*portrait,.164+.16*portrait),
      studio:initial(.305-.055*portrait,.382+.392*portrait,.118+.12*portrait)
    }
  };
}
