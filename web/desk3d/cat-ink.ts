/** Design pixels. The room is a single orthographic view, including the glass. */
export const roomSize={w:1600,h:900};
export const glass={x:294,y:99,w:342,h:190};
export const catFace='Cat Room Mono';
type Colour=string|CanvasGradient;
type Border='thin'|'round'|'double'|'heavy';
const borders={
  thin:'┌─┐│└┘',round:'╭─╮│╰╯',double:'╔═╗║╚╝',heavy:'┏━┓┃┗┛',
};

export class Ink {
  readonly c:CanvasRenderingContext2D;
  constructor(canvas:HTMLCanvasElement,scale:number){
    canvas.width=Math.round(roomSize.w*scale);
    canvas.height=Math.round(roomSize.h*scale);
    this.c=canvas.getContext('2d')!;
    this.c.scale(canvas.width/roomSize.w,canvas.height/roomSize.h);
    this.c.font='20px "'+catFace+'", Consolas, monospace';
    this.c.fontKerning='none';
  }
  at(x:number,y:number,angle:number,draw:()=>void,sx=1,sy=sx){
    const c=this.c;
    c.save();
    c.translate(x,y);
    if(angle)c.rotate(angle);
    c.scale(sx,sy);
    draw();
    c.restore();
  }
  // Adwaita Mono: 600-unit advance, box drawing spans -285..965 per em.
  // Use the same baseline for punctuation, block shades and the ASCII actors.
  text(x:number,y:number,str:string,ink:Colour,w=8,h=16){
    const c=this.c;
    c.save();
    c.translate(x,y);
    c.scale(w/12,h/25);
    c.fillStyle=ink;
    c.fillText(str,0,19.3);
    c.restore();
  }
  rows(x:number,y:number,lines:string[],ink:Colour,w=8,h=16){
    lines.forEach((line,i)=>this.text(x,y+h*i,line,ink,w,h));
  }
  // Only local colour washes and cast shadows are solid. Edges, highlights,
  // wood grain, line drawings, objects and characters are printed in type.
  wash(x:number,y:number,w:number,h:number,colour:Colour){
    this.c.fillStyle=colour;
    this.c.fillRect(x,y,w,h);
  }
  glow(x:number,y:number,rx:number,ry:number,colour:string){
    this.at(x,y,0,()=>{
      const g=this.c.createRadialGradient(0,0,0,0,0,1);
      g.addColorStop(0,colour);
      g.addColorStop(1,colour.slice(0,7)+'00');
      this.wash(-1,-1,2,2,g);
    },rx,ry);
  }
  box(x:number,y:number,w:number,h:number,edge:Colour,inside?:Colour,style:Border='round',cell=9){
    const [tl,line,tr,side,bl,br]=borders[style];
    const cols=Math.max(3,Math.round(w/cell)),rows=Math.max(2,Math.round(h/(cell*1.55)));
    const cw=w/cols,ch=h/rows;
    if(inside)this.wash(x+cw*.45,y+ch*.45,w-cw*.9,h-ch*.9,inside);
    const rule=line.repeat(cols-2);
    this.text(x,y,tl+rule+tr,edge,cw,ch);
    this.text(x,y+h-ch,bl+rule+br,edge,cw,ch);
    for(let j=1;j<rows-1;j++){
      this.text(x,y+j*ch,side,edge,cw,ch);
      this.text(x+w-cw,y+j*ch,side,edge,cw,ch);
    }
  }
}
