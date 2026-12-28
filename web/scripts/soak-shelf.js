// Run in the same isolated preview as the other browser scenarios.
import * as T from 'three';

export async function testArchive({get,canvas,check,send,report,until,idle,key}){
  const {storage,signal}=get();
  const base='Room:/fileroom/',files=storage.snapshot.files;
  const picture=document.createElement('canvas'),ctx=picture.getContext('2d');
  const draw=signal.draw.bind(signal);
  let grab=false;
  signal.draw=now=>{
    draw(now);
    if(!grab)return;
    picture.width=canvas.width;picture.height=canvas.height;
    ctx.drawImage(canvas,0,0);
    grab=false;
  };
  async function shot(round){
    grab=true;
    await until(()=>!grab);
    await report('frames',{round,data:picture.toDataURL('image/jpeg',.96).split(',')[1]});
  }
  const move=(back=false)=>key(back?'u':'d',{ctrlKey:true});
  const drawers=Object.keys(files).filter(k=>/^Room:\/fileroom\/cb\d-\d$/.test(k)).sort();
  check(drawers.length===20,'Missing drawer');
  await send('cd cb3-2');
  await until(idle);
  check(get().sceneBus.cwd===base.slice(0,-1),'Entered a locked drawer');
  await shot(0);
  check(storage.importExternal(storage.snapshot.revision,[
    {type:'move',path:'Lab:/bookshelf/x02-y02/box/key.obj',to:base+'cb2-2/key.obj'}
  ]),'Missing archive key');
  await send('cd cb2-2','run key','cd ..');
  let count=0,pages=0,indices=0;
  for(const dir of [...drawers,base+'cb3-2/diary']){
    await send('cd /fileroom/'+dir.slice(base.length),'ls');
    // A drawer keeps sliding after the prompt is already usable. Inspect the
    // actual track as well as the shell so a half-closed neighbour cannot pass.
    const code=dir.slice(base.length).split('/')[0];
    const target=get().stage.interactive.get('drawer:'+code)?.[0];
    check(target?.getObjectByName('Index '+code),'Missing drawer '+code);
    await until(s=>idle(s)&&s.sceneProps.drawers.size===1&&s.sceneProps.drawers.get(target)?.amount===1);
    const {terminal,sceneBus}=get(),index=terminal.directory,first=terminal.listing.textContent;
    check(sceneBus.cwd===dir,'Wrong drawer '+dir);
    indices+=index.total;
    for(let i=1;i<index.total;i++)move();
    check(index.total<=1||index.label===index.total+'/'+index.total,'Bad directory end '+dir);
    for(let i=1;i<index.total;i++)move(true);
    check(first===terminal.listing.textContent,'Bad directory start '+dir);
    const entries=Object.keys(files[dir]).filter(name=>name.endsWith('.txt'));
    for(const name of entries){
      await send('cat '+name);
      await until(idle);
      const expected=files[dir][name],start=terminal.readingExcerpt;
      check(terminal.body.textContent.includes(expected),'Missing '+dir+'/'+name);
      count++;
      pages++;
      if(terminal.readingLongText){
        for(let i=0;i<terminal.lastPage;i+=terminal.capacity){move();pages++}
        check(terminal.offset===terminal.lastPage&&expected.endsWith(terminal.readingExcerpt.trimEnd().slice(-1)),'Bad final page '+name);
        if(name==='02.txt'||name==='061231.txt'||name==='conclusion061228.txt')await shot(count);
        for(let i=0;i<terminal.lastPage;i+=terminal.capacity)move(true);
        check(!terminal.offset&&start===terminal.readingExcerpt,'Bad page return '+name);
      }
    }
    if(entries.length)await send('q');
    await send('cd /fileroom');
    await until(s=>idle(s)&&!s.sceneProps.drawers.size);
    check(!get().sceneProps.viewing&&get().sceneBus.cwd===base.slice(0,-1),'Unfinished drawer return '+dir);
    await report('drawer',{dir,count,pages});
  }
  check(count===122,'Expected 122 documents, got '+count);
  return {drawers:drawers.length,count,pages,indices};
}

