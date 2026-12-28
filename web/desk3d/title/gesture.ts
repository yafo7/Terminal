import type {Desk,Point} from './layout.ts';

// A browser can send a click after a captured drag, even if it traveled
// across the whole screen. Only a short press on the same housing can act.
export class MenuPress {
  readonly id:Desk;
  readonly pointerId:number;
  private start:Point;
  private stamp:number;
  private tolerance:number;
  private dragged=false;

  constructor(id:Desk,point:Point,event:Pick<PointerEvent,'pointerId'|'pointerType'|'timeStamp'>){
    this.id=id;
    this.pointerId=event.pointerId;
    this.start=point;
    this.stamp=event.timeStamp;
    this.tolerance=event.pointerType==='touch'?9:5;
  }

  track(point:Point){
    // Latch the maximum excursion. A trip back to the origin is still a drag.
    if(Math.hypot(point.x-this.start.x,point.y-this.start.y)>=this.tolerance)this.dragged=true;
  }
  release(point:Point,stamp:number,hit?:Desk){
    this.track(point);
    return !this.dragged&&stamp>=this.stamp&&stamp-this.stamp<=460&&hit===this.id;
  }
}
