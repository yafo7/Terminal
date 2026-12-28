import type {ProofEntry} from './copy-index.ts';
import {TerminalScreen} from '../desk3d/terminal-screen.ts';
import {proofLayout} from '../desk3d/panel-layout.ts';
import {palettes} from '../desk3d/phosphor.ts';
import type {SceneKey} from '../desk3d/room-package.ts';
const byId=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const entries:ProofEntry[]=JSON.parse(byId('data').textContent!);
const query=byId<HTMLInputElement>('search'),room=byId<HTMLSelectElement>('room'),filter=byId<HTMLSelectElement>('filter');
const list=byId('list'),draft=byId<HTMLTextAreaElement>('draft'),note=byId('note');
const screens=new Map<SceneKey,TerminalScreen>();
const edits=new Map<string,string>();
let current:ProofEntry|undefined;
function render(){
  if(!current)return;
  const {scene,cwd,name,entries,kind,body}=current;
  const value=draft.value;
  const m=proofLayout(scene,cwd,value,kind==='cat');
  let screen=screens.get(scene);
  if(!screen){screen=new TerminalScreen(()=>true,scene);screens.set(scene,screen)}
  screen.present({scene,cwd,entries,command:kind==='ls'?'ls':'cat '+name,reply:'[ok]',description:value});
  screen.paint(0,true,'(=^.^=)');
  byId('glass').replaceChildren(screen.bitmap);
  document.documentElement.style.setProperty('--accent',palettes[scene].ink);
  const flags=[m.lines+' 行',m.capacity+' 行可见',m.cols+' 列',m.lines>m.capacity?'需滚动':'',
    m.breaks.length?'行首标点 '+m.breaks.join('、'):'',value!==body?'试排中':''];
  note.textContent=flags.filter(Boolean).join('  ·  ');
}
function choose(row:ProofEntry){
  current=row;
  draft.value=edits.get(row.file)??row.body;
  byId('file').textContent='docs/example/'+row.file;
  byId('kind').textContent=row.kind==='device'?'设备规则不作为正文显示':row.generated?'当前使用目录名回退':row.notes.join(' · ')||'正文';
  draft.disabled=row.kind==='device';
  for(const el of list.querySelectorAll('button'))el.setAttribute('aria-current',String(el.dataset.file===row.file));
  render();
}
function refresh(){
  const rows=entries.filter(row=>{
    if(room.value&&row.scene!==room.value)return false;
    if(![row.file,row.body].join(' ').toLowerCase().includes(query.value.toLowerCase()))return false;
    switch(filter.value){
      case 'empty':return row.notes.includes('空正文');
      case 'long':return row.notes.includes('需滚动');
      case 'issues':return row.notes.some(n=>/标点|异常|变量|超限|受限|占位/.test(n));
      case 'all':return true;
      default:return row.kind===filter.value;
    }
  });
  byId('count').textContent=rows.length+' / '+entries.length;
  list.replaceChildren();
  for(const row of rows){
    const el=document.createElement('button'),path=document.createElement('small'),name=document.createElement('span');
    path.textContent=row.cwd;
    name.textContent=row.kind==='ls'?'ls':row.name;
    el.append(path,name);
    if(row.notes.length){const status=document.createElement('em');status.textContent=row.notes[0];el.append(status)}
    el.onclick=()=>choose(row);
    el.dataset.file=row.file;
    list.append(el);
  }
  byId('work').hidden=!rows.length;
  byId('none').hidden=!!rows.length;
  if(rows.length)choose(rows.find(r=>r===current)??rows[0]);
}
function scroll(amount:number){
  if(!current)return;
  const screen=screens.get(current.scene)!;
  screen.scroll(amount);screen.paint(0,true,'(=^.^=)');
}
for(const el of [query,filter,room])el.oninput=refresh;
draft.oninput=()=>{if(current){edits.set(current.file,draft.value);render()}};
byId('restore').onclick=()=>{if(current){edits.delete(current.file);choose(current)}};
byId('up').onclick=()=>scroll(1);
byId('down').onclick=()=>scroll(-1);
byId('glass').onwheel=e=>{e.preventDefault();scroll(-Math.sign(e.deltaY))};
refresh();
