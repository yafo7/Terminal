import {existsSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import rooms from '#rooms';
import {roomRoots} from './room-index.ts';
import {RoomFiles} from '../desk3d/room-files.ts';
import {bookKind,roots,type SceneKey} from '../desk3d/room-package.ts';
import {proofLayout} from '../desk3d/panel-layout.ts';
import {validName} from '../desk3d/room-storage.ts';

export type ProofEntry={
  scene:SceneKey; cwd:string; file:string; name:string; kind:'ls'|'cat'|'device';
  body:string; entries:string[]; generated:boolean; notes:string[]
};
export function indexProofs(){
  const output:ProofEntry[]=[],files=new RoomFiles();
  for(const [i,scene] of (Object.keys(roots) as SceneKey[]).entries()){
    const root=roots[scene];
    for(const cwd of Object.keys(rooms.files).filter(dir=>dir.startsWith(root)).sort()){
      const entries=files.names(cwd);
      // The computer note is a painted, write-only prop. Photo captions
      // have an editable TXT source even though the command addresses a PNG.
      const names=['_ls.txt',...Object.keys(rooms.files[cwd]).filter(f=>
        !(cwd===roots.Lab&&f==='note.txt')&&(/\.(txt|device)$/i.test(f)||/^photo[1-4]\.png$/i.test(f)))];
      for(const name of names){
        const kind=name==='_ls.txt'?'ls':name.endsWith('.device')?'device':'cat';
        const body=kind==='ls'?rooms.descriptions[cwd]:rooms.files[cwd][name];
        const rel=[cwd.slice(root.length),name.replace(/\.png$/i,'.txt')].filter(Boolean).join('/');
        const file=scene+'/'+rel,source=join(roomRoots[i],rel);
        const generated=!existsSync(source);
        const raw=generated?'':readFileSync(source,'utf8');
        const notes:string[]=[];
        if(kind==='device')notes.push('设备规则');
        else if(generated&&kind==='ls'&&bookKind(cwd))notes.push('本子共用文案');
        else if(generated)notes.push(body?'自动目录名':'无目录文案');
        else if(!body)notes.push('空正文');
        if(kind!=='ls'&&!validName(name))notes.push('文件名受限');
        if(/【待作者|【待填|既有作品占位/.test(raw))notes.push('原稿有占位');
        if(/[\uFFFD\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(body))notes.push('异常字符');
        if(/\{\{|\}\}/.test(body))notes.push('变量未替换');
        const m=proofLayout(scene,cwd,body,kind==='cat');
        if(m.breaks.length)notes.push('行首标点 '+m.breaks.join(','));
        if(m.overflow.length)notes.push('行宽超限 '+m.overflow.join(','));
        if(m.lines>m.capacity)notes.push('需滚动');
        output.push({scene,cwd,file,name,kind,body,entries,generated,notes});
      }
    }
  }
  return output;
}
