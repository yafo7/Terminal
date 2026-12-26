import * as T from 'three';
import {bayIn,bayName,inBinder,inShelfDrawer} from './shelf-path.ts';
import {angle,present,slide,type Motion} from './prop-motion.ts';

type Shot={eye:T.Vector3,side:number,carry:number,box:number,drawer:number};
type Leg={from:Shot,to:Shot,start:number,duration:number};
const ease=(t:number)=>T.MathUtils.smootherstep(t,0,1);
const wallTravelMs=1760;

// Scene 15 looks down world +X. World +Z is screen right. A Bay's pivot
// marks its floor, not the centre of its contents (some bays have no books).
export class BookshelfView {
  private readonly bays=new Map<string,T.Vector3>();
  private readonly computer:T.Object3D;
  readonly computerCell?:T.Object3D;
  private readonly rest:T.Vector3;
  private readonly rotation:T.Quaternion;
  private readonly centerOffset:T.Vector3;
  private readonly home:Shot;
  private readonly overview:Shot;
  private readonly pickPlane=new T.Plane(new T.Vector3(1,0,0));
  private readonly pickRay=new T.Raycaster();
  private readonly pointer=new T.Vector2();
  private readonly hit=new T.Vector3();
  private readonly transit:Shot={eye:new T.Vector3(),side:0,carry:0,box:0,drawer:0};
  private readonly computerBay:string;
  private readonly widthAtUnit:number;
  private readonly heldDepth:number;
  private readonly lens:T.Quaternion;
  private readonly front:number;
  private readonly size:T.Vector3;
  private readonly offset=new T.Vector3();
  private readonly tilt=new T.Quaternion();
  private readonly up=new T.Vector3(0,1,0);
  private legs:Leg[]=[];
  private shot:Shot;
  private target?:string;
  private carrying=false;
  private binder?:{body:T.Object3D,lid:T.Object3D,light:()=>()=>void};
  private inspection?:{pose:Motion,restore:()=>void};
  private drawer?:Motion;
  onDrawer?:(opening:boolean)=>void;
  bindDrawer(part:T.Object3D){
    this.drawer=slide(part);
  }
  onBinder?:(opening:boolean)=>void;
  bindBox(body:T.Object3D,light:()=>()=>void){
    const lid=body.children.find(c=>c.userData.interaction==='hinge'||/^Binder[ _]lid$/.test(c.name));
    if(lid)this.binder={body,lid,light};
  }
  get boxOpen(){return this.shot.box>0}
  private get destination(){return this.legs.at(-1)?.to??this.shot}
  private showBox(open:boolean,now:number){
    if(!this.binder||this.destination.box===Number(open))return;
    this.fly({...this.destination,box:Number(open)},now,1960);
  }
  private showDrawer(open:boolean,now:number){
    if(!this.drawer||this.destination.drawer===Number(open))return;
    this.fly({...this.destination,drawer:Number(open)},now,650);
  }
  private frameBox(camera:T.PerspectiveCamera){
    const {box,side}=this.shot;
    if(!box){
      if(this.inspection){
        this.inspection.pose(0);
        this.inspection.restore();
        this.inspection=undefined;
      }
      return;
    }
    if(!this.inspection&&this.binder){
      const {body,lid,light}=this.binder;
      const closed=lid.rotation.x;
      const hinge=(t:number)=>{lid.rotation.x=closed+t*(lid.userData.open_radians??2.18)};
      // Rotate the local X hinge upright so the lid opens to the right,
      // leaving the brass key facing the viewer alongside the terminal.
      const orientation=angle('z',1.55).multiply(angle('x',2.04));
      const lens=camera.clone();
      if(!side)this.binderLens(lens,1);
      const pose=present(body,lens,orientation,hinge,true,.74,true,0,-side*.48,'box');
      this.inspection={pose,restore:light()};
    }
    this.inspection?.pose(box);
  }

