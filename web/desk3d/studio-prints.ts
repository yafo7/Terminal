import { binding } from './book-binding.ts';
import { diaryEntries,diaryPath,folioPath,isPicture } from './studio-files.ts';
import * as T from 'three';
import { drawing,loadPortfolio,portfolioPicture } from './artwork.ts';
import { framePrint } from './studio-paper.ts';

export type Entry={date:string,text:string};

// Preview the authored start state without reading or changing a player's saves.
export async function preparePrints(id:string,root:T.Group):Promise<Entry[]>{
  if(id==='M-102'){
    const {default:rooms}=await import('#rooms');
    const entries=diaryEntries(rooms.files[diaryPath]);
    binding(root,false).sync(entries);
    return entries;
  }
  const parts:T.Object3D[]=[];
  root.traverse(o=>parts.push(o));
  if(id==='M-092'||id==='M-096'){
    const sheet=parts.find(o=>o.userData.surface==='folio_paper'||o.userData.artwork==='painting') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
    sheet.material=sheet.material.clone();
    let bitmap:HTMLCanvasElement|undefined;
    if(id==='M-096'){
      const {default:rooms}=await import('#rooms');
      const top=Object.keys(rooms.files[folioPath]??{}).filter(isPicture).at(-1);
      if(top){await loadPortfolio([top]);bitmap=drawing(top)}
    }else bitmap=await portfolioPicture();
    if(bitmap){
      const map=new T.CanvasTexture(bitmap);
      map.flipY=false;map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
      sheet.material.map=map;sheet.material.color.set(0xffffff);
    }
    framePrint(sheet.material);
  }
  return [];
}
