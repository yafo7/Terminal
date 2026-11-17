import { createBody, stepBody, WORLD } from './physics.ts';
import { coastImage, animateCoast, face, locations, type Site } from './coast-art.ts';
import { coast } from '../content/story/coast.ts';

export function mountOutpost(canvas:HTMLCanvasElement,place:number,complete:boolean,rebuilt:boolean,
  flower:boolean,startX:number,interact:(site:Site,x:number)=>void):()=>void {
  canvas.width=WORLD.width;canvas.height=WORLD.height;
  const c=canvas.getContext('2d')!,bg=coastImage(place,complete,rebuilt);
  const sites=Object.entries(locations) as [Site,number][];
  const names={dock:'PC',clue:coast[place].object,resident:coast[place].resident,exit:'路标'};
  let body={...createBody(),x:startX},previous=performance.now(),frame=0,jump=false,stride=0;
  let destination:number|null=null,target:Site|null=null;
  const keys=new Set<string>();
  const near=()=>sites.find(([,x])=>Math.abs(x-body.x-8)<30)?.[0];
  const down=(event:KeyboardEvent)=>{
    if(!['KeyA','KeyD','ArrowLeft','ArrowRight','Space','KeyE','Enter'].includes(event.code))return;
    event.preventDefault();destination=null;target=null;
    if(event.code==='KeyE'||event.code==='Enter'){const site=near();if(site&&!event.repeat)interact(site,body.x);return;}
    if(event.code==='Space'&&!event.repeat)jump=true;
    keys.add(event.code);
  };
  const up=(event:KeyboardEvent)=>{keys.delete(event.code);};
  const clear=()=>{keys.clear();jump=false;destination=null;target=null;};
  const point=(event:PointerEvent)=>{
    canvas.focus();const bounds=canvas.getBoundingClientRect();
    const x=(event.clientX-bounds.left)*800/bounds.width;
    target=sites.find(([,at])=>Math.abs(at-x)<38)?.[0]??null;
    const approach = target === 'resident' ? 30 : 8;
    destination=Math.min(784,Math.max(0,(target?locations[target]:x)-approach));
  };
  canvas.addEventListener('keydown',down);canvas.addEventListener('keyup',up);
  canvas.addEventListener('pointerdown',point);canvas.addEventListener('blur',clear);
  function draw(now:number){
    frame=requestAnimationFrame(draw);
    const dt=Math.min(.05,(now-previous)/1000);previous=now;
    const dx=destination===null?0:destination-body.x;
    if(destination!==null&&Math.abs(dx)<=Math.max(1,dt*200)){body.x=destination;destination=null;
      const site=target;target=null;if(site){interact(site,body.x);return;}}
    const left=keys.has('KeyA')||keys.has('ArrowLeft')||(destination!==null&&dx<0);
    const right=keys.has('KeyD')||keys.has('ArrowRight')||(destination!==null&&dx>0);
    body=stepBody(body,{left,right,jump},dt);jump=false;
    stride=left!==right?stride+dt*15:0;
    c.drawImage(bg,0,0);animateCoast(c,place,complete,now/1000);
    c.save();c.translate(563,181);c.scale(.62,.62);face(c,place);c.restore();
    c.fillStyle=['#bf886c','#849d89','#73877e','#8893a0'][place];c.fillRect(567,203,12,12);
    c.fillStyle='#3b453f';c.fillRect(568,215,3,5);c.fillRect(575,215,3,5);
    const x=Math.round(body.x),y=Math.round(body.y),step=Math.round(Math.sin(stride)*2);
    c.fillStyle='#36433a';c.fillRect(x-3,219,22,2);
    c.fillStyle='#a8b6a4';c.fillRect(x+3+step,y+20,4,4);c.fillRect(x+10-step,y+20,4,4);
    c.fillStyle='#80958c';c.fillRect(x+3,y+12,11,9);c.fillRect(x+1,y+14,2,6);
    c.fillStyle='#d5d6b9';c.fillRect(x,y+2,17,11);c.fillRect(x+2,y,12,2);
    c.fillStyle='#293d38';c.fillRect(x+2,y+4,13,6);
    c.fillStyle=rebuilt?'#d7c591':'#b5efb2';const eye=x+(body.facing>0?7:3);
    c.fillRect(eye,y+6,2,2);c.fillRect(eye+5,y+6,2,2);
    if(flower&&!rebuilt){c.fillStyle='#eee3ce';c.fillRect(x+1,y-2,3,3);}
    c.font='9px monospace';c.textAlign='center';
    for(const [site,at] of sites){
      const label=near()===site?'[E] '+names[site]:'▾';
      const yy=site==='resident'?178:site==='clue'?145:172;
      c.fillStyle='#263731';c.fillText(label,at+1,yy+1);c.fillStyle='#efebcc';c.fillText(label,at,yy);
    }
  }
  draw(previous);
  return ()=>{cancelAnimationFrame(frame);canvas.removeEventListener('keydown',down);canvas.removeEventListener('keyup',up);canvas.removeEventListener('pointerdown',point);canvas.removeEventListener('blur',clear);};
}

