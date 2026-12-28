import {glass, Ink, roomSize} from './cat-ink.ts';

// The desk faces the top wall. The four filing cabinets are across the floor
// behind the seat. All the furniture is cached until the backing scale changes.
export function paintRoom(p:Ink){
  const {w,h}=roomSize;
  p.wash(0,0,w,h,'#0b1116');
  const floor=['#412e2b','#3d2c2b','#43302b','#382b2a','#392c2c'];
  let seed=71;
  const rand=()=>((seed=seed*16807%2147483647)/2147483647);
  for(let j=0;j<17;j++){
    const y=95+j*46;
    let x=60-Math.round(rand()*35)*8;
    while(x<1540){
      const n=32+Math.floor(rand()*21);
      p.wash(x,y,n*8,46,floor[Math.floor(rand()*floor.length)]);
      p.text(x,y-6,'┴'+'─'.repeat(n-1),'#201b20',8,14);
      p.text(x+1,y-4,'─'.repeat(n),'#bb826128',8,14);
      p.rows(x,y+1,['│','│','│'],'#1b1922b5',8,15);
      for(let k=0;k<3;k++){
        const grain=[' ──┄── ','- -','  ⌁  ','---','···· ┄','·  ·','───','≈','--(·)--','·'];
        p.text(x+16+rand()*(n-13)*8,y+5+k*11,grain[Math.floor(rand()*grain.length)],k===1?'#211821c7':'#b785654b',8,12);
      }
      if(rand()>.6)p.text(x+8,y+12,':','#d5ac794f');
      x+=n*8;
    }
  }
  p.glow(1050,398,748,479,'#ff9f434f');
  p.glow(396,397,470,453,'#f28a3b25');
  p.glow(15,640,449,884,'#061727be');
  p.glow(1598,630,500,770,'#041929bb');
  p.glow(800,895,1100,238,'#0e131edf');
  // Wainscot, skirting and the side walls seen edge-on.
  p.wash(33,15,1534,122,'#322524');
  for(let i=0;i<92;i++){
    const x=66+i*16;
    p.rows(x,23,Array(6).fill(i%4===1?'┃┊':'│┊'),i%7<4?'#73503a':'#563c31',7,18);
  }
  p.glow(980,100,452,234,'#ff9e426e');
  p.text(62,116,'━'.repeat(184),'#251c1e');
  for(const x of [0,1536]){
    p.wash(x,0,64,h,'#0b1116');
    p.box(x+15,15,35,870,'#364345','#20292b','double');
    for(let j=0;j<12;j++){
      p.rows(x+25,32+70*j,['┆:','┆:','┆:','┆:','╪╪'],'#51605b',7,14);
      p.text(x===0?46:6,26+j*70,'▐░','#474646',7,65);
    }
    p.box(x+13,15,39,40,'#8e7758','#2d3030','double',7);
    p.text(x+26,26,'✦','#d7ac74',14,18);
    p.box(x+13,846,39,40,'#8e7758','#2d3030','double',7);
    p.text(x+26,857,'✦','#d7ac74',14,18);
  }
  for(const y of [7,864]){
    p.box(44,y,1512,30,'#516060','#19292d','double',9);
    p.text(64,y+7,'─┈··┈─'.repeat(31),'#887255',7.92,16);
    for(const x of [75,376,790,1204,1505])p.text(x,y+4,'[+]','#c0925a',8,21);
  }
  rug(p);
  for(const x of [172,332,1108,1268])cabinet(p,x,740);
  stool(p);
  desk(p);
}

