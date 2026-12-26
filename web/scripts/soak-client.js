// Test-only Vite module. Feed commands through the native input and wait for
// the same camera, animation and answer locks used by the interactive build.
import * as T from 'three';
import {lessons} from '/opening.ts';
import {PUZZLE_CONFIG as p} from '/puzzleConfig.ts';
const params=new URLSearchParams(location.search),mode=params.get('mode');
const start=performance.now(),tick=()=>new Promise(r=>requestAnimationFrame(r));
const report=(event,details={})=>fetch(location.pathname+'/report',{method:'POST',
  body:JSON.stringify({event,ms:Math.round(performance.now()-start),...details})});
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
const errors=[];
addEventListener('error',e=>errors.push(e.message));
addEventListener('unhandledrejection',e=>errors.push(String(e.reason)));
const canvas=document.querySelector('#stage canvas');
canvas.addEventListener('webglcontextlost',()=>errors.push('WebGL context lost'));
async function run(){
  if(mode==='lifecycle'){
    const {loadStage}=await import('/stage.ts');
    const {finish}=await import('/optics.ts');
    const {TerminalScreen}=await import('/terminal-screen.ts');
    const {labDesk,inRoom}=await import('/shots.ts');
    const renderer=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});
    renderer.setClearColor(0,0);
    const clock={value:4},post=finish(renderer,clock);
    const width=Number(params.get('width')),height=Math.round(width*7/16);
    const note=document.createElement('canvas');
    const screens={};
    renderer.setSize(width,height,false);
    post.setSize(width,height);
    const memory=()=>({...renderer.info.memory,programs:renderer.info.programs.length});
    let baseline;
    const leaks=[];
    for(let n=0;n<Number(params.get('count'));n++){
      for(const id of [0,2,4,5,1,3]){
        const room=inRoom(id)?'Room':labDesk(id)?'Lab':'Studio';
        const screen=screens[room]??=new TerminalScreen(()=>true,room);
        screen.paint(3250,true,'(=^.^=)');
        const then=performance.now();
        const stage=await loadStage(renderer,id,clock,screen.bitmap,note);
        stage.shelf?.enterWall();
        for(let i=0;i<12;i++){
          stage.frame(Math.sin(i)*.15,Math.sin(i*.7)*.08+.04,1,0,0,id===1?1:0);
          post.render(stage,true);
          await tick();
        }
        const peak=memory();
        stage.dispose();
        renderer.renderLists.dispose();
        if(errors.length||renderer.getContext().getError())throw Error(errors.join(' ')||'GL error');
        const idle=memory();
        await report('release',{n,id,peak,idle,elapsed:Math.round(performance.now()-then)});
      }
      const after=memory();
      baseline??=after;
      if(after.geometries>baseline.geometries||after.textures>baseline.textures||after.programs>baseline.programs)
        leaks.push({n,...after});
    }
    renderer.dispose();
    check(!leaks.length,'Resource growth '+JSON.stringify(leaks));
    return {baseline};
  }
  if(mode==='motion'||mode==='linear'){
    const {checkMotion}=await import('/motion-check.js');
    const frames=await checkMotion(canvas,Number(params.get('width')),line=>report('view',{line}),mode==='linear');
    return {frames};
  }
  const {inspectTest:get}=await import('/main.ts');
  const frames=[],walks=[];
  let last;
  function sample(t){
    if(last&&t-last>200)void report('stall',{duration:Math.round(t-last),cwd:get().sceneBus.cwd,view:get().current,loading:get().busy,walk:!!get().walk});
    if(last)(get().walk?walks:frames).push(t-last);
    last=t;
    requestAnimationFrame(sample);
  }
  requestAnimationFrame(sample);
  function stats(queue){
    const n=queue.length;
    if(!n)return;
    queue.sort((a,b)=>a-b);
    const percentile=p=>Math.round(queue[Math.floor(p*(n-1))]*10)/10;
    const value={n,p50:percentile(.5),p95:percentile(.95),p99:percentile(.99),max:percentile(1)};
    queue.length=0;
    return value;
  }
  const sampleInfo=event=>{
    const {renderer,sceneBus,countdown}=get(),info=renderer.info;
    return report(event,{cwd:sceneBus.cwd,remaining:countdown?.remaining,
      viewport:[canvas.width,canvas.height],textures:info.memory.textures,geometries:info.memory.geometries,
      programs:info.programs.length,heapMiB:Math.round((performance.memory?.usedJSHeapSize||0)/1048576),
      frames:stats(frames),walk:stats(walks)});
  };
  const until=async (cond,limit=30000)=>{
    const begin=performance.now();
    do{
      await tick();
      if(errors.length)throw Error(errors.join('; '));
      if(cond(get()))return;
    }while(performance.now()-begin<limit);
    const s=get();
    throw Error('Timeout '+JSON.stringify({cwd:s.sceneBus.cwd,view:s.current,requested:s.requested,
      pending:s.sceneBus.awaitingAnswer,phase:s.opening?.phase,focus:s.terminal.capturing,locked:s.terminal.waiting,
      progress:document.querySelector('#status').textContent}));
  };
  const settled=s=>s.stage&&s.current===s.requested&&!s.busy&&!s.waitingForProps&&!s.walk&&!s.stage.shelf?.moving;
  const idle=s=>settled(s)&&!s.terminal.waiting;
  async function press(){
    const {stage}=get(),cell=stage.shelf.computerCell,rect=canvas.getBoundingClientRect();
    const point=cell.getWorldPosition(new T.Vector3());point.y+=cell.userData.clear_height/2;point.project(stage.camera);
    canvas.onpointerup({pointerId:-1,clientX:rect.left+(point.x+1)*rect.width/2,clientY:rect.top+(1-point.y)*rect.height/2});
    await until(idle);
    check(!stage.shelf.wide,'Computer bay click missed');
  }
  async function command(line){
    await until(idle);
    if(get().stage.shelf?.wide)await press();
    if(!get().terminal.capturing){
      window.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
      await until(s=>idle(s)&&s.terminal.capturing);
    }
    const el=document.getElementById('command-'+get().sceneBus.cwd.split(':')[0]);
    check(el&&!el.readOnly,'No input for '+line);
    const closingAlbum=line==='q'&&get().sceneBus.cwd==='Room:/fileroom/cb4-1'&&get().sceneProps.viewing;
    el.value=line;
    el.dispatchEvent(new Event('input',{bubbles:true}));
    el.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
    if(closingAlbum){
      check(el.readOnly,'Album closing exposed an unlocked input before the next frame');
      el.value='cd sketchbook';
      el.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
      check(get().sceneBus.cwd==='Room:/fileroom/cb4-1','Second Enter skipped the album return');
      el.value='';
      await report('lock',{closingAlbum:true});
    }
    await tick();
    await report('command',{line,cwd:get().sceneBus.cwd,view:get().current});
  }
  async function send(...commands){for(const line of commands)await command(line)}
  const cwd=path=>check(get().sceneBus.cwd===path,'Expected '+path+', saw '+get().sceneBus.cwd);
  await until(idle);
  const original=JSON.stringify(get().storage.snapshot.files);
  await sampleInfo('start');
  if(mode==='cycles'){
    for(let n=0;n<Number(params.get('count'));n++){
      await send('cd workbench','cd /bookshelf','mount computer','cd x02-y02','cd cb2-2','cd /');
      await until(idle);cwd('Lab:/');await sampleInfo('roundtrip');
    }
    return {};
  }
  check(get().opening?.phase==='tutorial','Missing tutorial');
  await send(...lessons.map(l=>l.command));
  await until(s=>s.opening.phase==='ringing');
  check(!get().countdown.running,'Early countdown');
  await command('run phone');
  check(!get().countdown.running,'Clock started before the speech');
  await until(s=>s.opening.phase==='playing');
  const began=performance.now();
  check(get().countdown.running&&get().countdown.remaining===p.durationSeconds,'Expected full countdown');
  await sampleInfo('playing');
  await send('cat card','q','run phone',p.labPhone);
  cwd('Lab:/');
  if(mode==='timeout')await send('echo 82460 > note');
  await send('cd bookshelf','mount computer','cd x02-y02','cd box','mv key ../cb2-2');
  await until(idle);
  const drawer='Room:/fileroom/cb2-2';
  check('key.obj' in get().storage.snapshot.files[drawer],'Missing shared key');
  await sampleInfo('key');
  if(mode==='timeout'){
    await send('cd ..','cd cb2-2','cd /workbench','cd /');
    await until(idle);
    for(const left of [330,240,150,60]){
      await until(s=>s.countdown.remaining<=left,120000);
      await send('cd workbench','cd /bookshelf','mount computer','cd x02-y02','cd cb2-2');
      if(left>60)await send('cd /');
      await until(idle);await sampleInfo('timeout-check');
    }
    await until(s=>s.ended,90000);
    check(JSON.stringify(get().storage.snapshot.files)===original,'Files differ after timeout');
    check(!localStorage.getItem(p.clearedKey),'Timeout marked as victory');
    check(!get().countdown.running&&get().countdown.remaining===0,'Clock did not expire');
    return {elapsed:Math.round(performance.now()-began),revision:get().storage.snapshot.revision};
  }
  await send('cd /','run phone',p.roomPhone,'cd fileroom/cb2-2','run key','cd /fileroom/cb3-2/diary','cat 1225','q');
  cwd('Room:/fileroom/cb3-2/diary');
  await send('cat /fileroom/cb4-2/20c_broadcast','q','cd /','run phone',p.labPhone);
  await send('run radio',p.targetRadioChannel,'run mic',p.targetMicPhrase);
  await until(idle);cwd('Studio:/');await sampleInfo('studio');
  const archiveInput=document.getElementById('command-Room');
  let lockedOnArrival;
  // A frame-by-frame driver usually misses the input handoff microtask.
  const observer=new MutationObserver(()=>{
    if(!archiveInput.disabled&&lockedOnArrival===undefined)lockedOnArrival=archiveInput.readOnly;
  });
  observer.observe(archiveInput,{attributes:true,attributeFilter:['disabled']});
  await send('cd diary','cat '+p.dreamDiaryName,'q','run easel',p.dreamDiaryName,
    'cd /easel','mv dream /sketchbook','cd /sketchbook','cat dream','q','cat easel','n','cat easel','y');
  await until(idle);cwd('Room:/fileroom/cb4-1');await sampleInfo('painting');
  observer.disconnect();
  check(lockedOnArrival===true,'Premature keyboard release on arrival');
  await send('q','cd sketchbook','mv dream.png /fileroom/cb2-2');
  await until(idle);
  check(p.dreamPaintingFile in get().storage.snapshot.files[drawer],'Missing transferred painting');
  await send('cd /','run phone',p.labPhone,'cd /bookshelf','mount computer','cd x02-y02','cd cb2-2',
    'mv dream.png /workbench/drafting-board','cd /workbench/drafting-board','run board','dream.png');
  await until(s=>s.sceneBus.revealingCode);
  await sampleInfo('print');
  await send('q','cd /bookshelf','mount computer','cd x07-y03','cat 4','q','cd /','run phone',p.roomPhone);
  cwd('Room:/');
  await send(p.finalDeleteCommand+' '+p.finalDeleteAddress);
  await until(s=>s.ended);
  check(localStorage.getItem(p.clearedKey)==='true','Finish flag missing');
  await sampleInfo('ending');
  return {elapsed:Math.round(performance.now()-began)};
}
try{await report('pass',{...await run(),done:true})}
catch(e){await report('fail',{done:true,error:e.stack||String(e)})}
