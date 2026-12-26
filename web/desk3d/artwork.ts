import * as T from 'three';

// Keep the selected picture in this tab. Switching back to the studio creates a
// fresh GPU texture, while refreshing the page reloads the project's PNG.
export type PictureKind='studio'|'atelier'|'tracing';
const selected:Partial<Record<PictureKind,HTMLCanvasElement>>={};
const versions={studio:0,tracing:0,atelier:0};
export const sizes={studio:[2048,1152],atelier:[1280,1920],tracing:[1446,1928]} as const;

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
  const ctx=board.getContext('2d',{alpha:false})!;
  ctx.fillStyle='#ede6d7';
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

export const atelierPicture=()=>selected.atelier;
export const portfolioPicture=()=>decode('./sets/11/painting.png','atelier');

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
