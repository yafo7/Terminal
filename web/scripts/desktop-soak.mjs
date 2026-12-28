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
const menus=process.argv[3]==='controls';
const archive=join(src,'resources/app.asar');
if(!existsSync(archive))throw Error(archive);
const main=join(dest,'resources/app/main.cjs');
cpSync(src,dest,{recursive:true,filter:file=>file!==archive&&!file.endsWith('GameFiles')});
extractAll(archive,join(dest,'resources/app'));
const code=readFileSync(main,'utf8');
if(!code.includes('async function selfCheck()'))throw Error('Missing test entry');
// Register a watcher in the isolated test process before the fixed QA entry.
// Check the real deadline before the short built-in disk probe does a reset.
function observe(content,root,fs,join,story,portfolio){
  const note=join(root,'Lab','note.txt');
  const album=join(root,'Room','fileroom','cb4-1','sketchbook');
  const moved=join(root,'Room','fileroom','cb2-2',portfolio[0]);
  content.on('console-message',event=>{
    if(!event.message.startsWith('THREE.'))console.log('GAME',event.message);
    if(event.message==='EXTERNAL'){
      if(fs.readFileSync(note,'utf8')!=='82460')throw Error('Echo did not reach disk');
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
    if(fs.readFileSync(note,'utf8')!==''||fs.existsSync(moved)||fs.existsSync(join(root,'Lab','qa-roundtrip.txt')))
      throw Error('Disk did not reset');
    console.log('DISK-RESET-OK');
  };
}
const test=code.split('async function selfCheck()')[0]
  .replace('60000).unref','545000).unref')
  .replace('const status=await content.executeJavaScript',
    'const verifyReset=('+observe.toString()+')(content,root,fs,join,'+story+','+JSON.stringify(config.portfolio)+');const status=await content.executeJavaScript')
  .replace('if(status.ok){','verifyReset();if(status.ok){');
if(!test.includes('verifyReset()'))throw Error('Missing desktop probe');
const args=JSON.stringify([lessons.map(l=>l.command),config,story]);
if(menus){
  const probe=code.replace('const status=await content.executeJavaScript',
    'return ('+checkMenus.toString()+')(content,win,root,seed,fs,join);const status=await content.executeJavaScript');
  if(probe===code)throw Error('Desktop menu probe missing');
  writeFileSync(main,probe);
}else writeFileSync(main,test+'\nasync function selfCheck(){return ('+play.toString()+')(...'+args+')}');
try{
  const exe=existsSync(join(dest,'TerminalSeven.exe'))?'TerminalSeven.exe':basename(src)+'.exe';
  const result=spawnSync(join(dest,exe),['--self-check'],{windowsHide:true,stdio:'inherit',timeout:550000});
  if(result.status!==0)throw result.error??Error('Desktop soak failed '+result.status);
}finally{rmSync(dest,{recursive:true,force:true,maxRetries:5,retryDelay:500})}

// This run uses the same hidden, disposable application and GameFiles as the
// disk route above. Navigation and window.close() must both reach Electron.
async function checkMenus(content,win,root,seed,fs,join){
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
  await ready(()=>!!document.getElementById('start-game'));
  await click(...await run(()=>{
    const r=document.getElementById('start-game').getBoundingClientRect();
    return [r.x+r.width/2,r.y+r.height/2];
  }));
  await ready(()=>document.activeElement?.id==='command-Room'&&!document.activeElement.readOnly);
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
  await run(()=>{
    document.getElementById('open-settings').click();
    if(document.getElementById('volume-speech').value!=='24')throw Error('Settings lost on reload');
    document.getElementById('settings-back').click();
  });
  win.once('closed',()=>console.log('DISK-MENU-EXIT-OK'));
  console.log('MENU-EXIT');
  await run(()=>{setTimeout(()=>document.getElementById('exit-game').click(),50)});
}

async function play(commands,p,story){
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const current=()=>[...document.querySelectorAll('input[id^="command-"]')].find(i=>!i.disabled);
  const until=async(test,limit=35000)=>{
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
  document.getElementById('start-game').click();
  await until(()=>current()&&!current().readOnly);
  for(const line of commands)await send(line,250);
  await send('run phone');
  await until(()=>current()&&!current().readOnly);
  const start=performance.now();
  await send('run phone');
  await send(p.labPhone,3200);
  await until(()=>current()?.id==='command-Lab');
  await send('echo 82460 > note',1500);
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
    await run('cd fileroom/cb2-2','run key','cd /fileroom/cb3-2/diary','cat 061223','cat 061225','cat 061231','q');
    if(!current()?.previousElementSibling.textContent.includes('/diary'))throw Error('q left locked diary');
    await call(p.labPhone);
    await run('run radio',p.targetRadioChannel,'run mic',p.targetMicPhrase);
    await until(()=>current()?.id==='command-Studio');
    await run('cd diary','cat '+p.dreamDiaryName,'q','run easel',p.dreamDiaryName,
      'cd /easel','mv hometown /sketchbook','cd /sketchbook','cat hometown','q','cat easel','n','cat easel','y');
    await until(()=>current()?.id==='command-Room');
    await until(()=>current()?.previousElementSibling.textContent.includes('/sketchbook'));
    await run('cat '+p.portfolio[1],'cat hometown.png','q');
    if(!current()?.previousElementSibling.textContent.includes('/sketchbook'))throw Error('q left archive');
    await run('mv hometown.png /fileroom/cb2-2');
    await call(p.labPhone);
    await wall();
    await run('cd x02-y02','cd cb2-2','mv hometown.png /workbench/drafting-board','cd /workbench/drafting-board',
      'run board','hometown.png');
    await wait(3500);
    await send('q');
    await wall();
    await run('cd x07-y03','cat 4','q');
    await call(p.roomPhone);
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
