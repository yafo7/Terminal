// Run the normal Vite entry in a fresh, muted headless Chromium profile.
// Neither the authoring server nor the acceptance snapshot receives test input.
import {createServer} from 'vite';
import {spawn} from 'node:child_process';
import {existsSync,readFileSync,mkdirSync,mkdtempSync,rmSync,appendFileSync,writeFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';

const browser=process.env.CHROME_PATH||[
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/chromium','/usr/bin/google-chrome'
].find(existsSync);
if(!browser)throw Error('Set CHROME_PATH to a Chromium browser.');
const mode=process.argv[2]||'story';
if(!['story','timeout','cycles','motion','linear','lifecycle','proof','controls','album','terminal','signal'].includes(mode))throw Error('Unknown scenario');
const width=Number(process.argv[3]||1280);
const count=Number(process.argv[4]||3);
if(!Number.isInteger(width)||width<640||width>4096||!Number.isInteger(count)||count<1||count>100)throw Error('Invalid size/count');
const key=randomUUID();
const folder=resolve('.build/qa');
mkdirSync(folder,{recursive:true});
const file=join(folder,mode+'-'+width+'-'+Date.now()+'.jsonl');
console.log(file);
let finish;
const done=new Promise(r=>finish=r);
const server=await createServer({
  root:'desk3d',cacheDir:join(folder,'cache-'+key),logLevel:'error',
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null},
  plugins:[{name:'isolated-playthrough',
    configureServer(server){
      server.middlewares.use(async(req,res,next)=>{
        const path=req.url.split('?')[0];
        if(path==='/'+key){
          res.setHeader('Content-Type','text/html; charset=utf-8');
          if(mode==='proof'){
            res.end(readFileSync('.build/proof/TerminalSeven-proof.html','utf8')
              .replace('</html>',()=>'<script>'+readFileSync('scripts/proof-check.js','utf8')+'</script></html>'));
            return;
          }
          res.end(readFileSync('desk3d/index.html','utf8').replace('./entry.ts','/__soak.js'));return;
        }
        if(path!=='/'+key+'/report'||req.method!=='POST')return next();
        const parts=[];
        for await(const part of req)parts.push(part);
        const msg=JSON.parse(Buffer.concat(parts));
        if(mode==='signal'&&msg.event==='frames'){
          const sheet=file.replace('.jsonl','.jpg');
          writeFileSync(sheet,Buffer.from(msg.data,'base64'));
          delete msg.data;
          msg.sheet=sheet;
        }
        appendFileSync(file,JSON.stringify(msg)+'\n');
        if(msg.event!=='command')console.log(JSON.stringify(msg));
        res.end('ok');
        if(msg.done)finish(msg.error);
      });
    },
    transform(code,id){
      if(id.endsWith('/desk3d/main.ts'))return code+
        '\nexport const inspectTest=()=>({stage,walk,sceneBus,busy,current,requested,waitingForProps,terminal,sceneProps,opening,renderer,countdown,ending,ended,storage,view,target,playClock,mix,transport,movie,connectedCall,signal,select});';
    },
    resolveId(id){if(id==='/__soak.js'||id==='/__terminal.js'||id==='/__signal.js')return id},
    load(id){
      if(id==='/__soak.js')return readFileSync('scripts/soak-client.js','utf8');
      if(id==='/__terminal.js')return readFileSync('scripts/soak-terminal.js','utf8');
      if(id==='/__signal.js')return readFileSync('scripts/soak-signal.js','utf8');
    }
  }]
});
await server.listen();
const dir=mkdtempSync(join(tmpdir(),'terminal-ok-qa-'));
const view=mode==='cycles'?'&preview=1#03':['album','signal'].includes(mode)?'&preview=1#01':'';
const url=server.resolvedUrls.local[0]+key+'?mode='+mode+'&width='+width+'&count='+count+view;
const child=spawn(browser,['--headless=new','--user-data-dir='+dir,'--no-default-browser-check','--no-first-run',
  '--disable-background-networking','--disable-extensions','--mute-audio','--autoplay-policy=no-user-gesture-required',
  '--force-device-scale-factor=1','--window-size='+(width+30)+','+Math.round(width*.62),url],{windowsHide:true,stdio:'ignore'});
child.on('exit',code=>finish('Early exit '+code));
child.on('error',e=>finish(e.message));
const timer=setTimeout(()=>finish('Watchdog expired'),(mode==='proof'?30:mode==='cycles'?150+count*80:650)*1000);
process.once('SIGINT',()=>finish('Interrupted'));
const failure=await done;
clearTimeout(timer);
child.kill();
await server.close();
await new Promise(resolve=>setTimeout(resolve,1200));
for(const path of [dir,join(folder,'cache-'+key)]){
  try{rmSync(path,{recursive:true,force:true,maxRetries:8,retryDelay:200})}
  catch{console.warn('Profile still busy',path)}
}
if(failure){console.error(failure);process.exitCode=1}
