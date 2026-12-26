import * as T from 'three';
import {shelfNote,shelfNotes} from './shelf-path.ts';

const width=768,height=1040;
const mono='Consolas, "Courier New", monospace';

// Only the inside sheet carries text. Leave the kraft exterior blank.
function paper(cover:boolean){
  const canvas=document.createElement('canvas');
  canvas.width=width*2;
  canvas.height=height;
  const ctx=canvas.getContext('2d')!;
  const grain=ctx.createImageData(canvas.width,height);
  const color=cover?[190,124,68]:[241,223,185];
  let seed=67;
  for(let i=0;i<grain.data.length;i+=4){
    seed=Math.imul(1664525,seed)+1013904223|0;
    const speckle=((seed>>>24)-127)*(cover?.135:.065);
    for(let j=0;j<3;j++)grain.data[i+j]=color[j]+speckle;
    grain.data[i+3]=255;
  }
  ctx.putImageData(grain,0,0);
  for(const x of [0,width]){
    const shade=ctx.createLinearGradient(x,0,x+width,0);
    shade.addColorStop(0,'#32150199');
    shade.addColorStop(.04,'#76390b30');
    shade.addColorStop(.16,'#fff3bc0a');
    shade.addColorStop(.91,'#5f361000');
    shade.addColorStop(1,'#51210021');
    ctx.fillStyle=shade;
    ctx.fillRect(x,0,width,height);
  }
  if(cover){
    ctx.fillStyle='#68391570';
    ctx.fillRect(32,0,3,height);
    ctx.fillRect(width+32,0,3,height);
    ctx.strokeStyle='#60270460';
    ctx.lineWidth=2;
    ctx.strokeRect(width+54,34,width-88,height-68);
    ctx.strokeStyle='#fff3c846';
    ctx.strokeRect(width+56,36,width-88,height-68);
  }else{
    ctx.fillStyle='#79796362';
    for(let y=190;y<height-60;y+=84)ctx.fillRect(32,y,width-64,2);
    ctx.fillStyle='#a441284c';
    ctx.fillRect(72,32,2,height-64);
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

function write(ctx:CanvasRenderingContext2D,body:string,tutorial:boolean){
  if(!tutorial){
    // Respect author line breaks. Fit shorter notes to the ruling; the CRT
    // still carries the full text of documents longer than the paper.
    ctx.fillStyle='#382a21';
    for(const size of [54,40,30,24]){
      ctx.font='bold '+size+'px "KaiTi", "Microsoft YaHei", sans-serif';
      const lineHeight=size===54?84:size===40?56:42;
      const rows:string[]=[];
      for(const paragraph of body.split(/\r\n?|\n/)){
        let row='';
        for(const ch of paragraph){
          if(ctx.measureText(row+ch).width>width-122){rows.push(row);row=''}
          row+=ch;
        }
        rows.push(row);
      }
      const capacity=Math.floor((height-110)/lineHeight);
      if(rows.length>capacity&&size>24)continue;
      rows.slice(0,capacity).forEach((row,i)=>ctx.fillText(row,86,96+(i+1)*lineHeight));
      break;
    }
    return;
  }
  // Keep the commands intact even at a line break. The same author TXT
  // supplies the words on the page and the CRT.
  const margin=86;
  let x=margin,y=348;
  for(const token of body.match(/\w+|./gu)??[]){
    const command=token==='mount'||token==='umount';
    ctx.font=command?'bold 60px '+mono:'bold 56px "KaiTi", "Microsoft YaHei", sans-serif';
    const advance=ctx.measureText(token).width+(command?16:0);
    if(x>margin&&(token==='umount'||(x+advance>width-40&&!/[，。]/.test(token)))){
      x=margin;y+=84;
    }
    ctx.fillStyle=command?'#93391c':'#382a21';
    ctx.fillText(token,x+(command?10:0),y);
    x+=advance;
    if(token==='。'||token==='，'){x=margin;y+=token==='。'?168:84}
  }
}

function finish(mesh:T.Mesh,base:T.Vector3,light:{value:number},map?:T.CanvasTexture){
  const source=mesh.material as T.MeshStandardMaterial;
  const mat=new T.MeshStandardMaterial({color:map?0xffffff:source.color,map:map??null,side:T.DoubleSide,roughness:.88});
  if(map){
    const geo=mesh.geometry;
    geo.computeBoundingBox();
    const {min,max}=geo.boundingBox!;
    const p=geo.getAttribute('position'),uv=new T.BufferAttribute(new Float32Array(p.count*2),2);
    for(let i=0;i<p.count;i++){
      uv.setXY(i,(p.getZ(i)-min.z)/(max.z-min.z),(p.getY(i)-min.y)/(max.y-min.y));
    }
    geo.setAttribute('uv',uv);
  }
  mesh.geometry.computeBoundingBox();
  const {min:lo,max:hi}=mesh.geometry.boundingBox!;
  const spine=/^Fold/.test(mesh.name);
  mat.customProgramCacheKey=()=>map?'paper-sheet':spine?'kraft-spine':'kraft-board';
  mat.onBeforeCompile=shader=>{
    shader.uniforms.shelfBase={value:base};
    shader.uniforms.readLight=light;
    shader.uniforms.spineBounds={value:new T.Vector2(lo.x,hi.x)};
    shader.vertexShader='varying float across; uniform vec2 spineBounds; varying vec3 inBay; uniform vec3 shelfBase;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      across=(position.x-spineBounds.x)/max(.00001,spineBounds.y-spineBounds.x);
      vec4 local=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        local=instanceMatrix*local;
      #endif
      inBay=(modelMatrix*local).xyz-shelfBase;
    `);
    if(map)shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      vMapUv.x=.5*(vMapUv.x+step(0.,normal.x));
    `);
    // Let the real bevels catch the Lab lights. Simulate the light falloff
    // behind the CRT bezel, deep in the bay and at the shelf contact.
    shader.fragmentShader='varying float across; varying vec3 inBay; uniform float readLight;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float front=abs(normal.z);
      float contact=smoothstep(0.,.025,inBay.y);
      float depth=1.-smoothstep(-.052,.112,inBay.x);
      float edge=smoothstep(.001,.03,.303-abs(inBay.z));
      float fleck=fract(sin(dot(floor(inBay.yz*3300.),vec2(12.9898,78.233)))*43758.55);
      vec3 fill=mix(vec3(.17,.21,.26),vec3(.66,.86,.99),depth*(.35+.65*front));
      fill*=mix(.36,1.,contact)*mix(.56,1.,edge)*(.92+.16*fleck);
      float skylight=.65+.26*smoothstep(.045,.21,inBay.y);
      vec3 lit=diffuseColor.rgb*fill*skylight+min(outgoingLight*.29,vec3(.14));
      ${spine?`
        float crease=abs(across-.5)*2.;
        float lip=smoothstep(.74,.94,crease);
        float rub=pow(max(0.,1.-abs(across-.29)*2.4),3.);
        lit*=.91+.18*rub-.33*lip;
        lit+=vec3(.019,.017,.011)*smoothstep(.945,.99,crease)*contact;
      `:''}
      outgoingLight=mix(lit,diffuseColor.rgb*.94,readLight);
      #include <opaque_fragment>
      gl_FragColor.a=0.;
    `);
  };
  mesh.material=mat;
  return mat;
}

// Lab coordinates: +X into the wall, +Z to the viewer's right.
// Three spines lean together against the right stile. Pivot at the foot.
export function folderLayout(base:T.Vector3,width:number,scale:T.Vector3,halfHeight:number){
  const poses:{key:string;matrix:T.Matrix4;tint:number}[]=[];
  const heights=[.97,1.02,.99];
  const depths=[.008,.002,.013];
  const colors=[0x996645,0xca995e,0xa66f42];
  for(const [i,key] of shelfNotes.entries()){
    const tilt=.192-.006*i;
    const size=scale.clone().multiply(new T.Vector3(1,heights[i],1.52));
    const h=halfHeight*size.y;
    const foot=width/2-.096+.022*i;
    const pos=base.clone().add(new T.Vector3(.046+depths[i],h*Math.cos(tilt)+.0072*size.z*Math.sin(tilt),
      foot+h*Math.sin(tilt)));
    const q=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),tilt);
    poses.push({key,matrix:new T.Matrix4().compose(pos,q,size),tint:colors[i]});
  }
  return poses;
}

// M-086's second kraft folder has a full-length left fold and no tab at
// its foot. Reuse it at its authored scale without moving the five originals.
export function shelfNotebook(stack:T.Object3D,bay:T.Object3D,textures:Set<T.Texture>){
  const source=stack.children.find(o=>/^Kraft[ _]file[._]?001$/.test(o.name));
  if(!source)return;
  const folder=source.clone();
  // New GLB exports already have a front-board pivot for the model library.
  // Flatten it on this clone so the animated cover is always the front one.
  const lid=folder.children.find(o=>o.userData.part==='folder_lid');
  if(lid){
    for(const part of [...lid.children])folder.attach(part);
    folder.remove(lid);
  }
  const parts=folder.children.filter((o):o is T.Mesh=>o instanceof T.Mesh);
  const top=(name:string)=>parts.filter(o=>o.name.startsWith(name)).sort((a,b)=>a.position.x-b.position.x)[0];
  const cover=top('Pressboard'),page=top('Stationery'),fold=top('Fold');
  if(!cover||!page||!fold)return;
  const root=new T.Group();
  root.visible=false;
  const binding=new T.Group();
  binding.position.set(cover.position.x,0,fold.position.z);
  folder.add(binding);
  cover.position.sub(binding.position);
  binding.add(cover);
  folder.quaternion.setFromAxisAngle(new T.Vector3(0,1,0),Math.PI/2);
  folder.position.set(-fold.position.z/2,-fold.position.y,0);
  root.add(folder);
  const base=bay.getWorldPosition(new T.Vector3());
  const poses=folderLayout(base,bay.userData.clear_width,stack.scale,fold.position.y);
  // One articulated copy handles all three files. Remove its exact slot from
  // the stationary instances until the return animation reaches the shelf.
  const slots=new Map(poses.map(p=>[p.key,p]));
  let active:string|undefined;
  let files=new Set(shelfNotes);
  const place:((visible:typeof poses)=>void)[]=[];
  const boards:T.MeshStandardMaterial[]=[];
  const neighbours=new T.Group();
  neighbours.name='Kraft files';
  const light={value:0};
  const label=paper(true),sheet=paper(false);
  const neutral=new T.Color(0xbe7c44);
  const coverTint=new T.Color(1,1,1).setRGB(1/neutral.r,1/neutral.g,1/neutral.b);
  textures.add(label).add(sheet);
  folder.updateWorldMatrix(true,true);
  const local=root.matrixWorld.clone().invert();
  for(const part of parts){
    const fixed=new T.InstancedMesh(part.geometry,part.material,poses.length);
    fixed.name=part.name;
    const matrix=local.clone().multiply(part.matrixWorld);
    const material=finish(fixed,base,{value:0});
    const board=/^(Fold|Pressboard)/.test(part.name);
    if(board)material.color.set(0xffffff);
    const transform=new T.Matrix4(),color=new T.Color();
    place.push(visible=>{
      fixed.count=visible.length;
      visible.forEach(({matrix:pose,tint},i)=>{
        fixed.setMatrixAt(i,transform.multiplyMatrices(pose,matrix));
        if(board)fixed.setColorAt(i,color.set(tint));
      });
      fixed.instanceMatrix.needsUpdate=true;
      if(fixed.instanceColor)fixed.instanceColor.needsUpdate=true;
      fixed.computeBoundingSphere();
    });
    neighbours.add(fixed);
    part.geometry=part.geometry.clone();
    const moving=finish(part,base,light,part===cover?label:part===page?sheet:undefined);
    if(board&&part!==cover)boards.push(moving);
  }
  const open=(t:number)=>{
    binding.rotation.y=-3.02*t;
    light.value=t;
  };
  const ctx=(sheet.image as HTMLCanvasElement).getContext('2d')!;
  const blank=ctx.getImageData(0,0,width,height);
  let printed='',tutorial=false;
  function print(body:string){
    if(printed===body&&(!body||tutorial===(active===shelfNotes[0])))return;
    tutorial=active===shelfNotes[0];
    ctx.putImageData(blank,0,0);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0,0,width,height);
    ctx.clip();
    if(body)write(ctx,body,tutorial);
    ctx.restore();
    sheet.needsUpdate=true;
    printed=body;
  }
  function arrange(){
    const visible=poses.filter(p=>files.has(p.key)&&p.key!==active);
    for(const update of place)update(visible);
  }
  function restore(){
    open(0);
    root.visible=false;
    active=undefined;
    arrange();
  }
  restore();
  return {root,neighbours,open,restore,
    take(key:string,body:string){
      const slot=slots.get(key)!;
      active=key;
      root.name=key;
      slot.matrix.decompose(root.position,root.quaternion,root.scale);
      for(const material of boards)material.color.set(slot.tint);
      (cover.material as T.MeshStandardMaterial).color.set(slot.tint).multiply(coverTint);
      root.visible=true;
      arrange();
      print(body);
    },
    sync(entries:Readonly<Record<string,string>>){
      const next=new Set<string>();
      for(const [name,body] of Object.entries(entries)){
        const key=shelfNote(name);
        if(!key)continue;
        next.add(key);
        if(key===active)print(body);
      }
      if(active&&!next.has(active))print('');
      if(shelfNotes.every(key=>next.has(key)===files.has(key)))return;
      files=next;
      arrange();
    }
  };
}
