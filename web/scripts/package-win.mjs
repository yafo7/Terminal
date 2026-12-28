import {packager} from '@electron/packager';
import {extractFile,listPackage} from '@electron/asar';
import {readFileSync,readdirSync,statSync,writeFileSync,existsSync,cpSync,mkdirSync,mkdtempSync,rmSync,renameSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {join,resolve,basename} from 'node:path';
import rooms from '#rooms';
import {MemoryRoomStorage} from '../desk3d/room-storage.ts';

if(process.platform!=='win32')throw Error('Build on Windows x64');
const explicit=process.argv[2],name=explicit??'TerminalSeven';
if(process.argv.length>3||!/^[a-z][a-z0-9_-]{0,47}$/i.test(name)||/^(aux|prn|con|nul|com\d|lpt\d)$/i.test(name))
  throw Error('Provide a single Windows build name made of letters, digits, hyphens or underscores');
const binary=name+'.exe';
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
const tag=name+'-'+new Date().toISOString().replace(/[-:.]/g,'').slice(0,15)+'Z';
const folder=join(out,tag);
// Electron formats its manifest when copying it. Keep our byte check exact.
const json=(name,data)=>writeFileSync(join(staging,name),name==='package.json'?JSON.stringify(data,null,2)+'\n':JSON.stringify(data));
function verifyPlayer(archive){
  const entries=new Set(listPackage(archive).map(file=>file.replaceAll('\\','/').replace(/^\//,'')));
  let files=0;
  for(const name of readdirSync(staging,{recursive:true})){
    const relative=name.replaceAll('\\','/');
    if(!entries.delete(relative))throw Error('Packaged entry missing: '+relative);
    const path=join(staging,name);
    if(!statSync(path).isFile())continue;
    if(!extractFile(archive,name).equals(readFileSync(path)))throw Error('Packaged data mismatch: '+relative);
    files++;
  }
  if(entries.size)throw Error('Unexpected packaged entries: '+[...entries].join(', '));
  console.log('Verified',files,'packaged files against staging');
}
try{
  for(const name of ['main.cjs','preload.cjs','mirror.cjs'])cpSync('desktop/'+name,join(staging,name));
  json('package.json',{name:'terminal-seven',productName:'Terminal Seven',version:'0.1.0',main:'main.cjs'});
  json('seed.json',{files:new MemoryRoomStorage(rooms).snapshot.files,
    mirrors:Object.fromEntries(Object.entries(rooms.rules).map(([path,value])=>[path,value.mirror])),
    links:Object.fromEntries(Object.entries(rooms.rules).map(([path,value])=>[path,value.transfer]))});
  cpSync('.build/player',join(staging,'www'),{recursive:true});
  const [packaged]=await packager({dir:staging,out:folder,platform:'win32',arch:'x64',
    name,executableName:name,asar:true,
    // This fresh staging tree contains only the player and its runtime. The
    // default C/C++ filter discards our in-world key.obj and lock.obj files.
    ignore:()=>false,
    prune:false,electronVersion:version,electronZipDir:runtime,overwrite:false});
  const app=explicit?join(folder,name):packaged;
  if(app!==packaged)renameSync(packaged,app);
  const exe=join(app,binary);
  if(!existsSync(exe))throw Error('Missing executable');
  verifyPlayer(join(app,'resources/app.asar'));
  console.log(exe);
  run(exe,['--self-check']);
  const archive=explicit?join(folder,name+'.zip'):join(out,tag+'-win-x64.zip');
  run('tar.exe',['-a','-c','-f',archive,'-C',folder,basename(app)]);
  const unpack=mkdtempSync(resolve('.build/中文路径 ZIP-'));
  try{
    run('tar.exe',['-xf',archive,'-C',unpack]);
    const installed=join(unpack,basename(app));
    for(const name of [binary,'resources/app.asar']){
      if(sha(join(installed,name))!==sha(join(app,name)))throw Error('ZIP mismatch '+name);
    }
    run(join(installed,binary),['--self-check']);
  }finally{rmSync(unpack,{recursive:true,force:true,maxRetries:6,retryDelay:350})}
  const digest=sha(archive);
  writeFileSync(archive+'.sha256',digest+'  '+basename(archive)+'\n');
  console.log(archive,digest);
}finally{
  rmSync(staging,{recursive:true,force:true});
}
