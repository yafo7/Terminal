import { assetRoot } from './asset-root.ts';
import { sceneTags } from './shots.ts';
export type Model={
  id:string;name:string;category:string;scenes:number[];tags:string;
  yaw:number;rise:number;triangles:number;bytes:number;
};
export type Asset=Pick<Model,'id'|'name'|'category'|'scenes'|'tags'>&Partial<Model>;
// Use the first gallery appearance of a shared prop. The other scene links
// stay available when filtering or opening its detail view.
export function compareSceneOrder(a:Asset,b:Asset){
  const first=(a.scenes[0]??Number.MAX_SAFE_INTEGER)-(b.scenes[0]??Number.MAX_SAFE_INTEGER);
  return first || Number(a.id.slice(2))-Number(b.id.slice(2));
}
// The catalogue is also used for testing shell commands. Keep its asset
// ids intact and make the visible names searchable by their in-game nouns.
const aliases:Record<number,string>={
  1:'computer monitor',2:'radio',3:'light lamp',7:'radio fm am',8:'phone',
  9:'clock timer',10:'computer keyboard',13:'keyboard',24:'computer terminal',
  25:'computer terminal',26:'mic',43:'cabinet',47:'cup',49:'photo1.png',50:'photo2.png',
  64:'photo1.png',65:'photo2.png',67:'note.txt',71:'card',72:'fileroom cabinet cb1 cb2 cb3 cb4',
  74:'board drafting-board',75:'dvd cd-player mp4',78:'key.obj',79:'bookshelf',
  81:'light lamp',82:'light lamp',83:'cb2-2 drawer',85:'box',86:'folder papers',
  88:'cd-rack',89:'player vinyl mp3',90:'controller',91:'cd-rack mp4 mp3',
  92:'easel',96:'sketchbook',97:'computer',98:'keyboard',101:'radio fm am',
  102:'diary',104:'lock.obj cb3-2'
};
export function matches(item:Asset,query:string){
  const words=query.trim().toLowerCase().split(/\s+/);
  const alias=item.id.startsWith('M-')?aliases[Number(item.id.slice(2))]:'';
  const rooms=item.id.startsWith('S-')?item.tags.toLowerCase().split(' '):
    item.scenes.map(n=>sceneTags(n).split(' ')[0].toLowerCase());
  const haystack=[item.id,item.id.replace('-',''),item.name,item.tags,item.category,alias].join(' ').toLowerCase();
  return words.every(w=>{
    const code=/^([ms])?-?(\d+)$/.exec(w);
    if(code&&(words.length===1||code[1])){
      return (!code[1]||code[1]===item.id[0].toLowerCase())&&Number(code[2])===Number(item.id.slice(2));
    }
    if(['room','lab','studio'].includes(w))return rooms.includes(w);
    if(w==='phone')return alias==='phone'||haystack.split(/\s+/).includes(w);
    return haystack.includes(w);
  });
}
export const fileSize=(n:number)=>n>=1048576?(n/1048576).toFixed(1)+' MB':Math.ceil(n/1024)+' KB';
export const modelURL=(id:string,ext='glb')=>assetRoot+'library/'+id+'.'+ext;
export const two=(n:number)=>String(n).padStart(2,'0');
