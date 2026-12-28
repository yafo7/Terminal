import * as T from 'three';

// Shakespeare's Sonnets (1609, public domain). Decorative ink only.
// https://www.gutenberg.org/ebooks/1041
// This surface deliberately has no parameter for a player's or author's text.
const poems=[
  `Shall I compare thee to a summer’s day?
Thou art more lovely and more temperate:
Rough winds do shake the darling buds of May,
And summer’s lease hath all too short a date:
Sometime too hot the eye of heaven shines,
And often is his gold complexion dimm’d;
And every fair from fair sometime declines,
By chance or nature’s changing course untrimm’d;
But thy eternal summer shall not fade,
Nor lose possession of that fair thou ow’st;
Nor shall death brag thou wander’st in his shade,
When in eternal lines to time thou grow’st:
So long as men can breathe or eyes can see,
So long lives this, and this gives life to thee.`,
  `Like as the waves make towards the pebbled shore,
So do our minutes hasten to their end;
Each changing place with that which goes before,
In sequent toil all forwards do contend.
Nativity, once in the main of light,
Crawls to maturity, wherewith being crown’d,
Crooked eclipses ’gainst his glory fight,
And Time that gave doth now his gift confound.
Time doth transfix the flourish set on youth
And delves the parallels in beauty’s brow,
Feeds on the rarities of nature’s truth,
And nothing stands but for his scythe to mow:
And yet to times in hope my verse shall stand,
Praising thy worth, despite his cruel hand.`,
  `When, in disgrace with fortune and men’s eyes,
I all alone beweep my outcast state,
And trouble deaf heaven with my bootless cries,
And look upon myself and curse my fate,
Wishing me like to one more rich in hope,
Featured like him, like him with friends possess’d,
Desiring this man’s art and that man’s scope,
With what I most enjoy contented least;
Yet in these thoughts myself almost despising,
Haply I think on thee, and then my state,
Like to the lark at break of day arising
From sullen earth, sings hymns at heaven’s gate;
For thy sweet love remember’d such wealth brings
That then I scorn to change my state with kings.`,
  `When to the sessions of sweet silent thought
I summon up remembrance of things past,
I sigh the lack of many a thing I sought,
And with old woes new wail my dear time’s waste:
Then can I drown an eye, unused to flow,
For precious friends hid in death’s dateless night,
And weep afresh love’s long since cancell’d woe,
And moan the expense of many a vanish’d sight:
Then can I grieve at grievances foregone,
And heavily from woe to woe tell o’er
The sad account of fore-bemoaned moan,
Which I new pay as if not paid before.
But if the while I think on thee, dear friend,
All losses are restored and sorrows end.`,
  `Since brass, nor stone, nor earth, nor boundless sea,
But sad mortality o’er-sways their power,
How with this rage shall beauty hold a plea,
Whose action is no stronger than a flower?
O, how shall summer’s honey breath hold out
Against the wreckful siege of battering days,
When rocks impregnable are not so stout,
Nor gates of steel so strong, but Time decays?
O fearful meditation! where, alack,
Shall Time’s best jewel from Time’s chest lie hid?
Or what strong hand can hold his swift foot back?
Or who his spoil of beauty can forbid?
O, none, unless this miracle have might,
That in black ink my love may still shine bright.`,
  `That time of year thou mayst in me behold
When yellow leaves, or none, or few, do hang
Upon those boughs which shake against the cold,
Bare ruin’d choirs, where late the sweet birds sang.
In me thou see’st the twilight of such day
As after sunset fadeth in the west,
Which by and by black night doth take away,
Death’s second self, that seals up all in rest.
In me thou see’st the glowing of such fire
That on the ashes of his youth doth lie,
As the death-bed whereon it must expire,
Consumed with that which it was nourish’d by.
This thou perceiv’st, which makes thy love more strong,
To love that well which thou must leave ere long.`
];
const numerals=['XVIII','LX','XXIX','XXX','LXV','LXXIII'];

type Ink=CanvasRenderingContext2D;
const hand='"Kunstler Script","Edwardian Script ITC","French Script MT","Segoe Script","URW Chancery L",cursive';

