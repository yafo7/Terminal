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
  const key=(name,options={})=>(document.activeElement||window).dispatchEvent(
    new KeyboardEvent('keydown',{key:name,bubbles:true,cancelable:true,...options}));
  const button=id=>document.getElementById(id);
  const page=name=>button('game-menu').open&&button('game-menu').dataset.page===name;
  await import('/entry.ts');
  const terminalCheck=mode==='terminal'?await import('/__terminal.js'):undefined;
  if(terminalCheck&&await terminalCheck.atEntry({p,check,key,page,report}))return {reset:true};
  if(['cycles','album','signal'].includes(mode))check(!button('game-menu').open,'Preview blocked by title');
  else{
    check(page('title')&&!button('command-Room'),'Title did not precede the game');
    check(getComputedStyle(document.querySelector('nav')).display==='none','Hidden game tools still visible');
    if(mode==='controls'){
      if(sessionStorage.getItem('returning')){
        check(!localStorage.getItem(p.clearedKey),'Back to title recorded a victory');
        check(!button('command-Lab'),'Stale command input survived restart');
        button('open-settings').click();
        check(button('volume-music').value==='42','Music preference lost on restart');
        button('settings-back').click();
        await report('home',{restart:true});
      }else{
        key('ArrowDown');key('Enter');
        check(page('settings')&&document.activeElement===button('volume-master'),'Keyboard menu navigation');
        button('volume-music').value=42;
        button('volume-music').dispatchEvent(new Event('input',{bubbles:true}));
        button('toggle-mute').click();
        check(button('toggle-mute').getAttribute('aria-pressed')==='true','Mute did not turn on');
        button('toggle-mute').click();
        if(!button('toggle-motion').disabled){
          button('toggle-motion').click();
          check(button('toggle-motion').getAttribute('aria-pressed')==='true','Reduced motion did not turn on');
          button('toggle-motion').click();
        }
        key('Escape');
        check(page('title')&&document.activeElement===button('open-settings'),'Return from settings');
        await report('title',{options:[...document.querySelectorAll('.menu-options button')].map(el=>el.textContent)});
      }
    }
    button('start-game').click();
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
  const settled=s=>s.stage&&s.current===s.requested&&!s.busy&&!s.waitingForProps&&!s.walk&&!s.signal?.active&&!s.stage.shelf?.moving;
  const idle=s=>settled(s)&&!s.terminal.waiting;
  const mouse=(el,kind,x,y,button=0,buttons=0)=>{
    const EventClass=kind.startsWith('pointer')?PointerEvent:MouseEvent;
    return el.dispatchEvent(new EventClass(kind,{bubbles:true,cancelable:true,clientX:x,clientY:y,button,buttons,pointerId:3,pointerType:'mouse'}));
  };
  const click=(el,x,y,button=0)=>{
    mouse(el,'pointerdown',x,y,button,button===2?2:1);
    mouse(el,'pointerup',x,y,button);
    return mouse(el,button===2?'contextmenu':'click',x,y,button);
  };
  let visits=0;
  async function press(){
    const {stage}=get(),cell=stage.shelf.computerCell,rect=canvas.getBoundingClientRect();
    const point=cell.getWorldPosition(new T.Vector3());point.y+=cell.userData.clear_height/2;point.project(stage.camera);
    const x=rect.left+(point.x+1)*rect.width/2,y=rect.top+(1-point.y)*rect.height/2;
    if(++visits%2===1){
      click(canvas,rect.left+8,rect.top+10);
      click(canvas,x,y,2);
      check(stage.shelf.wide,'The wrong click opened the desk');
      click(canvas,x,y);
    }else{
      check(!key('j'),'Entry key was not consumed');
      check(!key('j',{repeat:true}),'Entry repeat was not consumed');
    }
    await until(idle);
    check(!stage.shelf.wide&&document.activeElement===button('command-Lab'),'Computer approach missed');
    check(button('command-Lab').value==='','Entry key leaked');
    await report('bay',{via:visits%2?'mouse':'key'});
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
    const closingAlbum=line==='q'&&get().sceneBus.cwd==='Room:/fileroom/cb4-1/sketchbook'&&get().sceneProps.viewing;
    el.value=line;
    el.dispatchEvent(new Event('input',{bubbles:true}));
    el.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
    if(closingAlbum){
      check(el.readOnly,'Album closing exposed an unlocked input before the next frame');
      el.value='cd ..';
      el.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
      check(get().sceneBus.cwd==='Room:/fileroom/cb4-1/sketchbook','Second Enter skipped the album return');
      el.value='';
      await report('lock',{closingAlbum:true});
    }
    await tick();
    await report('command',{line,cwd:get().sceneBus.cwd,view:get().current});
  }
  async function send(...commands){for(const line of commands)await command(line)}
  const cwd=path=>check(get().sceneBus.cwd===path,'Expected '+path+', saw '+get().sceneBus.cwd);
  // Check the real geometry, including the trailing cord and the tips of
  // the turning covers. A test of the book's centre alone misses clipping.
  const pageSettled=async (root,minX=-1)=>{
    const matrix=new T.Matrix4(),vp=new T.Matrix4(),v=new T.Vector3();
    await until(s=>{
      const camera=s.stage.camera;
      vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      root.updateWorldMatrix(true,true);
      root.traverseVisible(o=>{
        if(!o.isMesh)return;
        const pos=o.geometry.getAttribute('position');
        matrix.multiplyMatrices(vp,o.matrixWorld);
        for(let i=0;i<pos.count;i++){
          v.fromBufferAttribute(pos,i).applyMatrix4(matrix);
          if(v.x<minX||v.x>1||Math.abs(v.y)>1)throw Error(o.name+' outside book area '+v.toArray());
        }
      });
      return idle(s);
    });
  };
  await until(idle);
  // The three roots arrive over independent fetches. Compare every file and
  // its contents, retaining the authored order inside each directory.
  const inventory=()=>{
    const files=get().storage.snapshot.files;
    return JSON.stringify(Object.keys(files).sort().map(path=>[path,files[path]]));
  };
  const original=inventory();
  await sampleInfo('start');
  if(mode==='signal')return (await import('/__signal.js')).testCuts({get,canvas,p,check,send,report,until,idle,tick});
  if(terminalCheck)await terminalCheck.beforeOpening({get,check,key,report,original,tick});
  if(mode==='album'){
    const {drawing}=await import('/artwork.ts');
    const archive='Room:/fileroom/cb4-1',album=archive+'/sketchbook';
    const book=()=>get().stage.album;
    const checkBook=async (name,closed=false)=>{
      await until(idle);cwd(album);
      const names=get().sceneBus.entries();
      check(names.length===p.portfolio.length&&p.portfolio.every(n=>names.includes(n)),'Archive missing originals');
      check(book().holding&&book().progress===(closed?book().raised:1),'Wrong binding pose before '+name);
      await command('cat '+name);
      await pageSettled(book().insert.parent.parent,.14);
      const image=book().insert.children[0].material.map.image;
      check(book().progress===1&&image&&image===drawing(name),'Incorrect or empty print '+name);
      check(get().sceneProps.openBook===album,'Missing archive session');
      await report('print',{name,names});
    };
    const closeBook=async()=>{
      await command('q');
      await until(idle);cwd(album);
      check(book().progress===book().raised&&!get().sceneProps.viewing,'q must close the book in hand');
      await report('closed-in-hand');
    };
    const exitBook=async()=>{
      await command('cd ..');
      await until(idle);cwd(archive);
      check(!book().holding&&!get().sceneProps.viewing,'Album not returned to drawer');
    };
    // The desk and archive share a GLB. This first read cannot depend on
    // Lab or Studio having already decoded a picture.
    await command('cd '+album);
    await checkBook(p.portfolio[0],true);
    await checkBook(p.portfolio[1]);
    await closeBook();
    await checkBook(p.portfolio[2],true);
    await exitBook();
    await send('cd room','run phone',p.labPhone,'run radio',p.targetRadioChannel,'run mic',p.targetMicPhrase);
    await until(idle);cwd('Studio:/');
    const desk=()=>get().stage.studio;
    await command('cd diary');
    await until(idle);
    const leaves=[];
    get().stage.interactive.get('diary')[0].traverse(o=>{if(o.userData.part==='diary_page')leaves.push(o)});
    const dates=get().sceneBus.studioFiles.diary.map(d=>d.date);
    check(leaves.length>=dates.length&&desk().holding,'Insufficient diary leaves');
    for(const index of [0,dates.length-1,1,1,2]){
      await command('cat '+dates[index]);
      await pageSettled(get().stage.interactive.get('diary')[0]);
      check(get().sceneProps.openBook==='Studio:/diary','Diary closed when turning a page');
      check(leaves.every(o=>Math.abs(o.rotation.z-(o.userData.slot<index?Math.PI:0))<.001),'Wrong diary page '+index);
      await report('diary',{index});
      if(index===dates.length-1&&get().terminal.readingLongText){
        let ink;
        leaves.find(o=>o.userData.slot===index).traverse(o=>{if(o.write)ink=o.material.map});
        const before=ink.version,excerpt=get().terminal.readingExcerpt;
        key('PageDown');
        await until(s=>ink.version>before&&s.terminal.readingExcerpt!==excerpt);
        key('Home',{ctrlKey:true});
        await until(s=>ink.version>before+1&&s.terminal.readingExcerpt===excerpt);
        await report('ink-scroll');
      }
    }
    await command('q');
    await until(idle);cwd('Studio:/diary');
    check(desk().holding&&leaves.every(o=>o.rotation.z===0)&&!get().sceneProps.viewing,'Diary did not close in hand');
    await send('cat '+dates[1],'cd ..');
    await until(idle);cwd('Studio:/');
    check(!desk().holding&&!get().sceneProps.viewing,'Open diary did not return home');
    await send('cd sketchbook','cat '+p.portfolio[2]);
    await until(idle);cwd('Studio:/sketchbook');
    let sheet;
    get().stage.interactive.get('sketchbook')[0].traverse(o=>{
      if(o.userData.part==='folio_sheet')sheet=o.children[0];
    });
    check(sheet?.material.map.image===drawing(p.portfolio[2])&&get().sceneProps.viewing,'Wrong Studio print');
    await report('studio-book');
    for(const name of [p.portfolio[0],p.portfolio[1],p.portfolio[2]]){
      await command('cat '+name);
      const temp=sheet.parent.getObjectByName('Turning portfolio print');
      check(temp,'No turning sheet');
      const vertex=new T.Vector3(),pos=temp.geometry.getAttribute('position');
      await until(s=>{
        if(!temp.parent)return idle(s);
        temp.updateWorldMatrix(true,false);
        for(let i=0;i<pos.count;i++){
          vertex.fromBufferAttribute(pos,i).applyMatrix4(temp.matrixWorld).project(s.stage.camera);
          check(Math.max(Math.abs(vertex.x),Math.abs(vertex.y))<1,'Print clipped '+vertex.toArray());
        }
        return false;
      });
      check(sheet.material.map.image===drawing(name)&&get().sceneProps.openBook==='Studio:/sketchbook','Wrong print '+name);
    }
    await command('q');
    await until(idle);cwd('Studio:/sketchbook');
    check(desk().holding&&!get().sceneProps.viewing,'Studio book dropped by q');
    await send('cd ..','cat easel');
    await until(s=>idle(s)&&!s.sceneProps.executing);
    check(get().sceneBus.awaitingAnswer&&get().sceneProps.viewing,'No sheet at easel');
    await report('single-print');
    await command('y');
    await until(idle);cwd(album);
    check(book().progress===1&&get().sceneProps.viewing,'Closed book on arrival');
    await report('arrival',{drawn:false});
    await checkBook(p.portfolio[0]);
    await checkBook(p.portfolio[2]);
    await checkBook(p.portfolio[1]);
    await closeBook();
    await exitBook();
    check(inventory()===original,'Read or travel modified the inventory');
    return {prints:p.portfolio.length};
  }
  if(mode==='cycles'){
    for(let n=0;n<Number(params.get('count'));n++){
      await send('cd workbench','cd /bookshelf','mount computer','cd x02-y02','cd cb2-2','cd /');
      await until(idle);cwd('Lab:/');await sampleInfo('roundtrip');
    }
    return {};
  }
  check(get().opening?.phase==='tutorial','Missing tutorial');
  const rest=ms=>new Promise(r=>setTimeout(r,ms));
  async function sleepCheck(ms,settings=false){
    await until(idle);
    const {terminal,sceneBus,countdown,mix,playClock,sceneProps,transport}=get();
    const running=countdown.running,pending=sceneBus.awaitingAnswer;
    const text=document.activeElement.parentElement.textContent;
    await command('sleep');
    check(page('pause')&&!countdown.running&&playClock.paused,'Sleep did not pause');
    const stamp=playClock.now(),seconds=countdown.remaining,dvd=sceneProps.dvd.seconds;
    const motor=transport.motorTime(stamp);
    await rest(120);
    const audio=mix.now;
    if(settings){
      key('ArrowDown');key('Enter');
      check(page('settings')&&button('volume-music').value==='42','Missing shared settings');
      key('Escape');
    }
    await rest(ms);
    check(playClock.now()===stamp&&countdown.remaining===seconds,'Countdown leaked into pause');
    check(mix.active&&Math.abs(mix.now-audio)<.01,'Audio ran while paused');
    check(transport.motorTime(playClock.now())===motor&&sceneProps.dvd.seconds===dvd,'Playback advanced while paused');
    check(terminal.capturing&&pending===sceneBus.awaitingAnswer,'Pause stole the pending prompt');
    button('resume-game').click();
    check(countdown.running===running&&!playClock.paused,'Incorrect timer state after resume');
    check(document.activeElement?.parentElement.textContent===text,'Lost CRT at resume');
    await rest(180);
    check(mix.now>audio,'Audio did not resume');
    await report('sleep',{running,seconds,dvd,pending,pausedMs:ms});
  }
  async function mouseCheck(){
    const box=canvas.getBoundingClientRect();
    const {stage,target,terminal,transport}=get();
    const pose=stage.camera.quaternion.clone(),eye=stage.camera.position.clone();
    const input=document.activeElement;
    check(input.classList.contains('tok-term-sink'),'Prompt missing focus');
    input.value='abc';
    for(const [u,v] of [[.15,.2],[.15,.65],[.7,.85],[.91,.35],[.95,.9],[.5,.5]]){
      const x=box.x+u*box.width,y=box.y+v*box.height;
      click(canvas,x,y);
      check(!click(canvas,x,y,2),'Right click not consumed');
      mouse(canvas,'dblclick',x,y);
      canvas.dispatchEvent(new WheelEvent('wheel',{deltaY:-520,bubbles:true,cancelable:true}));
    }
    click(document.querySelector('main'),2,1);
    key('Escape');
    check(!button('game-menu').open&&terminal.capturing&&input===document.activeElement&&input.value==='abc','Click, Esc or letterbox broke capture');
    check(!transport.running&&target.zoom===1,'Mouse activated the rack or changed zoom');
    input.value='';
    mouse(canvas,'pointermove',box.right-1,box.top+2);
    await rest(610);
    const angle=pose.angleTo(stage.camera.quaternion);
    check(angle>.001&&angle<.045&&eye.distanceTo(stage.camera.position)<1e-5,'Unbounded or missing turn '+angle);
    check(target.yaw>0&&target.pitch<0,'Inverted pointer');
    mouse(canvas,'pointermove',box.left+box.width/2,box.top+box.height/2);
    await until(s=>!s.view.yaw&&!s.view.pitch);
    check(pose.angleTo(stage.camera.quaternion)<.00001,'View did not return to centre');
    await report('pointer',{view:get().current,angleDeg:(angle*180/Math.PI).toFixed(3)});
  }
  if(mode==='controls'){
    if(sessionStorage.getItem('returning')){
      check(!get().countdown.running,'Restart started the clock');
      const before=sessionStorage.getItem('original');
      if(original!==before){
        const seed=new Map(JSON.parse(before));
        const changed=JSON.parse(original).filter(([key,files])=>JSON.stringify(seed.get(key))!==JSON.stringify(files));
        throw Error('Restart did not reset room files '+changed.map(row=>row[0]));
      }
      return {restarted:true};
    }
    sessionStorage.setItem('original',original);
    await mouseCheck();
    await sleepCheck(650,true);
  }
  await send(...lessons.map(l=>mode==='controls'&&l.command==='cd ..'?'cd room':l.command));
  await until(s=>s.opening.phase==='ringing');
  check(!get().countdown.running,'Early countdown');
  await command('run phone');
  check(!get().countdown.running,'Clock started before the speech');
  await until(s=>s.opening.phase==='playing');
  const began=performance.now();
  check(get().countdown.running&&get().countdown.remaining===p.durationSeconds,'Expected full countdown');
  await sampleInfo('playing');
  if(terminalCheck)return terminalCheck.play({get,send,check,key,report,tick,until,idle,p});
  if(mode==='controls'){
    await send('cd fileroom/cb2-2','cd /room','cat card');
    await sleepCheck(1500);
    check(get().sceneProps.viewing,'Reading was cancelled by pause');
    await send('q','run phone');
    await sleepCheck(1300,true);
    check(get().sceneProps.receiverOut,'Receiver returned during pause');
    const phone=async number=>{
      const old=get().current;
      await command(number);
      await until(s=>s.sceneProps.receiverRaised);
      const from=performance.now();
      while(get().current===old&&performance.now()-from<30000){
        check(get().sceneProps.receiverRaised&&!get().sceneProps.returning,'Handset hung up before switch');
        await tick();
      }
      check(get().current!==old&&performance.now()-from>310,'Premature phone cut');
      await until(idle);
      check(!get().sceneProps.receiverOut,'Receiver carried to new scene');
      await report('connected',{old,current:get().current});
    };
    await phone(p.labPhone);
    await send('cd bookshelf','mount computer','cd x02-y02','cd /lab','cd workbench');
    await until(idle);cwd('Lab:/workbench');
    await mouseCheck();
    await send('run controller');
    await sleepCheck(1050);
    await send('y');
    check(get().transport.running,'Controller lost the pending start');
    await sleepCheck(1350);
    check(get().transport.running,'Vinyl stopped after resume');
    await send('run controller','y','cd cd-rack','mv rain_window.mp4 dvd','cd ../DVD','run dvd');
    await until(s=>s.movie.active&&s.sceneProps.dvd.playing);
    await sleepCheck(1550);
    check(get().movie.active&&get().sceneProps.dvd.playing,'DVD stopped after resume');
    await send('q','cd lab','cd bookshelf','mount computer','cd x07-y03','cd lab','echo 123 > note','run phone');
    check(get().storage.snapshot.files['Lab:/']['note.txt']==='123','Test note was not written');
    await phone(p.roomPhone);
    await send('cd fileroom','cd room','run phone');
    await phone(p.labPhone);
    await send('run radio',p.targetRadioChannel,'run mic');
    await sleepCheck(550);
    await send('draw_your_dream.txt');
    cwd('Lab:/');
    await send('run mic',p.targetMicPhrase,'cd diary','cd /studio');
    await until(idle);
    cwd('Studio:/');
    await mouseCheck();
    await command('sleep');
    check(page('pause'),'Studio failed to sleep');
    sessionStorage.setItem('returning','true');
    button('return-home').click();
    await new Promise(()=>{});
  }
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
      if(left===150)await sleepCheck(4200);
      await send('cd workbench','cd /bookshelf','mount computer','cd x02-y02','cd cb2-2');
      if(left>60)await send('cd /');
      await until(idle);await sampleInfo('timeout-check');
    }
    await until(s=>s.ended,90000);
    check(inventory()===original,'Files differ after timeout');
    check(!localStorage.getItem(p.clearedKey),'Timeout marked as victory');
    check(!get().countdown.running&&get().countdown.remaining===0,'Clock did not expire');
    check(performance.now()-began>=p.durationSeconds*1000+4000,'Paused time was charged against this round');
    return {elapsed:Math.round(performance.now()-began),revision:get().storage.snapshot.revision};
  }
  await send('cd /','run phone',p.roomPhone,'cd fileroom/cb2-2','run key','cd /fileroom/cb3-2/diary');
  await until(idle);
  const journal=get().stage.journal,holder=journal.drawer.getObjectByName('Archive diary');
  check(holder.visible&&journal.holding&&!get().sceneProps.viewing,'Missing closed diary');
  const held=holder.matrix.clone();
  for(const file of ['1225','1220','1225']){
    await command('cat '+file);
    await pageSettled(holder,.14);
    check(get().sceneProps.openBook===get().sceneBus.cwd,'Lost locked diary');
  }
  await command('q');
  await until(idle);
  cwd('Room:/fileroom/cb3-2/diary');
  check(holder.matrix.equals(held)&&journal.holding&&!get().sceneProps.viewing,'q did not restore held diary');
  await report('held-diary');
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
  await until(idle);cwd('Room:/fileroom/cb4-1/sketchbook');await sampleInfo('painting');
  observer.disconnect();
  check(lockedOnArrival===true,'Premature keyboard release on arrival');
  await send('cat '+p.portfolio[0],'cat dream.png','q','mv dream.png /fileroom/cb2-2');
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
