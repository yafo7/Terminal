import source from '#rooms';
import { bookshelf, shelfNote, shelfNotes } from './shelf-path.ts';
import { MemoryRoomStorage, roomPath, rack, slots, loadedName, type RoomEdit, type RoomStorage } from './room-storage.ts';
export { rack };
import { roots, type RoomData, type SceneKey } from './room-package.ts';
export { roots, type SceneKey };

export const fileRoom='Room:/fileroom';
export const archive=fileRoom+'/cb4-1';
export const archiveDiaryPath=fileRoom+'/cb3-2/diary';
export const archiveBook=(path:string)=>path===archiveDiaryPath||path===archive+'/sketchbook';
export const linkRoom=fileRoom+'/cb2-2';
export {shelfDrawer as linkLab} from './shelf-path.ts';
export const cabinetAt=(path:string)=>path.match(/^Room:\/fileroom\/(cb[1-4]-[1-5])(?:\/|$)/)?.[1];
export const bench='Lab:/workbench';
export const board=bench+'/drafting-board';
const byName=(value:string)=>value.toLowerCase();
const short=(value:string)=>value.replace(/\.(txt|device|obj|png)$/i,'').toLowerCase();
export function parent(path:string){
  const top=path.indexOf(':/')+2;
  return path.slice(0,Math.max(top,path.lastIndexOf('/')));
}
const aliases:Record<string,string>={
  'file-cabinet':'fileroom',filecabinet:'fileroom',cdrack:'cd-rack',
  'cd-player':'dvd',cdplayer:'dvd',board:'drafting-board'
};
const targetName=(value:string)=>Object.hasOwn(aliases,value)?aliases[value]:value;
export const initialNote=source.files[roots.Lab]?.['note.txt']??'';

// Only the session's inventory is mutable. A new game starts from the package.
export class RoomFiles{
  private readonly data:RoomData;
  readonly storage:RoomStorage;
  constructor(data:RoomData=source,storage:RoomStorage=new MemoryRoomStorage(data)){
    this.data=data;
    this.storage=storage;
  }
  private get tree(){return this.storage.snapshot.files}
  exists(path:string){return Object.hasOwn(this.tree,path)}
  put(dir:string,name:string,text=''){
    this.storage.commit([{type:'write',path:roomPath(dir,name),text}]);
  }
  move(file:{dir:string,name:string,text:string},dest:string){
    const edits:RoomEdit[]=[{type:'move',path:roomPath(file.dir,file.name),to:roomPath(dest,file.name)}];
    const mirror=this.mirror(dest);
    if(mirror&&this.exists(mirror))edits.push({type:'write',path:roomPath(mirror,file.name),text:file.text});
    this.storage.commit(edits);
  }
  loaded(device:keyof typeof slots){
    const dir=slots[device];
    const name=loadedName(this.storage.snapshot,device);
    return name?{dir,name,text:this.tree[dir][name]}:undefined;
  }
  // mv changes the inventory, not the original packaged location of a film.
  // Catalogue-only entries have no source until the author supplies an MP4.
  dvdDisc(){
    const disc=this.loaded('dvd');
    if(!disc)return;
    const dir=Object.keys(this.data.files).find(path=>path.startsWith(roots.Lab)&&
      Object.hasOwn(this.data.files[path],disc.name));
    return {name:disc.name,path:dir?roomPath(dir,disc.name).replace(':/','/'):undefined};
  }
  media(name:string){
    for(const [dir,entries] of Object.entries(this.tree)){
      if(!dir.startsWith(roots.Lab))continue;
      const match=Object.keys(entries).find(key=>byName(key)===byName(name));
      if(match)return {dir,name:match,text:entries[match]};
    }
  }
  describe(path:string){return this.data.descriptions[path]??''}
  transfer(path:string){return this.data.rules[path]?.transfer??path}
  mirror(path:string){return this.data.rules[path]?.mirror}
  lock(path:string){
    for(let cursor=path;;cursor=parent(cursor)){
      const lock=this.data.rules[cursor]?.lock;
      if(lock||cursor===parent(cursor))return lock;
    }
  }
  canRun(scene:SceneKey,name:string,dir?:string){
    return Object.entries(this.data.rules).some(([path,rule])=>{
      if(!this.exists(path)||!(dir?path===dir:path.startsWith(roots[scene]))||!rule.run?.includes(name))return false;
      const file=name+'.device';
      return !Object.hasOwn(this.data.files[path],file)||Object.hasOwn(this.tree[path],file);
    });
  }
  // Never climb above the current room or resolve another room's root.
  directory(cwd:string,address:string,shortcuts=true):string|undefined{
    const root=cwd.slice(0,cwd.indexOf(':/')+2);
    let raw=byName(address.replace(/\\/g,'/'));
    if(raw.includes(':')){
      if(!raw.startsWith(byName(root)))return;
      raw=raw.slice(root.length-1);
    }
    let path=raw.startsWith('/')?root:cwd;
    const parts=raw.split('/').filter(p=>p&&p!=='.');
    for(const piece of parts){
      if(piece==='..'){path=parent(path);continue}
      const name=targetName(piece);
      const next=Object.keys(this.tree).find(p=>byName(p)===byName(roomPath(path,name)));
      if(next){path=next;continue}
      // Preserve the existing short camera commands, such as "cd cb1-2"
      // and "cd player". A full relative path must match every component.
      if(!shortcuts||parts.length!==1||raw.startsWith('/'))return;
      const hits=Object.keys(this.tree).filter(p=>p.startsWith(root)&&byName(p).endsWith('/'+name));
      if(hits.length!==1)return;
      path=hits[0];
    }
    return path;
  }
  lookup(cwd:string,address:string){
    const value=address.replace(/\\/g,'/');
    const slash=value.lastIndexOf('/');
    const dir=slash<0?cwd:this.directory(cwd,value.slice(0,slash+1));
    if(!dir)return;
    const name=byName(value.slice(slash+1));
    const list=this.tree[dir];
    if(!list)return;
    const names=Object.keys(list).filter(n=>!n.endsWith('/'));
    const hit=names.find(n=>byName(n)===name)??names.find(n=>short(n)===name);
    if(hit)return {name:hit,text:list[hit],dir};
  }
  names(path:string){
    const entries=Object.keys(this.tree[path]??{});
    if(path===rack){
      const order=[...this.data.media.player,...this.data.media.dvd];
      const rank=(name:string)=>order.includes(name)?order.indexOf(name):order.length;
      entries.sort((a,b)=>rank(a)-rank(b));
    }
    const visible=entries.map(n=>(path===bookshelf?shelfNote(n):undefined)??n.replace(/\.device$/i,''));
    if(path===bookshelf)visible.sort((a,b)=>shelfNotes.indexOf(a)-shelfNotes.indexOf(b));
    const rank=(name:string)=>name.endsWith('/')?1:/\./.test(name)?2:0;
    return visible.sort((a,b)=>rank(a)-rank(b));
  }
}