function rug(p:Ink){
  const x=345,y=407,w=910,h=320;
  p.wash(x+6,y+14,w,h-10,'#150f17a3');
  p.wash(x,y+3,w,h-5,'#723c31');
  for(let j=0;j<27;j++){
    const thread=j%3?'#b78d60':'#896246';
    p.text(x-25,y+4+j*11.6,j%3?'╴══╡':'┄──┤',thread,7,11);
    p.text(x+w-3,y+4+j*11.6,j%3?'╞══╶':'├──┄',thread,7,11);
  }
  p.box(x-5,y-4,w+10,h+10,'#d49a65',undefined,'double',9);
  p.box(x+5,y+7,w-10,h-12,'#e3ac72','#263837','thin',7);
  p.box(x+16,y+20,w-32,h-38,'#835d44','#213338','double');
  for(const top of [y+13,y+h-36]){
    p.text(x+27,top,' · ╱╲ · ╲╱'.repeat(10),'#d18a55',8.5,21);
    for(let i=0;i<10;i++)p.text(x+69+i*85,top,'◆','#ce9d68',10,20);
  }
  for(const left of [x+13,x+w-44]){
    for(let j=0;j<7;j++){
      p.rows(left,y+39+j*35,['╱◇╲','╲·╱'],'#bf8153',10,17);
    }
  }
  p.box(x+44,y+34,w-88,h-66,'#827350','#1c3033','thin');
  p.box(x+52,y+43,w-104,h-84,'#425957',undefined,'round',7);
  for(let j=0;j<12;j++){
    for(let i=0;i<21;i++){
      p.text(x+69+i*37+(j%2)*16,y+53+18*j,(j+i)%4===1?'+':'·',j%2?'#40605a':'#36504c',8,16);
    }
  }
  p.glow(840,470,490,313,'#e9ac5524');
  for(const dx of [-282,-141,0,141,282]){
    const a=800+dx,b=y+h/2;
    for(let k=0;k<6;k++){
      const span=10-k*2;
      const sides=' '.repeat(span);
      p.rows(a-(span+2)*5,b-16*(k+1),['╱'+sides+'╲'],'#45605a',10,16);
      p.rows(a-(span+2)*5,b+16*k,['╲'+sides+'╱'],'#45605a',10,16);
    }
    p.rows(a-35,b-31,['   ◇','╴╶╲ ╱╴╶','╴╶╱ ╲╴╶','   ◇'],'#797151',10,16);
    for(const d of [-1,1])p.text(a-7,b+d*75-9,'◆','#ad7951',14,18);
  }
}

function cabinet(p:Ink,x:number,y:number){
  p.at(x,y,0,()=>{
    p.wash(9,15,155,110,'#141418');
    p.box(0,0,161,125,'#71908c','#172328','heavy');
    p.box(6,6,149,111,'#354c50','#24383c','thin');
    p.text(14,11,'▔'.repeat(15),'#91a398',9,14);
    p.text(14,18,'░'.repeat(15),'#375256',9,20);
    p.text(15,31,'┬'+'─'.repeat(14)+'┬','#77908a',8.2,13);
    p.box(14,36,133,75,'#526b6a','#203136','round',7);
    p.text(23,47,'o            o','#74908b',8,14);
    p.box(53,44,56,27,'#b58d5e','#584630','thin',6);
    p.text(62,53,'▀▀▀▀▀▀','#e1bf8d',6,14);
    p.text(39,79,'╘════════╛','#0d191f',8.4,19);
    p.text(39,75,'╒════════╕','#b18e63',8.4,19);
    p.text(43,73,'╘───────╛','#f3ce8e',8.4,16);
    p.text(23,91,'·            ·','#74908b',8,14);
  });
}

function stool(p:Ink){
  p.glow(809,810,136,67,'#120f14ed');
  const trim=['    ╭──────────╮','  ╭─╯          ╰─╮',' ╱                ╲','╭                  ╮',
    '╰                  ╯',' ╲                ╱','  ╰─╮          ╭─╯','    ╰──────────╯'];
  p.rows(713,760,trim,'#301d1b',8.7,12);
  for(let j=0;j<8;j++){
    const n=[10,14,18,18,18,18,14,10][j];
    p.text(800-n*4.35,748+12*j,'█'.repeat(n),j<6?'#58382f':'#372626',8.7,13);
  }
  p.rows(713,755,trim,'#975134',8.7,12);
  p.rows(713,747,trim,'#cc9157',8.7,12);
  p.glow(777,779,85,37,'#ffc57640');
}

function desk(p:Ink){
  p.glow(802,344,970,106,'#090d15d0');
  p.wash(167,149,1281,232,'#110f17b0');
  p.box(150,117,1300,253,'#b47745','#48271d','heavy',12);
  p.box(159,123,1282,220,'#de9e59','#77432b','double',10);
  for(let i=0;i<13;i++){
    const grain=[' ─┄─ ─ ╴─── ·  --(·)-- ──┄──   ','  ─── · · ╌── ───  _   ~ ┄──   ','··──   ┄── --- ───  ~ ──── ╴   '];
    p.text(171,133+i*15,grain[i%3].repeat(5),i%2?'#a56437':'#572f24',8,15);
  }
  p.glow(1000,232,400,247,'#ffb84bb0');
  p.glow(1010,257,258,172,'#ffe9ad6b');
  p.glow(500,275,445,145,'#ffb54250');
  p.text(164,341,'▔'.repeat(127),'#eca45f',10,16);
  p.text(164,344,'▒'.repeat(127),'#803e24',10,12);
  p.text(169,353,'─'.repeat(126),'#cc874b',10,12);
  for(const x of [176,1410])p.text(x,342,'⊕','#e7ad68',14,18);
  // Cables lie behind the feet of the CRT, lamp and keyboard.
  for(const [dy,col] of [[3,'#c58b50'],[0,'#291e1c']] as const){
    p.rows(662,193+dy,['──────────╮','          ╰──╮','             ╰───╮','                 ╰─────╮','                       ╰─────────╮','                                 ╰───────'],col,9,14);
    p.rows(769,179+dy,['╭───────────╮','│           │','╰───────────╯'],col,8,15);
  }
  lamp(p);
  telephone(p);
  photos(p);
  mug(p);
  keys(p);
  p.at(805,312,-.105,()=>{
    p.wash(-52,-15,109,40,'#331f1a91');
    p.box(-58,-20,112,42,'#ffe7a7','#eac38c','thin',5);
    p.text(-49,-14,'◆ ━━━━━━━','#804632',8,15);
    p.text(-36,0,'─ ┄ ─────','#a97950',7,13);
  });
  computer(p);
}

