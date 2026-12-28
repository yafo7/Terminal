import {catFrame,chaseAt,type Kitten} from './cat-play.ts';
import {Ink,roomSize} from './cat-ink.ts';

export function kitten(p:Ink,cat:Kitten,t:number,i:number){
  const {x,y,pose,step,dir,face,fur,lift,tilt,reach,size}=cat;
  const resting=pose==='sleep'||pose==='loaf';
  const high=pose==='pounce'&&lift>4;
  const breath=Math.sin(t*(resting?2.1:2.8)+i*2.5);
  const tail=Math.sin(t*(resting?1.6:4)+i);
  const floor=resting?18:32;
  p.glow(x,y+floor,77-lift*.34,15,'#080e14ce');
  p.at(x,y-lift,tilt,()=>{
    p.glow(0,0,75,54,'#0b101bea');
    p.c.shadowColor='#060c14';
    p.c.shadowBlur=2;
    p.c.shadowOffsetY=1.6;
    p.at(0,0,0,()=>{
      // The paper-thin tail is drawn before the body. Only the stance is
      // mirrored: the emoticon itself is always printed left to right.
      if(resting){
        p.text(-68,1,tail>.15?'╭╯':'╭╮',fur,12,14);
        p.text(-68,15,'╰───',fur,12,14);
      }else{
        p.at(-35,21,-.28*tail,()=>{
          p.text(-25,-21,tail<-.15?'╭╮':' ╭╯',fur,10,16);
          p.text(-25,-6,'╰──',fur,10,16);
        });
      }
      if(pose==='bat')p.text(31+reach*10,3,'─o',fur,12+reach*7,22);
      if(high){
        p.text(40,-20-18*reach,'╭o',fur,10,20);
        p.text(40,-18*reach,'│',fur,10,19);
      }
    },dir,1);

    if(resting){
      p.text(-42,8,'(_____)',fur,12,25);
      p.text(-24,8,'u  u',fur,12,25);
    }else{
      p.text(-35,6,'(   )',fur,14,28);
      p.text(-20,10+step*3,'∪',fur,13,24);
      p.text(7,10-step*3,'∪',fur,13,24);
      if(pose==='run'||high)p.text(-13,11+step*2,'˙˙',fur,13,20);
    }
    const yy=(resting?0:-4)-breath*1.3;
    p.at(0,yy,0,()=>{
      const ear=pose==='sleep'?-.03:.02*Math.sin(t*3+i);
      p.at(-26,-20,-ear,()=>p.text(-12,-11,'╱╲',fur,12,18));
      p.at(26,-20,ear,()=>p.text(-12,-11,'╱╲',fur,12,18));
      p.text(-14,-22,'──',fur,14,19);
      p.text(-49,-14,face,fur,14,31);
    });
  },size);
  if(pose==='sleep'){
    const drift=(t*.42+i/6)%1;
    p.c.globalAlpha=Math.sin(Math.PI*drift)*.9;
    p.text(x+24+drift*18,y-34-drift*22,drift<.45?'z':'Z',fur,11,24);
    p.c.globalAlpha=1;
  }
}

export function playRoom(p:Ink,t:number){
  const state=catFrame(t);
  const {cats,ball,moth,cuddle}=state;
  p.c.clearRect(0,0,roomSize.w,roomSize.h);
  // A few rising strokes from the warm cup.
  for(let i=0;i<3;i++){
    const rise=(t*.41+.33*i)%1;
    p.c.globalAlpha=.74*Math.sin(Math.PI*rise);
    p.text(1025+i*12+Math.cos(rise*7)*5,145-45*rise,'~','#ffeab7',17,27);
  }
  // Footfalls are planted in the room, not attached to the moving head.
  const beat=Math.PI/13;
  for(const side of [1,-1]){
    const last=Math.floor((t+side/13)/beat);
    for(let k=0;k<5;k++){
      const at=(last-k)*beat-side/13;
      const {x,y,angle}=chaseAt(at,side);
      const foot=(last-k)%2?8:-8;
      p.c.globalAlpha=.45*(1-(t-at)/(5*beat));
      p.at(x+foot*Math.cos(angle),y+foot*Math.sin(angle)+28,angle+(side>0?Math.PI:0),()=>{
        p.text(-6,-6,'···','#ecbc7e',4,9);
        p.text(-4,-1,'●','#ecbc7e',8,13);
      });
    }
  }
  p.c.globalAlpha=1;
  cats.forEach((cat,i)=>kitten(p,cat,t,i));
  if(cuddle>.8){
    p.c.globalAlpha=(cuddle-.8)*5;
    p.text(791,596-24*(cuddle-.8),'♥','#ff8971',18,28);
    p.c.globalAlpha=1;
  }

  p.glow(ball.x,ball.y+12,32,8,'#091118cc');
  const by=ball.y-ball.height;
  if(ball.moving)p.at(ball.x,by,0,()=>{
    p.text(-63,-10,'· ┄─','#cb8057',10,18);
  },ball.dir,1);
  p.at(ball.x,by,ball.spin,()=>{
    p.text(-20,-41.67,'●','#ee6444',40,83.34);
    p.text(-12,-18,'@','#ffdb8a',24,36);
  });
  p.glow(moth.x,moth.y,37,34,'#ffd27242');
  p.at(moth.x,moth.y,.3*Math.cos(t*3),()=>{
    const w=10+6*Math.sin(t*13);
    p.text(-w,-13,'◀▶','#ffc667',w,20);
    p.text(-w*.65,0,'◀▶','#ffe29a',w*.65,13);
    p.text(-5,-15,'i','#fff0c8',10,26);
  });
  return state;
}
