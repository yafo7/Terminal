import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { bayName, bookshelf } from '../desk3d/shelf-path.ts';
import { bookKind, isVolumeFile, roomBundle, roots, shelfBundle, type RoomRules } from '../desk3d/room-package.ts';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { PUZZLE_CONFIG as puzzle, bookLocation } from '../desk3d/puzzleConfig.ts';
import roomScript from '../desk3d/room-script.json' with {type:'json'};
import labScript from '../desk3d/lab-script.json' with {type:'json'};
import studioScript from '../desk3d/studio-script.json' with {type:'json'};
import { paintingCaption } from '../desk3d/studio-files.ts';

const examples=fileURLToPath(new URL('../../docs/example/',import.meta.url));
const rooms=Object.keys(roots);
export const roomRoots=rooms.map(room=>join(examples,room));

// Only author-written prose goes on the glass. Device and object files
// describe controls and puzzle solutions and must never ship as readable text.
export function paper(source:string){
  return source.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')
    .replace(/\{\{(\w+)\}\}/g,(token,key:keyof typeof puzzle)=>{
      const value=puzzle[key];
      if(typeof value!=='string')throw Error('Unknown puzzle field '+token);
      return value;
    })
    .split(/^---\s*$|^【交互备忘】|^【待作者补|^【待作者扩|^核心信息[：:]|^（注[：:]/m)[0]
    .replace(/^【待作者填写[^】]*】.*$/gm,'')
    .replace(/^(\[既有作品占位\]|【既有作品占位】).*$/gm,'')
    .replace(/【待填[：:]\s*([^（】]+)[^】]*】/g,'$1')
    .trim();
}
export function readRooms(){
  const result:Record<string,Record<string,string>>={};
  function read(dir:string,path:string){
    const entries:Record<string,string>=Object.create(null);
    result[path]=entries;
    const byNumber=path.startsWith(bookshelf+'/')&&/\/x\d\d-y\d\d$/.test(path);
    const order=new Intl.Collator('en',{numeric:byNumber});
    for(const item of readdirSync(dir,{withFileTypes:true}).sort((a,b)=>order.compare(a.name,b.name))){
      const name=item.name;
      if(item.isSymbolicLink()||/^[._]|说明\.txt$|\.meta\.txt$/i.test(name))continue;
      const file=join(dir,name);
      if(item.isDirectory()){
        entries[name+'/']='';
        read(file,path+(path.endsWith('/')?'':'/')+name);
      }else if(item.isFile()&&/\.(txt|device|obj|png|mp3|mp4)$/i.test(name)){
        // The author's adjacent TXT is the caption of a framed PNG. Keep
        // the editable copy in docs, with just the photo in the inventory.
        const photo=path==='Room:/'?/^photo[12]\.(txt|png)$/i:path==='Lab:/'?/^photo[34]\.(txt|png)$/i:undefined;
        if(photo?.test(name)&&/\.txt$/i.test(name)&&existsSync(file.slice(0,-4)+'.png'))continue;
        const key=name.replace(/\.png\.txt$/i,'.png').replace(/^keyboar\.device$/i,'keyboard.device');
        if(/默认歌曲.*还没有设置/.test(key)&&!statSync(file).size)continue;
        const caption=photo?.test(key)&&/\.png$/i.test(key)?file.slice(0,-4)+'.txt':undefined;
        entries[key]=caption&&existsSync(caption)?paper(readFileSync(caption,'utf8')):
          /\.txt$/i.test(key)?paper(readFileSync(file,'utf8')):'';
      }
    }
  }
  rooms.forEach((room,i)=>read(roomRoots[i],room+':/'));
  for(const file of puzzle.portfolio)result['Studio:/sketchbook'][file]=paintingCaption(file)??'';
  // Each Bay node has an authored opening, including the empty drawer bay.
  // Keep user-written files in existing cells, and generate only missing dirs.
  const wall=readFileSync(new URL('../desk3d/public/sets/15/stage.glb',import.meta.url));
  const {nodes}=JSON.parse(wall.toString('utf8',20,20+wall.readUInt32LE(12)));
  for(const {extras:cell} of nodes){
    if(!cell?.clear_height||!cell.clear_width)continue;
    const name=bayName(cell.column,cell.row);
    result[bookshelf][name+'/']='';
    result[bookshelf+'/'+name]??={};
  }
  result[bookshelf]=Object.fromEntries(Object.entries(result[bookshelf]).sort(([a],[b])=>a.localeCompare(b,'en')));
  const [cell,number]=bookLocation(puzzle.qrDecodeText).split('/');
  if(!result[bookshelf+'/'+cell]?.[number]?.includes(puzzle.finalDeleteAddress))
    throw Error('Check the address in '+cell+'/'+number);
  return result;
}
function locationLabel(dir:string){
  const labels:Record<string,string>={
    fileroom:'档案室',bookshelf:'图书墙',workbench:'工作台',
    box:'档案盒',
    player:'黑胶唱机',DVD:'影碟机','cd-rack':'光盘架','drafting-board':'拓图板',easel:'画架'
  };
  return dir.split('/').map(name=>/^cb\d+-\d+$/.test(name)?'档案柜 '+name:
    /^x\d+-y\d+$/.test(name)?'书格 '+name:labels[name]??name).join(' · ');
}