function computer(p:Ink){
  // Follow the live CRT's edges without squeezing the glyphs or the controls.
  const {x,w}=glass,right=x+w;
  p.wash(x-24,94,w+126,232,'#190f13b5');
  p.box(x-32,68,w+128,249,'#e3a55c','#663920','heavy',11);
  p.box(x-23,75,w+111,231,'#99552c','#201e1e','double',10);
  p.box(x-13,84,w+25,219,'#387c76','#171d20','heavy',10);
  p.box(x-7,91,w+14,206,'#b79c61','#161819','thin',7);
  p.wash(x,glass.y,w,glass.h,'#141719');
  p.glow(x+w/2+16,197,w/2+29,115,'#ffc05016');
  // Selector, tuning strip and speaker grille on the wooden cheek.
  p.box(right+15,84,65,216,'#956238','#412d23','thin',8);
  p.rows(right+28,98,['╭───╮','│ ◉ │','╰───╯'],'#d4945b',8,13);
  p.box(right+29,139,39,82,'#805d46','#161e21','round',7);
  p.rows(right+37,145,['· ─','· ─','▸ ◂','· ─','· ─'],'#a1b597',8,14);
  p.text(right+36,174,'▐█','#81f4cf',9,11);
  p.rows(right+27,225,Array(6).fill('━━━━━'),'#b67d47',8,10);
  p.rows(right+27,228,Array(6).fill('━━━━━'),'#1c1717',8,10);
  p.glow(right-1,208,49,110,'#42eec431');
  for(const foot of [x-13,right-5])p.text(foot,308,'▀▀▀▀▀','#221b19',15,14);
  // The cleared room has a fixed display, independent of the round timer.
  p.box(452,20,265,57,'#619c92','#172628','heavy',8);
  p.box(461,26,247,45,'#395954','#161d21','thin',7);
  p.wash(469,34,99,30,'#521c17');
  p.at(473,33,0,()=>{
    p.c.shadowColor='#ff3723';
    p.c.shadowBlur=8;
    p.text(0,0,'99:99','#ff7951',18,32);
  });
  p.text(575,35,'╻╷╻╷╻╷╻╷╻╷╻╷╻','#68af9d',8,13);
  p.text(577,42,'─┼─┼─┼─┼─┼─┼─┼','#a9e6cc',8,18);
  p.text(680,39,'•','#b5f5cb',16,22);
}

function lamp(p:Ink){
  // Weighted base, jointed stem and a flared shade pointing across the keys.
  p.glow(844,245,91,36,'#341e14db');
  p.rows(779,204,['   ╭────────╮',' ╭─╯        ╰─╮','(              )',' ╰─╮        ╭─╯','   ╰────────╯'],'#76c3a9',8,11);
  p.rows(786,210,['  ▄████████▄',' ████████████','  ▀████████▀'],'#20534d',9.5,13);
  p.text(849,228,'[━]','#d9e6bf',9,15);
  p.rows(807,76,['  ╭─────╮',' ╭╯     ╰',' ║',' ║',' ║',' ║',' ║',' ║',' ║',' ║'],'#123838',10,15);
  p.rows(812,76,['  ╭─────╮',' ╭╯     ╰',' ║',' ║',' ║',' ║',' ║',' ║',' ║',' ║'],'#70a798',10,15);
  p.text(812,73,'◉','#8cbb9e',21,25);
  p.at(906,122,-.63,()=>{
    p.rows(-23,-52,['╭───╮','│▒▒▒│','╰───╯'],'#80b6a1',10,12);
    for(let j=0;j<6;j++){
      const width=6+j*2;
      p.text(-width*4,-27+j*11,'█'.repeat(width),'#164240',8,12);
      p.text(-width*4,-27+j*11,'▏░▒▓▓','#518679',8,12);
      p.text(-width*4,-27+j*11,'╱'+' '.repeat(width-2)+'╲','#96c7ad',8,11);
    }
    p.glow(0,44,155,85,'#ffdc8ba1');
    p.rows(-71,28,['   ▄██████████▄','  ▀████████████▀'],'#fff6c4',9,14);
    p.text(-70,25,'╰──────────────╯','#e6f2bb',9,18);
  });
}

