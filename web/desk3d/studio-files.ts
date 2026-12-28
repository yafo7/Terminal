import type { RoomSnapshot } from './room-storage.ts';
import works from './studio-works.json' with {type:'json'};

export const diaryPath='Studio:/diary';
export const folioPath='Studio:/sketchbook';
export const easelPath='Studio:/easel';
export const isPicture=(name:string)=>/\.(?:png|jpe?g|webp)$/i.test(name);
export type Paper={name:string,from:string,to?:string};

// Dates are strings. Only the authored pairings can put pigment on a sheet.
const paintings=new Map(Object.entries(works));
const byDate=new Map([...paintings].flatMap(([name,{dates}])=>
  dates.map(date=>[date+'.txt',name] as const)));
export function pictureForEntry(file:string){return byDate.get(file.toLowerCase())}
export function paintingCaption(file:string){return paintings.get(file.toLowerCase())?.caption}
export function paintingTitle(file:string){
  const work=paintings.get(file.toLowerCase());
  return work&&'title' in work?work.title:undefined;
}
export function diaryOperand(answer:string){
  return answer.trim().replace(/^draw\s+/i,'').replace(/\\/g,'/')
    .replace(/^(?:(?:studio:)?\/|\.\/)?diary\//i,'');
}

export function diaryEntries(journal:Record<string,string>={}){
  return Object.keys(journal).filter(name=>/\.txt$/i.test(name)).sort().reverse()
    .map(name=>({date:name.slice(0,-4),text:journal[name]}));
}

export function studioFiles(snapshot:RoomSnapshot,last:string){
  const files=snapshot.files;
  const top=(path:string)=>{
    const names=Object.keys(files[path]??{}).filter(isPicture);
    return names.includes(last)?last:names.at(-1);
  };
  const folio=top(folioPath);
  // Once filed, the last drawing is still available to cat easel. It no
  // longer sits on the board and must come out of the portfolio instead.
  // Earlier loose sheets stay in the folder without covering that print.
  const filed=folio===last&&!Object.hasOwn(files[easelPath]??{},last);
  const canvas=filed?undefined:top(easelPath);
  const preview=canvas?{name:canvas,from:easelPath}:filed?{name:last,from:folioPath}:undefined;
  const diary=diaryEntries(files[diaryPath]);
  return {diary,canvas,folio,preview};
}
export type StudioFiles=ReturnType<typeof studioFiles>;
