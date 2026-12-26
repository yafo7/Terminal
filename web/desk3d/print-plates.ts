import barcode from 'jsbarcode';
import { PUZZLE_CONFIG as puzzle } from './puzzleConfig.ts';

// Positions use the same upper-left origin as the 3:4 light table. The
// different crops keep the marks on tree bark, rooftops and the road.
export const plates=[
  {file:puzzle.portfolio[0],src:'Studio/sketchbook/'+puzzle.portfolio[0],name:'林地',
   qr:[.472,.443,.317],centre:[.495,.445,-.023],bar:[.324,.493,.235]},
  {file:puzzle.portfolio[1],src:'Studio/sketchbook/'+puzzle.portfolio[1],name:'街道',
   qr:[.504,.394,.315],centre:[.50,.371,.012],bar:[.629,.415,.30]},
  {file:puzzle.portfolio[2],src:'Studio/sketchbook/'+puzzle.portfolio[2],name:'树',
   qr:[.513,.465,.38],qrGain:1.8,centre:[.512,.512,-.035],bar:[.535,.47,.37]},
  {file:puzzle.dreamPaintingFile,src:puzzle.dreamNormalTexture.slice(1),name:'街浪',
   qr:[...puzzle.printRegistration],centre:[.50,.502,-.019],bar:[.536,.576,.281]},
];

export const methods=[
  {id:'qr',name:'小二维码',hint:'手机扫码 · 图 4 默认沿用主线参数'},
  {id:'bars',name:'条形码',hint:'Code 128 · 沿画面横纹印刷，可将手机横过来扫'},
  {id:'water',name:'透光水印',hint:'看纸张透光处的深浅变化'},
  {id:'distance',name:'远看藏字',hint:'眯眼或退后看，也可以切换远看'},
  {id:'moire',name:'摩尔纹',hint:'移动栅片，观察两层细纹叠合'},
  {id:'sensor',name:'拍摄显影',hint:'用手机相机改变拍摄距离 · 采样模拟仅供对照'},
  {id:'combined',name:'双层叠印',hint:'近看纸面压痕，远看整幅画的明暗'},
];

export function encodeBars(text:string){
  const target:{encodings?:{data:string}[]}={};
  barcode(target,text,{format:'CODE128B',displayValue:false});
  const bits=target.encodings!.map(item=>item.data).join('');
  const quiet='0'.repeat(12);
  return quiet+bits+quiet;
}

export function barData(){
  const bits=encodeBars(puzzle.qrDecodeText);
  return Uint8Array.from(bits,c=>c==='1'?255:0);
}

// Keep the letterpress and the much larger tonal silhouette separate. Draw
// only the supplied coordinate. The board supplies all illumination and wear.
export function typePlate(wide:boolean){
  const canvas=document.createElement('canvas');
  canvas.width=1536;canvas.height=512;
  const ctx=canvas.getContext('2d')!;
  ctx.font=wide?'900 320px Arial, sans-serif':'bold 305px "Courier New", monospace';
  const text=puzzle.qrDecodeText;
  const m=ctx.measureText(text);
  const total=m.actualBoundingBoxAscent+m.actualBoundingBoxDescent;
  ctx.translate(canvas.width/2,canvas.height/2);
  ctx.scale((canvas.width-108)/m.width,(canvas.height-94)/total);
  ctx.fillStyle='#fff';
  ctx.fillText(text,-m.width/2,(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2);
  return canvas;
}

export function frameCrop(sourceWidth:number,sourceHeight:number,close:boolean){
  // This only crops the finished frame for comparing paper details.
  const x=close?.062:0,y=close?.034:0;
  return [Math.round(x*sourceWidth),Math.round(y*sourceHeight),
    Math.round(sourceWidth*(close?.298:1)),Math.round(sourceHeight*(close?.91:1))] as const;
}
