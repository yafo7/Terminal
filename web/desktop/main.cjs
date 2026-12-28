const {app,BrowserWindow,protocol,session,ipcMain,dialog}=require('electron');
const {join,dirname}=require('node:path');
const {pathToFileURL}=require('node:url');
const fs=require('node:fs');
const {Mirror}=require('./mirror.cjs');
const www=join(__dirname,'www');
const game='terminal://game/index.html';
const check=process.argv.includes('--self-check');
let win,mirror;
if(check){
  app.setPath('userData',fs.mkdtempSync(join(app.getPath('temp'),'terminal-seven-check-')));
  app.commandLine.appendSwitch('mute-audio');
}
protocol.registerSchemesAsPrivileged([{scheme:'terminal',privileges:{
  standard:true,secure:true,supportFetchAPI:true,stream:true
}}]);
if(!app.requestSingleInstanceLock())app.quit();
else{
  app.on('second-instance',()=>{if(win&&!check){win.restore();win.focus()}});
  app.on('window-all-closed',()=>app.quit());
  app.on('will-quit',()=>{
    if(!mirror)return;
    mirror.close();
    // A normal exit ends the round. Edits made while the app is closed can
    // then be read on the next launch without reviving the previous inventory.
    if(!check&&mirror.rows!==mirror.original){
      try{mirror.reset()}catch(error){console.error('GameFiles reset',error)}
    }
  });
  app.whenReady().then(start).catch(error=>{
    console.error(error);
    if(!check)dialog.showErrorBox('Terminal Seven',error.message);
    app.exit(1);
  });
}
async function start(){
  const seed=require('./seed.json');
  let root=join(check?app.getPath('userData'):dirname(process.execPath),'GameFiles');
  try{mirror=new Mirror(root,www,seed)}
  catch(error){
    if(check)throw error;
    root=join(app.getPath('userData'),'GameFiles');
    mirror=new Mirror(root,www,seed);
    dialog.showMessageBox({type:'info',message:'游戏文件已改用独立目录',detail:root});
  }
  session.defaultSession.setPermissionRequestHandler((_,__,cb)=>cb(false));
  session.defaultSession.setPermissionCheckHandler(()=>false);
  session.defaultSession.webRequest.onBeforeRequest((details,cb)=>{
    cb({cancel:!['terminal:','data:','blob:'].includes(new URL(details.url).protocol)});
  });
  const assets=session.fromPartition('packaged-assets');
  protocol.handle('terminal',async request=>{
    const url=new URL(request.url);
    if(url.host!=='game'||!['GET','HEAD'].includes(request.method))return new Response(null,{status:403});
    try{
      const parts=decodeURIComponent(url.pathname.slice(1)).split('/');
      if(parts.some(s=>!s||s.startsWith('.')||/[\\:\0]/.test(s)))return new Response(null,{status:400});
      const headers={};
      if(request.headers.has('range'))headers.Range=request.headers.get('range');
      const res=await assets.fetch(pathToFileURL(join(www,...parts)).href,{headers});
      if(url.pathname==='/index.html'){
        const h=new Headers(res.headers);
        h.set('Content-Security-Policy',"default-src 'self' blob: data:; script-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'");
        return new Response(res.body,{headers:h,status:res.status});
      }
      return res;
    }catch(error){if(check)console.error(url.pathname,error);return new Response(null,{status:404})}
  });
  win=new BrowserWindow({width:1440,height:810,minWidth:800,minHeight:480,
    backgroundColor:'#080809',show:false,autoHideMenuBar:true,
    webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,
      backgroundThrottling:!check,preload:join(__dirname,'preload.cjs')}});
  win.removeMenu();
  const content=win.webContents;
  let expired=false;
  const fromGame=event=>event.sender===content&&event.senderFrame===content.mainFrame&&
    event.senderFrame.url.split(/[?#]/)[0]===game;
  // Settings and F11 operate the same native window. The renderer still
  // gets no Chromium permissions, including HTML fullscreen.
  const toggleFullscreen=()=>win.setFullScreen(!win.isFullScreen());
  const syncFullscreen=()=>{
    if(!content.isDestroyed())content.send('window:fullscreen',win.isFullScreen());
  };
  win.on('enter-full-screen',syncFullscreen);
  win.on('leave-full-screen',syncFullscreen);
  ipcMain.on('window:fullscreen', (event,action)=>{
    if(!fromGame(event)||win.isDestroyed())return;
    if(action==='toggle')toggleFullscreen();
    else if(action==='read')syncFullscreen();
  });
  ipcMain.on('player:name',event=>{
    // Local, read on explicit whoami only. No directory or account metadata.
    let name='player';
    if(fromGame(event)){
      try{name=require('node:os').userInfo().username||'player'}catch{}
    }
    event.returnValue=name;
  });
  ipcMain.on('round:complete',event=>{if(fromGame(event)&&!win.isDestroyed())win.close()});
  ipcMain.on('round:expired',event=>{if(fromGame(event))expired=true});
  content.setWindowOpenHandler(()=>({action:'deny'}));
  // Returning to the title reloads the exact packaged entry in this window.
  // All other top-level destinations and new windows stay blocked.
  content.on('will-navigate',(event,url)=>{
    if((event.url??url)!==game)event.preventDefault();
  });
  content.on('before-input-event',(event,input)=>{
    if(input.type!=='keyDown')return;
    // A timed-out round lasts until this window is closed. Do not block
    // the window manager, closing shortcuts, or the fullscreen toggle.
    const reload=(input.control||input.meta)&&input.key.toLowerCase()==='r';
    if(expired&&(reload||input.key==='F5')){event.preventDefault();return}
    if(input.isAutoRepeat)return;
    if(input.key==='F11'){event.preventDefault();toggleFullscreen();return}
    if(reload){
      event.preventDefault();
      try{mirror.reset();content.reload()}
      catch(error){dialog.showErrorBox('GameFiles',error.message)}
    }
  });
  ipcMain.handle('rooms:exchange',(event,message)=>{
    if(!fromGame(event))throw Error('Invalid sender');
    return mirror.exchange(message);
  });
  let renderErrors=0;
  if(check){
    content.setAudioMuted(true);
    content.on('console-message',event=>{
      if(event.level==='error'){renderErrors++;console.error(event.message)}
    });
    setTimeout(()=>app.exit(2),60000).unref();
  }else win.once('ready-to-show',()=>win.show());
  await win.loadURL(game);
  if(check){
    const status=await content.executeJavaScript('('+selfCheck.toString()+')()');
    if(status.ok){
      const probe=join(root,'Lab','note.txt');
      fs.writeFileSync(probe,'disk-check');
      mirror.dirty=true;
      const edits=mirror.exchange({});
      status.disk=edits.some(e=>e.path==='Lab:/note.txt'&&e.text==='disk-check');
      mirror.exchange({reset:true});
      status.ok=status.disk&&fs.readFileSync(probe,'utf8')===seed.files['Lab:/']['note.txt'];
    }
    if(renderErrors){status.renderErrors=renderErrors;status.ok=false}
    console.log('SELF-CHECK',JSON.stringify(status));
    app.exit(status.ok?0:1);
  }
}
// Fixed offline check, using its own temp profile, with no external test commands.
async function selfCheck(){
  const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const input=()=>document.getElementById('command-Room');
  if(!document.querySelector('#stage canvas'))throw Error('Missing game '+document.body.textContent.slice(0,200));
  for(let i=0;i<100&&!document.getElementById('start-game');i++)await pause(100);
  const start=document.getElementById('start-game');
  if(!start||input()||!document.getElementById('game-menu').open)throw Error('Missing title');
  start.click();
  const stage=document.getElementById('stage');
  const ready=()=>stage&&stage.getAttribute('aria-busy')!=='true'&&input()&&!input().disabled&&!input().readOnly;
  for(let i=0;i<300&&!ready();i++)await pause(100);
  const canvas=document.querySelector('#stage canvas');
  const status={ok:false,width:canvas.width,height:canvas.height,gl:!!canvas.getContext('webgl2'),
    status:document.querySelector('#status').textContent,input:!!input(),files:!!window.terminalFiles};
  if(!ready()||!status.gl||!status.files)return status;
  input().value='sleep';
  input().dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
  const menu=document.getElementById('game-menu');
  status.menu=menu.open&&menu.dataset.page==='pause'&&document.querySelector('nav').hidden;
  if(!status.menu)return status;
  // An open dialog alone cannot tell a rendered orbit from the fallback.
  // Exercise the bundled model under the actual terminal:// policy.
  const orbit=()=>menu.querySelector('[data-scene="live"] canvas.menu-stage');
  for(let i=0;i<120&&!orbit()&&!menu.querySelector('[data-scene="fallback"]');i++)await pause(100);
  const crt=orbit();
  status.orbit=!!crt&&crt.width>1&&crt.height>1&&
    [...menu.querySelectorAll('[data-desk]')].filter(el=>el.style.transform).length===3;
  if(!status.orbit)return status;
  document.getElementById('resume-game').click();
  if(document.activeElement!==input()||menu.open)return status;
  for(const line of ['run computer','ls','cd fileroom']){
    for(let i=0;i<130&&!ready();i++)await pause(100);
    if(!ready())return status;
    input().value=line;
    input().dispatchEvent(new Event('input',{bubbles:true}));
    input().dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
    await pause(350);
  }
  // Wait for the actual controller to release the keyboard. A cold GPU can
  // still be preparing materials after the nominal four-second walk.
  for(let i=0;i<170;i++){
    if(ready()&&input().previousElementSibling.textContent.includes('fileroom'))break;
    await pause(100);
  }
  status.path=input().previousElementSibling.textContent;
  status.ok=status.path.includes('fileroom')&&ready();
  return status;
}
