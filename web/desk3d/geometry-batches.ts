import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Only ornamental pieces on a rigid carrier. Keep all control surfaces,
// mounting pivots and animated parts in their original hierarchy.
const trim:Record<string,RegExp>={
  'M-075':/^(Deck_vent|Phillips|Strain_relief|Grip|Retaining_tooth)/,
  'M-089':/^(Damper|Maker_etch|Groove)/,
  'M-091':/^Spine_imprint/,
  'M-092':/^(Height_bore|Phillips|Cross_head)/,
  'M-102':/^(Fray|Ruling|Form_edge)/
};
export function batchTrim(root:T.Object3D){
  const {library_id:id,part}=root.userData;
  const rigid=part==='drawer'||id==='M-024';
  const pattern=trim[id];
  if(!rigid&&!pattern)return;
  const groups=new Map<T.Object3D,Map<T.Material,T.Mesh[]>>();
  root.traverseVisible(m=>{
    if(m===root||!(m instanceof T.Mesh)||m.children.length||m.morphTargetInfluences||
       m instanceof T.SkinnedMesh||Array.isArray(m.material)||m.material.transparent||m.userData.surface||
       m.userData.part||m.userData.interaction||m.userData.book_part||(!rigid&&!pattern.test(m.name)))return;
    const anchor=rigid?root:m.parent!;
    let groupsByMat=groups.get(anchor);
    if(!groupsByMat)groups.set(anchor,groupsByMat=new Map());
    let meshes=groupsByMat.get(m.material);
    if(!meshes)groupsByMat.set(m.material,meshes=[]);
    meshes.push(m);
  });
  for(const [anchor,group] of groups){
    const inv=anchor.matrixWorld.clone().invert();
    const relative=new T.Matrix4();
    for(const [mat,meshes] of group){
      if(meshes.length<2)continue;
      const parts:T.BufferGeometry[]=[];
      for(const m of meshes){
        relative.multiplyMatrices(inv,m.matrixWorld);
        if(relative.determinant()<=0)continue;
        const g=m.geometry.clone().applyMatrix4(relative);
        if(!g.attributes.uv)g.setAttribute('uv',new T.BufferAttribute(new Float32Array(g.attributes.position.count*2),2));
        parts.push(g);
      }
      const merged=parts.length===meshes.length?mergeGeometries(parts):null;
      for(const p of parts)p.dispose();
      if(!merged)continue;
      const mesh=new T.Mesh(merged,mat);
      mesh.name=meshes[0].name;
      for(const m of meshes)m.removeFromParent();
      anchor.add(mesh);
      mesh.updateWorldMatrix(false,false);
    }
  }
}

// Static books in a material batch occupy many metres of wall. Arrange the
// index buffer in contiguous columns and reject only fully invisible columns.
// No simplification, distance cutoff or change in the number of draw calls.
export function shelfColumns(parts:T.BufferGeometry[]){
  const columns=new Map<number,{bounds:T.Box3,geos:T.BufferGeometry[]}>();
  for(const g of parts){
    const column=g.userData.shelfColumn;
    if(!column)return;
    if(!g.boundingBox)g.computeBoundingBox();
    let c=columns.get(column);
    if(!c)columns.set(column,c={bounds:new T.Box3(),geos:[]});
    c.bounds.union(g.boundingBox!);
    c.geos.push(g);
  }
  if(columns.size<2)return;
  const spans:{start:number,end:number,bounds:T.Box3}[]=[];
  let end=0;
  parts.length=0;
  for(const [,group] of [...columns].sort(([a],[b])=>a-b)){
    const start=end;
    for(const g of group.geos){
      end+=g.index?.count??g.attributes.position.count;
      parts.push(g);
    }
    spans.push({start,end,bounds:group.bounds});
  }
  return (geometry:T.BufferGeometry,frustum:T.Frustum)=>{
    let start=end,last=0;
    for(const s of spans)if(frustum.intersectsBox(s.bounds)){
      start=Math.min(start,s.start);
      last=s.end;
    }
    geometry.setDrawRange(start,Math.max(0,last-start));
  };
}
