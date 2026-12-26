import { assetRoot } from './asset-root.ts';
import * as T from 'three';
import { portfolioPicture } from './artwork.ts';

export type Entry={date:string,text:string};

export function pageInk(entry:Entry,index:number){
  const c=document.createElement('canvas');
  c.width=820;c.height=1340;
  const ctx=c.getContext('2d')!;
  ctx.fillStyle='#392417';
  ctx.font='58px Georgia,serif';
  ctx.fillText(entry.date.replaceAll('-',' / '),42,83);
  ctx.fillRect(42,116,660,2);
  ctx.font='bold 67px KaiTi,STKaiti,"Microsoft YaHei",serif';
  const body=Array.from(entry.text.replace(/^\d{4}\/\d{1,2}\/\d{1,2}，/,''));
  let line=0;
  while(body.length){
    const len=/[，。！？、]/.test(body[9]??'')?10:9;
    ctx.fillText(body.splice(0,len).join(''),43,221+line*103+(line>=4?159:0));
    line++;
  }
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=8;
  const ink=new T.Mesh(new T.PlaneGeometry(.103,.169),new T.MeshBasicMaterial({
    map,transparent:true,depthWrite:false,toneMapped:false
  }));
  ink.rotation.x=-Math.PI/2;
  ink.position.set(index===0?-.002:0,.00028,0);
  return ink;
}

// The model library has no live filesystem, so it uses the exported snapshot.
export async function preparePrints(id:string,root:T.Group):Promise<Entry[]>{
  const parts:T.Object3D[]=[];
  root.traverse(o=>parts.push(o));
  if(id==='M-096'){
    const sheet=parts.find(o=>o.userData.surface==='folio_paper') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
    const map=new T.CanvasTexture(await portfolioPicture());
    map.flipY=false;map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
    sheet.material=sheet.material.clone();
    sheet.material.map=map;sheet.material.color.set(0xffffff);
  }
  if(id!=='M-102')return [];
  const response=await fetch(assetRoot+'library/diary.json');
  if(!response.ok)throw Error('Missing Studio diary');
  const entries:Entry[]=await response.json();
  for(const leaf of parts.filter(o=>o.userData.part==='diary_page')){
    const i=leaf.userData.slot;
    const paper=leaf.children.find(o=>o.userData.part==='entry')!;
    if(entries[i])paper.add(pageInk(entries[i],i));
    leaf.traverse(o=>{
      if(o instanceof T.Mesh&&o.name.startsWith('Deckled_edge'))o.material.side=T.DoubleSide;
    });
  }
  return entries;
}
