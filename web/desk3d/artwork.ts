import { assetRoot } from './asset-root.ts';
import * as T from 'three';
import { PUZZLE_CONFIG as puzzle } from './puzzleConfig.ts';

// Keep the selected picture in this tab. Switching back to the studio creates a
// fresh GPU texture, while refreshing the page reloads the project's PNG.
export type PictureKind='studio'|'atelier'|'tracing';
const selected:Partial<Record<PictureKind,HTMLCanvasElement>>={};
const versions={studio:0,tracing:0,atelier:0};
export const sizes={studio:[2048,1152],atelier:[1280,1920],tracing:[1446,1928]} as const;
export const paperColor='#ede6d7';

export function fitPicture(w:number,h:number,W:number,H:number){
  const scale=Math.min(W/w,H/h);
  return [(W-w*scale)/2,(H-h*scale)/2,w*scale,h*scale] as const;
}

async function decode(url:string,kind:PictureKind){
  const img=new Image();
  img.src=url;
  await img.decode();
  const board=document.createElement('canvas');
  [board.width,board.height]=sizes[kind];
  // These full-page sources are read back by the book and easel canvases.
  // Keep their resampling off the WebGL queue, especially when the three
  // archive pages are decoded together at the start of the first turn.
  const ctx=board.getContext('2d',{alpha:false,willReadFrequently:kind==='atelier'})!;
  ctx.fillStyle=paperColor;
  ctx.fillRect(0,0,board.width,board.height);
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(img,...fitPicture(img.naturalWidth,img.naturalHeight,board.width,board.height));
  return board;
}

export async function studioTexture(dir:string){
  const picture=selected.studio??await decode(dir+'painting.png','studio');
  const tex=new T.CanvasTexture(picture);
  tex.flipY=false; // glTF UV origin
  tex.colorSpace=T.SRGBColorSpace;
  tex.anisotropy=8;
  return tex;
}

// Each drawing owns its replacement as it travels between the two devices.
// Keep only CPU images between scenes, never textures from a disposed stage.
const drawings=new Map<string,HTMLCanvasElement>();
const prints=new Map<string,HTMLCanvasElement>();
const loading=new Map<string,Promise<void>>();
function loadPrint(name:string,path:string){
  let task=loading.get(name);
  if(!task){
    task=decode(assetRoot+path,'atelier').then(canvas=>{prints.set(name,canvas)})
      .catch(error=>{loading.delete(name);throw error});
    loading.set(name,task);
  }
  return task;
}
// Cabinet, studio and light table reuse the same decoded paintings, even
// when the player visits the archive before the other two rooms.
export function loadPortfolio(names:readonly string[]=puzzle.portfolio){
  return Promise.all(names.map(name=>loadPrint(name,'Studio/sketchbook/'+encodeURIComponent(name))));
}
export function loadPuzzleArt(){
  return Promise.all([loadPrint(puzzle.dreamPaintingFile,puzzle.dreamNormalTexture.slice(1)),loadPortfolio()]);
}
export function rememberDrawing(name:string,image:HTMLCanvasElement){
  drawings.set(name,image);
}
export function drawing(name:string){return drawings.get(name)??prints.get(name)}
export function clearDraft(){drawings.delete('')}
export function clearDrawings(){
  versions.atelier++;
  drawings.clear();
}
export async function portfolioPicture(){
  await loadPuzzleArt();
  return prints.get(puzzle.dreamPaintingFile)!;
}

export async function selectPicture(file:File,kind:PictureKind,remember=true){
  const request=++versions[kind];
  if(!/^image\/(png|jpeg|webp)$/i.test(file.type))throw Error('Unsupported image');
  const url=URL.createObjectURL(file);
  try{
    const img=await decode(url,kind);
    if(request===versions[kind]){
      if(remember&&kind!=='tracing')selected[kind]=img;
      return img;
    }
  }finally{
    URL.revokeObjectURL(url);
  }
}
