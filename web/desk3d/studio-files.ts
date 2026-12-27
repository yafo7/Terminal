import type { RoomSnapshot } from './room-storage.ts';

export const diaryPath='Studio:/diary';
export const folioPath='Studio:/sketchbook';
export const easelPath='Studio:/easel';
export const isPicture=(name:string)=>/\.(?:png|jpe?g|webp)$/i.test(name);
export type Paper={name:string,from:string,to?:string};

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
  const canvas=top(easelPath);
  const folio=top(folioPath);
  // Once filed, the last drawing is still available to cat easel. It no
  // longer sits on the board and must come out of the portfolio instead.
  const preview=canvas?{name:canvas,from:easelPath}:folio&&last===folio?{name:folio,from:folioPath}:undefined;
  const diary=diaryEntries(files[diaryPath]);
  return {diary,canvas,folio,preview};
}
export type StudioFiles=ReturnType<typeof studioFiles>;
