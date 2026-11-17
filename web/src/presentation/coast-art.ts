const skies=[
  [[38,61,73],[221,183,141]], [[63,108,116],[217,212,165]],
  [[65,70,90],[207,150,109]], [[20,32,54],[83,94,106]]
];
const stone=['#73887b','#819986','#897e70','#596b70'];
export const locations={dock:104,clue:337,resident:573,exit:748};
export type Site=keyof typeof locations;
type Rect=(x:number,y:number,w:number,h:number,color:string)=>void;
function pen(c:CanvasRenderingContext2D):Rect {
  return (x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));};
}
function polygon(c:CanvasRenderingContext2D,color:string,points:number[][]) {
  c.fillStyle=color;c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fill();
}
function disk(r:Rect,x:number,y:number,radius:number,color:string) {
  for(let j=-radius;j<=radius;j++){const width=Math.floor(Math.sqrt(radius*radius-j*j));r(x-width,y+j,width*2+1,1,color);}
}
export function face(c:CanvasRenderingContext2D,index:number) {
  const r=pen(c);
  if(index<0){
    r(8,8,2,9,'#989f83');r(6,6,5,3,'#aab5a2');r(3,15,25,16,'#ced0ac');
    r(5,18,21,9,'#324741');r(9,21,3,3,'#b8ecc5');r(19,21,3,3,'#b8ecc5');r(9,31,13,4,'#828e7e');return;
  }
  const hair=['#4c3c34','#d9d4bb','#514540','#4c5056'][index], skin=['#d4a780','#c79e80','#bb9378','#c99e86'][index];
  r(6,15,19,15,hair);r(8,12,14,5,hair);r(9,18,14,12,skin);r(11,30,9,4,skin);
  r(8,16,15,3,hair);r(8,19,3,5,hair);r(13,22,2,2,'#393631');r(20,22,2,2,'#393631');
  r(16,27,4,1,'#916d60');r(5,34,22,3,['#c28761','#88a095','#878373','#8897aa'][index]);
  if(index===0){r(3,19,4,8,hair);r(2,19,5,2,'#dfa480');}
  if(index===1){r(3,12,6,7,hair);r(11,21,11,1,'#747a70');}
  if(index>1){r(5,13,20,4,'#455957');r(9,10,12,4,'#66746b');}
}
export function coastImage(place:number,complete:boolean,rebuilt:boolean):HTMLCanvasElement {
  const img=document.createElement('canvas');img.width=800;img.height=270;
  const c=img.getContext('2d')!,r=pen(c);let seed=121+place*49;
  const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const [top,bottom]=skies[place];
  for(let y=0;y<195;y++){const t=y/195;const rgb=top.map((n,i)=>Math.round(n+(bottom[i]-n)*t));r(0,y,800,1,'rgb('+rgb.join(',')+')');}
  for(let i=0;i<(place===3?140:28);i++)r(rand()*800,rand()*90,1,1,'#bbbfaa');
  const sunX=[512,680,282,480][place],sunY=[85,39,81,61][place];
  disk(r,sunX,sunY,place===3?11:18,place===3?'#e4deb7':'#e8d3aa');
  if(place!==3){for(let i=0;i<14;i++){const x=rand()*800,y=38+rand()*68;r(x,y,12+rand()*55,1,'#afb4a4');}}
  function ridge(y:number,amp:number,color:string) {
    let a=rand(),b=rand();
    for(let x=0;x<800;x++){if(x%45===0){a=b;b=rand();}const h=y-amp*(a+(b-a)*(x%45)/45);r(x,h,1,171-h,color);}
  }
  ridge(160,55,place===3?'#53626c':'#9ba89c');ridge(165,36,place===3?'#414f58':'#748b80');
  const sea=place===3?'#354f59':'#809d99';r(0,162,800,50,sea);
  for(let i=0;i<630;i++){let x=rand()*800,y=163+rand()*42;r(x,y,2+rand()*15,1,Math.abs(x-sunX)<48?'#bdb9a1':(place===3?'#4b6268':'#a1afa0'));}
  // Distant coast, cottages, scattered lit windows and a moored ferry.
  for(let i=0;i<16;i++){let x=600+i*13,y=148+rand()*9;r(x,y,9,162-y,'#66796f');r(x-1,y-2,11,2,'#56695f');r(x+3,y+2,2,3,'#dec4a1');}
  polygon(c,'#394d48',[[211,175],[247,175],[240,180],[218,180]]);
  r(220,168,17,7,'#b4b09b');r(224,170,7,3,'#506765');
  const soil=['#5d6455','#60684e','#595d55','#485352'][place];
  r(0,216,800,54,soil);r(0,220,800,3,stone[place]);
  for(let i=0;i<1600;i++)r(rand()*800,224+rand()*47,1+rand()*5,1,rand()>.5?'#4a5146':'#727768');
  // Weathered timber deck across the playable foreground.
  r(0,215,800,5,'#a29a7d');for(let x=0;x<800;x+=19){r(x,215,1,5,'#706f5e');if(x%3===0)r(x+4,216,1,1,'#585d53');}
  for(let x=0;x<800;x+=29){r(x,201,2,14,'#6d7868');r(x,202,29,1,'#8a9280');}
  // The docked terminal is present at each stop.
  r(43,159,105,56,'#334641');r(39,155,114,5,'#7f8c78');r(35,153,122,2,'#beb89a');
  for(let x=40;x<154;x+=8)r(x,156,2,3,'#526256');
  r(50,163,7,52,'#566457');r(137,162,6,53,'#5f6c5a');r(65,174,17,28,'#283a35');
  for(let y=178;y<200;y+=5)r(68,y,10,1,'#667466');
  r(88,197,35,3,'#a79c7d');r(90,200,3,15,'#77796a');r(118,200,3,15,'#77796a');
  r(91,178,23,16,'#a5a48e');r(94,181,17,9,'#1b3530');r(96,184,4,1,'#a2d9af');r(100,186,4,1,'#a2d9af');
  r(99,194,5,3,'#889482');
  const wood='#655e50', metal='#667970';
  function post(x:number,y:number,h:number){r(x,y,3,h,wood);r(x+3,y,1,h,'#a09982');}
  if(place===0){
    // The landing steps and life ring face the other shore.
    r(193,192,48,3,wood);post(196,195,18);post(232,194,20);
    for(let n=0;n<4;n++)r(211+n*5,196+n*4,13,2,'#9b937b');
    disk(r,193,192,6,'#bc8d6d');disk(r,193,192,3,'#586658');
    post(334,177,38);r(320,173,32,18,'#475b54');r(322,175,28,13,'#b6af91');r(326,179,19,1,wood);r(326,182,13,1,wood);
    post(527,120,95);polygon(c,'#c58d73',[[529,122],[552,126],[529,132]]);
    r(592,181,33,25,wood);r(595,184,27,16,complete?'#81ad9a':'#304440');r(602,206,3,9,wood);
    if(complete){r(605,187,5,8,'#dcc2a0');r(603,186,7,3,'#6c5546');r(602,195,12,4,'#c3a16e');}
  }else if(place===1){
    r(471,148,160,67,'#c2b99a');polygon(c,'#656c5b',[[456,149],[499,122],[605,122],[642,149]]);
    for(let x=483;x<625;x+=8)r(x,143,5,2,'#888b72');
    r(487,158,31,26,'#405c58');r(501,159,2,26,'#a2a28a');r(484,184,37,3,'#777964');
    r(589,161,22,54,'#536257');r(594,165,13,22,'#45534a');r(613,162,3,53,'#8b8e75');
    for(const x of [326,344,514,533]){r(x,206,12,8,'#ab7d61');r(x-1,204,14,3,'#cd9b7b');r(x+6,194,1,11,'#8caa77');r(x+2,198,5,2,'#839c6c');if(complete)disk(r,x+6,192,3,'#eddfbd');}
    post(412,170,45);r(415,174,68,1,wood);
    for(let i=0;i<3;i++){r(420+i*20,175,12,13+i*2,['#c5c0a6','#8c9d8b','#be9d87'][i]);r(421+i*20,174,1,3,wood);}
  }else if(place===2){
    for(let x=447;x<650;x+=16){post(x,174,41);r(x,177,17,1,metal);for(let y=181;y<209;y+=5)r(x+((y%3)*2),y,7,1,'#8a8b71');}
    post(325,152,63);r(323,151,36,4,wood);r(343,155,1,14,'#c5b99a');
    polygon(c,'#b4a16d',[[343,167],[347,167],[352,182],[338,182]]);r(337,182,17,3,'#d5c18d');
    r(540,204,16,4,wood);post(542,208,7);post(553,208,7);
    polygon(c,'#424b43',[[205,196],[259,196],[248,205],[217,205]]);
    r(208,195,46,2,'#ad9b75');post(231,163,32);
    polygon(c,'#b6ac95',[[230,164],[230,191],[213,191]]);
  }else{
    polygon(c,'#b5b097',[[592,211],[631,211],[621,108],[602,108]]);
    polygon(c,'#78857c',[[616,211],[631,211],[621,108],[617,108]]);
    r(601,98,23,12,complete?'#f5d896':'#495c5e');r(598,108,29,3,'#465652');r(606,98,2,11,wood);r(618,98,2,11,wood);
    polygon(c,'#394a4e',[[596,98],[612,87],[627,98]]);r(609,183,7,28,wood);
    r(323,182,31,33,'#62706a');r(326,185,25,16,'#32413e');for(let i=0;i<3;i++){r(329+i*7,190,3,5,complete?'#e5cf92':'#c3b49b');}
  }
  if(place===0&&rebuilt){r(61,208,13,7,'#abb39d');r(63,211,8,2,'#526158');disk(r,61,207,2,'#e4d9ae');}
  post(746,186,29);r(732,184,31,7,'#65786b');r(739,187,14,1,'#cec9aa');r(751,186,2,3,'#cec9aa');
  return img;
}

// Small moving details share the map's pixel grid.
export function animateCoast(c:CanvasRenderingContext2D,place:number,complete:boolean,time:number) {
  const r=pen(c);
  for(let i=0;i<14;i++)r((i*83+Math.floor(time*4))%800,165+(i*17)%36,4+i%5,1,place===3?'#697a7c':'#c2c3aa');
  if(place!==3){
    for(let i=0;i<3;i++){
      const x=(time*7+i*28)%850-14,y=65+i*7+Math.sin(time*.7+i)*2;
      const lift=Math.sin(time*3+i)>0?-1:1;
      r(x,y,2,1,'#536661');r(x-2,y+lift,2,1,'#536661');r(x+2,y+lift,2,1,'#536661');
    }
  }
  if(place===3&&complete){
    c.save();c.globalAlpha=.19;const span=Math.cos(time*.8)*380;
    polygon(c,'#fce5ad',[[612,102],[612+span,82],[612+span,127]]);c.restore();
  }
  if(place===2&&complete){const beat=Math.floor(time*2)%8;if([0,2,3,5].includes(beat))r(343,166,5,2,'#efe2ae');}
}

