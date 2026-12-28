import { assetRoot } from './asset-root.ts';
import { shotIndex, shots, galleryTitle } from './shots';
import { type Model,compareSceneOrder,fileSize,matches,modelURL,two } from './catalog';
import { type SceneEntry,sceneLibrary as scenes,sceneLink } from './scene-library';
import type { ModelView } from './model-view';

const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const paths:Record<string,string>={
  book:'M12 7v14M3 3h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3H3a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z',
  cube:'M12 2 21 7v10l-9 5-9-5V7L12 2ZM3 7l9 5 9-5m-9 5v10',
  scene:'M2 6q0-2 2-2h16q2 0 2 2v12q0 2-2 2H4q-2 0-2-2ZM2 17l6-6 6 6 4-4 4 4M17 9a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0Z',
  star:'m12 2.8 2.89 5.86 6.47.94-4.68 4.56 1.1 6.45L12 17.56l-5.78 3.05 1.1-6.45L2.64 9.6l6.47-.94Z',
  search:'M17.5 10.5a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 5 5',
  grid:'M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z',
  list:'M4 5h1m4 0h11M4 12h1m4 0h11M4 19h1m4 0h11',
  filter:'M3 6h18M6 12h12m-9 6h6',down:'m5 9 7 7 7-7',
  copy:'M9 8h11v13H9ZM5 16H4V3h11v1',
  left:'m15 5-7 7 7 7',right:'m9 5 7 7-7 7',
  close:'M6 6l12 12M18 6 6 18',link:'M6 18 18 6M6 6h12v12',
  reset:'M4 11a8 8 0 1 1 2 6M4 4v7h7',
  spin:'M15 4l4 4-4 4m4-4C10 5 1 8 1.5 13s13 7 19 3q3-2 1-5',
  wire:'M12 2 21 7v10l-9 5-9-5V7L12 2ZM3 7l9 5 9-5m-9 5v10M3 17l9-15 9 15H3Z',
  play:'M8 5v14l11-7Z',
  download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5'
};
const icon=(key:string)=>`<svg class="icon-${key}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[key]}"/></svg>`;
document.querySelectorAll<HTMLElement>('[data-icon]').forEach(n=>n.innerHTML=icon(n.dataset.icon!));
function el<K extends keyof HTMLElementTagNameMap>(tag:K,cls:string,text?:string){
  const element=document.createElement(tag);element.className=cls;
  if(text)element.textContent=text;
  return element;
}
const pressed=(n:HTMLElement,v:boolean)=>n.setAttribute('aria-pressed',String(v));
const query=$<HTMLInputElement>('query'),origin=$<HTMLSelectElement>('origin');
const dialog=document.querySelector('dialog')!,grid=$('items'),filters=$('filters');
let models:Model[]=[];
type Asset=Model|SceneEntry;
let shown:Asset[]=[],sceneMode=false,category='',onlyStars=false,rows=false;
let current:Model|undefined,viewer:ModelView|undefined;
let loadVersion=0;
let stars=new Set<string>();
try{
  stars=new Set(JSON.parse(localStorage.getItem('ts.favorites')||'[]'));
  rows=localStorage.getItem('ts.layout')==='list';
}catch{/* Private sessions can still browse and mark items in memory. */}
const starKey=(item:Asset)=>'favoriteKey' in item?item.favoriteKey:item.id;
function setStar(n:HTMLElement,item:Asset){
  const saved=stars.has(starKey(item));
  pressed(n,saved);
  n.title=(saved?'取消收藏':'收藏')+' · '+item.name;
  n.setAttribute('aria-label',n.title);
}
function favorite(item:Asset){
  const key=starKey(item);
  if(stars.has(key))stars.delete(key);else stars.add(key);
  try{localStorage.setItem('ts.favorites',JSON.stringify([...stars]))}catch{}
  if(current)setStar($('save'),current);
  if(onlyStars)render();
  else{const b=$(item.id+'-star');if(b)setStar(b,item)}
}
function makeCard(item:Asset){
  const card=el('article','card'+(sceneMode?' whole':''));
  const open=el('a','open'),media=el('div','preview'),img=el('img','');
  img.alt='';img.loading='lazy';img.decoding='async';
  img.src='thumbnail' in item?item.thumbnail:modelURL(item.id,'webp');
  media.append(img);
  const caption=el('div','caption');
  caption.append(el('span','name',item.name),el('span','kind',item.category));
  if(item.bytes)caption.append(el('span','meta',fileSize(item.bytes)));
  open.append(el('span','code',item.id),media,caption);
  open.href='href' in item?item.href:'#'+item.id;
  open.setAttribute('aria-label',item.id+' '+item.name+(sceneMode?' '+item.category:''));
  if(sceneMode){open.target='_blank';open.rel='noopener'}
  const fav=el('button','fav');
  fav.innerHTML=icon('star');fav.id=item.id+'-star';
  setStar(fav,item);fav.onclick=()=>favorite(item);
  card.append(open,fav);return card;
}
function render(){
  document.title=(sceneMode?'场景库':'模型库')+' · terminalOk';
  for(const key of ['models','scenes']){
    if((key==='scenes')===sceneMode)$(key).setAttribute('aria-current','page');
    else $(key).removeAttribute('aria-current');
  }
  pressed($('saved'),onlyStars);pressed($('list'),rows);pressed($('grid'),!rows);
  grid.classList.toggle('rows',rows);
  origin.parentElement!.hidden=sceneMode;
  $('scope').textContent=origin.selectedOptions[0].textContent;
  const pool=(sceneMode?scenes:models).filter(i=>
    (!onlyStars||stars.has(starKey(i)))&&matches(i,query.value)&&
    (sceneMode||!origin.value||(origin.value==='other'?!i.scenes.length:i.scenes.includes(+origin.value))));
  const cats=['',...new Set((sceneMode?scenes:models).map(m=>m.category))];
  const left=filters.scrollLeft;
  filters.replaceChildren(...cats.map(c=>{
    const b=el('button','',c||'全部');pressed(b,category===c);
    if(!c)b.append(el('small','',String(pool.length)));
    b.onclick=()=>{category=c;filterFromTop();filters.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'nearest'})};
    return b;
  }));
  filters.scrollLeft=left;
  shown=pool.filter(item=>!category||category===item.category);
  if(sceneMode){
    const cards:HTMLElement[]=[];
    for(const [i,item] of shown.entries()){
      if(i===0||item.category!==shown[i-1].category)cards.push(el('h2','scene-heading',item.category));
      cards.push(makeCard(item));
    }
    grid.replaceChildren(...cards);
  }else if(!origin.value){
    shown.sort(compareSceneOrder);
    const cards:HTMLElement[]=[];
    for(const [i,item] of shown.entries()){
      const scene=item.scenes[0];
      if(i===0||scene!==shown[i-1].scenes[0]){
        const heading=el('h2','scene-heading');
        if(scene)heading.append(el('span','','S-'+two(scene)),galleryTitle(scene-1));
        else heading.textContent='独立道具';
        cards.push(heading);
      }
      cards.push(makeCard(item));
    }
    grid.replaceChildren(...cards);
  }else grid.replaceChildren(...shown.map(makeCard));
  $('message').hidden=$('clear').hidden=shown.length>0;
  $('message').textContent=onlyStars?'没有符合条件的收藏':'没有找到匹配的素材';
}
function filterFromTop(){
  render();
  window.scrollTo(0,0);
}
function clear(){
  query.value='';origin.value='';onlyStars=false;category='';filters.scrollLeft=0;
  filterFromTop();
}
function layout(v:boolean){
  rows=v;try{localStorage.setItem('ts.layout',v?'list':'grid')}catch{}
  render();
}
origin.add(new Option('全部场景',''));
shots.forEach((title,i)=>origin.add(new Option(two(i+1)+' '+title,String(i+1))));
origin.add(new Option('独立道具','other'));
origin.onchange=filterFromTop;query.oninput=filterFromTop;
$('saved').onclick=()=>{onlyStars=!onlyStars;filterFromTop()};
$('clear').onclick=clear;
$('grid').onclick=()=>layout(false);$('list').onclick=()=>layout(true);
$('save').onclick=()=>{if(current)favorite(current)};
const still=$<HTMLImageElement>('still'),canvas=$('stage').querySelector('canvas')!;
const hint=$('hint');
function defaultTools(){
  pressed($('spin'),false);pressed($('lines'),false);
  viewer?.setSpin(false);viewer?.wire(false);
}
const part=$<HTMLSelectElement>('part'),file=$<HTMLInputElement>('local-file');
const memo=$<HTMLInputElement>('memo'),tuning=$<HTMLInputElement>('tuning');
const primary=$<HTMLButtonElement>('interact'),extra=$<HTMLButtonElement>('extra');
const option=$<HTMLButtonElement>('option');
function toggleTools(show:boolean){
  for(const k of ['spin','lines','reset'])$<HTMLButtonElement>(k).disabled=!show;
  const preview=viewer?.preview;
  const editable=preview?.code===67;
  $('actions').hidden=!show||(!preview?.label&&!editable);
  if(!show||!preview||(!preview.label&&!editable))return;
  primary.hidden=editable;
  part.hidden=!preview.choices.length;
  part.replaceChildren(...preview.choices.map(({label},i)=>new Option(label,String(i))));
  part.onchange=()=>preview.select(part.selectedIndex);
  memo.hidden=preview.code!==67;memo.value='';
  memo.oninput=e=>{
    if((e as InputEvent).isComposing)return;
    memo.value=Array.from(memo.value).slice(0,15).join('');
    void import('./prop-sound').then(({typing})=>typing(false));
    preview.effects.note(memo.value);
  };
  tuning.hidden=!preview.isRadio;
  tuning.oninput=()=>preview.tune(Number(tuning.value)/100);
  preview.chooseFile=()=>{
    file.accept=preview.code===75?'video/mp4':'image/png,image/jpeg,image/webp';
    file.value='';file.click();
  };
  file.onchange=async()=>{
    const selected=file.files?.[0];
    if(!selected||viewer?.preview!==preview)return;
    try{
      if(preview.code===75){
        preview.reset();
        await preview.effects.video(selected,$<HTMLVideoElement>('movie'));
      }
      else await preview.picture(selected);
    }catch{
      if(viewer?.preview===preview)hint.textContent='文件无法读取';
    }finally{file.value=''}
  };
  primary.onclick=()=>preview.act();
  extra.onclick=()=>preview.extra();
  option.onclick=()=>preview.option();
  preview.changed=()=>{
    hint.textContent=preview.message;
    part.selectedIndex=preview.index;
    primary.textContent=preview.label;
    extra.textContent=preview.secondary;extra.hidden=!preview.secondary;
    option.textContent=preview.optionLabel;option.hidden=!preview.optionLabel;
    option.disabled=extra.disabled=primary.disabled=part.disabled=preview.busy;
    tuning.disabled=preview.busy;
    tuning.value=String(Math.round(100*preview.tuning));
  };
  preview.changed();
}
let copyTimer=0;
function labelCopy(id:string){$('copy').innerHTML=id+icon('copy')}
$('copy').onclick=async()=>{
  if(!current)return;
  try{
    await navigator.clipboard.writeText(current.id);
    $('copy').textContent='已复制';
    clearTimeout(copyTimer);
    copyTimer=window.setTimeout(()=>{if(current)labelCopy(current.id)},1050);
  }catch{window.getSelection()?.selectAllChildren($('copy'))}
};
function adjacent(step:number){
  if(!current||!shown.length)return;
  let pos=shown.findIndex(m=>m.id===current!.id);
  if(pos===-1)pos=step===1?-1:0;
  const item=shown[(pos+step+shown.length)%shown.length];
  history.replaceState(history.state,'','#'+item.id);route();
}
async function show(m:Model){
  const serial=++loadVersion;
  current=m;
  if(!dialog.open)dialog.showModal();
  viewer?.clear();
  defaultTools();toggleTools(false);
  labelCopy(m.id);setStar($('save'),m);
  $('model-name').textContent=m.name;
  const kind=m.id==='M-079'?'书架模型 · 可读文件以游戏目录为准':m.category;
  $('stats').textContent=[kind,m.triangles.toLocaleString('en-US')+' 个三角面',fileSize(m.bytes)].join('　·　');
  $('links').replaceChildren(...m.scenes.map(n=>{
    const a=el('a','',two(n)+' '+galleryTitle(n-1));
    a.insertAdjacentHTML('beforeend',icon('link'));
    a.href=sceneLink(n);a.target='_blank';a.rel='noopener';return a;
  }));
  const link=$<HTMLAnchorElement>('download');
  link.href=modelURL(m.id);link.download=m.id+'-'+m.name+'.glb';
  $('prev').hidden=$('next').hidden=shown.length<2;
  still.hidden=false;still.src=modelURL(m.id,'webp');canvas.hidden=true;
  hint.textContent='正在载入三维模型…';
  try{
    const {ModelView}=await import('./model-view');
    if(serial!==loadVersion)return;
    viewer??=new ModelView(canvas);
    await viewer.load(m);
    if(serial!==loadVersion)return;
    canvas.hidden=false;still.hidden=true;
    viewer.resize();toggleTools(true);
    hint.textContent='';
  }catch(err){
    if(serial===loadVersion){console.warn(err);hint.textContent='三维预览不可用，当前显示 Blender 渲染图'}
  }
}
function close(){
  if(!dialog.open)return;
  history.replaceState(null,'','#models');
  route();
}
function route(){
  const hash=location.hash.slice(1);
  const nextMode=hash==='scenes';
  if(nextMode!==sceneMode){sceneMode=nextMode;clear()}
  const m=models.find(item=>item.id===hash);
  if(m){
    if(!shown.includes(m))clear();
    void show(m);
  }else if(dialog.open){
    ++loadVersion;current=undefined;viewer?.clear();dialog.close();
  }
}
$('next').onclick=()=>adjacent(1);$('prev').onclick=()=>adjacent(-1);
$('close').onclick=close;dialog.oncancel=e=>{e.preventDefault();close()};
dialog.onclick=e=>{if(e.target===dialog)close()};
$('reset').onclick=()=>{
  pressed($('spin'),false);
  viewer?.setSpin(false);
  viewer?.home();
};
canvas.ondblclick=()=>$('reset').click();
for(const name of ['spin','lines']){
  const button=$(name);
  button.onclick=()=>{
    const on=button.getAttribute('aria-pressed')!=='true';pressed(button,on);
    if(name==='spin')viewer?.setSpin(on);else viewer?.wire(on);
  };
}
window.addEventListener('keydown',e=>{
  if(e.isComposing||e.altKey||e.ctrlKey||e.metaKey)return;
  if(dialog.open){
    if(e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement||e.target instanceof HTMLVideoElement)return;
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();adjacent(e.key==='ArrowLeft'?-1:1)}
  }else if(e.key==='/'&&document.activeElement!==query){e.preventDefault();query.focus()}
});
async function boot(){
  try{
    const res=await fetch(assetRoot+'library/index.json',{cache:'no-cache'});
    if(!res.ok)throw Error(String(res.status));
    models=await res.json();
    for(const model of models)
      model.scenes=model.scenes.map(set=>shotIndex(set)+1).sort((a,b)=>a-b);
    render();route();
    window.addEventListener('hashchange',route);
  }catch(err){console.error(err);$('message').textContent='素材目录读取失败，请刷新重试'}
}
void boot();
