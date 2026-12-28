import * as T from 'three';
import { shelfDrawer } from './shelf-path.ts';

// Reuse the paper slips fitted in the GLB. The index follows the slide, so
// neither the baked wall projection nor a change of camera can leave a ghost.
export function labelDrawers(interactive:Map<string,T.Object3D[]>,textures:Set<T.Texture>){
  const labels:{paper:T.Mesh;code:string}[]=[];
  for(const [key,roots] of interactive){
    const code=key==='M-083'?shelfDrawer.split('/').at(-1):key.match(/^drawer:(cb\d+-\d+)$/)?.[1];
    if(!code)continue;
    for(const root of roots)root.traverse(o=>{
      if(o instanceof T.Mesh&&/^Blank[ _]slip/i.test(o.name))labels.push({paper:o,code});
    });
  }
  if(!labels.length)return;
  const tile=256,row=88,cols=Math.min(4,labels.length),rows=Math.ceil(labels.length/cols);
  const atlas=document.createElement('canvas');
  atlas.width=cols*tile;
  atlas.height=rows*row;
  const ctx=atlas.getContext('2d')!;
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  ctx.font='bold 69px "Courier New",monospace';
  ctx.fillStyle='#211e19';
  const map=new T.CanvasTexture(atlas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=8;
  textures.add(map);
  const ink=new T.MeshBasicMaterial({map,transparent:true,opacity:.91,depthWrite:false,
    toneMapped:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,
    blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor});
  labels.forEach(({paper,code},i)=>{
    const col=i%cols,r=Math.floor(i/cols);
    ctx.save();
    ctx.translate((col+.5)*tile,(r+.5)*row+3);
    ctx.rotate(.006*((i*7)%5-2));
    ctx.fillText(code,0,0,tile*.9);
    ctx.restore();
    if(!paper.geometry.boundingBox)paper.geometry.computeBoundingBox();
    const bounds=paper.geometry.boundingBox!,size=bounds.getSize(new T.Vector3());
    const geometry=new T.PlaneGeometry(size.x*.95,size.y*.98);
    const uv=geometry.getAttribute('uv');
    for(let k=0;k<uv.count;k++)uv.setXY(k,(col+uv.getX(k))/cols,1-(r+1-uv.getY(k))/rows);
    const index=new T.Mesh(geometry,ink);
    index.name='Index '+code;
    bounds.getCenter(index.position);
    index.position.z=bounds.max.z+.00018;
    paper.add(index);
  });
}
