import { test } from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cabinetId,root,shotIndex,stageURL} from '../desk3d/shots.ts';
import {noteText} from '../desk3d/lab-note.ts';
import {remainingCD} from '../desk3d/lab-audio.ts';

const data=(file:string)=>readFileSync(new URL(file,new URL('../desk3d/public/',import.meta.url)));
const [front,side,wall]=[13,14,15].map(shotIndex);
type Part={name:string;mesh?:number;translation?:number[];scale?:number[];rotation?:number[];children?:number[];extras?:{
  library_id?:string;surface?:string;part?:string;row?:number;column?:number;
  from_device?:string;to_device?:string;controls?:string;rpm?:number;control?:string;
  clear_width?:number;clear_height?:number;travel_axis?:string;travel_m?:number;
}};
function gltf(id:number){
  const b=data(stageURL(id));
  return JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));
}
function nodes(id:number):Part[]{
  return gltf(id).nodes;
}
function rig(id:number){
  const path=root(id);
  for(const map of ['main','thumb','left','right'])
    assert.equal(data(path+map+'.webp').toString('ascii',8,12),'WEBP');
  const {views}=JSON.parse(data(path+'rig.json').toString());
  assert.equal(views.length,3);
  return views[0];
}

test('Lab bench shares a terminal and writable note, with the original radio wall restored',()=>{
  assert.equal(stageURL(front),stageURL(side));
  const parts=nodes(front);
  for(const id of ['M-007','M-008','M-013','M-025','M-026','M-067','M-074','M-075'])
    assert.equal(parts.filter(o=>o.extras?.library_id===id).length,1,id);
  for(const surface of ['lab_crt','tracing','lab_radio','lab_note'])
    assert.equal(parts.filter(o=>o.extras?.surface===surface).length,1);
  assert.ok(!parts.some(o=>/drawer|rotary phone|Exchange cabinet|Pencil annotation|Survey folders/i.test(o.name)));
  for(const id of ['M-076','M-078','M-084','M-085','M-086','M-087'])
    assert.ok(!parts.some(o=>o.extras?.library_id===id),id);
  for(const [name,count] of [['Field print',2],['Antenna cable',2],['Pinned schedule',1],['Backing leaf',1]] as const)
    assert.equal(parts.filter(o=>o.name.startsWith(name)).length,count,name);
  const asset=(id:string)=>parts.find(o=>o.extras?.library_id===id)!;
  assert.ok(Math.abs(asset('M-008').translation![0]-1.262)<1e-5);
  assert.ok(asset('M-067').children?.some(i=>parts[i].extras?.surface==='lab_note'));
  const a=rig(front),b=rig(side);
  assert.equal(a.lens,b.lens);
  assert.ok(a.position[0]>b.position[0]);
});

test('03 and 04 keep the original 07 keyboard placement',()=>{
  const reference=nodes(shotIndex(7)).find(o=>o.name==='101 keyboard');
  const keyboard=nodes(front).find(o=>o.extras?.library_id==='M-013');
  assert.ok(keyboard&&reference);
  assert.equal(stageURL(front),stageURL(side));
  for(const key of ['translation','rotation','scale'] as const){
    const expected=reference[key],actual=keyboard[key];
    assert.ok(expected&&actual&&expected.length===actual.length);
    assert.ok(expected.every((v,i)=>Math.abs(v-actual[i])<1e-6),key);
  }
});

