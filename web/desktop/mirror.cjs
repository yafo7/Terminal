// The desktop process owns the only writable tree. Paths from the renderer
// are never passed to fs. Resolve directories from the shipped catalogue only.
const fs=require('node:fs');
const {join,basename}=require('node:path');
const {randomUUID,createHash}=require('node:crypto');
const marker='.terminal-seven-v1', maxText=256*1024, maxFiles=2048;
const hint='Lab:/bookshelf/note67.txt';
const filePath=(dir,name)=>dir+(dir.endsWith('/')?'':'/')+name;
const txt=name=>/\.txt$/i.test(name);
const normalized=text=>text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
const fingerprint=text=>createHash('sha256').update(normalized(text)).digest('hex');
const sameFile=(a,b)=>a&&b&&a.size===b.size&&a.ino===b.ino&&a.dev===b.dev&&
  a.mtimeMs===b.mtimeMs&&a.ctimeMs===b.ctimeMs;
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
    this.assets=new Map([['hometown.png','assets/puzzle/dream_normal.png']]);
    this.rows=new Map();
    this.textCache=new Map();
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
    this.catalogue.add('hometown.png');
    for(const dir of this.paths.keys())this.directory(dir);
    if(fresh)this.put(this.original,true,true);
    else this.rows=this.original;
    if(seed.mirrors)this.seedPortfolio(fresh);
    this.seedStudio(fresh);
    this.seedPadlock(fresh);
    this.seedBooks(fresh);
    this.seedArchive(fresh);
    this.seedWorkshop(fresh);
    try{
      this.watcher=fs.watch(root,{recursive:true},(_,name)=>{
        this.dirty=true;
        // On coarse timestamp volumes a fast, same-size edit might retain
        // its metadata. Only use the notification to invalidate cached text.
        if(name)this.textCache.delete(join(root,name));
        else this.textCache.clear();
      });
      this.watcher.on('error',()=>{this.deadline=0;this.watcher.close()});
    }catch{/* Poll if the volume has no change notifications. */}
  }
  close(){this.watcher?.close()}
  readText(path,s){
    const cached=this.textCache.get(path);
    if(sameFile(cached?.stat,s))return cached.text;
    const text=fs.readFileSync(path,'utf8');
    // A changed or replaced file will miss the cache on the next scan.
    this.textCache.set(path,{stat:s,text});
    return text;
  }
  // The same card used to live at the desk. Migrate only an unmodified
  // copy, then let the ordinary mirror handle moves/removals on either side.
  seedWorkshop(fresh){
    const flag=join(this.root,'.terminal-seven-workshop-v1');
    const card=this.original.get('Room:/fileroom/cb2-2/card.txt');
    const sister=card&&this.sisters.get(card.dir);
    const note=this.original.get('Lab:/note.txt');
    if(!card||!sister||!note||!this.paths.has('Room:/')||stat(flag))return;
    if(!fresh){
      const old=join(this.directory('Room:/'),card.name);
      const copy=stat(old);
      if(copy&&copy.size<=maxText&&normalized(fs.readFileSync(old,'utf8')).trim()===card.text.trim()){
        const destinations=[card.dir,sister].map(dir=>join(this.directory(dir),card.name));
        for(const dest of destinations)if(!stat(dest))fs.writeFileSync(dest,card.text,{flag:'wx'});
        this.preserve(old);
      }
      const sticky=join(this.directory(note.dir),note.name);
      const original=stat(sticky);
      if(!original)fs.writeFileSync(sticky,note.text,{flag:'wx'});
      else if(!original.size)atomic(sticky,note.text);
    }
    fs.writeFileSync(flag,'Terminal Seven\n',{flag:'wx'});
  }
  // Upgrade pre-1228 installations once. Only retire stock copies, never
  // infer that a missing item (especially the key) ought to be restored.
  seedArchive(fresh){
    const flag=join(this.root,'.terminal-seven-archive-v1');
    const base='Room:/fileroom/',log='Lab:/bookshelf/x02-y02/folder1/lab_log_01.txt';
    if(stat(flag)||!this.original.has(base+'cb3-1/conclusion061228.txt'))return;
    if(!fresh){
      for(const [key,row] of this.original){
        if(!txt(row.name)||key!==log&&(!key.startsWith(base)||row.dir===base.slice(0,-1)))continue;
        const path=join(this.directory(row.dir),row.name);
        const s=stat(path);
        if(!s)fs.writeFileSync(path,row.text,{flag:'wx'});
        else if(key===log&&s.size===0||key===base+'cb4-2/20c_broadcast.txt'&&s.size<128&&
          normalized(fs.readFileSync(path,'utf8')).trim()==='20世纪，播放音乐的频道为 FM 97.5')atomic(path,row.text);
      }
      // Exact pre-1228 seed contents only. Otherwise an upgrade imports
      // retired blank books and undated diary drafts as new player edits.
      const empty=fingerprint('');
      const stock=new Map([
        [base+'cb1-1/history_01.txt',empty],
        [base+'cb1-2/note21.txt','424210beffbf588399726ad9cc9387f829c21be691d5773507ecf205d88e6356'],
        [base+'cb3-2/diary/1220.txt','69a08db56b52900c620ff3cff2d69be9f08209b2db90dc386f3fc71b623d5f04'],
        [base+'cb3-2/diary/1225.txt','511807397e696cd29c00cc1ee6000f8c9b96583ac0815f7bb63fe003530e73c9'],
        ['Lab:/bookshelf/note68.txt',empty],
        ['Lab:/bookshelf/note69.txt',empty],
        ['Studio:/diary/06.txt','a307a7e350316cc5325953c70b0c5f6e72bf8b76916a0498060b00e70443204a'],
        ['Studio:/diary/09.txt','ffe0e41216d337863ae0e517cf38672d2fe3457d5b596c439ec0583e5c62734f'],
        ['Studio:/diary/2026-12-23.txt',empty],
        ['Studio:/diary/2026-12-24.txt',empty],
        ['Studio:/diary/2026-12-25.txt','2b8992d372e3ecac1956f8ffedcaf6b99c71b0b46b1b918a649db896f7f25465']
      ]);
      for(const number of ['02','03','05','08']){
        const row=this.original.get(base+'cb2-5/'+number+'.txt');
        if(row)stock.set(base+'cb2-1/'+row.name,fingerprint(row.text));
      }
      for(const [old,digest] of stock){
        const dir=old.slice(0,old.lastIndexOf('/'));
        if(!this.paths.has(dir)||this.original.has(old))continue;
        const path=join(this.directory(dir),basename(old)),s=stat(path);
        if(s&&s.size<=maxText&&fingerprint(fs.readFileSync(path,'utf8'))===digest)this.preserve(path);
      }
    }
    fs.writeFileSync(flag,'Terminal Seven\n',{flag:'wx'});
  }
  // Populate old GameFiles trees once. Leave player edits, the two existing
  // works, the binder and the mount guide alone, including on later launches.
  seedBooks(fresh){
    const flag=join(this.root,'.terminal-seven-books-v1');
    if(stat(flag)||!this.original.has('Lab:/bookshelf/x01-y01/3.txt'))return;
    if(!fresh){
      for(const [key,row] of this.original){
        if(!/^Lab:\/bookshelf\/x\d\d-y\d\d\/[1-9]\d*\.txt$/.test(key))continue;
        if(/^Lab:\/bookshelf\/(x03-y02|x06-y03)\/1\.txt$/.test(key))continue;
        const path=join(this.directory(row.dir),row.name);
        const s=stat(path);
        if(!s)fs.writeFileSync(path,row.text,{flag:'wx'});
        else if(s.size<=128){
          const old=fs.readFileSync(path,'utf8').trim();
          const blank=!old&&/\/(x01-y01\/[12]|x07-y03\/[123])\.txt$/.test(key);
          if(blank||key.endsWith('/x07-y03/4.txt')&&old==='这里的地址是 114514')atomic(path,row.text);
        }
      }
    }
    fs.writeFileSync(flag,'Terminal Seven\n',{flag:'wx'});
  }
  // One-time addition of the author's dated entries and renamed road print.
  // Never overwrite an existing player's edits or restore later deletions.
  seedStudio(fresh){
    const flag=join(this.root,'.terminal-seven-studio-v1');
    if(stat(flag)||!this.original.has('Studio:/diary/061231.txt'))return;
    if(!fresh){
      const album='Studio:/sketchbook';
      for(const row of this.original.values()){
        const page=row.dir==='Studio:/diary'&&/^\d{6}\.txt$/.test(row.name);
        const road=row.name==='road.png'&&(row.dir===album||row.dir===this.seed.mirrors?.[album]);
        if(!page&&!road)continue;
        const target=join(this.directory(row.dir),row.name);
        if(!stat(target))fs.writeFileSync(target,this.content(row),{flag:'wx'});
      }
    }
    fs.writeFileSync(flag,'Terminal Seven\n',{flag:'wx'});
  }
  // Migrate only the new prop. An absent key in an existing installation
  // is meaningful even when it was deleted while the game was closed.
  seedPadlock(fresh){
    const flag=join(this.root,'.terminal-seven-lock-v1');
    const row=this.original.get('Room:/fileroom/cb3-2/lock.obj');
    if(!row||stat(flag))return;
    if(!fresh){
      const file=join(this.directory(row.dir),row.name);
      if(!stat(file))fs.writeFileSync(file,this.content(row),{flag:'wx'});
    }
    fs.writeFileSync(flag,'Terminal Seven\n',{flag:'wx'});
  }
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
        if((total+=text.length)>4*1024*1024||result.size>=maxFiles)throw Error('Room limit exceeded');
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
  put(next,force=false,initial=false){
    // Publish destinations before removing sources. Do not rewrite unchanged
    // files during a game commit: an editor may have just changed another file.
    let lastDir,base;
    for(const [key,row] of next){
      if(!force&&this.rows.get(key)?.text===row.text)continue;
      // flatten() groups entries by directory. Recheck each directory for
      // symlinks at the start of each group, never reuse it across calls.
      if(lastDir!==row.dir){lastDir=row.dir;base=this.directory(row.dir)}
      const path=join(base,row.name);
      if(initial){
        fs.writeFileSync(path,this.content(row),{flag:'wx'});
        continue;
      }
      const s=stat(path);
      if(s&&txt(row.name)&&s.size===Buffer.byteLength(row.text)&&this.readText(path,s)===row.text)continue;
      if(!force&&s&&!txt(row.name))continue;
      this.textCache.delete(path);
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
    const visited=new Set(),texts=new Set();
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
        if(++count>maxFiles||(txt(name)&&(total+=s.size)>4*1024*1024))throw Error('Room limit exceeded');
        if(txt(name)){
          texts.add(item);
          const value=normalized(this.readText(item,s));
          if(!value.includes('\0')&&value!==row?.text)set(dir,name,value);
        }else if(!row){
          // Binary payloads are never executed or decoded from the mirror.
          const old=[...this.rows.values()].find(r=>r.name===name);
          set(dir,name,old?.text??'');
        }
      }
    }
    for(const path of this.textCache.keys())if(!texts.has(path))this.textCache.delete(path);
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