// Centre the visible ink (including overhanging swashes), not the advance
// width. All positions below are in the local millimetres of the paper slip.
function writer(ctx:Ink,seed:number){
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
  ctx.textAlign='left';
  ctx.textBaseline='alphabetic';
  ctx.fillStyle=ctx.strokeStyle='#39271e';
  function line(text:string,x:number,y:number,width:number,height:number,label=false){
    if(!text)return;
    ctx.font=label?'italic 74px Georgia,serif':'96px '+hand;
    const m=ctx.measureText(text);
    const {actualBoundingBoxLeft:l,actualBoundingBoxRight:r,actualBoundingBoxAscent:a,actualBoundingBoxDescent:b}=m;
    const fill=label?1:Math.min(1,.73+.27*text.length/43);
    const sx=Math.min(width*fill/Math.max(1,r+l),height*.03);
    const sy=Math.min(height/Math.max(1,a+b),height/(label?60:68));
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate((random()-.5)*.007);
    ctx.scale(sx,sy);
    ctx.globalAlpha=.88+.115*random();
    ctx.lineWidth=.86;
    ctx.lineJoin='round';
    ctx.strokeText(text,(l-r)/2,(a-b)/2);
    ctx.fillText(text,(l-r)/2,(a-b)/2);
    ctx.restore();
  }
  function flourish(x:number,y:number,w:number){
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(w/40,w/40);
    ctx.globalAlpha=.7;
    ctx.lineWidth=.19;
    ctx.beginPath();
    ctx.moveTo(-20,1.3);
    ctx.bezierCurveTo(8,2,10,-6,0,0);
    ctx.bezierCurveTo(-10,6,-8,-2,20,-1.2);
    ctx.stroke();
    ctx.restore();
  }
  function verse(n:number,x:number,y:number,w:number,h:number,head=true){
    const lines=poems[n].split('\n');
    const pitch=h*(head?.81:.935)/14.9;
    if(head){
      line(numerals[n],x,y-h*.439,w*.103,h*.027,true);
      flourish(x,y+h*.439,w*.233);
    }
    lines.forEach((text,i)=>{
      const mid=i+.5+.296*Math.floor(i/4)-7.444;
      line(text,x,y+mid*pitch,w*(head?.886:.95),pitch*.90);
    });
  }
  return {line,flourish,verse};
}

function texture(canvas:HTMLCanvasElement){
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=8;
  return map;
}

// These are fixed decorative plates. All copies of a binding can reuse the
// raster, but each stage still owns and disposes its own GPU textures.
const plates=new Map<string,HTMLCanvasElement>();
function raster(key:string,paint:()=>HTMLCanvasElement){
  let canvas=plates.get(key);
  if(!canvas){canvas=paint();plates.set(key,canvas)}
  return canvas;
}
function plate(key:string,paint:()=>HTMLCanvasElement){
  return texture(raster(key,paint));
}
function page(left:boolean){
  const canvas=document.createElement('canvas');
  const w=canvas.width=896,h=canvas.height=1280;
  const ctx=canvas.getContext('2d')!;
  let seed=left?18:60;
  const noise=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
  {
    const grad=ctx.createLinearGradient(left?w:0,0,left?0:w,0);
    for(const [t,color] of [[0,'#73604e'],[.024,'#ae9b7d'],[.102,'#d4c4a4'],[.25,'#e1d6b8'],
      [.71,'#d9ccb0'],[.97,'#c6b697'],[1,'#a7997f']] as const)grad.addColorStop(t,color);
    ctx.fillStyle=grad;
    ctx.fillRect(0,0,w,h);
    // Soft variations in stock, fibres and concentrated foxing along the cut.
    for(let i=0;i<70;i++){
      const x=noise()*w,y=noise()*h,r=40+noise()*240;
      const stain=ctx.createRadialGradient(x,y,0,x,y,r);
      stain.addColorStop(0,'rgba(116,73,35,.044)');
      stain.addColorStop(1,'rgba(116,73,35,0)');
      ctx.fillStyle=stain;ctx.fillRect(x-r,y-r,r*2,r*2);
    }
    const bitmap=ctx.getImageData(0,0,w,h);
    for(let i=0;i<bitmap.data.length;i+=4){
      const x=(i/4)%w,y=Math.floor(i/4/w);
      const age=Math.min(x,w-x,y,h-y);
      const d=7*(noise()+noise()-1)-Math.max(0,1-age/32)*(12+18*noise());
      for(let j=0;j<3;j++)bitmap.data[i+j]+=d;
    }
    ctx.putImageData(bitmap,0,0);
    ctx.fillStyle='rgba(114,65,31,.26)';
    for(let i=0;i<270;i++){
      const x=noise()**2*140;
      ctx.beginPath();ctx.arc(left?x:w-x,noise()*h,.4+noise()**2*2,0,Math.PI*2);ctx.fill();
    }
  }
  ctx.translate(w/2,h/2);
  writer(ctx,left?18:60).verse(left?0:1,0,0,w,h);
  return canvas;
}

