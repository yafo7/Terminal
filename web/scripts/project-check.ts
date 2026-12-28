import {existsSync,readFileSync,readdirSync,statSync} from 'node:fs';
import {join,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {deepStrictEqual,ok,strictEqual} from 'node:assert/strict';
import type {Model} from '../desk3d/catalog.ts';
import {shots,setNumber,shotIndex,stageURL} from '../desk3d/shots.ts';
import {sceneLibrary} from '../desk3d/scene-library.ts';
import {loadPublishedRooms,loadRooms,roots} from '../desk3d/room-package.ts';
import {roomPackage} from './room-index.ts';
import {fullOut,playerFiles,playerOut,playableSets,publicRoot} from './game-assets.ts';

function required(root:string,file:string){
  const path=join(root,file);
  const info=statSync(path,{throwIfNoEntry:false});
  if(!info||!info.isFile()||info.size===0)throw Error('Missing or empty asset: '+file);
  if(file.endsWith('.json'))JSON.parse(readFileSync(path,'utf8'));
  if(file.endsWith('.glb')){
    const glb=readFileSync(path);
    strictEqual(glb.toString('ascii',0,4),'glTF',file);
    strictEqual(glb.readUInt32LE(4),2,file);
    strictEqual(glb.readUInt32LE(8),info.size,'Incomplete GLB: '+file);
  }
  return info.size;
}

function catalogue(root:string){
  const models:Model[]=JSON.parse(readFileSync(join(root,'library/index.json'),'utf8'));
  const ids=new Set<string>();
  for(const model of models){
    ok(/^M-\d+$/.test(model.id)&&!ids.has(model.id),'Duplicate or invalid model: '+model.id);
    ids.add(model.id);
    strictEqual(required(root,'library/'+model.id+'.glb'),model.bytes,'Update catalogue size: '+model.id);
    required(root,'library/'+model.id+'.webp');
    for(const set of model.scenes)ok(shotIndex(set)>=0,'Unknown set '+set+' in '+model.id);
  }
  for(const file of readdirSync(join(root,'library'))){
    if(/^M-.*\.(glb|webp)$/.test(file))ok(ids.has(file.split('.')[0]),'Unlisted catalogue file: '+file);
  }
  for(const entry of sceneLibrary)required(root,entry.thumbnail);
  for(const i of shots.keys()){
    strictEqual(shotIndex(setNumber(i)),i,'Duplicate scene set');
    const folder='sets/'+String(setNumber(i)).padStart(2,'0')+'/';
    for(const name of ['rig.json','main.webp','left.webp','right.webp'])required(root,folder+name);
    required(root,stageURL(i));
  }
  for(const file of ['bay.webp','canvas-light.webp','painting.png'])required(root,'sets/11/'+file);
  return models.length;
}

// Check the actual export, not just the sources that produced it. Deliberately
// empty author text is valid. Missing files and leaked editorial notes are not.
export async function checkProject(kind:'source'|'full'|'player',root=kind==='player'?playerOut:kind==='full'?fullOut:publicRoot){
  const packaged=kind!=='source';
  const player=kind==='player';
  if(packaged){
    for(const page of player?['index.html']:['index.html','library.html','print-lab.html','title/index.html']){
      const html=readFileSync(join(root,page),'utf8');
      const links=[...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)];
      ok(links.length>0,'Missing JS or CSS: '+page);
      for(const [,url] of links){
        const entry=url.replace(/^\/(?:v\d{8}-\d{9}\/)?/,'');
        if(player)ok(!url.startsWith('/'),'Non-relative player URL: '+url);
        required(root,entry);
      }
    }
    // The first-launch page no longer imports the postgame GLB eagerly.
    // Validate it independently, including in the gallery-free player.
    const orbit=readdirSync(join(root,'assets')).filter(name=>/^terminals-.*\.glb$/.test(name));
    strictEqual(orbit.length,1,'Missing or duplicate orbital menu');
    const model=join('assets',orbit[0]);
    required(root,model);
    ok(readFileSync(join(root,model)).equals(readFileSync(join(publicRoot,'../title/terminals.glb'))),
      'Orbital terminals differ from source');
    for(const page of ['puzzle-check.html','motion-check.html'])
      ok(!existsSync(join(root,page)),'Development fixture in release: '+page);
    if(player){
      ok(!existsSync(join(root,'print-lab.html')),'Print comparison in player');
      ok(!existsSync(join(root,'library.html'))&&!existsSync(join(root,'library/index.json')),'Gallery in player');
      deepStrictEqual(readdirSync(join(root,'sets')).map(Number).sort((a,b)=>a-b),[...playableSets].sort((a,b)=>a-b));
      deepStrictEqual(readdirSync(join(root,'library')).sort(),
        playerFiles.filter(n=>n.startsWith('library/')).map(n=>n.slice(8)).sort());
    }
  }
  const models=player?0:catalogue(root);
  for(const file of playerFiles){
    required(root,file);
    if(packaged)ok(readFileSync(join(root,file)).equals(readFileSync(join(publicRoot,file))),
      'Packaged asset differs from source: '+file);
  }
  const expected=roomPackage();
  if(packaged)for(const [file,contents] of expected){
    ok(readFileSync(join(root,file)).equals(Buffer.from(contents)),'Stale room export: '+file);
  }
  const readRoom=async (file:string)=>{
    if(packaged)return readFileSync(join(root,file),'utf8');
    const value=expected.get(file);
    if(typeof value!=='string')throw Error('Missing file: '+file);
    return value;
  };
  const data=await loadRooms(readRoom);
  deepStrictEqual(await loadPublishedRooms(readRoom),data,'Text bundles differ from individual files');
  for(const [path,rule] of Object.entries(data.rules)){
    if(rule.transfer)strictEqual(data.rules[rule.transfer].transfer,path,'Unpaired transfer: '+path);
  }
  const inventory=Object.entries(roots).map(([room,prefix])=>{
    const dirs=Object.keys(data.files).filter(path=>path.startsWith(prefix));
    const files=dirs.flatMap(path=>Object.entries(data.files[path])).filter(([key])=>!key.endsWith('/'));
    // The callback number on the Lab note is now part of the authored text.
    const text=files.filter(([key])=>/\.txt$/i.test(key));
    return {room,dirs:dirs.length,entries:files.length,text:text.length,
      empty:text.filter(([,s])=>!s.trim()).length};
  });
  const media=Object.values(data.media).flat();
  const placeholders=media.filter(n=>!expected.has('Lab/workbench/cd-rack/'+n));
  console.log(kind+' · '+(player?'':models+' models · '+shots.length+' shots · ')+playableSets.length+' playable views');
  console.table(inventory);
  console.log('Virtual media without source files: '+placeholders.length+'/'+media.length);
  if(packaged){
    const bytes=readdirSync(root,{recursive:true,withFileTypes:true}).reduce((n,f)=>
      n+(f.isFile()?statSync(join(f.parentPath,f.name)).size:0),0);
    console.log(relative(process.cwd(),root)+' · '+(bytes/1048576).toFixed(1)+' MiB');
  }
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const kind=process.argv[2]??'source';
  if(kind!=='source'&&kind!=='full'&&kind!=='player')throw Error('Expected source, full or player');
  await checkProject(kind);
}
