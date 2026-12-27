import {packager} from '@electron/packager';
import {readFileSync,writeFileSync,existsSync,cpSync,mkdirSync,mkdtempSync,rmSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {join,resolve,basename} from 'node:path';
import rooms from '#rooms';
import {MemoryRoomStorage} from '../desk3d/room-storage.ts';

if(process.platform!=='win32')throw Error('Build on Windows x64');
const version='45.8.2';
const file='electron-v'+version+'-win32-x64.zip';
const runtime=resolve('.build/runtime'),out=resolve('.build/release');
const sha=path=>createHash('sha256').update(readFileSync(path)).digest('hex');
const run=(cmd,args)=>execFileSync(cmd,args,{windowsHide:true,stdio:'inherit'});
for(const dir of [runtime,out])mkdirSync(dir,{recursive:true});
const zip=join(runtime,file);
if(!existsSync(zip)){
  run('curl.exe',['-fSL','--retry','3','-o',zip,'https://github.com/electron/electron/releases/download/v'+version+'/'+file]);
}
// From the checksums distributed with the matching official electron npm package.
if(sha(zip)!=='995589212d0daceb6e37e828dcc565765c343aba9bf2b7acbc4f912c8b1be3b3')throw Error('Invalid runtime '+zip);
const staging=mkdtempSync(resolve('.build/pc-stage-'));
const tag='TerminalSeven-'+new Date().toISOString().replace(/[-:.]/g,'').slice(0,15)+'Z';
const folder=join(out,tag);
const json=(name,data)=>writeFileSync(join(staging,name),JSON.stringify(data));
try{
  for(const name of ['main.cjs','preload.cjs','mirror.cjs'])cpSync('desktop/'+name,join(staging,name));
  json('package.json',{name:'terminal-seven',productName:'Terminal Seven',version:'0.1.0',main:'main.cjs'});
  json('seed.json',{files:new MemoryRoomStorage(rooms).snapshot.files,
    mirrors:Object.fromEntries(Object.entries(rooms.rules).map(([path,value])=>[path,value.mirror])),
    links:Object.fromEntries(Object.entries(rooms.rules).map(([path,value])=>[path,value.transfer]))});
  cpSync('.build/player',join(staging,'www'),{recursive:true});
  const [app]=await packager({dir:staging,out:folder,platform:'win32',arch:'x64',
    name:'TerminalSeven',executableName:'TerminalSeven',asar:true,
    prune:false,electronVersion:version,electronZipDir:runtime,overwrite:false});
  const exe=join(app,'TerminalSeven.exe');
  if(!existsSync(exe))throw Error('Missing executable');
  console.log(exe);
  run(exe,['--self-check']);
  const archive=join(out,tag+'-win-x64.zip');
  run('tar.exe',['-a','-c','-f',archive,'-C',folder,basename(app)]);
  const unpack=mkdtempSync(resolve('.build/中文路径 ZIP-'));
  try{
    run('tar.exe',['-xf',archive,'-C',unpack]);
    const installed=join(unpack,basename(app));
    for(const name of ['TerminalSeven.exe','resources/app.asar']){
      if(sha(join(installed,name))!==sha(join(app,name)))throw Error('ZIP mismatch '+name);
    }
    run(join(installed,'TerminalSeven.exe'),['--self-check']);
  }finally{rmSync(unpack,{recursive:true,force:true,maxRetries:6,retryDelay:350})}
  const digest=sha(archive);
  writeFileSync(archive+'.sha256',digest+'  '+basename(archive)+'\n');
  console.log(archive,digest);
}finally{
  rmSync(staging,{recursive:true,force:true});
}
