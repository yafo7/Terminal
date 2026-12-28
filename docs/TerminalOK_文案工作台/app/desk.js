'use strict';
const $ = (sel, parent=document)=>parent.querySelector(sel);
const $$ = (sel, parent=document)=>Array.from(parent.querySelectorAll(sel));
const icons = {
  grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  menu:'<path d="M3 6h18M3 12h18M3 18h18"/>',
  command:'<rect x="2" y="4" width="20" height="16" rx="3"/><path d="m6 9 3 3-3 3m6 0h5"/>',
  play:'<path d="M5 5v14a1 1 0 0 0 1.5 1l13-7a1 1 0 0 0 0-2l-13-7A1 1 0 0 0 5 5Z"/>',
  list:'<path d="M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1"/>',
  write:'<path d="M4 16 16 4a2.8 2.8 0 0 1 4 4L8 20l-5 1 1-5Zm9-9 4 4M13 21h8"/>',
  book:'<path d="M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5Q16 3 12 6v14Z"/>',
  folder:'<path d="M3 5a1 1 0 0 1 1-1h5l2.5 3H20a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z"/><path d="M4 10h16"/>',
  music:'<path d="M9 17V6l11-3v12M9 10l11-3"/><ellipse cx="6" cy="17.5" rx="3" ry="2.5"/><ellipse cx="17" cy="15.5" rx="3" ry="2.5"/>',
  wave:'<path d="M3 10v4m4-9v14m5-16v18m5-14v10m4-8v6"/>',
  search:'<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/>',
  out:'<path d="M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4"/>',
  up:'<path d="M12 15V3m-5 5 5-5 5 5M4 15v4q0 2 2 2h12q2 0 2-2v-4"/>',
  check:'<path d="m4 12 5 5L20 6"/>',
  saved:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  x:'<path d="m6 6 12 12M18 6 6 18"/>',
  image:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="9.5" r="1.6"/><path d="m21 15-5-5L6 20"/>',
  pin:'<path d="M19.5 10c0 5-7.5 11-7.5 11S4.5 15 4.5 10a7.5 7.5 0 0 1 15 0Z"/><circle cx="12" cy="10" r="2.4"/>',
  back:'<path d="m14.5 5-7 7 7 7"/>',
  next:'<path d="m9.5 5 7 7-7 7"/>',
  down:'<path d="m6 9 6 6 6-6"/>',
  focus:'<path d="M8 4H4v4m12-4h4v4M4 16v4h4m8 0h4v-4"/>',
  shrink:'<path d="M4 8h4V4m8 0v4h4M4 16h4v4m8 0v-4h4"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  dot:'<circle cx="12" cy="12" r="8" stroke-dasharray="3 4"/>',
  link:'<path d="M10 13a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2m2 6a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l2-2"/>',
  restore:'<path d="M3 11a9 9 0 1 1 3 8M3 4v7h7"/>',
  file:'<path d="M5 3h9l5 5v13H5V3Zm9 0v5h5M8 12h8m-8 4h6"/>',
  plus:'<path d="M12 4v16M4 12h16"/>'
};
const ico = (name,size=17)=>'<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">'+icons[name]+'</svg>';
$$('[data-ico]').forEach(el=>el.innerHTML=ico(el.dataset.ico));
const esc = val=>String(val??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const attr = val=>esc(val).replace(/\n/g,'&#10;');
const iconBtn = (action,icon,label,extra='')=>'<button class="onlyIcon" data-do="'+action+'" title="'+attr(label)+'" aria-label="'+attr(label)+'" '+extra+'>'+ico(icon)+'</button>';
const fmt = n=>Number(n).toLocaleString('zh-CN');
const size = bytes=>bytes>1048576?(bytes/1048576).toFixed(1)+' MB':Math.max(1,Math.round(bytes/1024))+' KB';
const len = text=>Array.from(text.replace(/\s/g,'')).length;
const tiers={P0:'主线解谜',P1:'引导与世界观',P2:'彩蛋与氛围',P3:'其他文案'};
const kinds={all:'全部文案',workshop:'1228 引导',intro:'开场教学',room:'Room 交互',lab:'Lab 交互',studio:'画室交互',captions:'中文字幕',global:'通用与待定',media:'音视频',fx:'音效索引',dir:'场景目录'};
const scripts=['workshop','intro','room','lab','studio','captions'];
const viewNames={scene:['image','场景'],list:['list','清单'],flow:['write','连写']};
let db, map, copies, drafts, delivery, sceneIds, visible=[],current='', route='all', view='scene', pic='01', pin=-1;
let query='',tier='',category='',state='',focus=false, libraryId='', libraryQuery='', timer, showOriginal=false, toastTimer;
const dirty=new Set(), sending=new Set(), pending=new Map(), conflicts=new Map(), errors=new Map();
const field = (k,f)=>drafts[k]?.fields?.[f]??map.get(k)[f]??'';
const status = k=>field(k,'state');
const done = k=>db.done.includes(status(k));
const isBlank = k=>!done(k)&&!field(k,'body').trim();
const rendered = body=>body.replace(/\{\{(\w+)\}\}/g,(s,n)=>db.params[n]??s);
const words = s=>s.toLowerCase().trim().split(/\s+/).filter(Boolean);
const label = k=>k.startsWith('目录/')?'目录':k.startsWith('档/')?k.split('/')[1]:k.startsWith('页/Studio/diary/')?'日记':k.startsWith('页/')?'书'+k.split('/').pop().split('.')[0]:k.replace(/^音盘/,'盘');
const resultBody = k=>status(k)==='决定留空'?'':status(k)==='沿用现稿'?map.get(k).body:field(k,'body');
const hasScene = id=>sceneIds.includes(id);
const single = ()=>['media','fx','dir'].includes(route);
const hasGrid = ()=>['02','05'].includes(pic);
const routeName = ()=>hasScene(route)?route+' '+db.scenes[route]:kinds[route];
const panel = $('#editor'),listBox=$('#rows'),modal=$('#modal');
function say(message){
  $('#toast').textContent=message; $('#toast').classList.add('on');
  clearTimeout(toastTimer); toastTimer=setTimeout(()=>$('#toast').classList.remove('on'),3300);
}
function modalOpen(html,cls=''){
  modal.className=cls; modal.innerHTML=html;
  if(!modal.open)modal.showModal();
}
function modalTop(title){return '<div class="modalTop"><h2>'+esc(title)+'</h2>'+iconBtn('close','x','关闭')+'</div>'}
function ask(title,why,action,button){
  modalOpen(modalTop(title)+'<div class="modalBody">'+esc(why)+'</div><div class="actions"><button class="btn" data-do="close">取消</button><button class="btn dark" data-do="'+action+'">'+esc(button)+'</button></div>');
}
function localKey(k){return 'tok:pending:'+k}
function persist(k){
  try{localStorage.setItem(localKey(k),JSON.stringify(drafts[k]))}catch{}
}
function unstage(k){
  try{localStorage.removeItem(localKey(k))}catch{}
}
async function post(url,data,opts={}){
  const res=await fetch(url,{method:'POST',body:JSON.stringify(data),headers:{'Content-Type':'application/json','X-Desk':db.token},...opts});
  const result=await res.json();
  if(!res.ok&&res.status!==409)throw new Error(result.error||'保存失败');
  return {code:res.status,result};
}
function saveBadge(){
  const b=$('#saved'),issue=conflicts.size||errors.size, busy=dirty.size||sending.size;
  b.className=issue?'bad':'';
  b.innerHTML=ico(issue?'dot':busy?'clock':'saved',16)+'<span>'+(conflicts.size?'版本冲突':errors.size?'保存失败 · 重试':busy?'正在保存':'已保存到本地')+'</span>';
  b.title=issue?Array.from(errors.values())[0]||'核对两个窗口的修改':'自动保存到 工作台数据/文案.json · Ctrl S';
}
function update(k,f,value){
  const item=map.get(k);
  if(field(k,f)===value)return;
  const record=drafts[k]??={rev:0,fields:{}};
  if(value===(item[f]??''))delete record.fields[f];else record.fields[f]=value;
  if(f==='body'||f==='segment'){
    record.fields.state='写作中';
    if(f==='body'&&value===item.body&&!record.fields.segment)delete record.fields.state;
  }else if(f==='note'&&value.trim()&&isBlank(k)&&status(k)==='待决定')record.fields.state='构思中';
  mark(k);
}
function mark(k){
  dirty.add(k); persist(k); errors.delete(k); saveBadge();
  clearTimeout(pending.get(k));pending.set(k,setTimeout(()=>save(k),480));
  paintStatus(k);
}
async function save(k){
  clearTimeout(pending.get(k)); pending.delete(k);
  if(!dirty.has(k)||sending.has(k)||conflicts.has(k))return;
  sending.add(k);
  const sent=JSON.stringify(drafts[k].fields);
  try{
    const {code,result}=await post('/api/save',{id:k,rev:drafts[k].rev,fields:JSON.parse(sent)});
    if(code===409){ conflicts.set(k,result); say('另一窗口改过这条。点击顶部“版本冲突”核对。');return }
    drafts[k].rev=result.rev; drafts[k].updated=result.updated;
    if(sent===JSON.stringify(drafts[k].fields)){dirty.delete(k);unstage(k)}
    else persist(k);
    errors.delete(k);
  }catch(e){errors.set(k,e.message);say('未写入磁盘，草稿暂存在本页。'+e.message)}
  finally{
    sending.delete(k);saveBadge();
    if(dirty.has(k)&&!conflicts.has(k)&&!errors.has(k))setTimeout(()=>save(k),30);
  }
}
async function flush(){
  await Promise.all([...dirty].map(save));
  for(let i=0;i<60&&sending.size;i++)await new Promise(resolve=>setTimeout(resolve,40));
  return !dirty.size&&!sending.size;
}
function conflict(){
  const k=conflicts.keys().next().value;
  const remote=conflicts.get(k);
  const sample=fields=>['body','state','note','place','segment','duration','license'].map(f=>fields[f]??map.get(k)[f]).filter(Boolean).join('\n\n');
  modalOpen(modalTop('核对版本 · '+map.get(k).title)+'<div class="versions"><div><b>此窗口</b><pre>'+esc(sample(drafts[k].fields))+'</pre></div><div><b>磁盘中的新版</b><pre>'+esc(sample(remote.fields))+'</pre></div></div><div class="actions"><button class="btn" data-do="remote">使用磁盘版</button><button class="btn dark" data-do="mine">保留此窗口</button></div>','wide');
}
function eligible(k,mode){
  if(!mode)return true;
  if(mode==='empty')return map.get(k).kind==='copy'&&isBlank(k);
  if(mode==='open')return !done(k);
  if(mode==='done')return done(k);
  if(mode==='draft')return ['写作中','构思中'].includes(status(k));
  if(mode==='review')return ['待核定','待审听'].includes(status(k));
  if(mode==='todo')return ['待决定','待选材','待写'].includes(status(k));
  if(mode==='edited')return !!Object.keys(drafts[k]?.fields||{}).length;
  if(mode==='ready')return !!delivery[k];
  return status(k)===mode;
}
function groupList(group){
  if(group==='intro')return db.tutorial.map(k=>map.get(k));
  if(group==='room')return db.room.map(k=>map.get(k));
  if(['workshop','lab','studio','captions'].includes(group))return db[group].map(k=>map.get(k));
  if(group==='global')return copies.filter(r=>!r.scenes.length);
  if(group==='dir')return db.directories.map(k=>map.get(k));
  if(group==='media'||group==='fx')return db.items.filter(r=>r.kind===group);
  if(hasScene(group))return copies.filter(r=>r.scenes.includes(group));
  return copies;
}
function matched(){
  let rows=groupList(route);
  if(pin>=0){
    const keys=db.pins[pic][pin][3].split(' ');
    rows=keys.map(k=>map.get(k)).filter(Boolean);
  }
  if(query){
    const tokens=words(query);
    rows=db.items.filter(r=>{
      const blob=[r.id,r.type,r.file,r.title,r.trigger,r.category,r.scene,r.detail,r.listing,r.source,r.directory,r.body,rendered(field(r.id,'body')),field(r.id,'note'),field(r.id,'place'),field(r.id,'segment')].join(' ').toLowerCase();
      return tokens.every(s=>blob.includes(s));
    });
  }
  return rows;
}
function rowFilter(r){
  return (!tier||r.tier===tier)&&(!category||r.category===category)&&eligible(r.id,state);
}
function opt(value,text,selected){return '<option value="'+attr(value)+'"'+(value===selected?' selected':'')+'>'+esc(text)+'</option>'}
function select(key,title,selected,choices){
  return '<label class="select'+(selected?' set':'')+'"><select data-filter="'+key+'" aria-label="'+title+'">'+opt('',title,selected)+choices.map(x=>opt(x[0],x[1],selected)).join('')+'</select>'+ico('down',13)+'</label>';
}
function navLine(id,icon,cap){
  const title=cap||kinds[id];
  return '<button data-group="'+id+'" class="navline '+(route===id&&!query?'chosen':'')+'" aria-label="'+esc(title)+'">'+(icon?ico(icon):'<img alt="" src="/asset/scene/'+id+'/thumb"><small>'+id+'</small>')+'<span>'+title+'</span><em>'+groupList(id).length+'</em></button>';
}
function nav(){
  $('#routes').innerHTML='<section>'+navLine('all','grid')+navLine('workshop','play')+navLine('intro','play')+navLine('room','command')+navLine('lab','command')+navLine('studio','command')+navLine('captions','play')+navLine('global','command')+'</section><section><h3>按场景</h3>'+
    sceneIds.map(s=>navLine(s,null,db.scenes[s])).join('')+'</section><section><h3>文件与素材</h3>'+
    navLine('dir','folder')+navLine('media','music')+navLine('fx','wave')+
    '<button data-do="library" class="navline">'+ico('book')+'<span>选稿库</span><em>'+db.sources.length+'</em></button></section>';
  progress();
}
function progress(){
  const n=copies.filter(r=>done(r.id)).length;
  $('#progress').innerHTML='<div><span>文案已确认</span><b>'+n+' <i>/ '+copies.length+'</i></b></div><progress value="'+n+'" max="'+copies.length+'"></progress>';
}
function scope(){
  $('#crumb').innerHTML='<h1>'+esc(query?'搜索结果':routeName())+'</h1><span>'+visible.length+' 处</span>';
  $('#workspace').className=view+(focus?' focused':'');
  $('#viewmode').innerHTML=Object.entries(viewNames).filter(([v])=>v!=='scene'||!single()||route==='dir').map(([v,[icon,text]])=>'<button data-view="'+v+'" aria-pressed="'+(view===v)+'">'+ico(icon,15)+text+'</button>').join('');
  title();
}
function title(){
  const title=$('#viewtitle');
  if(view==='scene'){
    title.innerHTML='<span class="sceneNo">'+pic+'</span><b>'+db.scenes[pic]+'</b>'+
      (pin>=0?'<button class="pinTag" data-do="unpin">'+esc(db.pins[pic][pin][0])+ico('x',13)+'</button>':'')+
      (hasGrid()&&pin===-1?'<button class="gridToggle" data-do="grid">'+ico('grid',13)+(route==='dir'?'看道具':pic==='02'?'看柜格':'看书格')+'</button>':'')+
      '<div class="shift">'+iconBtn('prevpic','back','上一个场景')+iconBtn('nextpic','next','下一个场景')+'</div>';
  }else title.innerHTML='<b>'+esc(query?'全部匹配':pin>=0?db.pins[pic][pin][0]:routeName())+'</b>'+(pin>=0?iconBtn('unpin','x','清除道具筛选'):'')+'<small>'+visible.length+' 处</small>';
}
function scene(){
  const photo=$('#photo');
  if(view!=='scene'){photo.replaceChildren();return}
  title();
  if(photo.dataset.id!==pic||!photo.children.length){
    photo.dataset.id=pic;
    photo.style.setProperty('--bg','url("/asset/scene/'+pic+'/main")');
    photo.innerHTML='<div class="still"><img alt="'+db.scenes[pic]+'" src="/asset/scene/'+pic+'/main"><div id="points"></div></div>';
  }
  if(route==='dir'&&hasGrid()){
    $('#points').innerHTML=cellMap();
    return;
  }
  $('#points').innerHTML=db.pins[pic].map(([name,x,y,keys],i)=>{
    const here=pin===i||(pin===-1&&keys.split(' ').includes(current));
    return '<button data-pin="'+i+'" style="left:'+x+'%;top:'+y+'%" class="marker '+(here?'here ':'')+(x<26?'east':x>70?'west':'')+'" aria-label="'+esc(name)+'，'+keys.split(' ').length+' 处" aria-pressed="'+(pin===i)+'"><i></i><span>'+esc(name)+'</span></button>';
  }).join('');
}
function neighbor(dir){
  const next=sceneIds[(sceneIds.indexOf(pic)+sceneIds.length+dir)%sceneIds.length];
  if(route!=='dir')return browse(next);
  reset();pic=next;
  render(db.directories.find(k=>map.get(k).scenes.includes(pic)));
}
function cellMap(){
  const shelf=pic==='05', centers=shelf?[10,23.3,36.9,49.9,63.5,77.3,90.3]:[19.7,32.4,67.3,80.3];
  const levels=shelf?[20.3,36.4,50.4,60.6,68.7,76.4,85,94]:[21.5,37,52,67,82.5];
  const cells=db.directories.map(k=>map.get(k)).filter(r=>r.scenes.includes(pic));
  return cells.map(r=>{
    const loc=r.directory.match(shelf?/^Lab:\/bookshelf\/x(\d+)-y(\d+)\/$/:/^Room:\/fileroom\/cb(\d+)-(\d+)\/$/);
    if(!loc)return '';
    const x=+loc[1],y=+loc[2];
    const opened=map.get(current)?.directory?.startsWith(r.directory);
    const populated=r.listing!=='初始为空'||status(r.id)!=='自动生成'||copies.some(v=>v.custom&&v.detail?.startsWith(r.directory));
    return '<button class="mapCell '+(shelf?'bookCell ':'')+(opened?'openCell ':populated?'usedCell ':'')+'" data-cell="'+attr(r.id)+'" style="left:'+centers[x-1]+'%;top:'+levels[y-1]+'%" title="'+attr(r.directory+' · '+r.listing.replace(/\n/g,' / '))+'" aria-label="'+attr(r.directory)+'">'+x+'-'+y+'</button>';
  }).join('');
}
function directoryDetails(r){
  const kids=db.directories.map(k=>map.get(k)).filter(it=>it.directory.startsWith(r.directory)&&it.id!==r.id&&!it.directory.slice(r.directory.length,-1).includes('/'));
  const user=copies.filter(it=>it.custom&&it.detail?.startsWith(r.directory));
  const files=r.links.filter(k=>map.get(k)?.source?.startsWith('docs/example/')&&
    (r.listing||'').includes(k)).map(chip).join('');
  const links=kids.map(it=>'<button class="chip" data-jump="'+attr(it.id)+'">'+esc(it.directory.slice(r.directory.length))+'</button>').join('');
  const contents=links+files+user.map(it=>chip(it.id)).join('');
  const listing=r.listing&&!r.listing.includes('逐项见下方')&&r.listing!=='初始为空'?r.listing:'';
  return '<div class="dirSummary"><div class="writeheader"><b>目录内容</b><button class="quiet actions" data-do="here">'+ico('plus',14)+'在这里新增文案</button></div>'+
   (contents?'<div class="children">'+contents+'</div>':'')+
   (listing?(contents?'<details><summary>查看文件清单</summary><pre>'+esc(listing)+'</pre></details>':'<pre>'+esc(listing)+'</pre>'):!contents?'<small>初始为空</small>':'')+'</div>';
}
function newSlot(here=false){
  const cur=map.get(current);
  const place=here?cur?.directory||'':'';
  const s=here?cur.scene:hasScene(route)?route+' '+db.scenes[route]:'待定';
  const locations=db.directories.map(k=>map.get(k).directory);
  const categories=['文本','引导','操作系统','场景说明','配音','彩蛋','媒体'];
  modalOpen(modalTop('新增文案位置')+'<div class="addBody"><label class="subfield">标题<input id="newTitle" type="text" maxlength="120" placeholder="给这个位置起名" autocomplete="off"></label>'+
   '<div class="subfields"><label class="subfield">层级<select id="newTier">'+Object.entries(tiers).map(([k,n])=>opt(k,k+' '+n,tier||'P3')).join('')+'</select></label>'+
   '<label class="subfield">类别<select id="newCategory">'+categories.map(c=>opt(c,c,category||'文本')).join('')+'</select></label></div>'+
   '<label class="subfield">场景<select id="newScene">'+['待定','通用',...sceneIds.map(k=>k+' '+db.scenes[k])].map(v=>opt(v,v,s)).join('')+'</select></label>'+
   '<label class="subfield">位置或文件路径<input type="text" id="newPlace" list="places" maxlength="256" placeholder="选填" value="'+attr(place)+'"><datalist id="places">'+locations.map(p=>opt(p,p,'')).join('')+'</datalist></label>'+
   '<label class="subfield">触发条件<input type="text" id="newTrigger" maxlength="256" placeholder="选填"></label><small>保存在工作台，导出时一并交接。</small><div id="addError"></div></div>'+
   '<div class="actions"><button class="btn" data-do="close">取消</button><button class="btn dark" data-do="create">创建并写作</button></div>');
  $('#newTitle').focus();
}
async function createSlot(){
  const title=$('#newTitle').value.trim();
  if(!title){$('#newTitle').focus();$('#addError').textContent='请输入标题';return}
  const btn=$('[data-do="create"]');btn.disabled=true;
  try{
    const payload={title,tier:$('#newTier').value,category:$('#newCategory').value,scene:$('#newScene').value,detail:$('#newPlace').value,trigger:$('#newTrigger').value};
    const {result}=await post('/api/new',payload);
    const r=result.item;
    drafts[r.id]=result.record;
    map.set(r.id,r);db.items.push(r);copies.push(r);
    copies.sort((a,b)=>a.tier.localeCompare(b.tier));
    modal.close();reset();route=r.scenes[0]||'global';view=r.scenes.length?'scene':'list';
    render(r.id);$('#desk').classList.add('mobileEdit');$('#body').focus();
  }catch(e){if($('#addError'))$('#addError').textContent=e.message;btn.disabled=false}
}
function controls(){
  const pool=matched();
  const cats=[...new Set(pool.map(r=>r.category))];
  const isMedia=route==='media'&&!query;
  const states=[['open','未确认'],['review','待核定 / 审听'],['todo','待决定 / 选材'],['draft','写作中 / 构思'],['done','已确认'],['edited','改过的'],['决定留空','决定留空']];
  if(isMedia)states.push(['ready','已交付文件']);
  if(route==='dir')states.push(['自动生成','自动生成']);
  const blanks=pool.filter(blankWithinFilters).length;
  const details=(!single()||query||isMedia?select('tier','层级',tier,Object.entries(tiers).map(([k,v])=>[k,k+' '+v])):'')+
    (cats.length>1?select('category','类别',category,cats.map(c=>[c,c])):'')+
    select('state','状态',state==='empty'?'':state,states);
  $('#filterbar').innerHTML='<div class="filters">'+details+'</div>'+
    ((state&&state!=='empty')||category||tier||query?'<button data-do="reset" class="quiet">'+ico('x',14)+'清除</button>':'')+
    (!single()||query?'<button class="blankFilter" data-do="empty" aria-pressed="'+(state==='empty')+'">'+ico('dot',15)+'空白 <span id="blanks">'+blanks+'</span></button>':'');
}
function blankWithinFilters(r){
  return r.kind==='copy'&&isBlank(r.id)&&(!tier||r.tier===tier)&&(!category||r.category===category);
}
function describe(k){
  const s=status(k);
  if(s==='决定留空')return ['kept','已留空'];
  if(done(k))return ['ok',s==='沿用现稿'?'已沿用':s];
  if(s==='自动生成')return ['soft','自动生成'];
  if(s==='构思中'||s==='写作中')return ['writing',s];
  const r=map.get(k);
  if(isBlank(k)&&r.kind==='copy')return ['blank','待填写'];
  return ['soft',s];
}
function dot(k){
  const [cl,t]=describe(k);
  return '<span class="status '+cl+'">'+t+'</span>';
}
function noteFor(r){
  if(r.kind==='media')return r.trigger+(delivery[r.id]?' · 已有交付文件':'');
  if(r.kind==='fx')return r.category+' · '+r.seconds+' s';
  if(r.directory)return r.kind==='dir'?(r.listing||'ls').replace(/\n/g,' · '):'ls  '+r.directory;
  if(r.id.startsWith('教'))return r.detail;
  if(r.detail?.match(/^[A-Za-z]+:\//))return r.detail;
  if(r.title===r.trigger)return r.type+(r.detail?' · '+r.detail:'');
  return rendered(r.trigger);
}
function row(r){
  const k=r.id;
  const snippet=view==='list'&&r.kind==='copy'?rendered(resultBody(k)).trim().replace(/\s+/g,' ').slice(0,110):'';
  const where=r.scene==='三间房'?'通用':r.scene.replace(/0[1-6] /g,'').replace(/ \/ /g,' · ');
  const cls=hasScene(route)||scripts.includes(route);
  return '<button class="row'+(current===k?' active':'')+'" data-id="'+attr(k)+'" aria-current="'+(current===k)+'">'+
    '<span class="id">'+esc(label(k))+'</span><span class="rowTitle"><b>'+esc(r.title)+'</b><small>'+esc(snippet||noteFor(r))+'</small></span>'+
    '<span class="location">'+esc(cls?r.type:where)+'</span><span class="priority '+r.tier+'">'+(r.tier||'')+'</span>'+dot(k)+'</button>';
}
function selectState(r){
  const k=r.id;
  const choices=Array.from(new Set([r.state,'构思中','写作中','已定稿',...(r.body?['沿用现稿']:[]),'决定留空','已验收',status(k)]));
  return '<label class="select statusSelect"><select data-field="state" data-key="'+attr(k)+'" aria-label="进度">'+
    choices.map(s=>opt(s,s,status(k))).join('')+'</select>'+ico('down',14)+'</label>';
}
function area(r,key,placeholder,lines=3,extra=''){
  return '<textarea class="'+(key==='body'?'manuscript':'aux')+'" rows="'+lines+'" spellcheck="false" data-key="'+attr(r.id)+'" data-field="'+key+'" aria-label="'+attr(r.title+(key==='body'?'正文':placeholder))+'" placeholder="'+attr(placeholder)+'" '+extra+'>'+esc(field(r.id,key)).replace(/^\n/,'&#10;')+'</textarea>';
}
function flowRow(r){
  const k=attr(r.id);
  return '<article data-flow="'+k+'"><div class="flowMeta"><span class="id">'+esc(label(r.id))+'</span>'+dot(r.id)+'<h3>'+esc(r.title)+'</h3><p>'+esc(r.scene+' · '+r.type)+'</p><small>'+esc(noteFor(r))+'</small></div>'+
    '<div class="flowCopy">'+area(r,'body',hint(r),3)+'<div class="flowBottom"><span class="length">'+len(field(r.id,'body'))+' 字</span>'+
    selectState(r)+'<button class="quiet" data-jump="'+k+'">详情 '+ico('next',13)+'</button></div></div></article>';
}
function fitArea(a){
  a.style.height='auto';a.style.height=Math.min(700,Math.max(98,a.scrollHeight+5))+'px';
}
function list(keepScroll=false){
  const before=listBox.scrollTop;
  listBox.innerHTML=visible.length?visible.map(view==='flow'?flowRow:row).join(''):
    '<div class="empty">'+ico('search',28)+'<b>没有匹配的条目</b><button class="btn" data-do="reset">清除筛选</button></div>';
  if(view==='flow')$$('textarea',listBox).forEach(fitArea);
  listBox.scrollTop=keepScroll?before:0;
}
function chip(k){
  return '<button data-jump="'+attr(k)+'" class="chip"><span>'+esc(label(k))+'</span>'+esc(map.get(k).title)+'</button>';
}
function heading(r){
  return '<div class="articleBar"><button class="mobile onlyIcon" data-do="backlist" aria-label="回到清单">'+ico('back')+'</button>'+
    '<span class="id">'+esc(label(r.id))+'</span><span class="type">'+esc(r.type)+'</span>'+
    (r.tier?'<span class="tier '+r.tier+'">'+r.tier+' '+tiers[r.tier]+'</span>':'')+'<div class="actions">'+
    iconBtn('previous','back','上一条 · Alt ↑',r===visible[0]?'disabled':'')+iconBtn('next','next','下一条 · Alt ↓',r===visible.at(-1)?'disabled':'')+
    iconBtn('focus',focus?'shrink':'focus',focus?'退出专注':'专注写作')+'</div></div>';
}
function listen(key,url,name){
  return '<div class="player"><div><span>'+esc(name)+'</span></div><'+(name.endsWith('.mp4')?'video':'audio')+
    ' controls preload="metadata" aria-label="'+attr(name)+'" src="'+url+encodeURIComponent(key)+'"></'+(name.endsWith('.mp4')?'video':'audio')+'></div>';
}
function mediaBox(r){
  let h='';
  if(r.voice){
    for(const clip of r.voice){
      const media=db.items.find(x=>x.file===clip.file);
      if(media)h+=listen(media.id,delivery[media.id]?'/delivery/':'/asset/listen/',clip.label+' · '+clip.file+' / '+clip.seconds+' s');
    }
  }
  if(r.listen){
    const name=(r.kind==='media'&&r.listen!==r.file?'共用试听 · ':'现版试听 · ')+r.listen+(r.seconds?' / '+r.seconds+' s':'');
    h+=listen(r.id,'/asset/listen/',name);
  }
  if(r.kind!=='media')return h;
  const file=delivery[r.id];
  if(file)h+=listen(r.id,'/delivery/','交付版 · '+file.name);
  const ext=r.file.slice(-4);
  h+='<label class="deliver" id="deliver">'+ico('up',18)+'<span>'+(file?'替换文件 · '+size(file.bytes):'选择或拖入 '+ext+' 文件')+
    '<small>'+esc(r.dest)+'</small></span><input type="file" id="upload" accept="'+ext+'"></label>';
  return h;
}
function hint(r){
  if(r.kind==='media')return '制作要求、时间点或音视频内容…';
  if(r.kind==='fx')return '记录试听意见…';
  if(r.id.startsWith('盘'))return '填写显示名称…';
  return '在这里写正文…';
}
function subfield(r,f,title,placeholder){
  return '<label class="subfield">'+title+'<input type="text" data-key="'+attr(r.id)+'" data-field="'+f+'" placeholder="'+attr(placeholder)+'" value="'+attr(field(r.id,f))+'"></label>';
}
function extraFields(r){
  let extra='';
  if(r.kind==='media'){
    extra+='<div class="subfields">'+subfield(r,'duration','目标时长','秒')+subfield(r,'license','来源与授权','来源或授权信息')+'</div>';
  }
  if(r.id==='终02')extra+=subfield(r,'place','放置位置','场景或文件路径');
  if(r.voice)extra+='<section class="auxbox"><h4>配音分段与核听</h4>'+area(r,'segment','记录分段位置、口播和字幕差异…')+'</section>';
  return extra;
}
function proof(r){
  const raw=rendered(resultBody(r.id));
  const plain=r.id.startsWith('页')||r.id.startsWith('档/')||r.id.startsWith('界')||r.id.startsWith('猫')||r.id.startsWith('盘')||r.id==='终04'||r.id==='终02';
  if(plain)return {content:esc(raw),caption:r.scene,screen:'plain'};
  let text=raw,guide='';
  const scene=hasScene(pic)&&r.scenes.includes(pic)?pic:r.scenes[0]||pic;
  const screen=scene==='06'?'Studio':['03','04','05'].includes(scene)?'Lab':'Room';
  let cwd=r.directory||r.detail?.match(/^(\w+:\/.*\/)[^/]+$/)?.[1]||({
    '02':'Room:/fileroom','04':'Lab:/workbench','05':'Lab:/bookshelf'
  }[scene]||screen+':/');
  if(!cwd.endsWith(':/'))cwd=cwd.replace(/\/$/,'');
  if(r.id.startsWith('教')){
    const [heading,...info]=raw.split('\n');
    const choices=r.detail.split(/\s+或者\s+/);
    const width=Math.max(...choices.map(c=>c.length));
    guide=choices.map(cmd=>'> '+cmd.padEnd(width+4)+'[Enter]').join('\n');
    text=[...info,heading].filter(Boolean).join('\n');
  }
  const {cols,capacity,rows,guideRows,pages}=DeskProof.layout(screen,cwd,text,guide,r.kind!=='dir');
  const summary=cols+' 格 · '+rows.length+' 行'+(pages>1?' · '+pages+' 页':'');
  let content=rows.map((line,i)=>{
    const boundary=pages>1&&((i+1)%capacity===0||i+1===rows.length);
    return esc(line)+(boundary?'<span class="fold">'+Math.ceil((i+1)/capacity)+'/'+pages+'</span>':'');
  }).join('\n');
  if(guideRows.length)content+=(content?'\n':'')+'<span class="prompt">'+esc(guideRows.join('\n'))+'</span>';
  return {content,caption:summary,screen};
}
function paintPreview(r){
  const live=$('#live');
  if(!live)return;
  const {content,caption,screen}=proof(r);
  live.innerHTML=(content||'<span class="faded">—</span>')+'<i></i>';
  live.closest('.terminal').dataset.screen=screen;
  $('#proofSize').textContent=caption;
}
function preview(r){
  if(r.kind==='media'||r.kind==='fx')return '';
  return '<div class="terminal"><div class="terminalHeader"><span><i></i>文字预览</span><small id="proofSize"></small></div><pre id="live"></pre></div>';
}
function params(r){
  const tokens=[...new Set(r.body.match(/\{\{\w+\}\}|\$\{[^}]+\}/g)||[])];
  return tokens.map(t=>'<button class="token '+(field(r.id,'body').includes(t)?'':'missing')+'" data-token="'+attr(t)+'" title="插入变量">'+esc(t)+(rendered(t)!==t?' = '+esc(rendered(t)):'')+'</button>').join('');
}
function references(r){
  const check=r.check?'<p class="checks">'+esc(r.check)+'</p>':'';
  return '<section class="auxbox"><h4>构思与备注</h4>'+area(r,'note','只给自己看的想法，不进入游戏…',2)+'</section>'+
    (r.links?.length?'<section class="related"><h4>'+ico('link',15)+'关联位置</h4><div>'+r.links.map(chip).join('')+'</div></section>':'')+
    '<div class="source">'+check+'<small>工程位置</small><code>'+esc(r.source)+'</code></div>';
}
function writePanel(){
  showOriginal=false;
  if(view==='flow'){panel.replaceChildren();return}
  if(!current){
    focus=false;panel.innerHTML='<div class="empty">'+ico('write',28)+'<b>选择条目开始写作</b></div>';return;
  }
  const r=map.get(current);
  const meta=[r.scene,r.trigger===r.title?'':rendered(r.trigger)].filter(Boolean).map(esc).join('<span> / </span>');
  const detail=r.detail&&r.detail!==r.trigger?'<small class="context">'+esc(r.detail)+'</small>':'';
  const title=r.kind==='media'?(r.template?'分段稿':'制作要求'):r.kind==='fx'?'试听意见':r.id.startsWith('盘')?'显示名称':'正文';
  panel.innerHTML=heading(r)+'<div class="editorBody"><div class="editorHeading"><h2>'+esc(r.title)+'</h2><div class="trigger">'+meta+detail+'</div></div>'+
    (r.directory?directoryDetails(r):'')+mediaBox(r)+'<section class="writebox"><div class="writeheader"><h4>'+title+'</h4><span id="length"></span><div class="actions">'+
    '<button class="quiet" data-do="original">'+ico('restore',14)+'对照原稿</button><button class="quiet" data-do="library">'+ico('book',15)+'选稿</button></div></div>'+
    '<div id="original" hidden><pre>'+esc(r.body||'原稿为空')+'</pre><button class="quiet" data-do="revert">恢复原稿</button></div>'+
    area(r,'body',hint(r),r.body.length>450||r.kind==='media'?12:6,'id="body"')+
    '<div id="tokens">'+params(r)+'</div><div id="notice"></div></section>'+extraFields(r)+preview(r)+references(r)+'</div>'+
    '<footer>'+selectState(r)+'<span class="grow"></span><button class="btn dark" data-do="confirm" id="confirm"></button></footer>';
  metrics();
}
function metrics(){
  if(!current||!$('#body'))return;
  const r=map.get(current);
  $('#length').textContent=fmt(len(field(current,'body')))+' 字';
  paintPreview(r);
  $('#tokens').innerHTML=params(r);
  const s=status(current);
  $('#notice').textContent=s==='决定留空'?'交付时留空，保留本页草稿。':s==='沿用现稿'?'交付时采用原稿，修改正文后自动回到写作中。':$('.missing',$('#tokens'))?'有变量尚未放回正文。':'';
  $('#confirm').innerHTML=done(current)?ico('write',15)+'继续编辑':ico('check',16)+(r.kind==='fx'?'确认试听':'确认定稿');
}
function paintStatus(k){
  const rowEl=$$('[data-id]',listBox).find(el=>el.dataset.id===k);
  const flow=$$('[data-flow]',listBox).find(el=>el.dataset.flow===k);
  if(rowEl||flow)$('.status',rowEl||flow).outerHTML=dot(k);
  if(rowEl&&view==='list'&&map.get(k).kind==='copy')$('.rowTitle small',rowEl).textContent=rendered(resultBody(k)).trim().replace(/\s+/g,' ').slice(0,110)||noteFor(map.get(k));
  if(flow)$('.length',flow).textContent=len(field(k,'body'))+' 字';
  for(const sel of $$('select[data-key]')){
    if(sel.dataset.key!==k)continue;
    if(!Array.from(sel.options).some(o=>o.value===status(k)))sel.add(new Option(status(k),status(k)));
    sel.value=status(k);
  }
  if(k===current)metrics();
  progress();
  if($('#blanks'))$('#blanks').textContent=matched().filter(blankWithinFilters).length;
  remember(k);
}
function setCurrent(k,scroll=false){
  if(current)void save(current);
  current=k;
  const r=map.get(k);
  if(pin===-1&&r?.scenes.length&&!r.scenes.includes(pic))pic=r.scenes[0];
  if(view==='scene')scene();
  for(const el of $$('.row',listBox)){
    const selected=el.dataset.id===k;
    el.classList.toggle('active',selected);
    el.setAttribute('aria-current',String(selected));
    if(scroll&&selected)el.scrollIntoView({block:'nearest'});
  }
  writePanel();
  remember(k);
}
function remember(id=current){
  if(!id||!map.has(id)||query)return;
  try{localStorage.setItem('tok:desk-position',JSON.stringify({id,route,view,pic,pin,tier,state,category}))}catch{}
}
function resume(link){
  let pos={};
  if(!link.size){
    try{pos=JSON.parse(localStorage.getItem('tok:desk-position')||'{}')||{}}catch{}
  }
  const wanted=link.get('section')||pos.route;
  if(hasScene(wanted)||Object.hasOwn(kinds,wanted||''))route=wanted;
  const targetTier=link.get('tier')||pos.tier;
  if(Object.hasOwn(tiers,targetTier||''))tier=targetTier;
  const wantView=link.get('view')||pos.view;
  view=Object.hasOwn(viewNames,wantView||'')?wantView:scripts.includes(route)?'flow':single()&&route!=='dir'||route==='global'?'list':'scene';
  pic=hasScene(pos.pic)?pos.pic:hasScene(route)?route:route==='dir'?'02':'01';
  if(Number.isInteger(pos.pin)&&db.pins[pic][pos.pin])pin=pos.pin;
  state=link.get('state')||pos.state||'';
  category=pos.category||'';
  const target=link.get('id')||pos.id||(route==='dir'?'引04':'');
  if(!link.has('state')&&(!matched().some(rowFilter)||(!link.size&&target&&!matched().some(r=>r.id===target&&rowFilter(r))))){
    state=category='';pin=-1;
  }
  if(target&&map.has(target)&&!matched().some(r=>r.id===target&&rowFilter(r))){
    reset();const kind=map.get(target).kind;
    route=kind==='copy'?'all':kind;
    view=single()?'list':'scene';
  }
  render(target);
}
function render(prefer='',keep=false){
  visible=matched().filter(rowFilter);
  current=visible.some(r=>r.id===prefer)?prefer:visible[0]?.id||'';
  if(pin===-1&&current&&map.get(current).scenes.length&&!map.get(current).scenes.includes(pic))pic=map.get(current).scenes[0];
  if(!current||view==='flow')focus=false;
  nav();scope();scene();controls();list(keep);writePanel();
  if(prefer&&!keep){
    const pick=view==='flow'?$$('article',listBox).find(el=>el.dataset.flow===prefer):$('.active',listBox);
    if(pick)pick.scrollIntoView({block:'nearest'});
  }
  remember();
}
function reset(){
  tier=category=state=query='';$('#q').value='';pin=-1;
}
function browse(target){
  route=target;reset();focus=false;$('#desk').classList.remove('expanded','mobileEdit');
  if(target==='dir'){view='scene';pic='02';render('引04');return}
  if(single())view='list';
  else if(scripts.includes(target))view='flow';
  else if(hasScene(target)||target==='all')view='scene';
  else view='list';
  pic=hasScene(target)?target:'01';
  render();listBox.scrollTop=0;
}
function go(k){
  const item=map.get(k);
  if(!item)return;
  if(!visible.some(r=>r.id===k)){
    reset();
    route=item.kind==='copy'?'all':item.kind;
    view=single()?'list':'scene';
  }else if(view==='flow')view=single()?'list':'scene';
  render(k);
  $('#desk').classList.add('mobileEdit');
}
function hop(n){
  const next=visible[visible.findIndex(r=>r.id===current)+n];
  if(next)setCurrent(next.id,true);
}
function displayLibrary(){
  libraryQuery='';
  const grouped=[...new Set(db.sources.map(x=>x.group))];
  modalOpen(modalTop('选稿库 · '+db.sources.length+' 篇')+
   '<div class="libFilters"><input type="search" placeholder="搜索篇名或原文" id="librarySearch" aria-label="搜索选稿"><select id="libraryGroup" aria-label="稿件来源">'+
   opt('','全部来源','')+grouped.map(x=>opt(x,x,'')).join('')+'</select></div>'+
   '<div class="libraryGrid"><div id="libraryList"></div><div id="libraryPage"></div></div>'+
   '<div class="actions"><span class="insertTarget"></span><button class="btn" data-do="copytext">复制全文</button>'+
   '<button class="btn dark" data-do="insert">插入正文</button></div>','library wide');
  libraryList();
  $('#librarySearch').focus();
}
function libraryList(){
  libraryQuery=$('#librarySearch').value;
  const group=$('#libraryGroup').value;
  const rows=db.sources.filter(x=>(!group||x.group===group)&&words(libraryQuery).every(w=>(x.id+' '+x.title+' '+x.body).toLowerCase().includes(w)));
  if(!rows.some(x=>x.id===libraryId))libraryId=rows[0]?.id||'';
  $('#libraryList').innerHTML=rows.map(r=>'<button data-source="'+r.id+'"><b>'+esc(r.title)+'</b><small>'+esc(r.id)+' · '+esc(r.origin)+' · '+fmt(len(r.body))+' 字</small></button>').join('')||'<p>没有匹配的稿件</p>';
  libraryPage();
}
function libraryPage(){
  const item=db.sources.find(x=>x.id===libraryId);
  $('#libraryPage').innerHTML=item?'<h2>'+esc(item.title)+'</h2><p>'+esc(item.group)+' · '+esc(item.match==='没有匹配'?'未放入现有位置':item.match)+'</p><pre>'+esc(item.body)+'</pre>':'';
  $('#libraryPage').scrollTop=0;
  $$('[data-source]').forEach(b=>b.classList.toggle('active',b.dataset.source===libraryId));
  const ok=current&&view!=='flow'&&item;
  $('.insertTarget').textContent=ok?'插入到 '+label(current)+' · '+map.get(current).title:'';
  $('[data-do="insert"]').disabled=!ok;
  $('[data-do="copytext"]').disabled=!item;
}
function insert(text){
  const el=$('#body');
  if(!el)return;
  el.focus();
  el.setRangeText(text,el.selectionStart,el.selectionEnd,'end');
  update(current,'body',el.value);
}
async function upload(file,chosen){
  const r=map.get(chosen);
  if(!r||r.kind!=='media'||!file)return;
  const ext=r.file.slice(-4).toLowerCase();
  if(!file.name.toLowerCase().endsWith(ext)){say('这个位置需要 '+ext+' 文件');return}
  const last=delivery[chosen];
  if(last&&!window.confirm('替换 '+last.name+' 的交付版？旧文件会保存在「工作台数据/旧媒体」。'))return;
  const area=$('#deliver');
  area.classList.add('pending');area.querySelector('span').textContent='正在保存 '+file.name;
  try{
    const {result}=await post('/api/media/'+encodeURIComponent(chosen),null,{headers:{'X-Desk':db.token,'X-Version':last?.version||'','X-Ext':ext},body:file});
    delivery[chosen]=result;
    if(!done(chosen))update(chosen,'state','已备料');
    say('已存入 '+r.dest);
    if(chosen===current)writePanel();
    list(true);
  }catch(e){say(e.message);if(chosen===current)writePanel()}
}
async function exportNow(){
  if(!await flush()){modal.close();if(conflicts.size)conflict();else say('部分改动尚未保存，请先点顶部重试。');return}
  const b=$('[data-do="exportNow"]');
  if(!b)return;
  b.disabled=true;b.textContent='正在整理…';
  try{
    const {result}=await post('/api/export',{media:$('#withMedia').checked});
    modalOpen(modalTop('交付包已保存')+'<div class="modalBody">工作台目录下的文件已备好。<code>交付包/'+esc(result.name)+'</code>包含已确认稿、工作稿、清单 CSV 和可恢复的草稿数据。</div><div class="actions"><button data-do="close" class="btn">完成</button><a download class="btn dark" href="'+result.url+'">'+ico('out')+'下载副本 · '+size(result.size)+'</a></div>');
  }catch(e){b.disabled=false;b.textContent='重试';say(e.message)}
}
function showExport(){
  const n=copies.filter(r=>done(r.id)).length;
  const media=Object.values(delivery).filter(Boolean);
  const total=media.reduce((sum,x)=>sum+x.bytes,0);
  modalOpen(modalTop('导出工作台')+
   '<div class="modalBody">全部 '+copies.length+' 处文案中已有 '+n+' 处确认。已确认内容和未确认的修改分别存放，保留原编号、路径及备注。<p>压缩包保存在工作台的「交付包」目录，不会修改游戏或原表。</p><label class="checkLine"><input id="withMedia" type="checkbox" '+(media.length?'checked':'disabled')+'>附上交付的音视频文件（'+media.length+' 个'+(total?' · '+size(total):'')+'）</label></div>'+
   '<div class="actions"><button class="btn" data-do="close">取消</button><button class="btn dark" data-do="exportNow">'+ico('out',16)+'生成交付包</button></div>');
}
function setView(v){
  if(view===v)return;
  const anchor=view==='flow'?$$('[data-flow]').find(el=>el.getBoundingClientRect().bottom>listBox.getBoundingClientRect().top+40)?.dataset.flow:current;
  view=v; focus=false; $('#desk').classList.remove('mobileEdit'); render(anchor);
}
function setPin(idx){
  const last=pin;
  reset();pin=last===idx?-1:idx;route=pic;
  render();
}
const actions={
  menu(){ $('#desk').classList.add('expanded') },
  closemenu(){ $('#desk').classList.remove('expanded') },
  backlist(){focus=false;scope();$('#desk').classList.remove('mobileEdit')},
  prevpic(){neighbor(-1)},
  nextpic(){neighbor(1)},
  grid(){
    const s=pic;
    if(route==='dir')return browse(s);
    route='dir';reset();render(s==='02'?'引04':'引06');
  },
  new(){newSlot()},
  here(){newSlot(true)},
  create(){void createSlot()},
  unpin(){pin=-1;render()},
  previous(){hop(-1)},next(){hop(1)},
  focus(){
    focus=!focus;scope();
    const b=$('[data-do="focus"]');
    if(b)b.outerHTML=iconBtn('focus',focus?'shrink':'focus',focus?'退出专注':'专注写作');
    if(focus)$('#body')?.focus();
  },
  async save(){
    if(conflicts.size)return conflict();
    if(await flush())say('已保存到本地 · 工作台数据/文案.json');
    else if(conflicts.size)conflict();
  },
  reset(){reset();render()},
  empty(){
    state=state==='empty'?'':'empty';
    render();
  },
  confirm(){
    if(!current)return;
    const k=current;
    if(!done(k)&&!field(k,'body').trim()&&['copy','dir'].includes(map.get(k).kind)){
      ask('确认留空？','这个位置没有正文。可以标记为决定留空，之后仍能继续编辑。','keepEmpty','决定留空');
      return;
    }
    update(k,'state',done(k)?'写作中':map.get(k).kind==='fx'?'已验收':'已定稿');
    void save(k);
  },
  keepEmpty(){update(current,'state','决定留空');void save(current);modal.close()},
  original(){
    showOriginal=!showOriginal;$('#original').hidden=!showOriginal;
    $('[data-do="original"]').classList.toggle('selected',showOriginal);
  },
  revert(){ask('恢复这条原稿？','仅恢复当前正文和进度，保留你的备注与其他条目。','restore','恢复正文')},
  restore(){
    const item=map.get(current);
    update(current,'body',item.body);update(current,'state',item.state);
    modal.close();writePanel();void save(current);
  },
  library:displayLibrary,
  async copytext(){
    try{await navigator.clipboard.writeText(db.sources.find(x=>x.id===libraryId).body);$('[data-do="copytext"]').textContent='已复制'}
    catch{$('#libraryPage pre').focus();const r=document.createRange();r.selectNodeContents($('#libraryPage pre'));const sel=getSelection();sel.removeAllRanges();sel.addRange(r)}
  },
  insert(){const t=db.sources.find(x=>x.id===libraryId);modal.close();if(t)insert(t.body)},
  close(){modal.close()},
  export:showExport,exportNow,
  remote(){
    const k=conflicts.keys().next().value;
    drafts[k]=conflicts.get(k);dirty.delete(k);unstage(k);conflicts.delete(k);modal.close();render(current,true);saveBadge();
  },
  mine(){
    const k=conflicts.keys().next().value;
    drafts[k].rev=conflicts.get(k).rev;
    conflicts.delete(k);modal.close();mark(k);void save(k);
  }
};
document.addEventListener('click',ev=>{
  const el=ev.target.closest('button');
  if(!el||!db)return;
  const {group,view:v,do:act,id,pin:p,jump,token,source,cell}=el.dataset;
  if(cell)return go(cell);
  if(act&&actions[act])return actions[act]();
  if(group)return browse(group);
  if(v)return setView(v);
  if(p!=null)return setPin(Number(p));
  if(id){setCurrent(id);$('#desk').classList.add('mobileEdit');return}
  if(jump)return go(jump);
  if(token)return insert(token);
  if(source){libraryId=source;libraryPage();$('[data-do="copytext"]').textContent='复制全文'}
});
document.addEventListener('input',ev=>{
  const el=ev.target;
  if(!db)return;
  if(el.id==='q'){
    query=el.value.trim();
    pin=-1;tier=category=state='';focus=false;
    $('#desk').classList.remove('mobileEdit');
    clearTimeout(timer);
    timer=setTimeout(()=>render(),105);
    return;
  }
  if(el.id==='librarySearch'){libraryList();return}
  if(el.dataset.field&&el.tagName!=='SELECT'){
    update(el.dataset.key,el.dataset.field,el.value);
    if(el.closest('[data-flow]'))fitArea(el);
  }
});
document.addEventListener('change',ev=>{
  const el=ev.target;
  if(el.dataset.filter){
    if(el.dataset.filter==='tier')tier=el.value;
    if(el.dataset.filter==='category')category=el.value;
    if(el.dataset.filter==='state')state=el.value;
    render();return;
  }
  if(el.dataset.field==='state'){
    update(el.dataset.key,'state',el.value);void save(el.dataset.key);
  }
  if(el.id==='upload')void upload(el.files[0],current);
  if(el.id==='libraryGroup')libraryList();
});
document.addEventListener('focusout',e=>{if(e.target.dataset?.key)void save(e.target.dataset.key)});
document.addEventListener('focusin',e=>{
  const group=e.target.closest('[data-flow]');
  if(group){current=group.dataset.flow;remember()}
});
document.addEventListener('keydown',e=>{
  if(e.isComposing||!db||modal.open)return;
  const key=e.key.toLowerCase();
  if((e.ctrlKey||e.metaKey)&&key==='s'){e.preventDefault();actions.save()}
  if((e.ctrlKey||e.metaKey)&&key==='enter'&&view==='flow'&&e.target.dataset.field==='body'){
    e.preventDefault();
    const target=e.target.closest('article').nextElementSibling?.querySelector('textarea');
    if(target){target.focus({preventScroll:true});target.scrollIntoView({block:'center'})}
    return;
  }
  if((e.ctrlKey||e.metaKey)&&key==='k'){e.preventDefault();$('#q').focus();$('#q').select()}
  if(e.altKey&&view!=='flow'&&['arrowup','arrowdown'].includes(key)){e.preventDefault();hop(key==='arrowup'?-1:1)}
  if(key==='escape'){
    if(focus)actions.focus();
    else if($('#desk').classList.contains('expanded'))actions.closemenu();
    else if($('#desk').classList.contains('mobileEdit')&&matchMedia('(max-width:800px)').matches)actions.backlist();
    else if(e.target.id==='q'){e.preventDefault();actions.reset();$('#q').blur()}
  }
});
document.addEventListener('dragover',e=>{
  if(!e.dataTransfer?.types.includes('Files'))return;
  e.preventDefault();const target=e.target.closest('#deliver');if(target)target.classList.add('over');
});
document.addEventListener('dragleave',e=>e.target.closest('#deliver')?.classList.remove('over'));
document.addEventListener('drop',e=>{
  if(!e.dataTransfer?.files.length)return;
  e.preventDefault();const target=e.target.closest('#deliver');if(target){target.classList.remove('over');void upload(e.dataTransfer.files[0],current)}
});
document.addEventListener('play',ev=>$$('audio,video').forEach(el=>{if(el!==ev.target)el.pause()}),true);
document.addEventListener('visibilitychange',()=>{if(document.hidden)void flush()});
window.addEventListener('beforeunload',ev=>{
  if(dirty.size||sending.size){ev.preventDefault();ev.returnValue='';void flush()}
});
window.addEventListener('online',()=>void flush());
async function start(){
  try{
    const res=await fetch('/api/catalog');
    if(!res.ok)throw new Error(String(res.status));
    db=await res.json();
    // An already open workbench serves its startup catalog until the author closes it.
    const retired=new Set(['贴01','贴02']);
    if(db.items.some(r=>retired.has(r.id))){
      db.items=db.items.filter(r=>!retired.has(r.id));
      for(const r of db.items){
        if(r.links)r.links=r.links.filter(k=>!retired.has(k));
        if(r.id==='引06')r.listing='58 项，含 computer、note67.txt 与 56 个书格，逐项见下方';
      }
      for(const pin of db.pins['05'])pin[3]=pin[3].split(' ').filter(k=>!retired.has(k)).join(' ');
    }
    map=new Map(db.items.map(r=>[r.id,r]));
    copies=db.items.filter(r=>r.kind==='copy').sort((a,b)=>a.tier.localeCompare(b.tier));
    sceneIds=Object.keys(db.scenes);
    drafts=db.drafts;delivery=db.delivery;
    for(const r of db.items){
      const k=r.id;
      let last=null;
      try{last=JSON.parse(localStorage.getItem(localKey(k)))}catch{}
      if(last?.fields){
        if(JSON.stringify(last.fields)===JSON.stringify(drafts[k]?.fields??{})){unstage(k);continue}
        if(last.rev!==(drafts[k]?.rev||0))conflicts.set(k,drafts[k]||{rev:0,fields:{}});
        drafts[k]=last;dirty.add(k);
      }
    }
    resume(new URLSearchParams(location.search));
    saveBadge();
    if(dirty.size){say('已恢复上一次未保存的草稿');void flush()}
  }catch(e){
    $('#rows').innerHTML='<div class="empty"><b>工作台未能加载</b><p>'+esc(e.message)+'</p><a href="/">重新打开</a></div>';
    console.error(e);
  }
}
void start();
