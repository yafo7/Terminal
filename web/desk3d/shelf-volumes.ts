import * as T from 'three';
import {bookParts,ramp} from './prop-motion.ts';
import {sonnetMaps} from './sonnet-pages.ts';

type Mesh=T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
type Span={index:T.BufferAttribute,start:number,count:number};
type Stock={node:T.Object3D,spans:Span[]};
type Maps=ReturnType<typeof sonnetMaps>;
type Finish=(mat:T.MeshStandardMaterial)=>void;

// Keep the wall's column culling. The selected spine, foil, binding and
// page block can each be in a different draw call. Mask just their indices.
function vacate(spans:Span[]){
  const saved=spans.map(({index,start,count})=>{
    const copy=index.array.slice(start,start+count);
    index.array.fill(0,start,start+count);
    index.addUpdateRange(start,count);
    index.needsUpdate=true;
    return copy;
  });
  return ()=>spans.forEach(({index,start,count},i)=>{
    index.array.set(saved[i],start);
    index.addUpdateRange(start,count);
    index.needsUpdate=true;
  });
}

// The first two cuboids of the exported buckram mesh are its cover boards.
// Extract their actual triangles. Everything else stays on the embossed spine.
function panel(geometry:T.BufferGeometry,start:number,end?:number){
  const temp=geometry.clone();
  temp.setIndex(Array.from(geometry.index!.array.slice(start,end)));
  const part=temp.toNonIndexed();
  temp.dispose();
  return part;
}

export function openVolume(source:T.Object3D,maps:Maps,finish:Finish){
  const parts=source.children.filter((m):m is Mesh=>m instanceof T.Mesh);
  const cloth=parts.find(m=>m.material.name.startsWith('Buckram '));
  const paper=parts.find(m=>m.material.name.startsWith('Leaf '));
  if(!cloth?.geometry.index||!paper)throw Error('Missing covers or leaves on '+source.name);
  const root=new T.Group();
  const materials=new Map<T.MeshStandardMaterial,T.MeshStandardMaterial>();
  function material(source:T.MeshStandardMaterial){
    let mat=materials.get(source);
    if(!mat){
      mat=source.clone();
      mat.userData.binding=true;
      finish(mat);
      materials.set(source,mat);
    }
    return mat;
  }
  const binding=material(cloth.material);
  root.add(new T.Mesh(panel(cloth.geometry,72),binding));
  for(const trim of parts){
    if(trim!==cloth&&trim!==paper)root.add(new T.Mesh(trim.geometry.clone(),material(trim.material)));
  }
  paper.geometry.computeBoundingBox();
  const box=paper.geometry.boundingBox!,size=box.getSize(new T.Vector3());
  const spine=box.getCenter(new T.Vector3()),thick=size.x*.5;
  const hinges:T.Group[]=[],leaves:T.Mesh[]=[];
  const edge=material(paper.material);
  for(const side of [-1,1]){
    const left=side===1,hinge=new T.Group();
    const start=left?36:0;
    const cover=new T.Mesh(panel(cloth.geometry,start,start+36),binding);
    const stack=new T.Mesh(new T.BoxGeometry(thick,size.y,size.z),edge);
    stack.position.set(side*thick/2,spine.y,spine.z);
    const geo=new T.PlaneGeometry(size.z,size.y,32,1);
    const {position,uv}=geo.attributes;
    // Both readings are left-to-right, also for a book stored horizontally.
    for(let i=0;i<position.count;i++){
      const u=left?1-uv.getX(i):uv.getX(i);
      const rise=Math.min(.0046,thick*.73)*Math.sin(Math.PI*Math.pow(u,.68));
      position.setXYZ(i,-side*(rise+.00019),spine.y+position.getY(i),u*box.min.z);
    }
    geo.computeVertexNormals();
    const ink=new T.MeshBasicMaterial({map:left?maps.left:maps.right,
      color:left?0xbcc2c7:0xc6c9ca,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
    const leaf=new T.Mesh(geo,ink);
    leaf.name=left?'Sonnet XVIII':'Sonnet LX';
    hinge.add(cover,stack,leaf);
    root.add(hinge);
    hinges.push(hinge);
    leaves.push(leaf);
  }
  function open(t:number){
    for(let i=0;i<2;i++){
      const k=ramp(t,i*.045,.94+i*.06);
      hinges[i].rotation.y=(i?-1:1)*(1.546*k+.022*Math.sin(Math.PI*k));
      leaves[i].visible=t>0;
      leaves[i].scale.x=k;
    }
  }
  open(0);
  const pivot=new T.Group();
  pivot.name=source.name;
  pivot.add(root);
  root.position.y=-spine.y;
  source.updateWorldMatrix(true,false);
  source.matrixWorld.decompose(pivot.position,pivot.quaternion,pivot.scale);
  pivot.position.add(new T.Vector3(0,spine.y,0).multiply(pivot.scale).applyQuaternion(pivot.quaternion));
  const depth=-box.min.z+.002,height=size.y+.004;
  function dispose(){
    pivot.removeFromParent();
    root.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose()});
    for(const mat of materials.values())mat.dispose();
    for(const leaf of leaves)(leaf.material as T.Material).dispose();
  }
  return {pivot,open,depth,height,dispose};
}