export async function testJournals({get,canvas,check,send,report,until,idle,pageSettled}){
  const {storage,signal,select}=get(),draw=signal.draw.bind(signal);
  const image=document.createElement('canvas'),ctx=image.getContext('2d');
  let take=false;
  signal.draw=now=>{
    draw(now);
    if(take){
      image.width=canvas.width;image.height=canvas.height;
      ctx.drawImage(canvas,0,0);
      take=false;
    }
  };
  async function frame(round){
    await until(idle);
    take=true;
    await until(()=>!take);
    await report('frames',{round,data:image.toDataURL('image/jpeg',.97).split(',')[1]});
  }
  const box='Lab:/bookshelf/x02-y02/box/key.obj';
  check(storage.importExternal(storage.snapshot.revision,[
    {type:'move',path:box,to:'Room:/fileroom/cb2-2/key.obj'}
  ]),'Cannot set up the archive journal');
  await send('cd cb2-2','run key','cd diary');
  const holder=get().stage.journal.drawer.getObjectByName('Archive diary');
  await frame(0);
  const damaged=Object.keys(storage.snapshot.files['Room:/fileroom/cb3-2/diary'])
    .filter(n=>/^\d{6}\.txt$/.test(n)).sort().reverse();
  check(damaged.length===6,'Expected all six archive leaves');
  for(const [i,name] of damaged.entries()){
    await send('cat '+name);
    await pageSettled(holder,.14);
    await frame(i<2?i+1:20+i);
    check(holder.getObjectByName('Sonnet ink'),'Archive ink missing');
  }
  await send('q','cd ..');
  await until(idle);
  select(5);
  await until(s=>s.current===5&&idle(s));
  await send('cd diary');
  await frame(3);
  const diary=get().stage.scene.getObjectByName('Sonnet ink');
  check(diary,'Studio ink missing');
  const entries=Object.keys(storage.snapshot.files['Studio:/diary']).filter(n=>/^\d{6}\.txt$/.test(n)).sort().reverse();
  for(const [i,name] of entries.entries()){
    await send('cat '+name);
    await until(idle);
    check(get().sceneProps.openBook==='Studio:/diary','Cannot open '+name);
    if(i<3||i===entries.length-1)await frame(i+4);
  }
  await send('cat '+entries[0],'q','cd ..');
  await until(idle);
  check(!get().sceneProps.viewing,'Stuck on diary');
  return {archive:damaged.length,studio:entries.length};
}