test('Lab 14 places the portrait board ahead of the centred rack and clips it on the left',()=>{
  const model=gltf(side);
  const parts:Part[]=model.nodes;
  const asset=(id:string)=>parts.find(o=>o.extras?.library_id===id)!;
  const children=(p:Part)=>p.children!.map(i=>parts[i]);
  const board=asset('M-074'),deck=asset('M-075');
  const pivot=children(board).find(o=>o.name==='Tilt')!;
  const sheet=children(pivot).find(o=>o.extras?.surface==='tracing')!;
  const camera=rig(side);
  // In glTF the sheet faces +Z and the level camera looks along -Z.
  for(const o of [board,pivot,sheet,camera])
    assert.ok(!o.rotation || Math.abs(o.rotation[3])>0.999999);
  assert.ok(camera.shiftY<0);
  const positions=model.meshes[sheet.mesh!].primitives[0].attributes.POSITION;
  const {min,max}=model.accessors[positions];
  assert.equal(max[2],min[2]);
  assert.ok(Math.abs((max[0]-min[0])/(max[1]-min[1])-.75)<1e-5);
  const diffuser=children(pivot).find(o=>o.name==='Diffuser')!;
  const panel=model.accessors[model.meshes[diffuser.mesh!].primitives[0].attributes.POSITION];
  for(const axis of [0,1]){
    const offset=diffuser.translation![axis]-sheet.translation![axis];
    assert.ok(min[axis]<=panel.min[axis]+offset && max[axis]>=panel.max[axis]+offset);
  }
  assert.ok(sheet.translation![2]>diffuser.translation![2]+panel.max[2]);
  const m=model.materials[model.meshes[sheet.mesh!].primitives[0].material];
  assert.ok(m.extensions.KHR_materials_emissive_strength.emissiveStrength>1);
  assert.ok(model.images[model.textures[m.emissiveTexture.index].source].name.includes('M-074'));
  assert.ok(board.translation![0]<deck.translation![0]);
  assert.ok(board.translation![0]>-2.999);
  assert.ok(board.translation![2]>deck.translation![2]);
  assert.ok(deck.translation![2]<0);
  assert.ok(asset('M-088').translation![2]<deck.translation![2]);
  assert.ok(deck.translation![0]<asset('M-025').translation![0]);
  assert.ok(Math.abs(deck.translation![0]-camera.position[0])<1e-5);
  const shelf=children(asset('M-088')).find(o=>o.name==='Optical shelf')!;
  const top=model.accessors[model.meshes[shelf.mesh!].primitives[0].attributes.POSITION].max[1];
  assert.ok(Math.abs(deck.translation![1]-shelf.translation![1]-top)<1e-5);
  const clips=children(pivot).filter(o=>o.name.startsWith('Spring clip'));
  assert.equal(clips.length,2);
  for(const clip of clips){
    const [x,y,z]=clip.translation!.map((v,i)=>v-sheet.translation![i]);
    assert.ok(Math.abs(x-min[0])<.01 && min[1]<y && y<max[1] && z>0);
  }
  assert.ok(Math.abs(clips[0].translation![1]-clips[1].translation![1])>.3);
});

