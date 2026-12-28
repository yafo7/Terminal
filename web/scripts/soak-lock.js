// Isolated Vite harness only. Capture actual postprocessed frames before swap.
export async function testLock({get,canvas,check,send,report,until,idle,tick}){
  const {renderer,signal,stage,storage,sceneBus,sceneProps}=get();
  const unit=stage.padlock;
  const box='Lab:/bookshelf/x02-y02/box/key.obj';
  const link='Room:/fileroom/cb2-2',drawer='Room:/fileroom/cb3-2';
  const external=edits=>check(storage.importExternal(storage.snapshot.revision,edits),'Stale scan');
  const held=(dir,name)=>Object.hasOwn(storage.snapshot.files[dir],name);
  const still=s=>idle(s)&&!s.sceneProps.executing;
  check(unit?.closed&&get().current===1,'Expected a locked cabinet');
  const sheet=document.createElement('canvas');
  const w=784,h=343;
  sheet.width=3*w;sheet.height=4*h;
  const ctx=sheet.getContext('2d');
  let slot=-1,start=0,frame=0;
  // Lift, travel, line up, seat, turn, spring, clear the pin, then land.
  const times=[520,930,1460,1880,2210,2390,3010,3650];
  const draw=signal.draw.bind(signal);
  signal.draw=now=>{
    draw(now);
    if(start&&frame<times.length&&now-start>=times[frame])slot=1+frame++;
    if(slot>=0){
      ctx.drawImage(canvas,slot%3*w,Math.floor(slot/3)*h,w,h);
      slot=-1;
    }
  };
  const grab=async i=>{
    slot=i;
    await until(()=>slot===-1);
  };
  const wait=async ms=>{
    const begin=performance.now();
    while(performance.now()-begin<ms)await tick();
  };
  const cues=[],sound=sceneProps.onLockCue;
  let released;
  sceneProps.onLockCue=name=>{
    if(name==='release')check(!sceneBus.current.description,'Success preceded the shackle');
    cues.push(name);sound?.(name);
    if(name==='release')released=sceneBus.current.description;
  };
  await send('cd /fileroom','cd cb3-2');
  for(let i=1;i<=4;i++)for(let j=1;j<=5;j++){
    const code='cb'+i+'-'+j;
    check(stage.interactive.get('drawer:'+code)[0].getObjectByName('Index '+code),'Unlabelled drawer '+code);
  }
  check(sceneBus.cwd==='Room:/fileroom'&&sceneBus.current.lockedBy==='lock.obj','Locked cd leaked or lost lock indicator');
  await wait(450);
  await grab(0);
  external([{type:'remove',path:box},{type:'write',path:link+'/key.obj',text:''}]);
  check(unit.closed&&unit.key.visible&&unit.key.parent===unit.source,'Move confused with deletion');
  await send('cd cb2-2');
  await wait(720);
  start=get().playClock.now();
  await send('run key');
  await until(still);
  const elapsed=Math.round(get().playClock.now()-start);
  start=0;
  await report('unlock',{elapsed,cues,frame});
  check(frame===times.length&&elapsed>=4050,'Incomplete turn');
  check(released&&released===sceneBus.current.description,'Lock message missing after camera returns');
  check(cues.join('/')==='lift/travel/insert/turn/release/land/rest','Missing key contacts');
  check(!held(link,'key.obj')&&held(drawer,'key.obj')&&held(drawer,'lock.obj'),'Wrong inventory');
  check(unit.key.parent===unit.drawer&&unit.lock.parent===unit.drawer&&!unit.closed,'Props did not settle');
  check(stage.camera.view.width===stage.camera.view.fullWidth,'Zoom leak');
  await send('cd ../cb3-2');
  await wait(750);
  await grab(9);
  const pose=obj=>[...obj.position,...obj.quaternion,...obj.scale].join();
  const key=pose(unit.key),lock=pose(unit.lock);
  await send('cat lock.obj');
  await until(still);
  await grab(10);
  await send('q','cat key.obj');
  await until(still);
  await grab(11);
  await report('frames',{data:sheet.toDataURL('image/jpeg',.94).split(',')[1]});
  await send('q');
  await until(still);
  check(pose(unit.key)===key&&pose(unit.lock)===lock,'Inspection drift');
  await send('cd diary','cat 061225','q','cd /fileroom');
  await until(still);
  storage.reset();
  await until(still);
  check(unit.closed&&!unit.key.visible&&!sceneBus.cabinetUnlocked,'Reset failed');
  // A fast Enter after cd must wait for the actual rail. Reset with the
  // key in the cylinder and the camera still pushed in.
  external([{type:'move',path:box,to:link+'/key.obj'}]);
  await send('cd /fileroom/cb2-2','run key');
  await wait(175);
  check(unit.key.parent===unit.source,'Key left through a closed drawer');
  await wait(2590);
  check(stage.camera.view.width<stage.camera.view.fullWidth/2,'Unlock did not frame the lock');
  storage.reset();
  await until(still);
  check(unit.closed&&!unit.key.visible&&unit.key.parent===unit.source,'Interrupted key not restored');
  check(stage.camera.view.width===stage.camera.view.fullWidth,'Interrupted lens not restored');
  check(!sceneBus.cabinetUnlocked&&held(drawer,'lock.obj')&&!held(drawer,'key.obj'),'Stale unlock after reset');
  external([{type:'remove',path:box}]);
  await until(still);
  check(!unit.closed&&!unit.key.visible&&!held(drawer,'key.obj'),'External deletion created a phantom key');
  await send('cd /fileroom/cb3-2');
  check(sceneBus.cwd===drawer,'External removal failed to unlock');
  check(!renderer.getContext().getError(),'WebGL error');
  storage.reset();
  check(unit.closed&&!unit.key.visible,'Second reset failed');
  return {key:true,deletion:true,reset:true,interrupted:true};
}