  constructor(model:T.Object3D,computer:T.Object3D,camera:T.PerspectiveCamera){
    this.computer=computer;
    this.rest=computer.position.clone();
    this.rotation=computer.quaternion.clone();
    this.lens=camera.quaternion.clone();
    this.computerBay=bayName(computer.userData.column,computer.userData.row);
    let computerCell:T.Object3D|undefined;
    model.traverse(o=>{
      const {column,row,clear_width,clear_height}=o.userData;
      if(!clear_width||!clear_height)return;
      const center=o.getWorldPosition(new T.Vector3());
      center.y+=clear_height/2;
      const name=bayName(column,row);
      this.bays.set(name,center);
      if(name===this.computerBay)computerCell=o;
    });
    this.computerCell=computerCell;
    const bounds=new T.Box3().setFromObject(computer,true);
    const center=bounds.getCenter(new T.Vector3());
    this.front=bounds.min.x;
    this.size=bounds.getSize(new T.Vector3());
    this.centerOffset=center.clone().sub(this.rest);
    const heightAtUnit=2*Math.tan(T.MathUtils.degToRad(camera.fov/2));
    this.widthAtUnit=heightAtUnit*camera.aspect;
    this.heldDepth=Math.max(this.size.y/(.84*heightAtUnit),this.size.z/(.44*this.widthAtUnit));
    center.x=this.front-this.size.y/(.82*heightAtUnit);
    // A clear reading lane beside the glass even without mount.
    center.z+=this.size.z*.495;
    this.home={eye:center,side:0,carry:0,box:0,drawer:0};
    this.overview={...this.home,eye:camera.position.clone()};
    this.pickPlane.constant=-this.front;
    this.shot=this.home;
  }
  // The wide lens is the shared landing for both directions of a room walk.
  // Inside the wall, umount and parent directories still dock at the CRT.
  enterWall(){
    this.reset();
    this.shot=this.overview;
  }
  get wide(){return this.shot===this.overview&&!this.moving}
  get wideEye(){return this.overview.eye}
  hitComputerBay(camera:T.PerspectiveCamera,x:number,y:number){
    if(!this.wide||!this.computerCell)return false;
    this.pickRay.setFromCamera(this.pointer.set(2*x-1,1-2*y),camera);
    if(!this.pickRay.ray.intersectPlane(this.pickPlane,this.hit))return false;
    const c=this.bays.get(this.computerBay)!;
    const {clear_width,clear_height}=this.computerCell.userData;
    return Math.abs(this.hit.z-c.z)<=clear_width/2&&Math.abs(this.hit.y-c.y)<=clear_height/2;
  }
  approachComputer(now=performance.now(),instant=false){
    if(!this.wide)return;
    if(instant)this.shot=this.home;
    else this.fly(this.home,now,wallTravelMs);
  }
  leaveWall(now=performance.now(),instant=false){
    if(instant){this.enterWall();return}
    if(this.destination===this.overview)return;
    this.putBack(now,true);
    this.target=undefined;
    this.fly(this.overview,now,wallTravelMs);
  }
  get mounted(){return this.carrying}
  get moving(){return this.legs.length>0}
  get away(){return !this.carrying&&!this.moving&&!!this.target&&this.target!==this.computerBay}
  get readingPosition(){return this.mounted?-this.shot.side*.47:this.away?0:.48}