const puzzleArt=new URL('../desk3d/public/assets/puzzle/',import.meta.url);

const json=(data:unknown)=>JSON.stringify(data,null,2)+'\n';
export function roomPackage(){
  const tree=readRooms();
  const files=new Map<string,string|Buffer>();
  const copies=new Map<string,string>();
  const bindings=new Map<string,RoomRules>();
  // Resolve initial paintings before emitting any room's index. The archive
  // is a one-way copy, not the shared inventory used by the linked drawers.
  for(const room of rooms){
    const prefix=room+':/';
    const rules:RoomRules=JSON.parse(readFileSync(join(examples,room,'_rules.json'),'utf8'));
    bindings.set(room,rules);
    for(const [path,rule] of Object.entries(rules)){
      if(path!=='/'&&path.split('/').some(p=>!p||p==='.'||p==='..'||/[\\:]/.test(p)))throw new Error(path);
      const key=prefix+(path==='/'?'':path);
      if(rule.container)tree[key]??={};
      if(!tree[key])throw new Error('Unknown rule directory '+key);
      if(!rule.mirror)continue;
      const to=tree[rule.mirror];
      if(!to)throw new Error('Missing archive '+rule.mirror);
      for(const name of Object.keys(tree[key])){
        if(!/\.png$/i.test(name)||Object.hasOwn(to,name))continue;
        to[name]=tree[key][name];
        copies.set(rule.mirror.replace(':','')+'/'+name,key.replace(':','')+'/'+name);
      }
    }
  }
  for(const room of rooms){
    const prefix=room+':/';
    const rules=bindings.get(room)!;
    const index:Record<string,string[]>=Object.create(null);
    for(const [path,entries] of Object.entries(tree)){
      if(!path.startsWith(prefix))continue;
      const dir=path.slice(prefix.length);
      for(const [name,text] of Object.entries(entries)){
        if(text&&/\.png$/i.test(name))((rules[dir||'/']??={}).captions??={})[name]=text;
      }
      const folder=room+'/'+(dir?dir+'/':'');
      const ls=join(examples,folder,'_ls.txt');
      const isDrawer=room==='Room'&&/^fileroom\/cb[1-4]-[1-5]$/.test(dir);
      const isBay=room==='Lab'&&/^bookshelf\/x\d{2}-y\d{2}$/.test(dir);
      const book=bookKind(path);
      const atelier=room==='Studio'?(dir==='diary'?studioScript.diary:dir==='sketchbook'?studioScript.folio:
        dir==='easel'?studioScript.easel:undefined):undefined;
      const description=existsSync(ls)?paper(readFileSync(ls,'utf8')):
        book?roomScript.bookListings[book]:
        isDrawer?roomScript.drawerListing:isBay?labScript.bay:atelier??locationLabel(dir);
      files.set(folder+'_ls.txt',description+'\n');
      if(path==='Lab:/workbench/drafting-board')entries.drafting1??='';
      index[dir||'/']=Object.keys(entries);
      for(const [name,body] of Object.entries(entries)){
        if(name.endsWith('/'))continue;
        const file=folder+name;
        if(copies.has(file))continue;
        const input=join(examples,file);
        if(name.endsWith('.device')){
          files.set(file,json({run:name.slice(0,-7)}));
        }else if(name.endsWith('.obj')){
          files.set(file,json({object:name.slice(0,-4)}));
        }else if(/\.(mp3|mp4|png)$/i.test(name)){
          if(existsSync(input))files.set(file,readFileSync(input));
          else if(dir==='sketchbook'&&room==='Studio'){
            // The original street artwork is published under the painter's filename.
            files.set(file,readFileSync(new URL(name==='road.png'?'street.png':name,puzzleArt)));
          }
          else throw new Error('Missing asset '+file);
        }else files.set(file,body);
      }
    }
    files.set(room+'/_rules.json',json(rules));
    files.set(room+'/_index.json',json(index));
  }
  for(const [dest,source] of copies){
    const png=files.get(source);
    if(!Buffer.isBuffer(png))throw new Error('Missing archived picture '+source);
    files.set(dest,png);
  }
  const media='Lab/workbench/cd-rack/_media.json';
  files.set(media,json(JSON.parse(readFileSync(join(examples,media),'utf8'))));
  // Generate the catalogue before adding either bundle, so no bundle can
  // accidentally embed another or include binary artwork / media.
  const text=[...files].filter(([path,value])=>typeof value==='string'&&/\.(txt|device|json)$/i.test(path));
  files.set(roomBundle,JSON.stringify(Object.fromEntries(text.filter(([path])=>!isVolumeFile(path)))));
  files.set(shelfBundle,JSON.stringify(Object.fromEntries(text.filter(([path])=>isVolumeFile(path)))));
  return files;
}