test('The DVD connects to the computer and the dedicated controller drives the turntable',()=>{
  const parts=nodes(side);
  const asset=(id:string)=>parts.find(o=>o.extras?.library_id===id)!;
  const children=(p:Part)=>p.children!.map(i=>parts[i]);
  assert.equal(parts.filter(o=>o.extras?.from_device).length,1);
  const lead=parts.find(o=>o.name==='DVD to computer')!;
  assert.equal(lead.extras?.from_device,'M-075');
  assert.equal(lead.extras?.to_device,'M-025');
  assert.ok(!parts.some(o=>o.name.startsWith('Patched loom')));
  assert.ok(children(asset('M-025')).some(o=>o.name==='Computer peripheral outlet'));
  const dvd=children(asset('M-075'));
  assert.ok(dvd.some(o=>o.name==='DVD power outlet'));
  assert.equal(dvd.filter(o=>o.extras?.surface==='cd_remaining').length,1);
  assert.ok(!dvd.some(o=>o.name.startsWith('Segment')));
  assert.equal(asset('M-090').extras?.controls,'M-089');
  assert.ok(children(asset('M-090')).some(o=>o.extras?.control==='motor'));
  const standalone=(id:string):Part[]=>{
    const file=data('library/'+id+'.glb');
    return JSON.parse(file.toString('utf8',20,20+file.readUInt32LE(12))).nodes;
  };
  for(const list of [parts,standalone('M-089')]){
    assert.ok(!list.some(o=>/^(Dust cover|Cover hinge|Lid edge|Lid corner)/.test(o.name)||o.extras?.surface==='acrylic'));
    assert.ok(list.some(o=>o.name.startsWith('Pickup arm')));
  }
  for(const list of [children(asset('M-090')),standalone('M-090')]){
    assert.ok(!list.some(o=>/^(Gauge surround|Drive fine adjustment)/.test(o.name)));
    assert.equal(list.filter(o=>o.name.startsWith('Rectangular key')).length,4);
    assert.equal(list.filter(o=>o.name.startsWith('Round key')).length,7);
    assert.equal(list.filter(o=>o.extras?.surface==='motor_led').length,1);
  }
  const platter=children(asset('M-089')).find(o=>o.extras?.rpm)!;
  assert.ok(children(platter).some(o=>o.name==='Removable vinyl'));
  assert.ok(children(platter).some(o=>o.extras?.part==='platter_base'));
  assert.ok(!children(platter).some(o=>o.extras?.surface==='strobe'));
  const media=children(asset('M-091'));
  const bays=[0,0,0,0];
  for(const item of media){
    const x=item.translation![0];
    const bay=[-.176,0,.176].filter(divider=>x>divider).length;
    assert.ok(item.name.startsWith(bay===2?'Jewel case':'LP sleeve'));
    bays[bay]++;
  }
  assert.deepEqual(bays,[3,2,3,2]);
  for(const id of ['M-088','M-089','M-090','M-091'])
    assert.ok(Math.abs(asset(id).translation![0]-rig(side).position[0])<1e-5);
});

test('CD remaining time follows fractional media time, seeks and the end of the track',()=>{
  const media={currentTime:0,duration:NaN,ended:false};
  assert.equal(remainingCD(media),0);
  media.duration=75.4;
  media.currentTime=15.6;
  assert.equal(remainingCD(media),60);
  media.currentTime=8;
  assert.equal(remainingCD(media),68);
  media.currentTime=75.37;
  assert.equal(remainingCD(media),1);
  media.ended=true;
  assert.equal(remainingCD(media),0);
});

test('X02 Y02 stacks five files and the left-eyelet binder on the fixed case, with the key inside',()=>{
  const parts=nodes(wall);
  const children=(o:Part)=>o.children!.map(i=>parts[i]);
  function asset(id:string){
    const matches=parts.filter(o=>o.extras?.library_id===id);
    assert.equal(matches.length,1,id);
    assert.deepEqual([matches[0].extras?.column,matches[0].extras?.row],[2,2]);
    return matches[0];
  }
  const unit=asset('M-083'),files=asset('M-086'),binder=asset('M-085'),key=asset('M-078');
  const bay=parts.find(o=>o.name==='Bay 02.02')!;
  for(const stack of [files,binder]){
    assert.ok(Math.abs(stack.translation![2]-unit.translation![2])<1e-5);
    assert.deepEqual(stack.rotation,unit.rotation);
  }
  const top=unit.translation![1]+.398*unit.scale![0];
  assert.ok(Math.abs(files.translation![1]-top)<1e-5);
  const folders=children(files);
  assert.equal(folders.length,5);
  assert.ok(folders.every(f=>f.name.startsWith('Kraft file')));
  assert.equal(new Set(folders.map(f=>f.translation![1])).size,5);
  assert.ok(Math.abs(binder.translation![1]-top-.058*files.scale![1])<1e-5);
  assert.ok(binder.translation![1]+.065*binder.scale![1]<unit.translation![1]+bay.extras!.clear_height!);
  const spine=children(binder).find(o=>o.name==='Indigo spine')!;
  const hole=children(spine).find(o=>o.name==='Rolled eyelet')!;
  // The spine's local Y points right in the shelf frame.
  assert.ok(spine.rotation![2]<-.7 && spine.translation![0]+hole.translation![1]<0);
  const inside=children(binder).find(o=>o.name==='Binder contents')!;
  const lid=children(binder).find(o=>o.name==='Binder lid')!;
  assert.ok(children(inside).includes(key));
  assert.ok(children(key).some(o=>o.name==='Trefoil bow'));
  assert.ok(children(inside).filter(o=>o.name.startsWith('Archive document')).length>1);
  assert.ok(inside.translation![1]+key.translation![1]<lid.translation![1]);
});

