export type Pose='sit'|'loaf'|'sleep'|'run'|'bat'|'pounce';
export const pawClips=['cats-tap','cats-bat','cats-hop','cats-kiss'] as const;
export type PawClip=typeof pawClips[number];
export type Kitten={
  x:number;y:number;fur:string;face:string;dir:number;pose:Pose;
  step:number;lift:number;tilt:number;reach:number;size:number;
};
const cream='#ffe9ba',ginger='#ffac65',white='#fff9df',blue='#a1ded9',grey='#c5c4e1';
const tau=2*Math.PI;
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
function ease(n:number){return n*n*(3-2*n)}

export function chaseAt(t:number,side:number){
  const turn=.32+t*.8+.22*Math.sin(t*1.6);
  const angle=turn+side*(.24+.18*Math.sin(t*.96));
  return {x:210+side*73*Math.cos(angle),y:554+side*97*Math.sin(angle),angle};
}

// Time in seconds. Each group has a separate patch of floor; the two
// receivers and the thread ball share the same contact times.
export function catFrame(t:number){
  const cats:Kitten[]=[];
  function cat(x:number,y:number,fur:string,pose:Pose,dir:number,eyes:string,
               step=0,lift=0,tilt=0,reach=0,size=1){
    const i=cats.length;
    const blink=(t+i*1.27)%(3.93+i*.133)<.135;
    const face='(='+(blink?'-.-':eyes)+'=)';
    cats.push({x,y,fur,pose,dir,face,step,lift,tilt,reach,size});
  }

  // A pair run after each other around the left side of the desk.
  for(const side of [1,-1]){
    const {angle,x,y}=chaseAt(t,side);
    const step=Math.sin(13*t+side);
    cat(x,y,side>0?cream:grey,'run',-side*Math.sign(Math.sin(angle)||1),side>0?'^.^':'o.o',
      step,6*Math.abs(step),.12*side*Math.sin(angle),0,.91);
  }

  // One resting above the rug, and two with a ball of red yarn between them.
  cat(804,468,ginger,'sleep',1,'-.-',0,0,0,0,.92);
  const pass=t/2.1+.32,leg=Math.floor(pass),u=pass-leg;
  const dir=leg%2===0?1:-1;
  const progress=clamp((u-.085)/.78);
  const roll=1-(1-progress)**1.55;
  const arc=Math.sin(Math.PI*progress);
  const ball={x:800+dir*(roll-.5)*380,y:572-arc*18,dir,
    height:Math.abs(Math.sin(tau*progress))*arc*22,spin:dir*(roll-.5)*11,
    moving:progress>0&&progress<1};
  for(const side of [1,-1]){
    const stretch=side===dir?1-ease(clamp((u-.085)/.24)):ease(clamp((u-.7)/.25));
    cat(800-side*(291-stretch*16),559+stretch*4,side===1?white:blue,
      'bat',side,side===dir&&u<.32?'>.<':'o.o',0,0,side*(stretch*.11-.03),stretch);
  }

  // Two kittens meet, touch noses, hold, then step apart.
  const cuddle=ease(clamp((Math.sin(t*.89-.7)+.65)/1.36));
  for(const side of [1,-1]){
    cat(800-side*(160-cuddle*109),648+side*4,side>0?grey:cream,'loaf',side,
      cuddle>.9?'^.^':'o.o',Math.sin(t*9)*Math.sin(cuddle*Math.PI),0,side*cuddle*.095);
  }

  // A moth flits between the two cats on the far side. Only the cat below
  // the moth crouches and springs; its shadow stays on the floor.
  const fly=t*1.7;
  const moth={x:1391+Math.sin(fly*1.81)*47,y:548+Math.sin(fly)*43};
  const leap=Math.pow(Math.max(0,Math.cos(fly-1.42)),5);
  cat(1384+Math.sin(fly)*24,450,cream,'sit',Math.sin(fly)>0?1:-1,'o.o',0,0,.12*Math.sin(fly*1.8));
  cat(1390+Math.sin(fly*1.81-.3)*42,666,ginger,'pounce',Math.sin(fly)>0?1:-1,
    leap>.5?'>.<':'^.^',Math.sin(fly*5),38*leap,.08*Math.sin(fly),leap);

  cat(207,260,blue,'sit',1,'^.^',0,0,.06*Math.sin(t*1.3),0,.72);
  cat(1375,270,white,'loaf',-1,'-.-',0,0,.035*Math.sin(t*1.4),0,.83);
  cat(795,795,white,'sleep',-1,'-.-',0,0,0,0,.92);
  return {cats,ball,moth,cuddle};
}

// Edges on the same frame as the animation. A hidden or still room has
// no ticks, so a long pause cannot leave a backlog of effects to play.
export function pawContacts(before:ReturnType<typeof catFrame>,now:ReturnType<typeof catFrame>,
                           play:(clip:PawClip,level:number,pan:number,pitch:number)=>void){
  if(!before.ball.moving&&now.ball.moving)
    play('cats-bat',.12,-now.ball.dir*.24,now.ball.dir>0?1.07:.94);
  if(before.cuddle<.86&&now.cuddle>=.86)play('cats-kiss',.092,0,1.04);
  const height=(s:typeof now)=>s.cats.find(c=>c.pose==='pounce')!.lift;
  if(height(before)>1.5&&height(now)<=1.5)play('cats-hop',.095,.55,.96);
}
