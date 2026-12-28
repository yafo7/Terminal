import {desks,framing,type Desk,type Point,type titleStudy} from './layout.ts';
import {MenuPress} from './gesture.ts';
import {projector} from './projector.ts';

type Study=ReturnType<typeof titleStudy>;
type View=NonNullable<Awaited<ReturnType<typeof projector>>>;
type Display={
  still:()=>boolean;
  busy?:()=>boolean;
  buttons?:Record<Desk,HTMLButtonElement>;
  select?:(id?:Desk)=>void;
  activate?:(id:Desk)=>void;
  keyboard?:Desk;
  preserve?:boolean;
};
const point=(e:PointerEvent)=>({x:e.clientX,y:e.clientY});

// The standalone study and both game menus share the exact same renderer
// and input path. Only the game supplies an activation handler.
export async function createPlayer(study:Study){
  const view=await projector(study);
  if(!view)throw Error('WebGL 2');
  const show=(host:HTMLElement,menu:Study,options:Display)=>mount(view,host,menu,options);
  return Object.assign(show,{dispose:view.dispose});
}

function mount(view:View,host:HTMLElement,menu:Study,options:Display){
  view.configure(menu.words,!options.preserve);
  const {canvas,motion}=view;
  const events=new AbortController(),listen={signal:events.signal};
  const media=matchMedia('(prefers-reduced-motion: reduce)');
  let layout=framing(innerWidth,innerHeight);
  let last=0,queued=0,lastPick=-Infinity;
  let pointer:Point|undefined,press:MenuPress|undefined,selection:Desk|undefined;
  let keyboard=options.keyboard;
  host.append(canvas);

  function cursor(value:'default'|'grab'|'grabbing'|'progress'){
    if(canvas.style.cursor!==value)canvas.style.cursor=value;
    if(host.style.cursor!==value)host.style.cursor=value;
  }

  function wake(){
    if(!listen.signal.aborted&&!view.lost()&&!document.hidden&&!queued)
      queued=requestAnimationFrame(draw);
  }
  function reset(){
    last=0;
    lastPick=-Infinity;
    layout=framing(innerWidth,innerHeight);
    wake();
  }
  function draw(stamp:number){
    queued=0;
    if(listen.signal.aborted||view.lost()||document.hidden)return;
    const still=options.still();
    if(!still&&!motion.active&&last&&stamp-last<15){wake();return}
    const dt=last?Math.min(.065,Math.max(0,(stamp-last)*.001)):0;
    last=stamp;
    view.draw(layout,pointer,dt,still,menu.tempo,keyboard);
    const {selected,holding}=motion;
    if(options.buttons){
      // Keep native focus and accessibility targets on the moving cases.
      // The actual press is always resolved by the visible 3D surface.
      for(const id of desks){
        const {x,y,z}=motion.machines[id];
        const button=options.buttons[id];
        button.style.transform='translate('+x+'px,'+y+'px) translate(-50%,-50%)';
        button.style.zIndex=String(Math.round(10000-z*100));
      }
    }
    if(selection!==selected){
      selection=selected;
      if(!keyboard&&!options.busy?.())options.select?.(selected);
    }
    // A glow can begin just outside the case. Use real mesh hits for grabs.
    if(holding||!pointer||!selected||options.busy?.()){
      cursor(options.busy?.()?'progress':holding?'grabbing':'default');
      lastPick=-Infinity;
    }else if(still||stamp-lastPick>=32){
      lastPick=stamp;
      cursor(view.hit(pointer,layout)?'grab':'default');
    }
    if(!still)wake();
  }

  function cancel(){
    pointer=undefined;
    const id=press?.pointerId;
    press=undefined;
    motion.drop(true);
    cursor('default');
    if(id!==undefined&&canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
    wake();
  }
  function track(e:PointerEvent){
    if(view.lost()||!e.isPrimary||options.busy?.()||press&&press.pointerId!==e.pointerId)return;
    if(e.type==='pointerenter'&&keyboard)return;
    keyboard=undefined;
    pointer=point(e);
    if(press){
      if(e.buttons!==1){cancel();return}
      for(const sample of e.getCoalescedEvents?.()??[])press.track(point(sample));
      press.track(pointer);
      motion.move(pointer,e.timeStamp);
    }
    wake();
  }
  host.addEventListener('pointerenter',track,listen);
  host.addEventListener('pointermove',track,listen);
  host.addEventListener('pointerdown',e=>{
    if(press){cancel();return}
    if(view.lost()||!e.isPrimary||e.button!==0||e.buttons!==1||options.busy?.())return;
    keyboard=undefined;
    pointer=point(e);
    const hit=view.hit(pointer,layout);
    if(!hit){wake();return}
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    press=new MenuPress(hit.id,pointer,e);
    motion.grab(hit.id,pointer,hit.local,e.timeStamp);
    // A cold GPU can still be presenting the first frame. Acknowledge
    // capture immediately, without waiting on another render.
    cursor('grabbing');
    wake();
  },listen);
  host.addEventListener('pointerup',e=>{
    if(!press||press.pointerId!==e.pointerId)return;
    const here=point(e),ended=press,hit=view.hit(here,layout);
    const activate=e.isPrimary&&e.button===0&&!e.buttons&&!options.busy?.()&&
      ended.release(here,e.timeStamp,hit?.id);
    press=undefined;
    motion.move(here,e.timeStamp);
    motion.drop();
    pointer=e.pointerType==='touch'?undefined:here;
    cursor(pointer&&hit?'grab':'default');
    if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);
    wake();
    if(activate)options.activate?.(ended.id);
  },listen);
  host.addEventListener('pointerleave',()=>{
    if(!press){pointer=undefined;wake()}
  },listen);
  function interrupted(e:PointerEvent){if(press?.pointerId===e.pointerId)cancel()}
  host.addEventListener('lostpointercapture',interrupted,listen);
  host.addEventListener('pointercancel',interrupted,listen);
  host.addEventListener('contextmenu',e=>{e.preventDefault();cancel()},listen);
  canvas.addEventListener('webglcontextlost',()=>{
    cancel();
    host.style.cursor='';
    host.dataset.scene='fallback';
  },listen);
  canvas.addEventListener('webglcontextrestored',()=>{
    host.dataset.scene='live';
    reset();
  },listen);
  window.addEventListener('blur',cancel,listen);
  window.addEventListener('resize',()=>{cancel();reset()},listen);
  document.addEventListener('visibilitychange',()=>{cancel();reset()},listen);
  media.addEventListener('change',reset,listen);
  function stop(){
    events.abort();
    cancel();
    cancelAnimationFrame(queued);
    canvas.remove();
    view.suspend();
  }
  host.dataset.scene=view.lost()?'fallback':'live';
  try{draw(performance.now())}
  catch(error){stop();throw error}

  return {
    get pressing(){return !!press},
    cancel,
    focus(id:Desk){
      keyboard=id;
      pointer=undefined;
      wake();
    },
    stop
  };
}

export type Player=Awaited<ReturnType<typeof createPlayer>>;
export type Session=ReturnType<Player>;