export function sonnetMaps(textures:Set<T.Texture>){
  const left=plate('left',()=>page(true)),right=plate('right',()=>page(false));
  textures.add(left).add(right);
  return {left,right};
}

type Stock='ledger'|'letter'|'form'|'page'|'small'|'label'|'tag';
const firstFace={form:0,ledger:2,small:3,letter:5,label:4,tag:2,page:3} as const;
const reverseFace=2;

// Rasterising every stroke in a single task stalls the first room. Make the
// fixed pages one at a time while the scene files are still downloading.
export async function preparePages(library:boolean){
  const queue=new Map<string,()=>HTMLCanvasElement>();
  if(library){
    queue.set('left',()=>page(true));
    queue.set('right',()=>page(false));
  }else{
    for(const stock of Object.keys(firstFace) as Stock[]){
      const n=firstFace[stock];
      queue.set(stock+n,()=>imprint(stock,n));
    }
    queue.set('page'+reverseFace,()=>imprint('page',reverseFace));
  }
  for(const [id,paint] of queue){
    if(plates.has(id))continue;
    await new Promise<void>(resolve=>setTimeout(resolve,0));
    raster(id,paint);
  }
}

// Use the same registration as Studio/bindings.py. Local +Z points down a
// page. The horizontal rules, brass clip and box borders remain actual meshes.
function imprint(stock:Stock,n:number){
  const [w,h]={
    ledger:[148,207],letter:[139,92],form:[140,219],page:[166,227],
    small:[88,123],label:[98,34],tag:[70,47]
  }[stock];
  const canvas=document.createElement('canvas');
  const scale=stock==='page'?5:7;
  canvas.width=w*scale;canvas.height=h*scale;
  const ctx=canvas.getContext('2d')!;
  ctx.scale(scale,scale);
  ctx.translate(w/2,h/2);
  const {line,verse,flourish}=writer(ctx,121+n);
  const rows=poems[n].split('\n');
  if(stock==='form'){
    // 115 × 96 mm, with two ruled margin columns inside the right edge.
    for(const [index,y] of [-50,50].entries()){
      verse(n+index,-5,y,103,95,false);
      ctx.save();
      ctx.translate(53.5,y);ctx.rotate(Math.PI/2);
      line(numerals[n+index],0,0,15,3.3,true);
      ctx.restore();
    }
  }else if(stock==='ledger'){
    // Nineteen rulings bound eighteen cells. The clipped letter naturally
    // occludes the lower rows. Preserve the words on either side of the rules.
    const text=rows.concat(poems[n+1].split('\n').slice(0,4));
    text.forEach((s,i)=>{
      const words=s.split(' '),y=-95+(i+.5)*190/18;
      line(words.shift()!,-60.5,y,16,6.6);
      line(words.pop()!,50.5,y,18,6.6);
      line(words.join(' '),-5.5,y,86,7.6);
      if(i%4===3)flourish(65.5,y,6.8);
    });
  }else if(stock==='letter'){
    // Keep the left edge of the inscription tucked clear of the actual clip.
    line(numerals[n],0,-38,14,4,true);
    for(let i=0;i<5;i++){
      line(rows[i],i<2?0:11,-29+i*7.2,i<2?121:101,6.1);
    }
    for(let i=0;i<3;i++)line(rows[5+i],22,5+(i+.5)*26/3,65,6.3);
    flourish(-36,19,33);
    flourish(22,37,19);
  }else if(stock==='label'){
    line(rows[12],0,-4.7,78,6.7);
    line(rows[13],0,4.7,78,6.7);
  }else if(stock==='tag'){
    for(let i=0;i<2;i++)line(rows[12+i],9,-4+(i-.5)*8.5,37,4.7);
  }else{
    verse(n,0,0,w,h);
  }
  return canvas;
}

