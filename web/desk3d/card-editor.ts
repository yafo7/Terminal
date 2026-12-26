import { assetRoot } from './asset-root.ts';
import {PUZZLE_CONFIG as puzzle} from './puzzleConfig.ts';
type Lettering={name:string;number:string;script:string;figures:string};
const storageKey='desk3d.room.lettering.v1';
const fields=['name','number','script','figures'] as const;
function remembered():Lettering|undefined{
  try{
    const saved=JSON.parse(localStorage.getItem(storageKey)??'null');
    if(fields.every(k=>typeof saved?.[k]==='string'))return saved;
  }catch{ /* Private browsing may disable storage. */ }
}

// Match the Blender print dimensions. The texture contains just ink on white.
// Paper stock, fibres, reflections and shadows come from the Cycles capture.
function draw(canvas:HTMLCanvasElement,style:Lettering,proof:boolean){
  const c=canvas.getContext('2d')!;
  c.clearRect(0,0,canvas.width,canvas.height);
  if(!proof){
    c.fillStyle='white';
    c.fillRect(0,0,canvas.width,canvas.height);
  }
  c.fillStyle=c.strokeStyle='#1f1917';
  function line(ink:string,face:string,width:number,height:number,y:number,fallback:string){
    if(!ink.trim())return;
    c.save();
    c.font='400px '+JSON.stringify(face.trim())+', '+fallback;
    const m=c.measureText(ink);
    const sx=width/(m.actualBoundingBoxLeft+m.actualBoundingBoxRight);
    const sy=height/(m.actualBoundingBoxAscent+m.actualBoundingBoxDescent);
    c.translate(canvas.width/2,y);
    const ratio=Math.min(sx,sy);
    c.scale(ratio,ratio);
    c.fillText(ink,(m.actualBoundingBoxLeft-m.actualBoundingBoxRight)/2,
      (m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2);
    c.restore();
  }
  line(style.name,style.script,2120,440,580,'"Kunstler Script",cursive');
  line(style.number,style.figures,439,147,993,'Georgia,serif');
  c.lineWidth=3;
  c.beginPath();c.moveTo(762,833);c.lineTo(1734,833);c.stroke();
  for(const x of [762,1734]){
    c.beginPath();c.arc(x,833,12,0,Math.PI*2);c.fill();
  }
}

export function cardEditor(apply:(canvas:HTMLCanvasElement)=>void,preview=true){
  const dialog=document.querySelector<HTMLDialogElement>('#card-proof')!;
  const form=dialog.querySelector('form')!;
  const proof=dialog.querySelector('canvas')!;
  const input=(key:keyof Lettering)=>form.elements.namedItem(key) as HTMLInputElement;
  const values=()=>Object.fromEntries(fields.map(k=>[k,input(k).value])) as Lettering;
  let defaults:Lettering|undefined;
  let saved=preview?remembered():undefined;
  async function original(){
    defaults??=await fetch(assetRoot+'sets/01/card.json').then(res=>res.json() as Promise<Lettering>);
    return defaults!;
  }
  async function restore(){
    const initial=await original();
    if(!saved&&initial.number===puzzle.labPhone)return;
    const map=document.createElement('canvas');
    map.width=proof.width;
    map.height=proof.height;
    draw(map,saved??{...initial,number:puzzle.labPhone},false);
    apply(map);
  }
  function fill(v:Lettering){
    for(const k of fields)input(k).value=v[k];
    draw(proof,v,true);
  }
  form.oninput=()=>draw(proof,values(),true);
  form.onsubmit=()=>{
    saved=values();
    try{localStorage.setItem(storageKey,JSON.stringify(saved))}catch{ /* Session only. */ }
    restore();
  };
  dialog.querySelector<HTMLButtonElement>('#original')!.onclick=()=>fill({...defaults!,number:puzzle.labPhone});
  dialog.querySelector<HTMLButtonElement>('#dismiss')!.onclick=()=>dialog.close();
  async function open(){
    const initial=await original();
    fill(saved??{...initial,number:puzzle.labPhone});
    dialog.showModal();
  }
  return {restore,open,visible:()=>dialog.open};
}
