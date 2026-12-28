import {spawn} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync} from 'node:fs';
import {join, dirname, resolve} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {build, preview} from 'vite';
import {loadPublishedRooms} from '../desk3d/room-package.ts';
import {checkProject} from './project-check.ts';
import workshopTracks from '../desk3d/workshop-tracks.json' with {type:'json'};
import {PUZZLE_CONFIG as puzzle} from '../desk3d/puzzleConfig.ts';

const web=resolve(import.meta.dirname,'..');
const store=join(web,'.acceptance'), site=join(store,'site'), pointer=join(store,'current');
const host='127.0.0.1', port=5208, origin='http://'+host+':'+port;
const versionPattern=/^v\d{8}-\d{9}$/;
const current=()=>existsSync(pointer)?readFileSync(pointer,'utf8'):'';
const versions=()=>readdirSync(site,{withFileTypes:true})
  .filter(entry=>entry.isDirectory()&&versionPattern.test(entry.name))
  .map(entry=>entry.name).sort().reverse();
mkdirSync(site,{recursive:true});

async function serve(){
  // Only the entry HTML follows the pointer. All resources, including delayed
  // requests on camera changes, have a version in their own URL.
  const recent=new Map();
  await preview({
    root:store,configFile:false,appType:'mpa',build:{outDir:site},
    preview:{host,port,strictPort:true,cors:false},
    plugins:[{name:'terminal-acceptance',configurePreviewServer(server){
      server.middlewares.use((req,res,next)=>{
        const path=req.url.split('?')[0];
        const id=path.split('/')[1];
        if(versionPattern.test(id)){
          recent.set(id,Date.now());
          res.setHeader('Cache-Control','public, max-age=31536000, immutable');
          return next();
        }
        const version=current();
        res.setHeader('Cache-Control','no-store');
        res.setHeader('X-Terminal-Version',version);
        if(path==='/__acceptance'){
          const active=[...recent].filter(([,time])=>Date.now()-time<2*60*60*1000).map(([v])=>v);
          res.setHeader('Content-Type','application/json');
          return res.end(JSON.stringify({project:web,version,active}));
        }
        res.setHeader('Content-Type','text/html; charset=utf-8');
        if(path==='/versions'){
          const links=versions().map(v=>'<li>'+v+(v===version?' · 当前':'')+
            '　<a href="/'+v+'/index.html?preview=1#01">场景</a>　<a href="/'+v+'/library.html#scenes">素材库</a></li>');
          return res.end('<!doctype html><meta charset="utf-8"><title>Terminal OK · 验收版本</title>'+
            '<h1>Terminal OK · 验收版本</h1><a href="/library.html#scenes">最新验收版</a><ol>'+links.join('')+'</ol>');
        }
        if(!['/','/index.html','/library.html','/print-lab.html'].includes(path))return res.writeHead(404).end();
        if(!versionPattern.test(version))return res.writeHead(503).end('尚未发布验收版本');
        recent.set(version,Date.now());
        res.end(readFileSync(join(site,version,path==='/'?'index.html':path.slice(1))));
      });
    }}]
  });
  console.log('Terminal OK · '+origin+'/library.html#scenes');
}

async function status(){
  const response=await fetch(origin+'/__acceptance',{signal:AbortSignal.timeout(2500)});
  const data=await response.json();
  if(data.project!==web)throw Error('Port 5208 belongs to another project');
  return data;
}

async function ensureServer(){
  try{return await status()}catch(error){
    if(error.cause?.code!=='ECONNREFUSED')throw error;
  }
  const child=spawn(process.execPath,[fileURLToPath(import.meta.url),'serve'],
    {cwd:web,windowsHide:true,detached:true,stdio:'ignore'});
  child.unref();
  for(let i=0;i<60;i++){
    await sleep(150);
    if(child.exitCode!==null)break;
    try{return await status()}catch(error){
      if(error.cause?.code!=='ECONNREFUSED')throw error;
    }
  }
  throw Error('Cannot start the acceptance server on '+origin);
}

async function verify(version){
  const base='/'+version+'/';
  async function get(path,method='GET'){
    const response=await fetch(origin+base+path,{method,signal:AbortSignal.timeout(10000)});
    if(!response.ok)throw Error('Acceptance check failed: '+path+' ('+response.status+')');
    return response.text();
  }
  for(const entry of ['index.html','library.html','print-lab.html','title/index.html']){
    const html=await get(entry);
    const files=[...html.matchAll(/(?:href|src)="([^"]+\.(?:js|css))"/g)].map(m=>m[1]);
    if(!files.length||files.some(file=>!file.startsWith(base)))throw Error('Unversioned assets in '+entry);
    for(const file of files)await get(file.slice(base.length),'HEAD');
  }
  await loadPublishedRooms(path=>get(path.split('/').map(encodeURIComponent).join('/')));
  const tracks=Object.keys(workshopTracks);
  for(let i=0;i<tracks.length;i+=6){
    await Promise.all(tracks.slice(i,i+6).map(id=>get('audio/workshop/'+id+'.mp3','HEAD')));
  }
  const short=[...Object.keys(puzzle.phoneLineMs),...Object.keys(puzzle.painterLineMs)];
  await Promise.all(short.map(role=>get('audio/'+role+'.wav','HEAD')));
  console.log('Workshop speech on acceptance server:',tracks.length,'+ short takes:',short.length);
  const assets=readdirSync(join(site,version,'assets'));
  for(const file of ['desk.glb','sets/13/stage.glb','sets/15/stage.glb','sets/16/stage.glb',
    'library/index.json','library/diary.json','audio/foley.wav','audio/title.mp3','audio/lab.mp3',
    'audio/approach.wav','audio/cats.mp3',...assets.filter(f=>f.endsWith('.glb')).map(f=>'assets/'+f)])
    await get(file,'HEAD');
}

async function publish(){
  const before=(await ensureServer()).version;
  const id='v'+new Date().toISOString().replace(/[-:.Z]/g,'').replace('T','-');
  const temp=join(store,id), target=join(site,id);
  await build({root:join(web,'desk3d'),base:'/'+id+'/',logLevel:'warn',
    build:{outDir:temp,emptyOutDir:false}});
  await checkProject('full',temp);
  renameSync(temp,target);
  try{
    await verify(id);
    const {version,active}=await status();
    if(version!==before)throw Error('Another publication finished during this build');
    const pending=join(store,id+'.tmp');
    writeFileSync(pending,id);
    renameSync(pending,pointer);
    console.log('Published '+id+' · '+origin+'/index.html?preview=1#01');
    // Keep the last three releases plus any recently used by a tester.
    for(const old of versions().slice(3)){
      if(old===current()||active.includes(old))continue;
      const path=resolve(site,old);
      if(dirname(path)===site&&versionPattern.test(old)){
        try{rmSync(path,{recursive:true})}catch(error){console.warn(error.message)}
      }
    }
  }catch(error){
    if(current()!==id)renameSync(target,temp);
    throw error;
  }
}

if(process.argv[2]==='serve')await serve();
else if(process.argv[2]==='publish')await publish();
else throw Error('Expected serve or publish');
