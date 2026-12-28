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
  if(mode==='cats')return (await import('/__cats.js')).testCats({p,tick,check,errors});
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
  if(mode==='profile'&&PerformanceObserver.supportedEntryTypes.includes('longtask')){
    new PerformanceObserver(list=>{
      for(const task of list.getEntries())void report('task',{start:Math.round(task.startTime-start),duration:Math.round(task.duration)});
    }).observe({type:'longtask',buffered:true});
  }
  await import('/entry.ts');
  let titleBeds;
  const terminalCheck=mode==='terminal'?await import('/__terminal.js'):undefined;
  if(terminalCheck&&await terminalCheck.atEntry({p,check,key,page,report}))return {reset:true};
  if(params.get('preview')==='1')check(!button('game-menu').open,'Preview blocked by title');
  else{
    check(page('title')&&!button('command-Room'),'Title did not precede the game');
    check(getComputedStyle(document.querySelector('nav')).display==='none','Hidden game tools still visible');
    if(mode==='controls'){
      titleBeds=await (await import('/__menu.js')).testTitle({button,check,key,report,tick});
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
    titleBeds?.starting();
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
  const until=async (cond,limit=50000)=>{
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
    const origin=get().terminal;
    const previous=[origin.prompt.textContent,origin.listing.textContent];
    el.value=line;
    el.dispatchEvent(new Event('input',{bubbles:true}));
    el.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
    if(origin.travelling){
      check(origin.body.textContent==='正在前往...'&&origin.waiting,'Missing travel feedback on '+line);
      check(origin.prompt.textContent===previous[0]&&origin.listing.textContent===previous[1],'Early path change on '+line);
      await report('walking',{line,from:previous[0],to:get().sceneBus.cwd});
    }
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
  await titleBeds?.atDesk(get().mix);
  await sampleInfo('start');
  const expiry=mode==='timeout'||mode==='expiry'?await import('/__expiry.js'):undefined;
  async function continuePainting(captureCentre){
    await until(s=>s.sceneProps.awaitingPaintingKey);
    const {sceneProps,sceneBus,stage,playClock}=get();
    const hint=button('voice-direction'),subtitle=button('voice-subtitle');
    const centre=()=>stage.album.insert.getWorldPosition(stage.camera.position.clone()).project(stage.camera);
    const first=centre();
    check(Math.abs(first.x)<.04&&Math.abs(first.y)<.04,'Off-centre painting '+[first.x,first.y]);
    check(!key('Enter',{repeat:true})&&sceneProps.awaitingPaintingKey,'Held Enter skipped the painting');
    if(captureCentre)await captureCentre();
    const began=playClock.now();
    while(playClock.now()-began<3200){
      check(!hint.textContent&&!subtitle.textContent&&sceneProps.awaitingPaintingKey,'Early marks cue');
      await tick();
    }
    check(centre().distanceTo(first)<.001,'Drifting painting');
    check(!key('m'),'First painting key not consumed');
    await until(idle);
    check(!sceneProps.awaitingPaintingKey&&centre().x>.35,'Painting did not settle to the right');
    check(!button('command-Room').value,'First key leaked into shell');
    const marksHeard=JSON.parse(localStorage.getItem(p.heardLinesKey)||'[]').includes('marks');
    check(sceneBus.workshop.thinking===!marksHeard&&!subtitle.textContent,'Unexpected observation queue after settling');
    await report('painting-input',{centred:first.x,right:centre().x});
  }
  const timeoutTest={get,canvas,p,check,send,report,until,idle,key,tick,inventory,original,mode,continuePainting};
  if(expiry&&sessionStorage.getItem('expired'))return expiry.reopen(timeoutTest);
  if(mode==='signal')return (await import('/__signal.js')).testCuts({get,canvas,p,check,send,report,until,idle,tick});
  if(mode==='lock')return (await import('/__lock.js')).testLock({get,canvas,check,send,report,until,idle,tick});
  if(mode==='radio')return (await import('/__radio.js')).testRadio({get,canvas,p,check,send,report,until,idle});
  if(mode==='controller')return (await import('/__controller.js')).testController({get,canvas,check,send,report,until,idle});
  if(terminalCheck)await terminalCheck.beforeOpening({get,check,key,report,original,tick});
  const capture=async round=>{
    if(mode!=='story'&&mode!=='workshop')return;
    const {signal}=get(),render=signal.draw;
    const still=document.createElement('canvas');
    still.width=1080;still.height=480;
    const ctx=still.getContext('2d',{willReadFrequently:true});
    let ready=false;
    signal.draw=function(time){
      render.call(this,time);
      ctx.drawImage(canvas,0,0,still.width,still.height);
      ready=true;
      signal.draw=render;
    };
    await until(()=>ready);
    const colors=ctx.getImageData(0,0,still.width,still.height).data;
    check(colors.some((c,i)=>i%4!==3&&c>90),'Blank scene '+round);
    await report('frames',{round,cwd:get().sceneBus.cwd,subtitle:button('voice-subtitle').textContent,
      data:still.toDataURL('image/jpeg',.91).split(',')[1]});
  };
  if(mode==='workshop'){
    const {default:guide}=await import('/workshop-script.json');
    const {dialogueSubtitle}=await import('/scene-sound.ts');
    const cue=()=>button('voice-direction').textContent;
    const arrow=async(name,path)=>{
      await until(idle);
      check(!key(name),'Arrow not consumed: '+name);
      await until(idle);
      cwd(path);
    };
    const checkInputArrows=()=>{
      const input=document.activeElement;
      const path=get().sceneBus.cwd;
      check(input?.classList.contains('tok-term-sink')&&!input.value,'Expected an empty command line');
      const checkLine=()=>{
        const {value,selectionStart,selectionEnd}=input;
        for(const name of ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight']){
          const native=key(name);
          check(input.value===value&&input.selectionStart===selectionStart&&input.selectionEnd===selectionEnd,
            name+' replaced the input or selection');
          check(native===(name==='ArrowLeft'||name==='ArrowRight'),name+' misrouted while editing');
          cwd(path);
        }
      };
      if(path==='Room:/')checkLine();
      input.value='cat ph';
      input.dispatchEvent(new Event('input',{bubbles:true}));
      input.setSelectionRange(2,4);
      checkLine();
      check(key('ArrowUp',{isComposing:true}),'Arrow intercepted during composition');
      input.value='';
      input.dispatchEvent(new Event('input',{bubbles:true}));
    };
    await send('ls');
    await until(idle);
    checkInputArrows();
    await send('mount cup');
    await until(idle);await capture(1);
    await send('mount photo1.png');
    check(get().sceneBus.carried?.name.startsWith('cup'),'Second item displaced the cup');
    await send('umount','mount photo1.png');
    await until(idle);await capture(2);
    await send('umount','cd fileroom','cd cb2-2');
    await until(s=>idle(s)&&cue()===guide.hints.takeCard);
    await until(s=>s.sceneProps.drawers.get(s.stage.interactive.get('drawer:cb2-2')[0])?.amount===1);
    await capture(3);
    checkInputArrows();
    await arrow('ArrowRight','Room:/fileroom/cb2-2');
    await arrow('ArrowUp','Room:/fileroom/cb2-1');
    await arrow('ArrowDown','Room:/fileroom/cb2-2');
    await send('ls');
    const before=get().terminal.body.textContent;
    await command('help');
    await until(()=>button('voice-subtitle').textContent===dialogueSubtitle('opening1',0));
    check(before===get().terminal.body.textContent&&cue()===guide.hints.takeCard,'Help displaced the current text or direction');
    const bounds=['voice-direction','voice-subtitle'].map(id=>button(id).getBoundingClientRect());
    check(bounds.every(r=>r.width&&r.height&&r.left>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1)&&
      (bounds[0].bottom<=bounds[1].top+1||bounds[1].bottom<=bounds[0].top+1),'Overlapping captions '+JSON.stringify(bounds));
    await send('mount card','cd /');
    await until(s=>idle(s)&&cue()===guide.hints.placeCard);
    await capture(4);
    await send('umount card');
    await until(idle);
    get().select(4);
    await until(s=>s.current===4&&idle(s));
    await send('mount computer','cd x02-y02');
    await until(idle);
    checkInputArrows();
    await arrow('ArrowRight','Lab:/bookshelf/x03-y02');
    await arrow('ArrowLeft','Lab:/bookshelf/x02-y02');
    await send('cd box','mount key.obj');
    await until(idle);
    check(get().stage.shelf.mounted&&get().sceneBus.carried?.name==='key.obj','Hand mount displaced the CRT');
    await capture(5);
    await send('umount key','cd ..','cd /bookshelf/x07-y03','mount 4');
    await until(idle);
    check(get().stage.shelf.mounted&&get().sceneBus.carried?.name==='4.txt','Missing hand-held book');
    await capture(6);
    await send('umount','cat 1.txt');
    await until(idle);
    const first=get().sceneProps.activeRead;
    check(first?.key==='x07-y03-1','First binding not raised');
    await command('cat 2.txt');
    check(first.returning&&first===get().sceneProps.activeRead,'First volume did not start returning');
    await until(idle);
    check(get().sceneProps.activeRead?.key==='x07-y03-2'&&get().sceneProps.activeRead.progress===1,'Second binding not raised');
    await command('cat 4');
    await until(s=>idle(s)&&s.terminal.body.textContent.includes(p.finalDeleteAddress));
    check(get().sceneProps.activeRead?.key==='x07-y03-4','Address volume not raised');
    await capture(7);
    await send('q','cd /');
    await until(idle);
    check(!get().terminal.travelling&&get().terminal.prompt.textContent==='Lab:/$','Did not arrive at Lab');
    check(!get().renderer.getContext().getError(),'WebGL error during previews');
    return {arrows:true,help:true,hand:true,layout:bounds};
  }
  if(mode==='profile'){
    const {select,renderer}=get();
    for(let cycle=1;cycle<=Number(params.get('count'));cycle++){
      for(const id of [2,0,2,5,0]){
        const before=performance.now();
        select(id);
        await until(s=>s.current===id&&idle(s));
        check(!renderer.getContext().getError(),'WebGL failure on '+id);
        await sampleInfo('to-'+id);
        await report('cut',{cycle,id,elapsed:Math.round(performance.now()-before)});
      }
    }
    check(original===inventory(),'Travel changed the inventory');
    return {};
  }
  if(mode==='archive')return (await import('/__shelf.js')).testArchive(timeoutTest);
  if(mode==='journals')return (await import('/__shelf.js')).testJournals({...timeoutTest,pageSettled});
  if(mode==='shelf')return (await import('/__shelf.js')).testShelf({...timeoutTest,cwd});
  if(mode==='pages'){
    const {terminal}=get();
    const sheet=document.createElement('canvas'),w=596,h=447;
    sheet.width=2*w;sheet.height=2*h;
    const ctx=sheet.getContext('2d',{willReadFrequently:true});
    const shot=async i=>{
      await tick();await tick();
      ctx.drawImage(terminal.bitmap,(i%2)*w,Math.floor(i/2)*h,w,h);
    };
    key('PageDown');
    const listing=terminal.listing.textContent;
    check(listing.endsWith('2/2'),'Missing second drawer index');
    await shot(0);
    await send('cd cb2-5');
    await until(idle);
    const files=get().storage.snapshot.files[get().sceneBus.cwd];
    const name=Object.keys(files).filter(n=>n.endsWith('.txt')).sort((a,b)=>files[b].length-files[a].length)[0];
    await send('cat '+name);
    await until(s=>idle(s)&&terminal.readingLongText);
    const index=terminal.listing.textContent,first=terminal.readingExcerpt;
    const pages=Math.ceil(terminal.sceneRows.length/terminal.capacity);
    check(pages>2,'Need a long manuscript for the page test');
    await shot(1);
    key('PageDown');
    await shot(2);
    check(terminal.readingExcerpt!==first&&terminal.offset===terminal.capacity,'Incorrect second page');
    for(let n=2;n<=pages;n++)key('PageDown');
    await shot(3);
    check(terminal.offset===terminal.lastPage&&terminal.listing.textContent===index,'Last page/index changed');
    await report('frames',{data:sheet.toDataURL('image/jpeg',.96).split(',')[1]});
    await send('cd ..');
    await until(idle);
    check(terminal.listing.textContent===listing,'Lost previous directory position');
    return {name,pages,restored:true};
  }
  if(mode==='gallery'){
    const {shots,setNumber,sceneKind}=await import('/shots.ts');
    const thumb=document.createElement('canvas');
    thumb.width=576;thumb.height=256;
    const ctx=thumb.getContext('2d',{willReadFrequently:true});
    ctx.imageSmoothingQuality='high';
    const {signal,select}=get(),draw=signal.draw.bind(signal);
    let grab=false;
    signal.draw=now=>{
      draw(now);
      if(grab){
        ctx.drawImage(canvas,0,0,thumb.width,thumb.height);
        grab=false;
      }
    };
    for(const index of shots.keys()){
      if(index)select(index);
      await until(s=>settled(s)&&s.current===index);
      const at=performance.now();
      await until(()=>performance.now()-at>450);
      grab=true;
      await until(()=>!grab);
      const pixels=ctx.getImageData(0,0,thumb.width,thumb.height).data;
      let total=0,lit=0;
      for(let i=0;i<pixels.length;i+=4){
        const luma=(pixels[i]+pixels[i+1]+pixels[i+2])/3;
        total+=luma;
        if(luma>45)lit++;
      }
      const mean=Math.round(total*4/pixels.length);
      check(mean>1&&mean<245&&lit>100,'Empty gallery frame '+index);
      await report('thumb',{index,set:setNumber(index),kind:sceneKind(index),mean,
        data:thumb.toDataURL('image/webp',.95).split(',')[1]});
    }
    return {scenes:shots.length};
  }
  if(mode==='dvd'){
    const {sceneBus:bus,sceneProps:{dvd},movie,terminal}=get();
    for(const name of ['error','playing','ended','loadedmetadata','stalled','abort'])movie.video.addEventListener(name,()=>{
      void report('decoder',{name,url:movie.video.currentSrc,error:movie.video.error?.message,time:movie.video.currentTime,duration:movie.video.duration});
    });
    const rack='Lab:/workbench/cd-rack';
    await send('cd cd-rack','mv rain_window.mp4 dvd','cd ../DVD');
    await until(idle);
    bus.files.data.files[rack]['rain_window.mp4']='';
    check(bus.dvdDisc.path?.endsWith('rain_window.mp4'),'Disc has no decoder path');
    const active=()=>movie.active&&movie.video.readyState>=2&&!movie.video.paused&&movie.video.currentTime>.08;
    const stopped=()=>!movie.active&&movie.video.paused&&!dvd.playing&&!dvd.busy&&!bus.readingDvd;
    for(const phase of ['read','ready','film','command','end']){
      await command('run dvd');
      if(phase==='ready')await until(()=>bus.dvdRead?.ready);
      if(!['read','ready'].includes(phase)){
        await until(active,8500);
        check(dvd.seconds>0&&dvd.seconds<=4,'Drive is not showing real time');
      }
      if(phase==='command')await command('ls');
      else if(phase!=='end')key('Escape');
      await until(()=>stopped()&&idle(get()));
      check(!dvd.seconds&&terminal.capturing&&!button('game-menu').open,'DVD retained focus or a timer');
      if(phase==='command')check(bus.current.command==='ls','New command hidden by playback');
      await report('dvd-stop',{phase});
    }
    return {dvd:true};
  }
  if(mode==='album'){
    const {drawing}=await import('/artwork.ts');
    const archive='Room:/fileroom/cb4-1',album=archive+'/sketchbook';
    const book=()=>get().stage.album;
    const expectedPrints=[...p.portfolio];
    const checkBook=async (name,closed=false)=>{
      await until(idle);cwd(album);
      const names=get().sceneBus.entries();
      check(names.length===expectedPrints.length&&expectedPrints.every(n=>names.includes(n)),'Wrong archive contents: '+names);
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
        leaves.forEach(leaf=>leaf.traverse(o=>check(!o.write,'Diary paper must not duplicate terminal text')));
        const {terminal}=get(),input=document.activeElement,listing=terminal.listing.textContent;
        const excerpt=terminal.readingExcerpt;
        input.value='x';
        input.dispatchEvent(new Event('input',{bubbles:true}));
        await tick();
        key('PageDown');
        await until(s=>s.terminal.readingExcerpt!==excerpt);
        const second=terminal.readingExcerpt;
        key('u',{ctrlKey:true});
        await until(s=>s.terminal.readingExcerpt===excerpt);
        key('d',{ctrlKey:true});
        await until(s=>s.terminal.readingExcerpt===second);
        key('PageUp');
        await until(s=>s.terminal.readingExcerpt===excerpt);
        key('End',{ctrlKey:true});
        await until(s=>s.terminal.readingExcerpt!==excerpt);
        key('Home',{ctrlKey:true});
        await until(s=>s.terminal.readingExcerpt===excerpt);
        check(input.value==='x'&&document.activeElement===input,'Reading lost the draft or focus');
        check(terminal.listing.textContent===listing,'Reading moved the directory page');
        input.value='';
        input.dispatchEvent(new Event('input',{bubbles:true}));
        await report('diary-scroll',{rows:terminal.capacity,shortcuts:4});
      }
    }
    await command('q');
    await until(idle);cwd('Studio:/diary');
    check(desk().holding&&leaves.every(o=>o.rotation.z===0)&&!get().sceneProps.viewing,'Diary did not close in hand');
    await command('run easel');
    await until(idle);cwd('Studio:/diary');
    check(!desk().holding&&!get().sceneProps.viewing&&get().sceneBus.choosingDiary,'Closed diary still obscures easel');
    await send('q','cd /','cd diary','cat '+dates[1],'run easel');
    await until(idle);cwd('Studio:/diary');
    check(!desk().holding&&!get().sceneProps.viewing&&get().sceneBus.choosingDiary,'Open diary still obscures easel');
    await report('easel-stow',{held:true,open:true});
    await send('q','cd /','cd diary','cat '+dates[1],'cd ..');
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
    check(!get().sceneBus.awaitingAnswer,'An unpainted easel opened a confirmation');
    await command('q');await until(idle);
    check(inventory()===original,'Reading the empty easel modified the inventory');
    await send('run easel','061225','cat easel');
    await until(s=>idle(s)&&s.sceneProps.viewing);
    await report('single-print');
    await continuePainting();
    await until(s=>idle(s)&&s.sceneBus.cwd===album);
    check(book().holding&&get().sceneProps.viewing,'Automatic return did not file the active print');
    await report('arrival',{drawn:true,loose:false});
    expectedPrints.push(p.dreamPaintingFile);
    await closeBook();
    await exitBook();
    await send('cd sketchbook');
    await checkBook(p.portfolio[0],true);
    await checkBook(p.portfolio[2]);
    await checkBook(p.portfolio[1]);
    await checkBook(p.dreamPaintingFile);
    await until(s=>s.sceneBus.current.description.endsWith('\n《世界毁灭的纪念画》'));
    await closeBook();
    await exitBook();
    return {prints:p.portfolio.length};
  }
  if(mode==='cycles'){
    for(let n=0;n<Number(params.get('count'));n++){
      await send('cd workbench','cd /bookshelf','mount computer','cd x02-y02','cd cb2-2','cd /');
      await until(idle);cwd('Lab:/');await sampleInfo('roundtrip');
    }
    return {};
  }
  const restarted=mode==='controls'&&sessionStorage.getItem('returning')||
    mode==='replay'&&sessionStorage.getItem('replay')==='repeat';
  check(get().opening?.phase===(restarted?'ringing':'tutorial'),'Wrong opening phase');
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
    const move=(u,v)=>mouse(canvas,'pointermove',box.left+u*box.width,box.top+v*box.height);
    move(.5,.5);
    for(const [u,v] of [[.09,.12],[.92,.88],[.48,.41],[.952,.5],[.952,.2],[.94,.19],[.5,.5],[.95,.05]]){
      move(u,v);
      check(!target.yaw&&!target.pitch,'Turn without a deliberate outward push');
    }
    move(.995,.05);
    check(target.yaw>0&&!target.pitch,'Tangential travel moved the other axis');
    mouse(canvas,'pointermove',box.right-1,box.top+2);
    await rest(610);
    const angle=pose.angleTo(stage.camera.quaternion);
    check(angle>.001&&angle<.045&&eye.distanceTo(stage.camera.position)<1e-5,'Unbounded or missing turn '+angle);
    check(target.yaw>0&&target.pitch<0,'Inverted pointer');
    mouse(canvas,'pointerleave',box.right,box.top);
    check(!target.yaw&&!target.pitch,'Pointer left a turn behind');
    move(.99,.01);
    check(!target.yaw&&!target.pitch,'Re-entry jumped to the old turn');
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
  if(mode==='replay'&&sessionStorage.getItem('replay')==='clean'){
    check(![p.heardLinesKey,p.clearedKey].some(k=>localStorage.getItem(k))&&
      localStorage.getItem(p.openingCallKey)==='0'&&get().opening.expected===lessons[0].command,'Reset did not restore the tutorial');
    return {newPlayer:true};
  }
  for(const lesson of restarted?[]:lessons){
    await until(idle);
    const {terminal}=get();
    const hint=lesson.hint??lesson.command;
    check(terminal.body.textContent.includes(hint),'Missing tutorial command '+hint);
    await command(mode==='controls'&&lesson.command==='cd ..'?'cd room':lesson.command);
    if(get().terminal.waiting)check(!get().terminal.guide.length,'Next hint arrived before its input');
  }
  await until(s=>s.opening.phase==='ringing');
  check(!get().countdown.running,'Early countdown');
  await command('run phone');
  check(!get().countdown.running,'Clock started before the speech');
  if(mode==='replay'){
    const {dialogueSubtitle}=await import('/scene-sound.ts');
    await until(()=>button('voice-subtitle').textContent===dialogueSubtitle(restarted?'opening2':'opening1',0));
  }
  if(mode==='controls'){
    const sub=button('voice-subtitle');
    check(!sub.textContent&&!get().terminal.body.textContent,'Transcript before pickup');
    const {dialogueSubtitle}=await import('/scene-sound.ts');
    const spoken=new Set([dialogueSubtitle('opening1',0),dialogueSubtitle('opening1',20000)]);
    for(const text of spoken){
      await until(()=>sub.textContent===text,10000);
      const rect=sub.getBoundingClientRect(),style=getComputedStyle(sub);
      check(!get().terminal.body.textContent&&!get().countdown.running,'Opening speech leaked to CRT or started clock');
      check(style.color==='rgb(255, 255, 255)'&&style.pointerEvents==='none'&&style.textAlign==='center'&&
        Math.abs(rect.left+rect.right-innerWidth)<2&&rect.top>innerHeight*.75&&rect.bottom<=innerHeight,'Subtitle layout');
    }
    await report('opening-subtitles',{lines:spoken.size,viewport:[innerWidth,innerHeight]});
  }
  await until(s=>s.opening.phase==='playing');
  check(!button('voice-subtitle').textContent,'Caption left after opening call');
  const began=performance.now();
  check(get().countdown.running&&get().countdown.remaining===p.durationSeconds,'Expected full countdown');
  await sampleInfo('playing');
  if(mode==='replay')return (await import('/__replay.js')).playAgain({...timeoutTest,sleepCheck,repeat:!!restarted});
  if(mode==='expiry')return expiry.shorten(timeoutTest,0);
  if(terminalCheck)return terminalCheck.play({get,send,check,key,report,tick,until,idle,p});
  if(mode==='controls'){
    await send('cd fileroom/cb2-2','mount card.txt','cd /room','umount card.txt','cat card');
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
      while(get().current===old&&performance.now()-from<50000){
        check(get().sceneProps.receiverRaised&&!get().sceneProps.returning,'Handset hung up before switch');
        await tick();
      }
      check(get().current!==old&&performance.now()-from>310,'Premature phone cut');
      await until(idle);
      check(!get().sceneProps.receiverOut,'Receiver carried to new scene');
      await report('connected',{old,current:get().current});
    };
    await phone(p.labPhone);
    const labScore=await titleBeds.labScore();
    await send('cd bookshelf','mount computer','cd x02-y02');
    await labScore('bookshelf');
    await send('cd /lab','cd workbench');
    await until(idle);cwd('Lab:/workbench');
    await labScore('workbench');
    await mouseCheck();
    await send('run controller');
    await sleepCheck(1050);
    await send('play');
    check(get().transport.running,'Controller lost the pending start');
    await sleepCheck(1350);
    check(get().transport.running,'Vinyl stopped after resume');
    // The motor starts before the stylus lands. Duck only after contact.
    await until(s=>s.mix.beds.get('disc')?.startedAt!==undefined,6500);
    check(get().mix.duck<.1,'Lab score competes with the record');
    await labScore('vinyl');
    await send('run controller','stop','cd cd-rack','mv rain_window.mp4 dvd','cd ../DVD','run dvd');
    await until(s=>!s.sceneBus.readingDvd&&!s.sceneProps.dvd.busy);
    if(get().sceneBus.dvdDisc.path){
      await until(s=>s.movie.active&&s.sceneProps.dvd.playing);
      await sleepCheck(1550);
      key('Escape');
    }
    check(!get().movie.active&&!get().sceneProps.dvd.playing,'Empty DVD slot or Esc retained playback');
    await send('cd lab','cd bookshelf','mount computer','cd x07-y03','cd lab','echo 123 > note','run phone');
    check(get().mix.duck===1,'Lab music did not recover after playback');
    await labScore('table');
    check(get().storage.snapshot.files['Lab:/']['note.txt']===p.roomPhone,'Callback number overwritten');
    await phone(p.roomPhone);
    await send('cd fileroom','cd room','run phone');
    await phone(p.labPhone);
    await send('run radio',p.targetRadioChannel);
    // Tuning also cues the microphone line. Check both the voice and
    // the station after it reaches the speakers, not just the dial event.
    const labBed=get().mix.beds.get('score');
    await until(s=>s.sound.inDialogue&&s.mix.speaking,5000);
    check(get().mix.duck===.13&&labBed?.clip==='lab','Missing Lab voice mix during the radio hint');
    await until(s=>!s.sound.inDialogue&&s.mix.now>s.mix.beds.get('station')?.startedAt,20000);
    check(get().mix.duck===.055&&get().mix.beds.get('score')===labBed,'Tuned station lost or masked by Lab');
    await report('lab-score',{view:'station',duck:get().mix.duck});
    await send('run mic');
    await sleepCheck(550);
    const otherLine='draw_your_dream.txt';
    await send(otherLine);
    await until(s=>idle(s)&&s.current===5);
    const {default:script}=await import('/workshop-script.json');
    await until(()=>button('voice-subtitle').textContent===script.lines.puzzled.zh);
    check(!get().terminal.body.textContent,'Unexpected text during the painter answer');
    await send('cd diary','cd /studio');
    await until(idle);cwd('Studio:/diary');
    await send('cat 061225','q','cd /studio');
    await until(idle);
    cwd('Studio:/');
    await mouseCheck();
    await command('sleep');
    check(page('pause'),'Studio failed to sleep');
    sessionStorage.setItem('returning','true');
    button('return-home').click();
    await new Promise(()=>{});
  }
  const listened=()=>until(s=>idle(s)&&!s.sound.inDialogue&&!s.sceneBus.workshop.thinking);
  const {default:guide}=await import('/workshop-script.json');
  const directions=new Set();
  const cueNode=button('voice-direction');
  const cues=new MutationObserver(()=>{if(cueNode.textContent)directions.add(cueNode.textContent)});
  const fullTour=mode==='tour';
  if(mode==='story'||fullTour)cues.observe(cueNode,{childList:true});
  if(fullTour){
    await command('forever');
    check(!get().countdown.running,'Timer not frozen for listening tour');
  }
  await send('ls','cd fileroom');
  if(fullTour)await listened();
  await command('cd cb2-2');
  await until(idle);
  await capture(1);
  await listened();await capture(12);
  await command('mount card.txt');
  await until(idle);
  check(get().sceneBus.carried?.name==='card.txt','Card was not lifted');
  await capture(2);
  await command('cd /');
  await until(idle);await capture(3);
  if(mode==='story'||fullTour)await until(()=>cueNode.textContent===guide.hints.placeCard);
  await command('umount card.txt');
  await until(idle);await capture(4);
  await send('cat card','q','run phone',p.labPhone);
  cwd('Lab:/');
  await until(idle);await capture(5);
  await command('cd bookshelf');
  await until(idle);
  check(!get().stage.shelf.mounted,'Shelf computer mounted without a command');
  await send('cat note67','q','mount computer','cd x02-y02','cd box');
  await listened();
  check(get().stage.scene.getObjectByName('Index cb2-2'),'Missing exchange drawer label');
  await command('mv key.obj cb2-2');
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
    await expiry.observe(timeoutTest,0);
    check(inventory()===original,'Files differ after timeout');
    check(!localStorage.getItem(p.clearedKey),'Timeout marked as victory');
    check(!get().countdown.running&&get().countdown.remaining===0,'Clock did not expire');
    check(performance.now()-began>=p.durationSeconds*1000+4000,'Paused time was charged against this round');
    await report('elapsed',{elapsed:Math.round(performance.now()-began),revision:get().storage.snapshot.revision});
    return expiry.reload(1);
  }
  await send('cd /','run phone',p.roomPhone,'cd fileroom/cb2-2');
  if(mode==='story'||fullTour)await until(s=>idle(s)&&cueNode.textContent===guide.hints.useKey);
  if(fullTour)await listened();
  await send('run key','cd diary');
  await until(idle);
  const journal=get().stage.journal,holder=journal.drawer.getObjectByName('Archive diary');
  check(holder.visible&&journal.holding&&!get().sceneProps.viewing,'Missing closed diary');
  const held=holder.matrix.clone();
  for(const file of ['061223','061225','061231']){
    await command('cat '+file);
    await pageSettled(holder,.14);
    check(get().sceneProps.openBook===get().sceneBus.cwd,'Lost locked diary');
  }
  await command('q');
  await until(idle);
  cwd('Room:/fileroom/cb3-2/diary');
  check(holder.matrix.equals(held)&&journal.holding&&!get().sceneProps.viewing,'q did not restore held diary');
  await report('held-diary');
  await until(s=>s.sceneBus.workshop.ringing);
  await send('cd /','run phone');
  await listened();
  await send('cd /fileroom/cb4-1','cd sketch','cat forest','cat road','cat tree');
  await listened();
  await send('cd /fileroom/cb3-2/diary','cat 061223');
  await listened();
  await send('cat 061231');
  // A player can walk back to the desk while the rest of the line plays.
  // Verify both recordings actually finished before dialling the phone.
  if(fullTour)await listened();
  else await until(s=>s.sound.inDialogue);
  await send('q','cd /');
  await listened();
  const heard=id=>JSON.parse(localStorage.getItem(p.heardLinesKey)||'[]').includes(id);
  check(heard('stranger')&&heard('callBack'),'A walk interrupted the diary exchange');
  await send('run phone',p.labPhone);
  await send('run radio',p.targetRadioChannel);
  await listened();
  await send('run mic',p.targetMicPhrase);
  // The receiver replays the broadcast before the painter speaks. Waiting
  // for the input alone would type cd diary before the response can begin.
  await until(()=>cueNode.textContent===guide.hints.dream);
  await listened();cwd('Studio:/');await sampleInfo('studio');
  const archiveInput=document.getElementById('command-Room');
  let lockedOnArrival;
  // A frame-by-frame driver usually misses the input handoff microtask.
  const observer=new MutationObserver(()=>{
    if(!archiveInput.disabled&&lockedOnArrival===undefined)lockedOnArrival=archiveInput.readOnly;
  });
  observer.observe(archiveInput,{attributes:true,attributeFilter:['disabled']});
  await send('cd diary','cat '+p.dreamDiaryName,'q');
  await listened();
  await send('run easel',p.dreamDiaryName);
  await listened();
  await command('cat easel');
  await continuePainting(()=>capture(13));
  await until(s=>idle(s)&&s.sceneBus.cwd==='Room:/fileroom/cb4-1/sketchbook');await capture(6);await sampleInfo('painting');
  observer.disconnect();
  check(lockedOnArrival===true,'Premature keyboard release on arrival');
  await listened();
  await command('mv hometown.png cb2-2');
  await until(idle);
  check(p.dreamPaintingFile in get().storage.snapshot.files[drawer],'Missing transferred painting');
  await send('cd /','run phone',p.labPhone,'cd /bookshelf','mount','cd x02-y02','cd cb2-2');
  await listened();
  await command('mount hometown.png');
  await listened();await capture(7);
  await command('cd workbench');
  await until(idle);await capture(8);
  if(mode==='story'||fullTour)await until(()=>cueNode.textContent===guide.hints.placePaper);
  await command('umount hometown.png');
  await listened();await capture(9);
  check(!get().sceneBus.boardActive,'Board lit without run board');
  await command('run board');
  await until(s=>s.sceneBus.revealingCode);
  const litAt=performance.now();
  await until(s=>s.sound.inDialogue);
  check(performance.now()-litAt>4750,'Early light-table speech');
  await sampleInfo('print');
  await until(s=>s.sceneBus.workshop.ringing);await capture(10);
  await command('run phone');
  await listened();
  await send('q','cd /bookshelf','mount computer','cd x07-y03','cat 4');
  check(get().sceneBus.boardActive,'Backlight lost power on leaving the bench');
  const addressAt=performance.now();
  await until(s=>s.sound.inDialogue);
  check(performance.now()-addressAt>4750,'Address narration skipped its reading interval');
  if(fullTour)await listened();
  await send('q','cd /');
  await listened();
  check(heard('address')&&heard('really'),'Lost address dialogue while travelling');
  await send('run phone',p.roomPhone);
  cwd('Room:/');
  await until(s=>s.sceneBus.workshop.ringing);
  await command('run phone');
  await listened();await capture(11);
  await send('del all '+p.finalDeleteAddress,'sudo del all',p.finalDeleteAddress,'sudo del all wrong');
  check(!get().ending&&!get().ended&&!get().sceneBus.awaitingAnswer&&!localStorage.getItem(p.clearedKey),
    'Legacy, split or invalid deletion accepted');
  check(p.finalDeleteCommand==='sudo del all','Missing sudo gate');
  cues.disconnect();
  const missing=Object.keys(guide.hints).filter(id=>!directions.has(guide.hints[id]));
  await report('directions',{missing,shown:directions.size,remaining:get().countdown.remaining});
  if(mode==='story'||fullTour)check(!missing.length&&directions.has('run phone'),'Missing observed prompts: '+missing.join(', '));
  if(fullTour){
    await command('forever');
    check(get().countdown.running,'Timer did not resume at the end of the tour');
  }
  await send(p.finalDeleteCommand+' '+p.finalDeleteAddress);
  await until(s=>s.ended);
  await until(()=>{const el=document.querySelector('.terminal-ending');return el&&Number(getComputedStyle(el).opacity)>=.999});
  check(localStorage.getItem(p.clearedKey)==='true','Finish flag missing');
  await sampleInfo('ending');
  return {elapsed:Math.round(performance.now()-began)};
}
try{await report('pass',{...await run(),done:true})}
catch(e){await report('fail',{done:true,error:e.stack||String(e)})}
