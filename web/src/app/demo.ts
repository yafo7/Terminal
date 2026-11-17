import { coast, initialJourney, JOURNEY_KEY, validJourney, type Journey } from '../content/story/coast.ts';
import { mountOutpost } from '../presentation/outpost.ts';
import { coastImage, animateCoast, face, type Site } from '../presentation/coast-art.ts';
import './desktop.css';

type Page='desktop'|'map';
function readJourney():Journey|null {
  try {const data:unknown=JSON.parse(localStorage.getItem(JOURNEY_KEY)??'null');return validJourney(data)?data:null;}catch{return null;}
}
export function createDemo(host:HTMLElement,returnToShell:()=>void){
  const root=document.createElement('section');root.id='outpost';root.hidden=true;
  root.innerHTML=`
    <div class="desktop"><canvas class="wall" aria-hidden="true"></canvas>
      <div class="os-bar"><span>▣　Terminal OK</span><span class="clock"></span></div>
      <nav class="app-icons" aria-label="桌面应用"></nav>
      <div class="desktop-caption"><strong>潮汐海岸</strong><small>TIDELINE</small></div>
      <div class="os-foot"><span class="session"></span><span class="storage"></span></div>
    </div>
    <div class="world-frame" hidden><header><button class="to-desk" aria-label="返回桌面">▦　桌面</button><span class="place"></span><span class="time"></span></header>
      <canvas class="world" tabindex="0" aria-label="沿岸地图，可点击电脑、居民、道具或路标，也可使用方向键和 E"></canvas>
      <footer><span class="message" role="status"></span><span class="controls">← → 移动　E 交互</span></footer>
    </div>
    <dialog class="panel"><div class="panel-top"><span class="panel-title"></span><button class="close" aria-label="关闭窗口">×</button></div>
      <div class="panel-content"></div></dialog>
    <div class="power" hidden><button type="button" aria-label="重新启动">⏻</button></div>
    <div class="finale" hidden></div><div class="save-error" role="alert" hidden>进度暂时无法保存</div>`;
  host.append(root);
  const get=<T extends HTMLElement>(s:string)=>root.querySelector<T>(s)!;
  const desk=get('.desktop'),frame=get('.world-frame'),canvas=get<HTMLCanvasElement>('.world');
  const panel=get<HTMLDialogElement>('.panel'),content=get('.panel-content'),power=get('.power'),end=get('.finale');
  let state=initialJourney(),place=0,x=92,page:Page='desktop',stop:(()=>void)|undefined,dialogExit:(()=>void)|undefined;
  let audio:AudioContext|undefined;
  function tone(hz:number,duration=.12,delay=0){
    try{audio??=new AudioContext();if(audio.state==='suspended')void audio.resume().catch(()=>{});
      const t=audio.currentTime+delay,osc=audio.createOscillator(),gain=audio.createGain();
      osc.type='sine';osc.frequency.value=hz;gain.gain.setValueAtTime(.0001,t);
      gain.gain.exponentialRampToValueAtTime(.07,t+.013);gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
      osc.connect(gain);gain.connect(audio.destination);osc.start(t);osc.stop(t+duration+.01);
    }catch{/* Audio is optional. */}
  }
  function save(changes:Partial<Journey>){
    const next={...state,...changes};
    try{
      localStorage.setItem(JOURNEY_KEY,JSON.stringify(next));
      get('.save-error').hidden=true;
      state=next;
      return true;
    }catch{
      get('.save-error').hidden=false;
      return false;
    }
  }
  function add(tag:string,value:string,parent:HTMLElement=content,cls=''){
    const node=document.createElement(tag);node.textContent=value;if(cls)node.className=cls;parent.append(node);return node;
  }
  function button(parent:HTMLElement,label:string,fn:()=>void,cls=''){
    const b=document.createElement('button');b.type='button';b.textContent=label;b.className=cls;b.onclick=fn;parent.append(b);return b;
  }
  function halt(){stop?.();stop=undefined;}
  function close(){dialogExit=undefined;if(panel.open)panel.close();}
  function modal(title:string,onExit=()=>{close();refresh();}){
    halt();dialogExit=onExit;get('.panel-title').textContent=title;content.replaceChildren();
    if(!panel.open)panel.showModal();get('.close').focus();
  }
  get('.close').onclick=()=>dialogExit?.();panel.oncancel=e=>{e.preventDefault();dialogExit?.();};
  const done=(i:number)=>i<state.chapter||i===state.chapter&&['return','end'].includes(state.phase);
  function installed(i:number){return (!state.rebuilt||i===3)&&(i<state.chapter||i===state.chapter&&['work','armed','return','end'].includes(state.phase));}
  function unit(){return !state.rebuilt?'okb / 01':state.chapter===3&&done(3)?'agent / 03':'agent / 02';}
  function storage(){return coast.map((_,i)=>installed(i)).filter(Boolean).length;}
  function status(){
    const q=coast[state.chapter];
    if(place!==state.chapter)return '路标　→　'+q.place;
    switch(state.phase){
      case 'meet':return q.place+'　·　找'+q.resident;
      case 'install':return state.rebuilt?'PC　·　安装 beacon': 'PC　·　安装 '+q.module;
      case 'work':return state.readClue?'回到'+q.resident+'身边':'查看'+q.object;
      case 'armed':return '配线已写入　·　在灯室重新启动';
      case 'return':return '和'+q.resident+'告别';
      case 'end':return '灯塔在线';
    }
  }
  function map(note=''){
    close();halt();page='map';desk.hidden=true;end.hidden=true;frame.hidden=false;power.hidden=true;
    get('.place').textContent=coast[place].place;get('.time').textContent=coast[place].time;
    get('.message').textContent=note||status();
    stop=mountOutpost(canvas,place,done(place),state.rebuilt,done(1),x,site);canvas.focus();
  }
  function desktop(){
    close();halt();page='desktop';frame.hidden=true;end.hidden=true;desk.hidden=false;power.hidden=true;
    const wall=get<HTMLCanvasElement>('.wall');wall.width=800;wall.height=270;
    wall.getContext('2d')!.drawImage(coastImage(place,done(place),state.rebuilt),0,0);
    get('.clock').textContent=coast[place].time;get('.session').textContent='●　'+unit();
    get('.storage').textContent='SYS　'+('■ '.repeat(storage())+'□ '.repeat(3-storage())).trim();
    const icons=get('.app-icons');icons.replaceChildren();
    for(const [label,pic,fn] of [
      ['连接机器人','robot',()=>map()],['海岸图','chart',travel],['愿望记录','book',journal],['终端','shell',()=>{root.hidden=true;returnToShell();}]
    ] as const){const b=button(icons,label,fn);const icon=document.createElement('i');icon.className='icon '+pic;b.prepend(icon);}
    if(state.phase==='end')button(icons,'回到片尾',ending);
    icons.querySelector('button')?.focus();
  }
  function refresh(){if(!end.hidden)ending();else if(page==='desktop')desktop();else map();}
  function travel(){
    modal('海岸图　/　航线');
    const list=add('div','',content,'ports');
    coast.forEach((q,i)=>{
      const b=button(list,(done(i)?'●　':'◇　')+q.place,()=>{place=i;x=92;map();});
      b.disabled=i>state.chapter;b.title=b.disabled?'航线尚未开放':q.place;
    });
  }
  function journal(){
    modal('愿望记录');
    coast.slice(0,state.chapter+1).forEach((q,i)=>{
      add('h3',q.title);add('p',done(i)?q.memory:i===state.chapter&&state.phase==='meet'?'尚待拜访 · '+q.resident:statusForJournal(i));
    });
  }
  function statusForJournal(i:number){return coast[i].place+'　/　'+coast[i].module;}
  function portrait(index:number){const p=document.createElement('canvas');p.width=32;p.height=38;p.className='portrait';content.append(p);face(p.getContext('2d')!,index);}
  function talk(who:string,lines:string[],person:number,after:()=>void){
    let n=0;
    const show=()=>{modal(who);portrait(person);add('p',lines[n],content,'speech');
      button(content,n+1===lines.length?'听完　↵':'继续　→',()=>{if(++n<lines.length)show();else after();},'next').focus();};
    show();
  }
  function site(which:Site,at:number){
    x=at;halt();const q=coast[place];
    if(which==='exit'){travel();return;}
    if(which==='dock'){desktop();modules();return;}
    if(which==='clue'){
      if(state.chapter===place)save({readClue:true});
      modal(q.object);add('p',q.clue);button(content,'收起',()=>map());return;
    }
    if(done(place)&&!(place===state.chapter&&state.phase==='return')){
      modal(q.resident);portrait(place);add('p',q.after,content,'speech');
      if(place===0)button(content,'再打一次电话',callWindow);
      if(place===1)button(content,'重播园艺录像',()=>gardenFilm(()=>map(q.after)));
      if(place===2)button(content,'听浮标',()=>{tone(410,.14);tone(410,.4,.25);tone(410,.14,.82);});
      button(content,'告别',()=>map());return;
    }
    if(state.phase==='meet'){
      talk(q.resident,q.request,place,()=>{
        if(save({phase:'install'}))map('Okb › 接上左边的电脑，我来装 '+q.module+'。');
        else map();
      });return;
    }
    if(state.phase==='install'){talk(q.resident,[q.request.at(-1)!],place,()=>map());return;}
    if(state.phase==='work'){
      if(!state.readClue){talk(q.resident,['你看看'+q.object+'，上面应该留着线索。'],place,()=>map());return;}
      puzzle();return;
    }
    if(state.phase==='return'){
      talk(q.resident,q.response,place,()=>talk(state.rebuilt?unit():'Okb',[q.companion],-1,()=>{
        if(place===3){if(save({phase:'end'}))ending();else map();return;}
        if(save({chapter:place+1,phase:'meet',readClue:false}))map('下一站：'+coast[state.chapter].place+'　→ 路标');
        else map();
      }));return;
    }
    if(state.phase==='armed'){restartLamp();return;}
    map();
  }
  function modules(){
    if(state.phase==='armed'&&place===3){restartLamp();return;}
    const q=coast[state.chapter];modal('设备终端　/　'+coast[place].place);
    add('div','/dev/robot　　'+storage()+' / 3',content,'mono');
    const slots=add('div','',content,'slots');const active=coast.filter((_,i)=>installed(i));
    for(let i=0;i<3;i++)add('span',active[i]?.module??'—',slots);
    if(state.phase!=='install'){add('p',state.phase==='meet'?'尚无待安装模块。':'设备已就绪。');button(content,'连接机器人',()=>map());return;}
    const full=storage()>=3;
    if(full){
      add('p','beacon · 系统盘已满。重装端口在最初的渡口。');
      if(place!==0){button(content,'返回月牙渡口',()=>{place=0;x=70;map('接入苏醒时的那台电脑。');});return;}
      button(content,'重装系统…',()=>{modal('系统维护');add('p','重新组装 Okb 的系统盘？');
        button(content,'取消',modules);button(content,'确认重装',()=>{
          if(save({rebuilt:true}))powerOff();
          else add('small','保存失败，请释放浏览器存储后重试。');
        });});return;
    }
    const form=document.createElement('form');form.className='shell-install';content.append(form);
    const cmd='install '+q.module;
    add('label','$',form);const field=document.createElement('input');field.placeholder=cmd;field.setAttribute('aria-label','模块安装命令');field.autocomplete='off';form.append(field);
    const note=add('small','',content);
    const perform=()=>{
      if(!save({phase:'work'})){note.textContent='保存失败，请重试。';return;}
      tone(580);map(q.module+' ✓　'+(place===state.chapter?status():'路标 → '+q.place));
    };
    button(content,cmd,perform);
    form.onsubmit=e=>{e.preventDefault();if(field.value.trim()===cmd)perform();else note.textContent='使用 '+cmd;};field.focus();
  }
  function powerOff(){
    close();halt();desk.hidden=true;frame.hidden=true;power.hidden=false;
    power.querySelector('button')!.focus();tone(170,.5);
  }
  function restartLamp(){
    modal('beacon　/　冷启动');
    add('p','配线已经写入灯塔。它在下一次开机时生效。');
    add('p','机器人把手搭在开关旁。「要是我又忘了，你就指给我看是哪一盏灯。」');
    button(content,'再待一会儿',()=>map());button(content,'一起重新启动',()=>{
      if(save({phase:'return'}))powerOff();
      else add('small','保存失败，请释放浏览器存储后重试。');
    });
  }
  function puzzle(){
    const q=coast[place];modal(q.module+'　/　'+q.place);
    add('p',q.ready);const display=add('div','',content,'instrument'),controls=add('div','',content,'choices');
    const feedback=add('small','',content);feedback.setAttribute('role','status');
    function success(){
      tone(523,.18);tone(784,.3,.16);
      if(place===3){if(save({phase:'armed'}))restartLamp();return;}
      if(!save({phase:'return'})){feedback.textContent='保存失败，请重试。';return;}
      if(place===0){callWindow();return;}
      map(q.memory+'　·　和'+q.resident+'说话');
    }
    if(place===0){
      const channels=['71.8','73.2','76.4'];let pos=0;
      const tune=()=>{display.textContent='▂ ▅ ▃ ▆　 '+channels[pos]+' MHz';feedback.textContent='';};tune();
      button(controls,'◀',()=>{pos=(pos+2)%3;tune();});button(controls,'▶',()=>{pos=(pos+1)%3;tune();});
      button(controls,'呼叫',()=>{if(pos===1)success();else{tone(130);feedback.textContent='只有海风的杂音。';}});return;
    }
    if(place===1){
      display.classList.add('film');display.textContent='▷　园艺放映室';
      ['从种子开始','枝条扦插','球根越冬'].forEach((label,i)=>button(controls,label,()=>{
        if(i!==1){feedback.textContent='奶奶手里是一根剪下来的枝条。';return;}
        gardenFilm(success);}));return;
    }
    const rhythm=place===2, correct=rhythm?['短','长','短']:['渡口','小院','雾钟'];let entered:string[]=[];
    const update=()=>{display.textContent=Array.from({length:3},(_,i)=>entered[i]??'·').join('　/　');};update();
    const labels=rhythm?['短','长']:['雾钟','渡口','小院'];
    labels.forEach((label,i)=>button(controls,label,()=>{
      tone(330+i*100,label==='长'?.45:.14);entered.push(label);update();feedback.textContent='';
      if(entered.length===3){if(correct.every((v,j)=>v===entered[j]))success();
        else{feedback.textContent=rhythm?'三拍没对齐，再听一次。':'线路没有闭合，再看一眼配线板。';entered=[];update();}}
    }));
    button(controls,rhythm?'听原声':'查看配线',()=>{entered=[];update();feedback.textContent=rhythm?'短　长　短':'脸　→　花　→　钟';
      if(rhythm){tone(410,.14);tone(410,.4,.25);tone(410,.14,.82);}});
  }
  function gardenFilm(finish:()=>void){
    modal('video　/　枝条扦插');const display=add('div','',content,'instrument film');
    const steps=['剪掉贴近土面的两片叶','将茎节轻轻插进湿土','把花盆放在明亮的窗旁'];let shot=0;
    const render=()=>{
      display.replaceChildren();const still=document.createElement('canvas');still.width=144;still.height=58;display.append(still);
      const p=still.getContext('2d')!;
      p.fillStyle='#70867c';p.fillRect(0,0,144,58);p.fillStyle='#cad1ac';p.fillRect(5,4,85,40);
      p.fillStyle='#81998a';p.fillRect(44,4,3,40);p.fillRect(5,25,85,2);
      p.fillStyle='#96866f';p.fillRect(0,46,144,12);const pot=shot===2?32:62;
      p.fillStyle='#ac785a';p.fillRect(pot,36,24,15);p.fillStyle='#534b3e';p.fillRect(pot-2,33,28,4);
      const stem=shot===0?98:pot+12;p.fillStyle='#516f46';p.fillRect(stem,16,2,21);p.fillRect(stem-6,19,7,3);p.fillRect(stem+1,24,8,3);
      if(shot===0){p.fillStyle='#d5d2bc';p.fillRect(90,31,8,2);p.fillRect(88,33,3,4);}
      add('span',steps[shot],display);
    };
    render();const next=button(content,'跟着做　→',()=>{if(++shot<3){render();if(shot===2)next.textContent='留给奶奶';}else finish();});
  }
  function callWindow(){
    modal('tele　/　73.2 MHz',()=>map());
    const pair=add('div','',content,'call-pair');
    for(const [name,other] of [['小满',false],['阿青',true]] as const){
      const tile=add('div','',pair),screen=document.createElement('canvas');
      screen.width=72;screen.height=50;tile.append(screen);
      const c=screen.getContext('2d')!;c.fillStyle=other?'#8b9f94':'#c5b99a';c.fillRect(0,0,72,50);
      c.fillStyle=other?'#6f8279':'#a3a084';c.fillRect(0,35,72,15);c.translate(17,0);face(c,0);
      if(other){c.fillStyle='#aa8265';c.fillRect(4,12,21,6);c.fillStyle='#839bad';c.fillRect(5,34,22,5);}
      add('span',name,tile);
    }
    add('p','「看得见吗？」对岸的小手贴上了玻璃。');
    button(content,'留下这条线路',()=>map('73.2 MHz　●　已接通'));
  }
  function ending(){
    close();halt();power.hidden=true;frame.hidden=true;desk.hidden=true;end.hidden=false;end.replaceChildren();
    const view=document.createElement('canvas');view.width=800;view.height=270;
    const night=view.getContext('2d')!;night.drawImage(coastImage(3,true,true),0,0);animateCoast(night,3,true,3.8);end.append(view);
    add('small','oka@terminal ~ $',end);add('h1','回港',end);
    add('p','岸上的灯还亮着。',end);button(end,'沿岸回访',()=>{place=0;x=85;map();});
    button(end,'重新开始',()=>{modal('重新开始');add('p','清除这次海岸旅程的记录？');button(content,'取消',ending);button(content,'从命令行开始',()=>{
      try{localStorage.removeItem(JOURNEY_KEY);}catch{get('.save-error').hidden=false;return;}
      close();state=initialJourney();root.hidden=true;end.hidden=true;returnToShell();
    });});
  }
  get('.to-desk').onclick=desktop;
  get<HTMLButtonElement>('.power button').onclick=()=>location.reload();
  return {hasSave:()=>readJourney()!==null,open:()=>{
    const prior=readJourney();state=prior??initialJourney();if(!prior)save({});root.hidden=false;
    place=state.rebuilt&&state.phase==='install'?0:state.chapter;x=85;
    if(state.phase==='end'){ending();return;}desktop();
    if(state.rebuilt&&state.phase==='install')talk('agent / 02',['你好。你为什么一直看着我头顶？','窗台边有个旧机壳。上面那朵花，是你放的吗？'],-1,()=>desktop());
    if(state.rebuilt&&state.phase==='return')talk('agent / 03',['你指的是那盏灯吗？','我看见了。'],-1,()=>map('光束扫过海面。去看看守灯人。'));
  }};
}

