(async()=>{
  const report=body=>fetch(location.pathname+'/report',{method:'POST',body:JSON.stringify({...body,done:true})});
  try{
    const id=name=>document.getElementById(name);
    const set=(name,value)=>{id(name).value=value;id(name).dispatchEvent(new Event('input'))};
    const count=()=>id('list').querySelectorAll('button').length;
    const check=(v,name)=>{if(!v)throw Error(name)};
    for(let i=0;i<100&&!count();i++)await new Promise(r=>setTimeout(r,100));
    const rows=JSON.parse(id('data').textContent),crt=()=>id('glass').querySelector('canvas').toDataURL();
    const n=count();
    check(n===rows.filter(r=>r.kind==='cat').length&&n>0,'Source content missing');
    for(const scene of ['Room','Lab','Studio']){
      set('room',scene);
      check(count()&&id('file').textContent.includes('/'+scene+'/'),scene+' filter');
      const original=crt();
      set('draft',Array.from({length:40},(_,i)=>String(i)+' abc 中文').join('\n'));
      check(id('note').textContent.includes('需滚动')&&original!==crt(),'Long body '+scene);
      const before=crt();
      id('down').click();
      check(before!==crt(),'Scroll '+scene);
      id('restore').click();
      check(original===crt(),'Restore '+scene);
    }
    set('room','');set('filter','empty');
    const empty=count();
    check(empty===rows.filter(r=>r.notes.includes('空正文')).length,'Empty filter');
    set('filter','all');set('search','note67');
    check(count()&&id('file').textContent.includes('note67'),'Search');
    await report({event:'pass',n,empty,scenes:3});
  }catch(error){await report({event:'fail',error:error.stack})}
})();