test('Lab note accepts literal text and preserves leading zeroes, without claiming other shell commands',()=>{
  assert.equal(noteText('echo 00713 > note'),'00713');
  assert.equal(noteText('echo "12 34">note'),'12 34');
  assert.equal(noteText("echo '编号 04' > note"),'编号 04');
  assert.equal(noteText('echo > note'),'');
  assert.equal(noteText('echo > note.txt'),'');
  assert.equal(noteText('echo 00713 > NOTE.TXT'),'00713');
  for(const line of ['echo 12 >> note','echo 12 > other','echo 42 > note; ls','echo > note.txt.txt','echo 12 | cat > note','echo 12\n34 > note','cat note','echo123 > note'])
    assert.equal(noteText(line),undefined,line);
});

test('Lab book wall docks the smaller M-024 on the left with room for three files',()=>{
  const parts=nodes(wall);
  for(const id of ['M-079','M-024','M-081','M-082'])
    assert.equal(parts.filter(o=>o.extras?.library_id===id).length,1,id);
  assert.ok(!parts.some(o=>['M-011','M-080'].includes(o.extras?.library_id??'')));
  const crt=parts.find(o=>o.extras?.library_id==='M-024')!;
  const archive=nodes(cabinetId).find(o=>o.extras?.library_id==='M-024')!;
  const bay=parts.find(o=>o.name==='Bay 04.01')!;
  const origin=parts.find(o=>o.extras?.library_id==='M-079')!.translation!;
  const housing=crt.children!.map(i=>parts[i]).find(o=>o.name.startsWith('ABS housing'))!;
  const k=crt.scale![0];
  assert.ok(k>0 && k<archive.scale![0]);
  // The local X axis of this shelf points along world Z. The tube is off centre.
  const centre=crt.translation![2]-origin[2]+housing.translation![0]*k;
  const offset=centre-bay.translation![0];
  assert.ok(Math.abs(offset+.105)<1e-5);
  assert.ok(Math.abs(crt.translation![1]-origin[1]-bay.translation![1])<1e-5);
  assert.ok(Math.abs(bay.extras!.clear_height!-.312)<1e-5);
  assert.ok(Math.abs(bay.extras!.clear_height!-.83*k-.006)<1e-5);
  const margin=(bay.extras!.clear_width!-1.012*k)/2;
  assert.ok(margin+offset>.005,'computer fits inside the left stile');
  assert.ok(margin-offset>.21,'right side reserved for the folders');
  assert.deepEqual([crt.extras?.column,crt.extras?.row],[4,1]);
  assert.equal(parts.filter(o=>o.extras?.surface==='catalogue').length,1);
  const bays=new Set(parts.filter(o=>o.name.startsWith('Bay ')).map(o=>[o.extras?.column,o.extras?.row].join(',')));
  const books=parts.filter(o=>o.name.startsWith('Volume'));
  assert.ok(books.length>bays.size && bays.size>0);
  const topBooks=books.filter(o=>o.extras?.row===1);
  assert.deepEqual(new Set(topBooks.map(o=>o.extras?.column)),new Set([1,2,3,5,6,7]));
  for(const book of books){
    assert.ok(bays.has([book.extras?.column,book.extras?.row].join(',')));
    // Book thickness is local X. A cover turned towards the camera points it along Z.
    const [x,y,z,w]=book.rotation??[0,0,0,1];
    assert.ok(Math.abs(2*(x*z-w*y))<.05,book.name);
  }
  const a=rig(front),c=rig(wall);
  assert.deepEqual(c.position,a.position);
  assert.equal(c.lens,a.lens);
  assert.ok(Math.abs(c.rotation[1]+Math.SQRT1_2)<1e-6);
});

