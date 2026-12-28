// Test a private unpacked copy. The ZIP, the installation and the player's
// profile are never modified. The extra harness is absent from shipped code.
import {extractAll} from '@electron/asar';
import {join,resolve,basename} from 'node:path';
import {cpSync,mkdtempSync,readFileSync,writeFileSync,rmSync,existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {lessons} from '../desk3d/opening.ts';
import {PUZZLE_CONFIG as config} from '../desk3d/puzzleConfig.ts';

if(!process.argv[2])throw Error('Pass the extracted game directory');
const src=resolve(process.argv[2]),dest=mkdtempSync(resolve('.build/desktop-test-'));
const story=process.argv[3]==='story';
const fullscreen=process.argv[3]==='fullscreen';
const menus=process.argv[3]==='controls'||fullscreen;
const ending=process.argv[3]==='ending';
const replay=process.argv[3]==='replay';
const archive=join(src,'resources/app.asar');
if(!existsSync(archive))throw Error(archive);
const main=join(dest,'resources/app/main.cjs');
cpSync(src,dest,{recursive:true,filter:file=>file!==archive&&!file.endsWith('GameFiles')});
extractAll(archive,join(dest,'resources/app'));
const code=readFileSync(main,'utf8');
if(!code.includes('async function selfCheck()'))throw Error('Missing test entry');
// Register a watcher in the isolated test process before the fixed QA entry.
// Check the real deadline before the short built-in disk probe does a reset.
function observe(content,root,fs,join,story,portfolio,callback){
  const note=join(root,'Lab','note.txt');
  const album=join(root,'Room','fileroom','cb4-1','sketchbook');
  const moved=join(root,'Room','fileroom','cb2-2',portfolio[0]);
  content.on('console-message',event=>{
    if(!event.message.startsWith('THREE.'))console.log('GAME',event.message);
    if(event.message==='EXTERNAL'){
      if(fs.readFileSync(note,'utf8')!==callback)throw Error('Missing callback note');
      fs.writeFileSync(note,'00731');
      fs.writeFileSync(join(root,'Lab','qa-roundtrip.txt'),'edited-outside');
      if(!story)fs.renameSync(join(album,portfolio[0]),moved);
    }
    if(event.message==='PAUSED-PAST-DEADLINE'){
      if(fs.readFileSync(note,'utf8')!=='00731')throw Error('Disk reset during pause');
      if(!fs.existsSync(moved)||fs.existsSync(join(album,portfolio[0])))throw Error('Album reset during pause');
      console.log('DISK-PAUSE-OK');
    }
  });
  return ()=>{
    for(const name of portfolio){
      const copy=fs.readFileSync(join(album,name));
      if(copy.subarray(1,4).toString()!=='PNG'||!copy.equals(fs.readFileSync(join(root,'Studio','sketchbook',name))))
        throw Error('Incorrect archive copy '+name);
    }
    console.log('DISK-PORTFOLIO-OK',portfolio.length);
    if(story){
      const picture=join(root,'Lab','workbench','drafting-board','hometown.png');
      if(fs.readFileSync(picture).subarray(1,4).toString()!=='PNG')throw Error('Missing board painting');
      for(const drawer of ['Room/fileroom/cb2-2','Lab/bookshelf/x02-y02/cb2-2']){
        if(fs.existsSync(join(root,drawer,'key.obj'))||fs.existsSync(join(root,drawer,'hometown.png')))throw Error('Shared inventory mismatch');
      }
      for(const item of ['key.obj','lock.obj']){
        if(!fs.existsSync(join(root,'Room/fileroom/cb3-2',item)))throw Error('Missing released '+item);
      }
      console.log('DISK-ROUTE-OK');
      return;
    }
    if(fs.readFileSync(note,'utf8')!==callback||fs.existsSync(moved)||fs.existsSync(join(root,'Lab','qa-roundtrip.txt')))
      throw Error('Disk did not reset');
    console.log('DISK-RESET-OK');
  };
}
// Chromium can render an invisible native window once per second. Use an
// offscreen compositor for the disposable copy. Timers and game code run
// unmodified, including the seven-minute deadline and the audio clock.
const engine=code.split('async function selfCheck()')[0]
  .replace('webPreferences:{sandbox:true','webPreferences:{offscreen:true,sandbox:true')
  .replace('const content=win.webContents;',`const content=win.webContents;
    content.setFrameRate(60);
    content.on('paint',()=>{});
    content.startPainting();`)
  .replace('60000).unref','545000).unref');
const test=engine
  .replace('const status=await content.executeJavaScript',
    'const verifyReset=('+observe.toString()+')(content,root,fs,join,'+story+','+JSON.stringify(config.portfolio)+','+JSON.stringify(config.roomPhone)+');const status=await content.executeJavaScript')
  .replace('if(status.ok){',`
    if(status.awaitClose){
      // The normal self-check exits immediately. This probe instead waits
      // for the real game's round:complete IPC and native window close.
      const began=Date.now();
      win.once('closed',()=>console.log('DISK-ENDING-CLOSED',Date.now()-began));
      setTimeout(()=>app.exit(3),30000).unref();
      return;
    }
    verifyReset();if(status.ok){`);
if(!test.includes('verifyReset()'))throw Error('Missing desktop probe');
const args=JSON.stringify([lessons.map(l=>l.command),config,story,ending]);
if(menus){
  const probe=code.replace('const status=await content.executeJavaScript',
    'return ('+checkMenus.toString()+')(content,win,root,seed,fs,join,'+fullscreen+');const status=await content.executeJavaScript');
  if(probe===code)throw Error('Desktop menu probe missing');
  writeFileSync(main,probe);
}else if(!replay)writeFileSync(main,test+'\nasync function selfCheck(){return ('+play.toString()+')(...'+args+')}');
try{
  const exe=existsSync(join(dest,'TerminalSeven.exe'))?'TerminalSeven.exe':basename(src)+'.exe';
  const launch=()=>{
    const result=spawnSync(join(dest,exe),['--self-check'],{windowsHide:true,stdio:'inherit',timeout:550000});
    if(result.status!==0)throw result.error??Error('Desktop soak failed '+result.status);
  };
  if(ending){
    // Keep a single temporary profile across the real victory close and
    // next launch. Never seed the completed flag or use the player's data.
    const profile=mkdtempSync(join(dest,'after-ending-'));
    const isolated=source=>source.replace("fs.mkdtempSync(join(app.getPath('temp'),'terminal-seven-check-'))",JSON.stringify(profile));
    const round=isolated(readFileSync(main,'utf8'));
    if(!round.includes(JSON.stringify(profile)))throw Error('Missing isolated ending profile');
    writeFileSync(main,round);
    launch();
    writeFileSync(main,isolated(engine)+'\nasync function selfCheck(){return ('+checkAfterEnding.toString()+')('+JSON.stringify(config.clearedKey)+')}');
    launch();
  }
  else if(!replay)launch();
  else{
    // Reuse only this disposable profile for three separate native launches.
    const profile=mkdtempSync(join(dest,'profile-'));
    const probe=engine.replace("fs.mkdtempSync(join(app.getPath('temp'),'terminal-seven-check-'))",JSON.stringify(profile))
      .replace('const status=await content.executeJavaScript',`
        content.on('console-message',event=>{if(event.message.startsWith('REPLAY'))console.log(event.message)});
        const status=await content.executeJavaScript`)
      .replace(/if\(status\.ok\)\{[\s\S]*$/, `
        if(!status.ok)throw Error('Replay probe failed');
        if(!status.reset){
          content.stopPainting();
          await new Promise(resolve=>setTimeout(resolve,250));
          win.close();
        }
      }
    }`);
    if(!probe.includes(JSON.stringify(profile))||!probe.includes('Replay probe failed'))throw Error('Missing replay probe');
    for(const pass of [1,2,3]){
      writeFileSync(main,probe+'\nasync function selfCheck(){return ('+play.toString()+')(...'+args+','+pass+')}');
      launch();
    }
  }
}finally{rmSync(dest,{recursive:true,force:true,maxRetries:5,retryDelay:500})}

async function checkAfterEnding(clearedKey){
  const wait=()=>new Promise(resolve=>setTimeout(resolve,75));
  const start=performance.now();
  while(!document.querySelector('#game-menu[data-page="cleared"] [data-scene="live"]')){
    if(performance.now()-start>15000)throw Error('Postgame CRTs did not render on the second launch');
    await wait();
  }
  if(document.querySelector('#cat-command,#command-Room,#start-game')||
    document.getElementById('enter-room')?.textContent!=='进入房间')throw Error('Wrong second launch menu');
  document.getElementById('enter-room').click();
  while(!document.getElementById('cat-command')){
    if(performance.now()-start>18000)throw Error('Postgame did not open on the second launch');
    await wait();
  }
  await document.fonts.ready;
  const input=document.getElementById('cat-command'),screen=document.querySelector('.cat-crt [role="status"]');
  const welcome='welcome to cats world！';
  if(localStorage.getItem(clearedKey)!=='true'||screen?.textContent!==welcome||screen.scrollHeight>screen.clientHeight+1||
    screen.scrollWidth>screen.clientWidth+1)throw Error('Missing or clipped greeting on the second launch');
  const press=key=>input.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
  input.value='ls';
  press('Enter');
  if(!screen.textContent.includes('ls'))throw Error('Cat CRT ignored input');
  press('Escape');
  if(screen.textContent!==welcome)throw Error('Escape did not restore the greeting');
  const audio=new OfflineAudioContext(2,1,48000);
  const seconds={};
  for(const clip of ['cats.mp3','cats-tap.wav','cats-bat.wav','cats-hop.wav','cats-kiss.wav']){
    const response=await fetch('./audio/'+clip);
    if(!response.ok)throw Error('Missing packaged '+clip);
    const buffer=await audio.decodeAudioData(await response.arrayBuffer());
    if(!buffer.getChannelData(0).some(v=>Math.abs(v)>.001))throw Error('Silent '+clip);
    seconds[clip]=+buffer.duration.toFixed(3);
  }
  if(Math.abs(seconds['cats.mp3']-32)>.05)throw Error('Unexpected postgame loop duration');
  return {ok:true,afterEnding:screen.textContent,seconds};
}

// This run uses the same hidden, disposable application and GameFiles as the
// disk route above. Navigation and window.close() must both reach Electron.
async function checkMenus(content,win,root,seed,fs,join,fullscreen){
  console.log('MENU-TITLE');
  const run=fn=>content.executeJavaScript('('+fn.toString()+')()',true);
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const ready=async test=>{
    for(let i=0;i<230;i++){if(await run(test))return;await wait(100)}
    throw Error('Desktop menu timeout');
  };
  // Exercise Chromium defaults, including the focus transfer synthetic
  // dispatchEvent omits. All input goes to the isolated WebContents only.
  const key=async keyCode=>{
    content.sendInputEvent({type:'keyDown',keyCode});
    if(keyCode.length===1)content.sendInputEvent({type:'char',keyCode});
    content.sendInputEvent({type:'keyUp',keyCode});
    await wait(45);
  };
  const click=async(x,y,button='left')=>{
    const point={x:Math.round(x),y:Math.round(y)};
    content.sendInputEvent({type:'mouseMove',...point});
    for(const type of ['mouseDown','mouseUp'])
      content.sendInputEvent({type,...point,button,clickCount:1});
    await wait(120);
  };
  const button=async id=>{
    // The native buttons precede the GLB, so wait for their projected
    // positions before sending a physical click. The fallback is static.
    await ready(()=>!document.querySelector('#game-menu .menu-room[data-scene="pending"]'));
    const point=await content.executeJavaScript(`(()=>{
      const el=document.getElementById(${JSON.stringify(id)});
      if(!el)throw Error('Missing menu button '+${JSON.stringify(id)});
      const r=el.getBoundingClientRect();
      const x=r.x+r.width/2,y=r.y+r.height/2;
      if(document.elementFromPoint(x,y)?.id!==${JSON.stringify(id)})throw Error('Button outside menu '+${JSON.stringify(id)});
      return [x,y];
    })()`);
    await click(...point);
  };
  const original=win.getContentBounds();
  const display=require('electron').screen.getDisplayMatching(win.getBounds()).bounds;
  async function verifyFull(expected,step){
    let state;
    for(let attempt=0;attempt<35;attempt++){
      const ui=await run(()=>{
        const control=document.getElementById('toggle-screen');
        return {pressed:control?.getAttribute('aria-pressed'),disabled:control?.disabled,focus:document.activeElement?.id,
          html:!!document.fullscreenElement,width:innerWidth,height:innerHeight};
      });
      const bounds=win.getContentBounds(),target=expected?display:original;
      state={ui,native:win.isFullScreen(),bounds,target};
      if(state.native===expected&&ui.pressed===String(expected)&&!ui.disabled&&!ui.html&&
        Math.abs(ui.width-target.width)<=1&&Math.abs(ui.height-target.height)<=1&&
        Math.abs(bounds.width-target.width)<=1&&Math.abs(bounds.height-target.height)<=1){
        console.log('SETTINGS-FULLSCREEN',step,expected,ui.width,ui.height);
        return;
      }
      if(ui.disabled)break;
      await wait(75);
    }
    throw Error(step+' expected fullscreen='+expected+' '+JSON.stringify(state));
  }
  async function verifyScene(expected){
    await ready(()=>document.activeElement?.id==='command-Room'&&!document.activeElement.readOnly);
    const scene=await run(()=>{
      const canvas=document.querySelector('#stage > canvas');
      const {x,y,width,height}=canvas.getBoundingClientRect();
      return {x,y,width,height,viewWidth:innerWidth,viewHeight:innerHeight,ratio:canvas.width/canvas.height};
    });
    const target=expected?display:original;
    if(win.isFullScreen()!==expected||Math.abs(scene.viewWidth-target.width)>1||
      Math.abs(scene.viewHeight-target.height)>1||Math.min(Math.abs(scene.x),Math.abs(scene.y))>1||
      Math.abs(2*scene.x+scene.width-scene.viewWidth)>1||Math.abs(2*scene.y+scene.height-scene.viewHeight)>1||
      Math.abs(scene.width/scene.height-scene.ratio)>.005||!scene.width||!scene.height)
      throw Error('Bad scene layout '+JSON.stringify(scene));
    console.log('SCENE-FOCUS-OK',JSON.stringify(scene));
  }
  await ready(()=>!!document.getElementById('start-game'));
  if(fullscreen){
    await button('open-settings');
    await verifyFull(false,'title');
    await button('toggle-screen');
    await verifyFull(true,'click-on');
    await button('settings-back');
    await button('open-settings');
    await verifyFull(true,'reopen');
    await button('toggle-screen');
    await verifyFull(false,'click-off');
    await key('F11');
    await verifyFull(true,'native-on');
    await button('toggle-screen');
    await verifyFull(false,'click-after-native');
    await button('toggle-screen');
    await verifyFull(true,'start-full');
    await button('settings-back');
  }
  await button('start-game');
  await ready(()=>document.activeElement?.id==='command-Room'&&!document.activeElement.readOnly);
  if(fullscreen)await verifyScene(true);
  console.log('MENU-ROOM');
  const note=join(root,'Lab','note.txt');
  fs.writeFileSync(note,'disk-menu');
  const [width,height]=await run(()=>{
    window.clickTest={blur:0,context:0,down:0};
    document.activeElement.addEventListener('blur',()=>clickTest.blur++);
    window.addEventListener('contextmenu',e=>{if(e.defaultPrevented)clickTest.context++});
    window.addEventListener('pointerdown',e=>{if(e.defaultPrevented)clickTest.down++});
    return [innerWidth,innerHeight];
  });
  await key('s');
  for(const [x,y] of [[.3,.39],[.9,.8],[.1,.9],[.5,.01],[.75,.99]]){
    await click(x*width,y*height);
    await click(x*width,y*height,'right');
  }
  await key('Escape');
  for(const letter of 'leep')await key(letter);
  const state=await run(()=>({...clickTest,id:document.activeElement.id,text:document.activeElement.value,
    menu:document.getElementById('game-menu').open}));
  if(state.blur||state.id!=='command-Room'||state.text!=='sleep'||state.menu||state.down!==10||state.context!==5)
    throw Error('Unexpected scene input '+JSON.stringify(state));
  console.log('NATIVE-INPUT-OK',JSON.stringify(state));
  await key('Return');
  await ready(()=>document.getElementById('game-menu').dataset.page==='pause');
  await key('Down');
  await key('Return');
  await ready(()=>document.getElementById('game-menu').dataset.page==='settings');
  if(fullscreen){
    await verifyFull(true,'pause');
    await button('toggle-screen');
    await verifyFull(false,'pause-off');
    await button('settings-back');
    await button('resume-game');
    await verifyScene(false);
    for(const letter of 'sleep')await key(letter);
    const resumed=await run(()=>({id:document.activeElement.id,value:document.activeElement.value}));
    console.log('RESUME-INPUT',JSON.stringify(resumed));
    if(resumed.id!=='command-Room'||resumed.value!=='sleep')throw Error('Lost input after resume');
    await key('Return');
    await ready(()=>!!document.querySelector('#game-menu[open][data-page="pause"] #open-settings'));
    await button('open-settings');
    await button('toggle-screen');
    await verifyFull(true,'pause-on');
    // The resized dialog can place a different control under the pointer.
    // Select the full-screen button with the keyboard before pressing Enter.
    content.sendInputEvent({type:'mouseMove',x:2,y:2});
    for(let i=0;i<14&&!await run(()=>document.activeElement?.id==='toggle-screen');i++)await key('Down');
    if(!await run(()=>document.activeElement?.id==='toggle-screen'))throw Error('Fullscreen unreachable by keyboard');
    await key('Return');
    await verifyFull(false,'keyboard-off');
    await button('toggle-screen');
    await verifyFull(true,'pause-again');
  }
  await run(()=>{
    const volume=document.getElementById('volume-speech');
    volume.value='24';
    volume.dispatchEvent(new Event('input',{bubbles:true}));
    document.getElementById('settings-back').click();
  });
  console.log('MENU-PAUSED');
  const loaded=new Promise(resolve=>content.once('did-finish-load',resolve));
  await run(()=>{setTimeout(()=>document.getElementById('return-home').click(),50)});
  await Promise.race([loaded,wait(9500).then(()=>{throw Error('Home did not load')})]);
  console.log('MENU-RELOADED');
  await ready(()=>!!document.getElementById('start-game'));
  if(fs.readFileSync(note,'utf8')!==seed.files['Lab:/']['note.txt'])throw Error('Menu did not reset disk');
  if(fullscreen){
    await button('open-settings');
    await verifyFull(true,'return-home');
    await button('toggle-screen');
    await verifyFull(false,'restore');
    await button('settings-back');
  }
  await run(()=>{
    document.getElementById('open-settings').click();
    if(document.getElementById('volume-speech').value!=='24')throw Error('Settings lost on reload');
    document.getElementById('settings-back').click();
  });
  win.once('closed',()=>console.log('DISK-MENU-EXIT-OK'));
  console.log('MENU-EXIT');
  await run(()=>{setTimeout(()=>document.getElementById('exit-game').click(),50)});
}

async function play(commands,p,story,ending,pass=0){
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  let frames=0,at=performance.now();
  const sample=now=>{
    frames++;
    if(now-at>=12000){
      console.log('frame rate',Math.round(frames*1000/(now-at)),document.visibilityState);
      frames=0;at=now;
    }
    requestAnimationFrame(sample);
  };
  requestAnimationFrame(sample);
  const current=()=>[...document.querySelectorAll('input[id^="command-"]')].find(i=>!i.disabled);
  const until=async(test,limit=53000)=>{
    const at=performance.now();
    while(!test()){
      if(performance.now()-at>limit)throw Error('Timeout '+current()?.parentNode.textContent.slice(0,160));
      await wait(100);
    }
  };
  async function send(line,delay=160){
    if(!current())window.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
    await until(()=>current()&&!current().readOnly&&document.querySelector('#stage').getAttribute('aria-busy')!=='true');
    const input=current();
    console.log(Math.round(performance.now()),input.id,line);
    input.value=line;
    input.dispatchEvent(new Event('input',{bubbles:true}));
    input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
    if((line==='cd fileroom'||line==='cat photo1.png')&&!input.readOnly)
      throw Error('Premature tutorial unlock for '+line);
    await wait(delay);
    if(line==='cd sketchbook'||line.startsWith('mv ')||line==='q')console.log('response',line,input.readOnly,
      input.previousElementSibling.textContent,input.parentNode.firstChild.textContent.slice(0,70));
    if(line.startsWith('mv ')&&input.parentNode.firstChild.textContent.includes('文件不存在'))
      throw Error('Missing file after '+line);
    if(line==='cd sketchbook')await until(()=>input.previousElementSibling.textContent.includes('/sketchbook'),6000);
  }
  await until(()=>document.getElementById('start-game'));
  const heard=()=>JSON.parse(localStorage.getItem(p.heardLinesKey)||'[]');
  if(pass===2&&(!heard().includes('whereKey')||localStorage.getItem(p.openingCallKey)!=='1'))
    throw Error('First process did not persist the completed call');
  if(pass===3&&(heard().length||localStorage.getItem(p.openingCallKey)||localStorage.getItem(p.clearedKey)))
    throw Error('Progress remained after reset');
  document.getElementById('start-game').click();
  await until(()=>!document.getElementById('game-menu').open&&current()&&!current().readOnly);
  if(pass===3){
    if(!current().parentNode.textContent.includes(commands[0]))throw Error('No tutorial after reset');
    console.log('REPLAY-RESET-OK');
    return {ok:true};
  }
  if(pass!==2)for(const line of commands)await send(line,250);
  await send('run phone');
  await until(()=>current()&&!current().readOnly);
  const start=performance.now();
  if(pass){
    if(localStorage.getItem(p.openingCallKey)!==String(pass))throw Error('Wrong opening order');
    const clock=async()=>{await send('run clock');return current().parentNode.firstChild.textContent};
    await send('forever');
    const frozen=await clock();
    await wait(1800);
    if(frozen!==await clock()||!frozen.includes('min'))throw Error('Clock was not frozen');
    await send('forever');
    await wait(1500);
    if(frozen===await clock())throw Error('Clock did not resume');
    const captions=new Set(),subtitle=document.getElementById('voice-subtitle');
    const watcher=new MutationObserver(()=>{if(subtitle.textContent)captions.add(subtitle.textContent)});
    watcher.observe(subtitle,{childList:true});
    await send('run phone');
    await send(p.labPhone);
    await until(()=>current()?.id==='command-Lab'&&!current().readOnly);
    watcher.disconnect();
    if(!heard().includes('whereKey')||(pass===2?captions.size!==2:captions.size<6))
      throw Error('Unexpected call '+[...captions].join(' / '));
    console.log('REPLAY-CALL-OK',pass,captions.size,frozen.split('\n')[0]);
    if(pass===2)setTimeout(()=>void send('reset'),300);
    return {ok:true,reset:pass===2};
  }
  if(ending){
    await send(p.finalDeleteCommand+' '+p.finalDeleteAddress);
    await until(()=>localStorage.getItem(p.clearedKey)==='true');
    return {awaitClose:true};
  }
  const direction=()=>document.getElementById('voice-direction').textContent;
  const pickup=async()=>{
    await until(()=>direction()==='run phone');
    await send('run phone');
    await until(()=>current()&&!current().readOnly&&direction()!=='run phone');
  };
  if(story){
    for(const line of ['cd /fileroom','cd cb2-2','mount card.txt','cd /','umount card.txt','cat card','q'])await send(line);
  }
  await send('run phone');
  await send(p.labPhone,3200);
  await until(()=>current()?.id==='command-Lab');
  await send('echo 01234 > note',500);
  console.log('EXTERNAL');
  await wait(2400);
  await send('cat note');
  await until(()=>current().parentNode.textContent.includes('cat: note: Permission denied'));
  await send('cat qa-roundtrip');
  await until(()=>current().parentNode.textContent.includes('edited-outside'));
  console.log('DISK-ROUNDTRIP-OK');
  if(story){
    const run=async(...lines)=>{for(const line of lines)await send(line)};
    let visits=0;
    async function wall(){
      await send('cd /bookshelf',4600);
      const canvas=document.querySelector('#stage canvas');
      await until(()=>{
        const box=canvas.getBoundingClientRect();
        for(let i=1;i<36;i++)for(let j=1;j<36;j++){
          const point={clientX:box.left+i*box.width/36,clientY:box.top+j*box.height/36};
          canvas.onpointermove({...point,pointerId:1});
          if(canvas.classList.contains('over-device')){
            if(++visits%2===1)canvas.dispatchEvent(new MouseEvent('click',{...point,bubbles:true,button:0}));
            else window.dispatchEvent(new KeyboardEvent('keydown',{key:'k',bubbles:true,cancelable:true}));
            return true;
          }
        }
        return false;
      });
      await until(()=>current()&&!current().readOnly);
      if(current().value)throw Error('Unexpected text from panorama');
      await send('mount computer');
    }
    const call=async number=>{
      await send('cd /',1200);
      await send('run phone');
      await send(number,3500);
      await until(()=>current()?.id===(number===p.labPhone?'command-Lab':'command-Room'));
    };
    await send('q');
    await wall();
    await run('cd x02-y02','cd box','mv key ../cb2-2');
    await call(p.roomPhone);
    await run('cd fileroom/cb2-2','run key','cd diary','cat 061223','cat 061225','cat 061231','q');
    if(!current()?.previousElementSibling.textContent.includes('/diary'))throw Error('q left locked diary');
    await send('cd /');
    await pickup();
    await call(p.labPhone);
    await run('run radio',p.targetRadioChannel,'run mic',p.targetMicPhrase);
    await until(()=>current()?.id==='command-Studio');
    await until(()=>direction().startsWith('cd diary'));
    await run('cd diary','cat '+p.dreamDiaryName,'q','run easel',p.dreamDiaryName,'cat easel');
    await until(()=>current()?.id==='command-Room');
    await until(()=>current()?.previousElementSibling.textContent.includes('/sketchbook'));
    await wait(2200);
    if(!current().readOnly||direction().includes('mv hometown'))throw Error('Premature painting release');
    window.dispatchEvent(new KeyboardEvent('keydown',{key:' ',code:'Space',bubbles:true,cancelable:true}));
    await until(()=>!current()?.readOnly&&direction().includes('mv hometown'));
    if(current().value)throw Error('Continuation key leaked');
    await run('cat '+p.portfolio[1],'cat hometown.png','q');
    if(!current()?.previousElementSibling.textContent.includes('/sketchbook'))throw Error('q left archive');
    await run('mv hometown.png /fileroom/cb2-2');
    await call(p.labPhone);
    await wall();
    await run('cd x02-y02','cd cb2-2','mount hometown.png','cd workbench',
      'umount hometown.png','run board');
    await pickup();
    await send('q');
    await wall();
    await run('cd x07-y03','cat 1','cat 2','cat 4');
    await until(()=>current().parentNode.textContent.includes(p.finalDeleteAddress)&&heard().includes('really'));
    await send('q');
    await call(p.roomPhone);
    await pickup();
    if(!current().parentNode.textContent.includes(p.finalDeleteAddress))throw Error('Room did not display the reported address');
    await send(p.finalDeleteCommand+' '+p.finalDeleteAddress);
    await until(()=>localStorage.getItem(p.clearedKey)==='true');
    return {ok:true,ms:Math.round(performance.now()-start)};
  }
  // The first print was moved on disk above. Browse the remaining two,
  // close in hand and reopen the same volume before the real timeout.
  await send('q');
  await send('run phone');
  await send(p.roomPhone,3500);
  await until(()=>current()?.id==='command-Room');
  await send('cd /fileroom/cb4-1/sketchbook');
  const inAlbum=()=>current()?.previousElementSibling.textContent.includes('/sketchbook');
  await until(()=>inAlbum()&&!current().readOnly);
  const sheet=async name=>{
    await send('cat '+name);
    if(!current()?.readOnly)throw Error('No page animation for '+name);
    await until(()=>!current()?.readOnly);
  };
  await sheet(p.portfolio[1]);
  await sheet(p.portfolio[2]);
  await send('q');
  await until(()=>!current()?.readOnly);
  if(!inAlbum())throw Error('q removed the held album');
  await sheet(p.portfolio[1]);
  console.log('DISK-READ-REOPEN-OK');
  // Cross the original deadline with the pause menu open. A stale timeout
  // must not restore GameFiles while the clock is stopped.
  const deadline=start+p.durationSeconds*1000;
  await wait(Math.max(0,deadline-12000-performance.now()));
  await send('sleep');
  const menu=document.getElementById('game-menu');
  await wait(Math.max(0,deadline+2500-performance.now()));
  if(!menu.open||menu.dataset.page!=='pause'||document.querySelector('.terminal-ending,.signal-hold'))
    throw Error('Round ended during sleep');
  console.log('PAUSED-PAST-DEADLINE');
  const resumed=performance.now();
  document.getElementById('resume-game').click();
  await until(()=>inAlbum()&&!current().readOnly,4000);
  await until(()=>!current(),20000);
  if(performance.now()-resumed<5000)throw Error('Countdown included menu time');
  await until(()=>document.querySelector('.signal-hold'),25000);
  if(document.querySelector('.terminal-ending')||localStorage.getItem(p.clearedKey)||
    localStorage.getItem(p.openingCallKey)!=='1')throw Error('Unexpected result after expiry');
  for(const key of [...'reset','Enter'])window.dispatchEvent(new KeyboardEvent('keydown',{key}));
  await wait(800);
  if(!document.querySelector('.signal-hold')||current())throw Error('Timeout did not stay frozen');
  return {ok:true,ms:Math.round(performance.now()-start)};
}