export async function testShelf({get,canvas,p,check,send,report,until,idle,key,tick,cwd}){
  const {stage,signal,storage,select}=get();
  const {volumes,camera,scene}=stage;
  const files=storage.snapshot.files;
  const labels=Object.keys(files).filter(path=>/^Lab:\/bookshelf\/x\d\d-y\d\d$/.test(path))
    .flatMap(path=>Object.keys(files[path]).filter(n=>/^\d+\.txt$/.test(n)).map(n=>path.slice(-7)+'-'+n.slice(0,-4)));
  check(labels.length===1336&&volumes?.size===labels.length,'Mismatched shelf geometry: '+volumes?.size+' / '+labels.length);
  const picture=document.createElement('canvas');
  picture.width=canvas.width;picture.height=canvas.height;
  const ctx=picture.getContext('2d'),draw=signal.draw.bind(signal);
  let grab=false;
  signal.draw=now=>{
    draw(now);
    if(grab){
      picture.width=canvas.width;picture.height=canvas.height;
      ctx.drawImage(canvas,0,0);
      grab=false;
    }
  };
  async function shot(round){
    grab=true;
    await until(()=>!grab);
    await report('frames',{round,data:picture.toDataURL('image/jpeg',.96).split(',')[1]});
  }
  const next=()=>key('d',{ctrlKey:true}),previous=()=>key('u',{ctrlKey:true});
  const visited=new Set();
  const read=async (bay,n,round)=>{
    visited.add(bay);
    await send('cd '+bay,'ls');
    await until(idle);
    cwd('Lab:/bookshelf/'+bay);
    const {terminal}=get(),before=terminal.listing.textContent;
    const dir=terminal.directory;
    for(let i=1;i<dir.total;i++)next();
    check(dir.total===1||dir.label===dir.total+'/'+dir.total,'Cannot reach last directory page '+bay);
    for(let i=1;i<dir.total;i++)previous();
    check(terminal.listing.textContent===before,'Cannot return to first directory page '+bay);
    if(round===1)await shot(0);
    await send('cat '+n);
    await until(idle);
    if(round)await shot(round);
    const expected=files[get().sceneBus.cwd][n+'.txt'].trim().replace(/\r\n?/g,'\n');
    check(terminal.body.textContent.replace(/\r\n?/g,'\n').includes(expected),'Incorrect body '+bay+' / '+n+': '+terminal.body.textContent.slice(0,90));
    check(get().sceneProps.viewing&&scene.getObjectByName('Sonnet XVIII')&&scene.getObjectByName('Sonnet LX'),'Missing opened book '+bay);
    const index=terminal.listing.textContent;
    if(terminal.readingLongText){
      const first=terminal.readingExcerpt;
      for(let i=0;i<terminal.lastPage;i+=terminal.capacity)next();
      check(terminal.offset===terminal.lastPage&&terminal.listing.textContent===index,'Lost directory or final page');
      check(expected.trimEnd().endsWith(terminal.readingExcerpt.trimEnd().slice(-1)),'Missing final line');
      if(round===2)await shot(12);
      for(let i=0;i<terminal.lastPage;i+=terminal.capacity)previous();
      check(terminal.offset===0&&terminal.readingExcerpt===first,'Cannot return to first text page');
    }
    await report('read',{bay,n,chars:expected.length,rows:terminal.sceneRows.length,directory:dir.total});
    await send('q');
    await until(idle);
    check(!get().sceneProps.viewing&&!scene.getObjectByName('Sonnet XVIII'),'Book remained in the air '+bay);
    await send('cd ..');
  };
  await send('cat note67.txt');
  await until(idle);
  check(!stage.shelf.mounted&&get().terminal.body.textContent.includes('mount')&&!scene.getObjectByName('Sonnet XVIII'),'Lost original mount lesson');
  await send('q','mount computer');
  await until(idle);
  check(stage.shelf.mounted,'Computer failed to mount');
  await read('x01-y01',1,1);
  await read('x03-y02',1,2);
  await read('x07-y03',4,3);
  await read('x07-y08',1,4);
  await read('x06-y03',1,5);
  if(Number(new URLSearchParams(location.search).get('count'))>1){
    // Walk the rest of the wall with the physical terminal, including the last
    // book of each bay. Count=1 is the short version for a rendering review.
    for(const bay of new Set(labels.map(label=>label.slice(0,7)))){
      if(visited.has(bay))continue;
      await read(bay,labels.filter(label=>label.startsWith(bay+'-')).length);
    }
    check(visited.size===54,'Not all 54 bays visited');
  }

  // Instantiate each numbered GLB volume exactly as a real pickup. Check
  // both faces, visibility in the reading lane, and removal on return.
  const inspect=new T.Box3(),view=new T.Matrix4(),proj=new T.Matrix4(),v=new T.Vector3();
  let poses=0;
  for(const [i,label] of labels.entries()){
    const lane=i%2?.47:-.47;
    const volume=volumes.take(label,camera,lane);
    check(volume,'No geometry in '+label);
    volume.motion(.3);
    check(!volume.object.getObjectByName('Sonnet XVIII').visible,'Book opened inside shelf '+label);
    volume.motion(1);
    volume.object.updateWorldMatrix(true,true);
    view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    inspect.makeEmpty();
    volume.object.traverseVisible(o=>{
      if(!o.isMesh)return;
      proj.multiplyMatrices(view,o.matrixWorld);
      const a=o.geometry.attributes.position;
      for(let j=0;j<a.count;j++)inspect.expandByPoint(v.fromBufferAttribute(a,j).applyMatrix4(proj));
    });
    check(!inspect.isEmpty()&&inspect.min.x>=-1&&inspect.max.x<=1&&inspect.min.y>=-1&&inspect.max.y<=1&&
      (lane>0?inspect.min.x>0:inspect.max.x<0),'Clipped volume '+label+' '+JSON.stringify(inspect));
    volume.motion(0);
    volume.restore();
    check(!volume.object.parent,'Unreleased '+label);
    poses++;
    if(i%48===47)await tick();
  }
  await report('poses',{poses});
  await send('cd /');
  check(get().storage.snapshot.files['Lab:/']['note.txt']===p.roomPhone,'Callback number missing');
  await until(idle);
  await shot(6);
  select(5);
  await until(s=>s.current===5&&idle(s));
  await send('cd diary','cat 010512');
  await until(idle);
  await shot(7);
  check(get().stage.scene.getObjectByName('Sonnet ink'),'Diary ink missing');
  await send('cat 061231');
  await until(idle);
  await shot(8);
  await send('q');
  await until(idle);
  return {bays:visited.size,poses,diary:true};
}
