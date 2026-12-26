import {bookshelf,shelfHint} from './shelf-path.ts';
import {roots,type RoomData} from './room-package.ts';

export const rack='Lab:/workbench/cd-rack';
export const slots={player:'Lab:/workbench/player',dvd:'Lab:/workbench/DVD'};

export type RoomEdit=
  | {type:'write',path:string,text:string}
  | {type:'move',path:string,to:string}
  | {type:'remove'|'mkdir',path:string};
type Tree=RoomData['files'];
export type RoomSnapshot={
  readonly revision:number;
  readonly files:Readonly<Record<string,Readonly<Record<string,string>>>>;
};
export function loadedName(snapshot:RoomSnapshot,slot:keyof typeof slots){
  return Object.keys(snapshot.files[slots[slot]]??{}).find(n=>slot==='player'?/\.mp3$/i.test(n):/\.mp4$/i.test(n));
}
export type RoomChange={
  origin:'game'|'external'|'reset';
  before:RoomSnapshot;
  after:RoomSnapshot;
  edits:readonly RoomEdit[];
};

// A desktop adapter can maintain this synchronous replica while queuing IPC.
// Do not feed its own exports back in as watcher events. Refresh an outdated
// scan against the latest snapshot instead of replaying it across a reset.
export interface RoomStorage {
  readonly snapshot:RoomSnapshot;
  commit(edits:readonly RoomEdit[]):void;
  importExternal(revision:number,edits:readonly RoomEdit[]):boolean;
  subscribe(listener:(change:RoomChange)=>void):()=>void;
  reset():void;
}

// One native worker will own the disk mirror. Its queue must preserve order,
// replace from 'after' on reset, and suppress events from its own writes.
export interface RoomMirror {
  enqueue(change:RoomChange):void;
  watch(receive:(revision:number,edits:readonly RoomEdit[])=>boolean):()=>void;
}
export function connectRoomMirror(storage:RoomStorage,mirror:RoomMirror){
  const detach=storage.subscribe(change=>{
    if(change.origin!=='external')mirror.enqueue(change);
  });
  const stop=mirror.watch((revision,edits)=>storage.importExternal(revision,edits));
  return ()=>{stop();detach()};
}

export function roomPath(dir:string,name:string){
  return dir+(dir.endsWith('/')?'':'/')+name;
}
const same=(a:string,b:string)=>a.toLowerCase()===b.toLowerCase();
const find=(items:object,name:string)=>Object.keys(items).find(key=>same(key,name));
export function validName(name:string){
  return !!name&&!/^[._]|[. ]$|[\\/:*?"<>|\x00-\x1f]|^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)
    &&!/(?:说明|\.meta)\.txt$/i.test(name)&&!Object.hasOwn(Object.prototype,name);
}

// All paths in this protocol are logical paths, never host filenames.
function resolve(tree:Tree,path:string){
  const root=Object.values(roots).find(r=>path.startsWith(r));
  if(!root)throw new Error('Invalid room root');
  const parts=path.slice(root.length).split('/');
  if(!parts.every(validName))throw new Error('Invalid room path '+path);
  if(same(path,bookshelf+'/'+shelfHint))throw new Error('Read-only shelf hint');
  const leaf=parts.pop()!;
  const parent=find(tree,root+parts.join('/'));
  if(!parent)throw new Error('Missing directory '+path);
  const entries=tree[parent];
  const name=find(entries,leaf);
  const directory=find(tree,roomPath(parent,leaf));
  return {parent,entries,leaf,name,directory};
}

function apply(tree:Tree,edit:RoomEdit){
  const {parent,entries,leaf,name,directory}=resolve(tree,edit.path);
  if(edit.type==='mkdir'){
    if(directory||name)throw new Error('Occupied path '+edit.path);
    entries[leaf+'/']='';
    tree[roomPath(parent,leaf)]={};
    return;
  }
  if(edit.type==='remove'){
    if(directory){
      for(const dir of Object.keys(tree)){
        if(dir===directory||dir.startsWith(directory+'/'))delete tree[dir];
      }
      delete entries[find(entries,leaf+'/')!];
    }else if(name)delete entries[name];
    return;
  }
  if(directory&&edit.type==='move'){
    const target=resolve(tree,edit.to);
    if(target.directory||target.name||target.parent===directory||target.parent.startsWith(directory+'/')){
      throw new Error('Invalid directory destination '+edit.to);
    }
    const to=roomPath(target.parent,target.leaf);
    delete entries[find(entries,leaf+'/')!];
    target.entries[target.leaf+'/']='';
    for(const dir of Object.keys(tree)){
      if(dir!==directory&&!dir.startsWith(directory+'/'))continue;
      tree[to+dir.slice(directory.length)]=tree[dir];
      delete tree[dir];
    }
    return;
  }
  if(directory)throw new Error('Expected a file '+edit.path);
  if(edit.type==='move'){
    if(!name)throw new Error('Missing file '+edit.path);
    const target=resolve(tree,edit.to);
    if(target.directory)throw new Error('Expected a file '+edit.to);
    const body=entries[name];
    delete entries[name];
    const rename=parent===target.parent&&target.name===name;
    target.entries[rename?target.leaf:target.name??target.leaf]=body;
    return;
  }
  if(edit.type!=='write'||typeof edit.text!=='string')throw new Error('Invalid file edit');
  entries[name??leaf]=edit.text;
}

function freeze(files:Tree,revision:number):RoomSnapshot{
  for(const entries of Object.values(files))Object.freeze(entries);
  return Object.freeze({revision,files:Object.freeze(files)});
}

export class MemoryRoomStorage implements RoomStorage {
  private readonly original:RoomSnapshot;
  private current:RoomSnapshot;
  private listeners=new Set<(change:RoomChange)=>void>();
  constructor(data:RoomData){
    const tree=structuredClone(data.files);
    // Reciprocal drawer links are two names for one physical inventory.
    // structuredClone preserves this identity on every commit and reset.
    for(const [path,rule] of Object.entries(data.rules)){
      const other=rule.transfer;
      if(!other||other<=path||data.rules[other]?.transfer!==path)continue;
      tree[path]=tree[other]={...tree[path],...tree[other]};
    }
    // The rack catalogue represents real inventory, just like paper and keys.
    for(const file of [...data.media.player,...data.media.dvd]){
      if(!Object.hasOwn(tree[slots.dvd]??{},file))tree[rack][file]??='';
    }
    this.original=this.current=freeze(tree,0);
  }
  get snapshot(){return this.current}
  subscribe(listener:(change:RoomChange)=>void){
    this.listeners.add(listener);
    return ()=>{this.listeners.delete(listener)};
  }
  commit(edits:readonly RoomEdit[]){this.update('game',edits)}
  importExternal(revision:number,edits:readonly RoomEdit[]){
    if(revision!==this.current.revision)return false;
    this.update('external',edits);
    return true;
  }
  reset(){this.update('reset',[])}
  private update(origin:RoomChange['origin'],edits:readonly RoomEdit[]){
    if(origin!=='reset'&&!edits.length)return;
    const before=this.current;
    const files=structuredClone(origin==='reset'?this.original.files:before.files) as Tree;
    for(const edit of edits)apply(files,edit);
    // Observers never see a partially applied move or mirror copy.
    const after=freeze(files,before.revision+1);
    this.current=after;
    for(const listener of this.listeners)listener({origin,before,after,edits});
  }
}
