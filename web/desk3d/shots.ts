import { assetRoot } from './asset-root.ts';
// The row order drives the gallery and URL. Set numbers belong to Blender
// exports, the model catalogue and the original per-set colour grades.
const gallery=[
  {set:1, title:'家用电脑桌'},
  {set:12,title:'调查员 · 档案柜'},
  {set:13,title:'无线电台'},
  {set:14,title:'工作台'},
  {set:15,title:'图书墙'},
  {set:16,title:'画室'},
  {set:7, title:'无线电台'},
  {set:8, title:'录音室'},
  {set:9, title:'缩微胶片阅读器'},
  {set:10,title:'蓝光终端'},
  {set:11,title:'蓝调画室'},
  {set:2, title:'录像带与盒套'},
  {set:3, title:'实验室 · 操作手册'},
  {set:4, title:'实验室 · 实验舱'},
  {set:5, title:'实验室 · 记忆终端'},
  {set:6, title:'实验室 · 符号终端'}
];
export const shots=gallery.map(shot=>shot.title);
export const setNumber=(id:number)=>gallery[id].set;
export const shotIndex=(set:number)=>gallery.findIndex(shot=>shot.set===set);
export const root=(id:number)=>assetRoot+'sets/'+String(setNumber(id)).padStart(2,'0')+'/';
export const stageURL=(id:number)=>inRoom(id)?assetRoot+'desk.glb':
  root(setNumber(id)===14?shotIndex(13):id)+'stage.glb';
export const cabinetId=shotIndex(12);
export const inRoom=(id:number)=>id===0||id===cabinetId;
export const labTable=(id:number)=>id===shotIndex(13)||id===shotIndex(14);
export const labDesk=(id:number)=>labTable(id)||id===shotIndex(15);
export const playableShot=(id:number)=>inRoom(id)||labDesk(id)||id===shotIndex(16);
export const sceneKind=(id:number)=>playableShot(id)?'可交互场景':'美术参考';
export const galleryTitle=(id:number)=>shots[id]+(playableShot(id)?'':' · 参考');
export const sceneTags=(n:number)=>n<=2?'Room 调查员 '+(n===2?'fileroom':''):
  n<=5?'Lab 研究员 '+['radio','workbench drafting-board cd-rack','bookshelf'][n-3]:n===6?'Studio 画家':'';