test('X04 Y01 matches the library M-024 housing, bezel and curved glass proportions',()=>{
  function read(file:string){
    const b=data(file);
    return JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12))) as {
      nodes:(Part & {mesh?:number})[];
      meshes:{primitives:{attributes:Record<string,number>}[]}[];
      accessors:{min:number[];max:number[]}[];
    };
  }
  const library=read('library/M-024.glb'),scene=read(stageURL(wall));
  const crt=scene.nodes.find(o=>o.extras?.library_id==='M-024')!;
  assert.ok(crt.scale!.every(k=>Math.abs(k-crt.scale![0])<1e-6));
  // The standalone export bakes the transforms. The wall keeps the CRT as a parent.
  function dimensions(doc:typeof scene,name:string){
    const group=doc===scene?crt.children!.map(i=>doc.nodes[i]):doc.nodes;
    const node=group.find(n=>n.name.startsWith(name))!;
    const attributes=doc.meshes[node.mesh!].primitives[0].attributes;
    const {max,min}=doc.accessors[attributes.POSITION];
    if(doc===scene && name==='CRT / 06'){
      assert.equal(node.extras?.surface,'catalogue');
      assert.ok('TEXCOORD_0' in attributes && 'TEXCOORD_1' in attributes);
    }
    return max.map((v,i)=>(v-min[i])*(node.scale?.[i]??1));
  }
  for(const name of ['ABS housing','Moulded shroud','Rubber sleeve','CRT / 06']){
    const original=dimensions(library,name);
    const actual=dimensions(scene,name);
    assert.ok(actual.every((n,i)=>Math.abs(n-original[i])<1e-5),name);
  }
});

test('The pleated lamp shares a book-free bay with the drawer, the other lamp keeps its books',()=>{
  const parts=nodes(wall);
  const origin=parts.find(o=>o.extras?.library_id==='M-079')!.translation!;
  // The book wall faces -X. Local horizontal offsets run along world Z.
  for(const [id,column,row,radius] of [['M-081',2,2,.129],['M-082',7,3,.076]] as const){
    const lamp=parts.find(o=>o.extras?.library_id===id)!;
    const inBay=(p:Part)=>p.extras?.column===column && p.extras.row===row;
    assert.ok(inBay(lamp));
    const bay=parts.find(o=>inBay(o) && o.name.startsWith('Bay '))!;
    const [depth,height,x]=lamp.translation!.map((t,i)=>t-origin[i]);
    const shade=radius*lamp.scale![0];
    assert.ok(x>bay.translation![0] && x+shade<bay.translation![0]+bay.extras!.clear_width!/2);
    assert.ok(depth-shade>-.068 && depth+shade<.256);
    assert.ok(Math.abs(height-bay.translation![1])<1e-5);
    const books=parts.filter(o=>inBay(o) && o.name.startsWith('Volume'));
    if(id==='M-081'){
      assert.equal(books.length,0);
      const drawer=parts.find(o=>inBay(o) && o.extras?.library_id==='M-083')!;
      const edge=drawer.translation![2]-origin[2]+.337*drawer.scale![0];
      assert.ok(x-shade-edge>.015);
      continue;
    }
    assert.ok(books.length>0);
    for(const b of books){
      const dx=bay.translation![0]+b.translation![0]-x;
      assert.ok(dx< -shade);
    }
  }
});

