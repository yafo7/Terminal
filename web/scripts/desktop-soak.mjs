// Test a private unpacked copy. The ZIP, the installation and the player's
// profile are never modified. The extra harness is absent from shipped code.
import {extractAll} from '@electron/asar';
import {join,resolve} from 'node:path';
import {cpSync,mkdtempSync,readFileSync,writeFileSync,rmSync,existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {lessons} from '../desk3d/opening.ts';
import {PUZZLE_CONFIG as config} from '../desk3d/puzzleConfig.ts';

if(!process.argv[2])throw Error('Pass an extracted TerminalSeven-win32-x64 directory');
const src=resolve(process.argv[2]),dest=mkdtempSync(resolve('.build/desktop-test-'));
const story=process.argv[3]==='story';
const archive=join(src,'resources/app.asar');
if(!existsSync(archive))throw Error(archive);
const main=join(dest,'resources/app/main.cjs');
cpSync(src,dest,{recursive:true,filter:file=>file!==archive&&!file.endsWith('GameFiles')});
extractAll(archive,join(dest,'resources/app'));
const code=readFileSync(main,'utf8');
if(!code.includes('async function selfCheck()'))throw Error('Missing test entry');
// Register a watcher in the isolated test process before the fixed QA entry.
// Check the real deadline before the short built-in disk probe does a reset.
function observe(content,root,fs,join,story){
  const note=join(root,'Lab','note.txt');
  content.on('console-message',event=>{
    if(!event.message.startsWith('THREE.'))console.log('GAME',event.message);
    if(event.message==='EXTERNAL'){
      if(fs.readFileSync(note,'utf8')!=='82460')throw Error('Echo did not reach disk');
      fs.writeFileSync(note,'edited-outside');
    }
  });
  return ()=>{
    if(story){
      const picture=join(root,'Lab','workbench','drafting-board','dream.png');
      if(fs.readFileSync(picture).subarray(1,4).toString()!=='PNG')throw Error('Missing board painting');
      for(const drawer of ['Room/fileroom/cb2-2','Lab/bookshelf/x02-y02/cb2-2']){
        if(!fs.existsSync(join(root,drawer,'key.obj'))||fs.existsSync(join(root,drawer,'dream.png')))throw Error('Shared inventory mismatch');
      }
      console.log('DISK-ROUTE-OK');
      return;
    }
    if(fs.readFileSync(note,'utf8')!=='')throw Error('Disk did not reset');
    console.log('DISK-RESET-OK');
  };
}
const test=code.split('async function selfCheck()')[0]
  .replace('60000).unref','545000).unref')
  .replace('const status=await content.executeJavaScript',
    'const verifyReset=('+observe.toString()+')(content,root,fs,join,'+story+');const status=await content.executeJavaScript')
  .replace('if(status.ok){','verifyReset();if(status.ok){');
if(!test.includes('verifyReset()'))throw Error('Missing desktop probe');
const args=JSON.stringify([lessons.map(l=>l.command),config,story]);
writeFileSync(main,test+'\nasync function selfCheck(){return ('+play.toString()+')(...'+args+')}');
try{
  const result=spawnSync(join(dest,'TerminalSeven.exe'),['--self-check'],{windowsHide:true,stdio:'inherit',timeout:550000});
  if(result.status!==0)throw result.error??Error('Desktop soak failed '+result.status);
}finally{rmSync(dest,{recursive:true,force:true,maxRetries:5,retryDelay:500})}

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
    await until(()=>current()&&!current().readOnly&&document.querySelector('progress').hidden);
    const input=current();
    console.log(Math.round(performance.now()),input.id,line);
    input.value=line;
    input.dispatchEvent(new Event('input',{bubbles:true}));
    input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
    if((line==='cd fileroom'||line==='cat photo1')&&!input.readOnly)
      throw Error('Premature tutorial unlock for '+line);
    await wait(delay);
    if(line==='cd sketchbook'||line.startsWith('mv ')||line==='q')console.log('response',line,input.readOnly,
      input.previousElementSibling.textContent,input.parentNode.firstChild.textContent.slice(0,70));
    if(line.startsWith('mv ')&&input.parentNode.firstChild.textContent.includes('文件不存在'))
      throw Error('Missing file after '+line);
    if(line==='cd sketchbook')await until(()=>input.previousElementSibling.textContent.includes('/sketchbook'),6000);
  }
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
  await until(()=>current().parentNode.textContent.includes('edited-outside'));
  console.log('DISK-ROUNDTRIP-OK');
  if(story){
    const run=async(...lines)=>{for(const line of lines)await send(line)};
    async function wall(){
      await send('cd /bookshelf',4600);
      const canvas=document.querySelector('#stage canvas');
      await until(()=>{
        const box=canvas.getBoundingClientRect();
        for(let i=1;i<36;i++)for(let j=1;j<36;j++){
          const point={clientX:box.left+i*box.width/36,clientY:box.top+j*box.height/36};
          canvas.onpointermove({...point,pointerId:1});
          if(canvas.classList.contains('over-device')){
            canvas.onpointerup({...point,pointerId:-1});
            return true;
          }
        }
        return false;
      });
      await wait(1800);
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
    await run('cd fileroom/cb2-2','run key','cd /fileroom/cb3-2/diary','cat 1225','q');
    await call(p.labPhone);
    await run('run radio',p.targetRadioChannel,'run mic',p.targetMicPhrase);
    await until(()=>current()?.id==='command-Studio');
    await run('cd diary','cat '+p.dreamDiaryName,'q','run easel',p.dreamDiaryName,
      'cd /easel','mv dream /sketchbook','cd /sketchbook','cat dream','q','cat easel','n','cat easel','y');
    await until(()=>current()?.id==='command-Room');
    await run('q','cd sketchbook','mv dream.png /fileroom/cb2-2');
    await call(p.labPhone);
    await wall();
    await run('cd x02-y02','cd cb2-2','mv dream.png /workbench/drafting-board','cd /workbench/drafting-board',
      'run board','dream.png');
    await wait(3500);
    await send('q');
    await wall();
    await run('cd x07-y03','cat 4','q');
    await call(p.roomPhone);
    await send(p.finalDeleteCommand+' '+p.finalDeleteAddress);
    await until(()=>localStorage.getItem(p.clearedKey)==='true');
    return {ok:true,ms:Math.round(performance.now()-start)};
  }
  await until(()=>document.querySelector('.terminal-ending'),430000);
  await wait(800);
  return {ok:true,ms:Math.round(performance.now()-start)};
}
