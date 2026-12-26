import { assetRoot } from './asset-root.ts';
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
export function matches(item:Asset,query:string){
  const words=query.trim().toLowerCase().split(/\s+/);
  const haystack=[item.id,item.id.replace('-',''),item.name,item.tags,item.category].join(' ').toLowerCase();
  return words.every(w=>{
    const code=/^([ms])?-?(\d+)$/.exec(w);
    if(code&&(words.length===1||code[1])){
      return (!code[1]||code[1]===item.id[0].toLowerCase())&&Number(code[2])===Number(item.id.slice(2));
    }
    return haystack.includes(w);
  });
}
export const fileSize=(n:number)=>n>=1048576?(n/1048576).toFixed(1)+' MB':Math.ceil(n/1024)+' KB';
export const modelURL=(id:string,ext='glb')=>assetRoot+'library/'+id+'.'+ext;
export const two=(n:number)=>String(n).padStart(2,'0');