function paperKind(slip:T.Object3D){
  const has=(name:RegExp)=>slip.children.some(o=>name.test(o.name));
  if(has(/^Ledger[ _]column/))return 'ledger';
  if(has(/^Form[ _]edge/))return 'form';
  if(has(/^Ruling/))return slip.parent?.name.startsWith('Inside')?'letter':'tag';
  if(slip.parent?.name.startsWith('Frayed'))return 'label';
  if(slip.parent?.userData.part==='diary_page')return slip.userData.part==='entry'?'page':'small';
}

// Copy the paper's triangular fan, including the rise and torn outline. Its
// own local frame follows the hinge, unlike a billboard hovering over a book.
export function diaryInk(root:T.Object3D,textures:Set<T.Texture>){
  if(typeof document==='undefined')return;
  const slips:T.Mesh[]=[];
  root.traverse(o=>{if(o instanceof T.Mesh&&/^Deckled[ _]edge/.test(o.name))slips.push(o)});
  const maps=new Map<string,T.Texture>(),materials=new Map<string,T.MeshBasicMaterial>();
  function material(stock:Stock,n:number,back:boolean){
    const id=stock+n,face=id+back;
    if(!materials.has(face)){
      if(!maps.has(id)){
        const map=plate(id,()=>imprint(stock,n));
        maps.set(id,map);
        textures.add(map);
      }
      materials.set(face,new T.MeshBasicMaterial({
        map:maps.get(id),transparent:true,opacity:.91,depthWrite:false,
        side:back?T.BackSide:T.FrontSide
      }));
    }
    return materials.get(face)!;
  }
  for(const leaf of slips){
    const slip=leaf.parent!,stock=paperKind(slip);
    if(!stock)continue;
    const movable=slip.parent?.userData.part==='diary_page';
    leaf.geometry.computeBoundingBox();
    const box=leaf.geometry.boundingBox!,size=box.getSize(new T.Vector3());
    if(size.x<.01||size.z<.01)continue;
    for(const back of movable?[false,true]:[false]){
      const paper=back&&stock==='form'?'page':stock;
      const n=paper==='page'&&back?reverseFace:firstFace[paper];
      const geometry=leaf.geometry.clone();
      const {position}=geometry.attributes;
      const uv=new T.BufferAttribute(new Float32Array(position.count*2),2);
      for(let i=0;i<position.count;i++){
        const u=(position.getX(i)-box.min.x)/size.x;
        uv.setXY(i,back?1-u:u,1-(position.getZ(i)-box.min.z)/size.z);
        position.setY(i,position.getY(i)+(back?-1:1)*.000027);
      }
      geometry.setAttribute('uv',uv);
      const face=new T.Mesh(geometry,material(paper,n,back));
      face.name='Sonnet ink';
      face.userData={surface:'sonnet_ink',paper,back};
      leaf.add(face);
    }
  }
  // Copies of the last signature share geometry and a small pool of
  // manuscripts. Adjacent sides never show the same stanza at a turn.
  return (leaf:T.Object3D,index:number)=>{
    leaf.traverse(o=>{
      if(!(o instanceof T.Mesh)||o.userData.paper!=='page')return;
      const back=o.userData.back;
      o.material=material('page',(index*2+(back?2:3))%poems.length,back);
    });
  };
}