test('X02 Y02 has one closed M-083 beside the lamp and X04 Y03 is restocked',()=>{
  const parts=nodes(wall);
  assert.ok(!parts.some(o=>o.extras?.library_id==='M-076'));
  const cabinets=parts.filter(o=>o.extras?.library_id==='M-083');
  assert.equal(cabinets.length,1);
  const cabinet=cabinets[0];
  const origin=parts.find(o=>o.extras?.library_id==='M-079')!.translation!;
  const bay=parts.find(o=>o.name==='Bay 02.02')!;
  assert.deepEqual([cabinet.extras?.column,cabinet.extras?.row],[2,2]);
  assert.ok(!bay.children?.length);
  const prior=parts.find(o=>o.name==='Bay 04.03')!;
  assert.ok(prior.children?.length && prior.children.every(i=>parts[i].name.startsWith('Volume')));
  const [depth,height,x]=cabinet.translation!.map((t,i)=>t-origin[i]);
  const [scale]=cabinet.scale!;
  assert.ok(cabinet.scale!.every(k=>Math.abs(k-scale)<1e-6));
  assert.ok(x<bay.translation![0]);
  assert.ok(x-.337*scale>bay.translation![0]-bay.extras!.clear_width!/2+.015);
  assert.ok(Math.abs(height-bay.translation![1])<1e-5);
  assert.ok(depth-.013*scale>-.068 && depth+.504*scale<.256);
  assert.ok(.398*scale<bay.extras!.clear_height!);
  const asset=data('library/M-083.glb');
  const standalone:Part[]=JSON.parse(asset.toString('utf8',20,20+asset.readUInt32LE(12))).nodes;
  for(const model of [parts,standalone]){
    const unit=model.find(o=>o.extras?.library_id==='M-083')!;
    const children=unit.children!.map(i=>model[i]);
    const trays=children.filter(o=>o.name==='Sliding drawer');
    assert.equal(trays.length,1);
    const tray=trays[0];
    assert.equal(tray.extras?.travel_axis,'-Y');
    assert.ok(Math.abs(tray.extras!.travel_m!-.36*unit.scale![0])<1e-5);
    assert.ok(Math.abs(tray.translation![2])<1e-5);
    assert.ok(children.some(o=>o.name.startsWith('Outer slide')));
    for(const part of ['Tray bottom','Drawer front','Bail','Label holder','Runner'])
      assert.ok(tray.children!.some(i=>model[i].name.startsWith(part)),part);
  }
});

test('The book wall has only two hanging bookmarks and keeps all coordinate plates',()=>{
  const parts=nodes(wall);
  const ribbons=parts.filter(o=>/^Ribbon(?:\.\d+)?$/.test(o.name));
  assert.equal(ribbons.length,2);
  for(const part of ['Bookmark tie','Ribbon end','Hem']){
    assert.equal(parts.filter(o=>o.name.startsWith(part)).length,2);
    assert.ok(ribbons.every(r=>r.children?.some(i=>parts[i].name.startsWith(part))));
  }
  assert.equal(parts.filter(o=>o.name.startsWith('Index frame')).length,15);
});

test('Version 2 uses seven equal columns and eight continuous levels',()=>{
  const cells=nodes(wall).filter(o=>o.name.startsWith('Bay '));
  const widths=new Map<number,number>(),heights=new Map<number,number>();
  const x=new Map<number,number>(),y=new Map<number,number>();
  for(const cell of cells){
    const {column,row,clear_width:w,clear_height:h}=cell.extras!;
    assert.ok(column && row && w && h);
    const [left,bottom]=cell.translation??[0,0];
    if(widths.has(column)){
      assert.equal(widths.get(column),w);
      assert.equal(x.get(column),left);
    }
    if(heights.has(row)){
      assert.equal(heights.get(row),h);
      assert.equal(y.get(row),bottom);
    }
    widths.set(column,w);heights.set(row,h);
    x.set(column,left);y.set(row,bottom);
  }
  assert.equal(cells.length,widths.size*heights.size);
  assert.equal(widths.size,7);
  assert.equal(heights.size,8);
  assert.equal(new Set(widths.values()).size,1);
  assert.equal(heights.get(1),Math.max(...heights.values()));
});
