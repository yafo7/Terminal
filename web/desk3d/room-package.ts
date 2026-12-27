export const roots={Room:'Room:/',Lab:'Lab:/',Studio:'Studio:/'};
export type SceneKey=keyof typeof roots;
export type Rules={
  container?:boolean;
  captions?:Record<string,string>;
  run?:string[];
  lock?:string;
  transfer?:string;
  mirror?:string;
};
export type RoomRules=Record<string,Rules>;
export type MediaCatalogue={player:string[],dvd:string[]};
export type RoomData={
  files:Record<string,Record<string,string>>;
  descriptions:Record<string,string>;
  rules:RoomRules;
  media:MediaCatalogue;
};

function checkName(name:string){
  if(!name||name==='.'||name==='..'||/[\\/:]/.test(name))throw new Error('Invalid room entry '+name);
}

// A static host cannot enumerate a directory. Each root carries only the names
// needed for discovery. Text, device bindings and movement rules live in files.
export async function loadRooms(read:(file:string)=>Promise<string>):Promise<RoomData>{
  const files:RoomData['files']=Object.create(null);
  const descriptions:RoomData['descriptions']=Object.create(null);
  const rules:RoomRules=Object.create(null);
  const directories=Promise.all(Object.values(roots).map(async root=>{
    const prefix=root.replace(':','');
    const [index,bindings]=await Promise.all([
      read(prefix+'_index.json').then(s=>JSON.parse(s) as Record<string,string[]>),
      read(prefix+'_rules.json').then(s=>JSON.parse(s) as RoomRules)
    ]);
    if(!Object.hasOwn(index,'/'))throw new Error('Missing root '+root);
    await Promise.all(Object.entries(index).map(async ([dir,names])=>{
      const parts=dir==='/'?[]:dir.split('/');
      parts.forEach(checkName);
      const path=root+parts.join('/');
      const folder=prefix+(parts.length?dir+'/':'');
      const rule=rules[path]={...(Object.hasOwn(bindings,dir)?bindings[dir]:{})};
      const entries=files[path]=Object.fromEntries(names.map(name=>[name,'']));
      await Promise.all([
        read(folder+'_ls.txt').then(text=>{descriptions[path]=text.trim()}),
        ...names.map(async name=>{
          checkName(name.replace(/\/$/,''));
          if(name.endsWith('/'))return;
          if(/\.png$/i.test(name))entries[name]=rule.captions?.[name]??'';
          if(/\.txt$/i.test(name))entries[name]=(await read(folder+name)).replace(/\r\n?/g,'\n').trim();
          if(/\.device$/i.test(name)){
            const device=JSON.parse(await read(folder+name));
            const expected=name.replace(/\.device$/i,'');
            if(device.run===expected)(rule.run??=[]).push(expected);
          }
        })
      ]);
    }));
  }));
  const [media]=await Promise.all([
    read('Lab/workbench/cd-rack/_media.json').then(s=>JSON.parse(s) as MediaCatalogue),
    directories
  ]);
  for(const [path,entries] of Object.entries(files)){
    for(const name of Object.keys(entries)){
      if(!name.endsWith('/'))continue;
      const child=path+(path.endsWith('/')?'':'/')+name.slice(0,-1);
      if(!files[child])throw new Error('Missing directory '+child);
    }
  }
  for(const [path,rule] of Object.entries(rules)){
    for(const to of [rule.transfer,rule.mirror]){
      if(to&&!files[to])throw new Error('Missing destination '+path+' → '+to);
    }
  }
  return {files,descriptions,rules,media};
}