  private framing(name:string|undefined,held:boolean,dockSide?:number):Shot{
    const key=name??this.computerBay;
    if(!held&&key===this.computerBay)return this.home;
    const center=this.bays.get(key);
    if(!center)return this.home;
    const side=held?(dockSide??(Number(key.slice(1,3))<=4?-1:1)):0;
    // Allow the extended x02 drawer to clear the back of the computer.
    const filing=key===bayName(2,2);
    const drawerView=!held&&filing;
    // Leave room for the outermost spines during the straight first pull.
    // Only back up in the computer bay, keeping the lateral offset fixed.
    const width=held?(filing?1.26:1.30):drawerView?.795:.78;
    const clearance=held&&key===this.computerBay?.16:0;
    const eye=new T.Vector3(this.front-(width+clearance)/this.widthAtUnit,center.y+(drawerView?.008:0),center.z+side*width*.233);
    return {eye,side,carry:held?1:0,box:0,drawer:0};
  }
  private fly(to:Shot,now:number,duration=0){
    const previous=this.legs.at(-1);
    const from=previous?.to??this.shot;
    const distance=from.eye.distanceTo(to.eye);
    if(distance<1e-6&&from.carry===to.carry&&from.side===to.side&&from.box===to.box&&from.drawer===to.drawer)return;
    this.legs.push({from,to,start:previous?previous.start+previous.duration:now,
      duration:duration||Math.min(1620,690+distance*290)});
  }
  focus(path:string,now=performance.now()){
    const name=bayIn(path);
    const open=inBinder(path),drawer=inShelfDrawer(path);
    const {box:heldBox,drawer:heldDrawer}=this.destination;
    if((heldBox||heldDrawer)&&!this.target&&!this.carrying){
      // Return from the unmounted keyboard to the open object before closing it.
      this.fly({...this.framing(bayName(2,2),false),box:heldBox,drawer:heldDrawer},now);
    }
    if(!open)this.showBox(false,now);
    if(!drawer)this.showDrawer(false,now);
    if(name!==this.target){
      this.target=name;
      this.fly({...this.framing(name,this.carrying),box:this.destination.box,drawer:this.destination.drawer},now);
    }
    // Each sibling owns its motion. A direct cd completes the camera trip
    // and any previous object's return before the next one starts.
    if(open)this.showBox(true,now);
    if(drawer)this.showDrawer(true,now);
  }
  // Enter or the existing keyboard button returns to the physical screen.
  // The shell stays inside the selected bay.
  backToScreen(now=performance.now()){
    if(!this.away)return;
    this.target=undefined;
    this.fly({...this.home,box:this.destination.box,drawer:this.destination.drawer},now);
  }
  mount(path:string,now=performance.now()){
    if(this.carrying)return;
    this.showBox(false,now);
    this.carrying=true;
    this.target=bayIn(path);
    const {drawer}=this.destination;
    this.fly({...this.home,drawer},now);
    const destination=this.framing(this.target,true);
    this.fly({...this.framing(undefined,true,destination.side),drawer},now,1230);
    if(this.target)this.fly({...destination,drawer},now);
    this.showBox(inBinder(path),now);
  }
  putBack(now=performance.now(),leaving=false){
    this.showBox(false,now);
    if(leaving)this.showDrawer(false,now);
    if(!this.carrying)return;
    this.carrying=false;
    this.target=undefined;
    const {side,drawer}=this.destination;
    this.fly({...this.framing(undefined,true,side),drawer},now);
    this.fly({...this.home,drawer},now,1230);
  }
  reset(){
    this.inspection?.pose(0);
    this.inspection?.restore();
    this.inspection=undefined;
    this.drawer?.(0);
    this.legs=[];
    this.carrying=false;
    this.target=undefined;
    this.shot=this.home;
    this.computer.position.copy(this.rest);
    this.computer.quaternion.copy(this.rotation);
    this.computer.updateMatrixWorld(true);
  }
  update(now:number){
    if(!this.moving)return false;
    while(this.legs.length){
      const {from,to,start,duration}=this.legs[0];
      const t=(now-start)/duration;
      if(from.box!==to.box&&this.shot.box===from.box&&t>0)this.onBinder?.(!!to.box);
      if(from.drawer!==to.drawer){
        if(this.shot.drawer===from.drawer&&t>0)this.onDrawer?.(!!to.drawer);
        this.drawer?.(T.MathUtils.lerp(from.drawer,to.drawer,ease(t)));
      }
      if(t>=1){this.shot=to;this.legs.shift();continue}
      const k=ease(t);
      const eye=this.transit.eye.lerpVectors(from.eye,to.eye,k);
      let slide=k;
      if(from===this.overview||to===this.overview){
        // Interpolate apparent size on the same curve in both directions.
        const a=this.front-from.eye.x,b=this.front-to.eye.x;
        const travel=a>0&&b>0&&Math.abs(a-b)>1e-7?(a-a*Math.pow(b/a,k))/(a-b):k;
        eye.lerpVectors(from.eye,to.eye,travel);
      }else if(from.carry===to.carry){
        // Pull away while traversing the shelves, then ease into the bay.
        eye.x-=Math.min(.52,from.eye.distanceTo(to.eye)*.22)*Math.sin(Math.PI*k);
      }else{
        // The lens and computer start tracking sideways together only once
        // the case has started clearing the dividers. Retrace on release.
        const out=(s:number)=>T.MathUtils.smootherstep(s,.32,1);
        slide=to.carry?out(t):1-out(1-t);
        eye.z=T.MathUtils.lerp(from.eye.z,to.eye.z,slide);
      }
      this.shot=this.transit;
      this.shot.side=T.MathUtils.lerp(from.side,to.side,slide);
      this.shot.carry=T.MathUtils.lerp(from.carry,to.carry,k);
      this.shot.drawer=T.MathUtils.lerp(from.drawer,to.drawer,k);
      this.shot.box=T.MathUtils.lerp(from.box,to.box,Math.max(0,t));
      break;
    }
    return true;
  }
  private binderLens(camera:T.PerspectiveCamera,amount:number){
    camera.position.copy(this.shot.eye);
    camera.position.x-=amount*.245/this.widthAtUnit;
    camera.position.y+=amount*.066;
  }
  frame(camera:T.PerspectiveCamera,yaw:number,pitch:number){
    const {eye,side,carry}=this.shot;
    camera.quaternion.copy(this.lens);
    camera.position.copy(eye);
    if(!carry&&this.shot.box>0){
      // Back out to clear the open lid, then ease back into the tight crop.
      const away=T.MathUtils.smoothstep(eye.distanceTo(this.home.eye),0,1);
      this.binderLens(camera,away*ease(Math.min(1,this.shot.box*4)));
    }
    camera.position.z-=yaw*.60;
    camera.position.y+=pitch*.55;
    const obj=this.computer;
    if(carry===0){
      obj.position.copy(this.rest);
      obj.quaternion.copy(this.rotation);
    }else{
      const turn=-side*.045;
      this.tilt.setFromAxisAngle(this.up,turn);
      obj.quaternion.copy(this.rotation).premultiply(this.tilt);
      const center=this.offset.copy(this.centerOffset).applyQuaternion(this.tilt);
      const depth=T.MathUtils.lerp(this.front-this.home.eye.x,this.heldDepth,carry);
      obj.position.x=eye.x+depth+this.size.x/2-center.x-.16*carry*(1-carry);
      obj.position.y=T.MathUtils.lerp(eye.y,camera.position.y,carry)-center.y+.016*Math.sin(Math.PI*carry)**2;
      // At rest the lens looks past the CRT into the reading lane. Preserve
      // that real offset until the pull clears the bay. In a side-to-side
      // traverse the grip stays engaged even as side passes through zero.
      const grip=carry===1?1:Math.abs(side);
      const seated=this.rest.z+this.centerOffset.z-this.home.eye.z;
      obj.position.z=T.MathUtils.lerp(eye.z+seated,camera.position.z,grip)
        +side*this.heldDepth*this.widthAtUnit*.263-center.z;
    }
    obj.updateMatrixWorld(true);
    camera.updateMatrixWorld();
    this.frameBox(camera);
  }
}
