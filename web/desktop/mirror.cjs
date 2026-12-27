// The desktop process owns the only writable tree. Paths from the renderer
// are never passed to fs. Resolve directories from the shipped catalogue only.
const fs=require('node:fs');
const {join,basename}=require('node:path');
const {randomUUID}=require('node:crypto');
const marker='.terminal-seven-v1', maxText=256*1024;
const hint='Lab:/bookshelf/note67.txt';
const filePath=(dir,name)=>dir+(dir.endsWith('/')?'':'/')+name;
const txt=name=>/\.txt$/i.test(name);
function valid(name){
  return typeof name==='string'&&name.length>0&&name.length<=120&&
    !/^[._]|[. ]$|[\\/:*?"<>|\x00-\x1f]|^(?:con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])(?:\.|$)/i.test(name)&&
    !/(?:说明|\.meta)\.txt$/i.test(name)&&!Object.hasOwn(Object.prototype,name);
}
function stat(path,dir=false){
  const s=fs.lstatSync(path,{throwIfNoEntry:false});
  if(s&&(s.isSymbolicLink()||(dir?!s.isDirectory():!s.isFile()||s.nlink!==1)))throw Error('Unsafe game path: '+path);
  return s;
}
function folder(path){
  if(!stat(path,true))fs.mkdirSync(path);
}
function atomic(path,bytes){
  const tmp=path+'.'+randomUUID()+'.tmp';
  fs.writeFileSync(tmp,bytes,{flag:'wx'});
  try{stat(path);fs.renameSync(tmp,path)}
  finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp)}
}
class Mirror {
  constructor(root,www,seed){
    this.root=root;
    this.www=www;
    this.seed=seed;
    this.paths=new Map();
    this.assets=new Map([['dream.png','assets/puzzle/dream_normal.png']]);
    this.rows=new Map();
    this.sisters=new Map();
    this.dirty=true;
    this.deadline=0;
    for(const [dir,entries] of Object.entries(seed.files)){
      const [room,sub]=dir.split(':/');
      const parts=[room,...(sub?sub.split('/'):[])];
      if(!['Room','Studio','Lab'].includes(room)||!parts.every(valid))throw Error('Invalid seed');
      this.paths.set(dir,parts);
      const link=seed.links[dir];
      if(link&&seed.links[link]===dir)this.sisters.set(dir,link);
      for(const name of Object.keys(entries)){
        if(name.endsWith('/'))continue;
        if(!valid(name))throw Error('Invalid seed file');
        if(!txt(name))this.assets.set(name,join(...parts,name));
      }
    }
    const flag=join(root,marker);
    const fresh=!stat(root,true);
    if(fresh){
      folder(root);
      fs.writeFileSync(flag,'Terminal Seven\n',{flag:'wx'});
    }else if(!stat(flag)||fs.readFileSync(flag,'utf8')!=='Terminal Seven\n'){
      throw Error('Unmanaged GameFiles directory');
    }
    this.original=this.flatten(seed.files);
    this.catalogue=new Set([...this.original.values()].map(r=>r.name));
    this.catalogue.add('dream.png');
    for(const dir of this.paths.keys())this.directory(dir);
    if(fresh)this.put(this.original,true);
    else this.rows=this.original;
    if(seed.mirrors)this.seedPortfolio(fresh);
    try{
      this.watcher=fs.watch(root,{recursive:true},()=>{this.dirty=true});
      this.watcher.on('error',()=>{this.deadline=0;this.watcher.close()});
    }catch{/* Poll if the volume has no change notifications. */}
  }
  close(){this.watcher?.close()}
  // Older builds shipped only the Studio copies. Backfill that specific
  // omission once, before the first scan could treat it as a player deletion.
  // Later moves and offline deletions must survive subsequent scans.
  seedPortfolio(fresh){
    const flag=join(this.root,'.terminal-seven-portfolio-v1');
    if(stat(flag))return;
    if(!fresh){
      for(const [source,dir] of Object.entries(this.seed.mirrors)){
        const base=this.directory(dir);
        for(const name of Object.keys(this.seed.files[source])){
          if(!/\.png$/i.test(name)||!this.original.has(filePath(dir,name)))continue;
          const path=join(base,name);
          if(stat(path))continue;
          const bytes=this.content({dir,name});
          if(!bytes.length)throw Error('Missing portfolio image '+name);
          fs.writeFileSync(path,bytes,{flag:'wx'});
        }
      }
    }
    fs.writeFileSync(flag,'Terminal Seven\n',{flag:'wx'});
  }
  directory(dir){
    let path=this.root;
    if(!stat(path,true)||!this.paths.has(dir))throw Error('Unavailable room');
    for(const segment of this.paths.get(dir)){
      path=join(path,segment);
      folder(path);
    }
    return path;
  }
  flatten(tree){
    const result=new Map();
    let total=0;
    for(const dir of this.paths.keys()){
      const files=tree[dir];
      if(!files||typeof files!=='object')throw Error('Missing room');
      for(const [name,text] of Object.entries(files)){
        if(name.endsWith('/'))continue;
        if(!valid(name)||typeof text!=='string'||text.length>maxText)throw Error('Invalid room file');
        if(!txt(name)&&!this.assets.has(name)&&!/^[-\w]+\.png$/.test(name))throw Error('Unknown item');
        const key=filePath(dir,name);
        if((total+=text.length)>4*1024*1024||result.size>=1024)throw Error('Room limit exceeded');
        result.set(key,{dir,name,text});
      }
    }
    return result;
  }
  content(row){
    const {dir,name,text}=row;
    if(txt(name))return text;
    const local=join(this.www,...this.paths.get(dir),name);
    const relative=this.assets.get(name);
    const path=fs.existsSync(local)?local:relative&&join(this.www,relative);
    // Some media slots are catalogue markers without a shipped recording.
    return path&&fs.existsSync(path)?fs.readFileSync(path):Buffer.alloc(0);
  }
  preserve(path){
    const kept=join(this.root,'.kept');
    folder(kept);
    const dest=join(kept,randomUUID()+'-'+basename(path));
    stat(path);
    fs.renameSync(path,dest);
  }
  reset(){
    // Include disk changes from the interval between the last poll and expiry.
    // Never erase an author's extra file when rolling back the session.
    for(const dir of this.paths.keys()){
      const base=this.directory(dir);
      for(const name of fs.readdirSync(base)){
        if(!valid(name)||!txt(name)&&!this.assets.has(name)&&!/^[-\w]+\.png$/.test(name))continue;
        const key=filePath(dir,name),path=join(base,name);
        if(!this.catalogue.has(name)&&!this.rows.has(key)&&!txt(name))continue;
        const s=stat(path);
        if(!s)continue;
        const extra=!this.catalogue.has(name)&&txt(name);
        const replacement=!txt(name)&&(s.size>16*1024*1024||!fs.readFileSync(path).equals(this.content({dir,name})));
        if(extra||replacement||txt(name)&&s.size>maxText)this.preserve(path);
        else if(!this.original.has(key))fs.unlinkSync(path);
      }
    }
    this.rows=new Map();
    this.put(this.original,true);
  }
  put(next,force=false){
    // Publish destinations before removing sources. Do not rewrite unchanged
    // files during a game commit: an editor may have just changed another file.
    for(const [key,row] of next){
      if(!force&&this.rows.get(key)?.text===row.text)continue;
      const path=join(this.directory(row.dir),row.name);
      const s=stat(path);
      if(!force&&s&&(!txt(row.name)||s.size<=maxText&&fs.readFileSync(path,'utf8')===row.text))continue;
      atomic(path,this.content(row));
    }
    const folded=new Set([...next.keys()].map(k=>k.toLowerCase()));
    for(const [key,row] of this.rows){
      if(next.has(key)||process.platform==='win32'&&folded.has(key.toLowerCase()))continue;
      const path=join(this.directory(row.dir),row.name);
      const s=stat(path);
      if(s){
        if(s.size>16*1024*1024||!fs.readFileSync(path).equals(Buffer.from(this.content(row))))this.preserve(path);
        else fs.unlinkSync(path);
      }
    }
    this.rows=next;
    this.dirty=true;
  }
  // Both drawer paths name one inventory. A single changed side wins over
  // its untouched twin; the acknowledged snapshot updates both physical views.
  scan(){
    const changes=new Map();
    const visited=new Set();
    const set=(dir,name,value)=>{
      const alias=this.sisters.get(dir);
      const key=filePath(dir,name);
      if(key===hint)return;
      const id=alias?filePath(dir<alias?dir:alias,name):key;
      const prior=changes.get(id);
      if(prior&&prior.type==='write'&&value===undefined)return;
      changes.set(id,value===undefined?{type:'remove',path:key}:{type:'write',path:key,text:value});
    };
    let total=0,count=0;
    for(const dir of this.paths.keys()){
      const path=this.directory(dir);
      for(const name of fs.readdirSync(path)){
        const key=filePath(dir,name);
        const row=this.rows.get(key);
        if(!valid(name)||(!txt(name)&&!this.assets.has(name)&&!row))continue;
        if(key===hint)continue;
        visited.add(key);
        const item=join(path,name);
        const s=stat(item);
        if(!s||s.size>maxText&&txt(name))continue;
        if(++count>1024||(txt(name)&&(total+=s.size)>4*1024*1024))throw Error('Room limit exceeded');
        if(txt(name)){
          const value=fs.readFileSync(item,'utf8').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
          if(!value.includes('\0')&&value!==row?.text)set(dir,name,value);
        }else if(!row){
          // Binary payloads are never executed or decoded from the mirror.
          const old=[...this.rows.values()].find(r=>r.name===name);
          set(dir,name,old?.text??'');
        }
      }
    }
    for(const [key,row] of this.rows)if(!visited.has(key))set(row.dir,row.name,undefined);
    return [...changes.values()];
  }
  exchange({files,reset=false}){
    if(reset){
      this.reset();
      return [];
    }
    if(files)this.put(this.flatten(files));
    if(!this.dirty&&Date.now()<this.deadline)return [];
    this.dirty=false;
    this.deadline=Date.now()+3500;
    const edits=this.scan();
    // A stale IPC response may be discarded. Keep proposing the delta until
    // the renderer acknowledges it with a newer snapshot.
    this.dirty=edits.length>0;
    return edits;
  }
}
module.exports={Mirror};