const keyRows=[' 1 2 3 4 5 6 7 8 9 0 - + ←',' Q W E R T Y U I O P [ ]',' A S D F G H J K L :  ↵',' Z X C V B N M , . /'];
function keys(p:Ink){
  p.at(1126,301,.018,()=>{
    p.wash(-188,-24,397,72,'#40231dc2');
    p.box(-197,-38,394,75,'#ebc084','#2d3431','heavy',8);
    p.box(-188,-31,376,60,'#988267','#152224','thin',6);
    for(let i=0;i<4;i++){
      const x=-175+i*8,y=-25+11*i;
      p.text(x-3,y,'▆'.repeat([13,12,12,10][i]),'#44514a',20,11);
      p.text(x,y,keyRows[i],'#e0d2a7',10,12);
      p.text(110,y,[' 7 8 9',' 4 5 6',' 1 2 3',' 0 . +'][i],'#e5c78c',11,12);
    }
    p.text(-95,17,'▀▀▀▀▀▀▀▀▀▀▀▀▀','#b5b690',11,9);
    p.text(77,5,'◄▼►','#fb7042',10,13);
  });
}

export function litKey(p:Ink,key:string){
  const glyph=key==='Backspace'?'←':key==='Enter'?'↵':key.toUpperCase();
  if(glyph.length!==1||glyph===' ')return;
  const row=keyRows.findIndex(line=>line.includes(glyph));
  if(row<0)return;
  p.at(1126,301,.018,()=>{
    const x=-175+row*8+keyRows[row].indexOf(glyph)*10,y=-25+11*row;
    p.glow(x+5,y+6,23,18,'#ffb749c7');
    p.text(x-3,y,'█','#ffc65a',16,12);
    p.text(x,y,glyph,'#341c12',10,12);
  });
}

function mug(p:Ink){
  p.glow(1053,224,80,34,'#482b1c9c');
  p.rows(1074,165,['╭──╮','│  │','╰──╯'],'#ffdfa8',9.5,17);
  p.rows(1005,154,['  ▄████▄',' ████████',' ████████',' ▀██████▀','   ▀▀▀▀'],'#deb684',9,14);
  p.rows(1008,149,['  ╭────╮',' (      )','  ╰────╯'],'#fff3ca',9,13);
  p.rows(1022,157,['▄████▄','▀████▀'],'#5c3020',8.8,12);
  p.text(1033,165,'~·','#db9c53',11,11);
  p.text(1021,190,'╭⌒╮','#af6846',14,18);
}

function photos(p:Ink){
  for(const [x,y,a] of [[1193,212,-.12],[1304,202,.085]]){
    p.at(x,y,a,()=>{
      p.wash(-46,-43,106,100,'#2f1719bc');
      p.box(-53,-49,105,99,'#edb275','#582f23','heavy',8);
      p.box(-44,-41,87,82,'#ffd5a2','#2d4042','thin',6);
      p.text(-32,-29,a<0?' ✦   ◯':' ☼ · ','#ffd09b',9,17);
      p.rows(-35,-10,a<0?[' ╱╲   ╱╲','╱  ╲╱╱  ','───┄────']:['  ╱╲  ╱╲',' ╱▲ ╲╱  ','╱ ▲  ╲──'],'#a8bbae',8.7,12);
    });
  }
}

function telephone(p:Ink){
  p.box(1259,33,115,119,'#d5935e','#8f6043','heavy',9);
  p.box(1265,41,103,100,'#f2c387','#ba895f','thin',8);
  p.box(1274,40,39,103,'#75452f','#ffe4ac','heavy',7);
  p.rows(1280,47,['▄██▄','████',' ▐▌',' ▐▌',' ▐▌','████','▀██▀'],'#e6b780',7,12.5);
  p.text(1319,54,'═══','#63422c',12,18);
  p.rows(1321,78,['1 2 3','4 5 6','7 8 9','· 0 ·'],'#442d25',7,12);
  p.rows(1370,58,['╶──╮','   @','   @','   @','   @','   @','   @','   @','  ╭╯','──╯'],'#efca8e',9,11);
  p.rows(1338,143,['╷','╰───'],'#efca8e',9,12);
  p.text(1353,68,'•','#7affe0',11,15);
}