export function volumeFlight(volume:ReturnType<typeof openVolume>,camera:T.PerspectiveCamera,lane:number){
  const {pivot,open,height,depth}=volume;
  const from=pivot.position.clone(),q=pivot.quaternion.clone(),base=pivot.scale.clone();
  // Pull straight out of the shelf before rotating, including the flat stacks.
  const clear=from.clone().add(new T.Vector3(-(depth+.069),0,0));
  const end=new T.Vector3(),target=new T.Quaternion();
  const pose=new T.Euler(-.064,Math.PI+(lane>=0?-.092:.092),lane>=0?-.023:.023,'ZXY');
  const local=new T.Quaternion().setFromEuler(pose);
  return (t:number)=>{
    const pull=ramp(t,0,.295),travel=ramp(t,.295,.935);
    const turn=ramp(t,.302,.76),unfold=ramp(t,.60,1);
    const m=camera.projectionMatrix.elements,d=.54;
    // Keep both open fore-edges clear of the portable terminal and the outer bezel.
    const k=Math.min(2*d*.64/m[5]/height,d*(lane===0?.54:.382)/m[0]/depth);
    end.set(d*(lane+m[8])/m[0],d*(m[9]-.018)/m[5],-d)
       .applyQuaternion(camera.quaternion).add(camera.position);
    target.copy(camera.quaternion).multiply(local);
    pivot.position.lerpVectors(from,clear,pull).lerp(end,travel);
    pivot.position.y+=.036*Math.sin(travel*Math.PI);
    pivot.quaternion.slerpQuaternions(q,target,turn);
    const resize=ramp(travel,0,.78);
    pivot.scale.copy(base).multiplyScalar(1-resize).addScalar(k*resize);
    open(unfold);
  };
}

export function shelfVolumes(model:T.Object3D,scene:T.Scene,finish:Finish,textures:Set<T.Texture>){
  const nodes:T.Object3D[]=[];
  model.traverse(o=>{
    if(o.name.startsWith('Volume')&&o.userData.row&&o.userData.column)nodes.push(o);
  });
  const labels=new Map<T.Object3D,string>();
  const books=new Map<string,Stock>();
  for(const {obj,label} of bookParts(nodes)){
    labels.set(obj,label);
    books.set(label,{node:obj,spans:[]});
  }
  const maps=sonnetMaps(textures);
  let active:(()=>void)|undefined;
  return {
    get size(){return books.size},
    label(mesh:T.Object3D){return mesh.parent&&labels.get(mesh.parent)},
    register(geos:T.BufferGeometry[],batch:T.BufferGeometry){
      if(!batch.index)return;
      let start=0;
      for(const g of geos){
        const count=g.index?.count??g.attributes.position.count;
        const book=books.get(g.userData.shelfLabel);
        if(book)book.spans.push({index:batch.index,start,count});
        start+=count;
      }
    },
    take(label:string,camera:T.PerspectiveCamera,lane:number){
      const slot=books.get(label);
      if(!slot?.spans.length||active)return;
      const volume=openVolume(slot.node,maps,finish);
      const motion=volumeFlight(volume,camera,lane);
      const fill=vacate(slot.spans);
      motion(0);
      scene.add(volume.pivot);
      const restore=()=>{
        if(active!==restore)return;
        fill();
        volume.dispose();
        active=undefined;
      };
      active=restore;
      return {motion,restore,object:volume.pivot};
    },
    reset(){active?.()}
  };
}
