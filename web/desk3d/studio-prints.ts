import { assetRoot } from './asset-root.ts';
import * as T from 'three';
import { portfolioPicture } from './artwork.ts';
import { framePrint } from './studio-paper.ts';
import { wrap } from './phosphor.ts';

export type Entry={date:string,text:string};

export function pageInk(entry:Entry,index:number){
  const c=document.createElement('canvas');
  c.width=820;c.height=1340;
  const ctx=c.getContext('2d')!;
  const map=new T.CanvasTexture(c);
  let shown:string|undefined;
  function write(text:string){
    if(text===shown)return;
    shown=text;
    ctx.clearRect(0,0,c.width,c.height);
    ctx.fillStyle='#392417';
    ctx.font='58px Georgia,serif';
    ctx.fillText(entry.date.replaceAll('-',' / '),42,83);
    ctx.fillRect(42,116,660,2);
    const body=text.replace(/^\d{4}\/\d{1,2}\/\d{1,2}，/,'');
    const lines=wrap([{text:body,ink:''}],undefined,20).slice(0,20);
    const pitch=Math.min(103,1130/lines.length);
    const gap=lines.length<=9?146:0;
    ctx.font='bold '+Math.min(67,Math.floor(.78*pitch))+'px KaiTi,STKaiti,"Microsoft YaHei",serif';
    lines.forEach((row,i)=>{
      ctx.fillText(row.cells.map(cell=>cell.char).join(''),43,214+i*pitch+(i>=4?gap:0),716);
    });
    map.needsUpdate=true;
  }
  write(entry.text.slice(0,240));
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=8;
  const ink=new T.Mesh(new T.PlaneGeometry(.103,.169),new T.MeshBasicMaterial({
    map,transparent:true,depthWrite:false,toneMapped:false
  }));
  ink.rotation.x=-Math.PI/2;
  ink.position.set(index===0?-.002:0,.00028,0);
  return Object.assign(ink,{write});
}

// The model library has no live filesystem, so it uses the exported snapshot.
export async function preparePrints(id:string,root:T.Group):Promise<Entry[]>{
  const parts:T.Object3D[]=[];
  root.traverse(o=>parts.push(o));
  if(id==='M-092'||id==='M-096'){
    const sheet=parts.find(o=>o.userData.surface==='folio_paper'||o.userData.artwork==='painting') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
    sheet.material=sheet.material.clone();
    if(id==='M-096'){
      const map=new T.CanvasTexture(await portfolioPicture());
      map.flipY=false;map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
      sheet.material.map=map;sheet.material.color.set(0xffffff);
    }
    framePrint(sheet.material);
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
