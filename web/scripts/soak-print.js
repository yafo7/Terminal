// Reuse the developer's real WebGL board and its framebuffer decoder. The
// expected payload comes from game config, never from the image being tested.
import {PUZZLE_CONFIG as puzzle} from '/puzzleConfig.ts';
const output=document.querySelector('output');
const dark=location.hash==='#dark';
const report=body=>fetch(location.pathname+'/report',{method:'POST',body:JSON.stringify(body)});
try{
  if(output.textContent.trim()==='Loading'){
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{watch.disconnect();reject(Error('Board did not finish rendering'))},60000);
      const watch=new MutationObserver(()=>{watch.disconnect();clearTimeout(timer);resolve()});
      watch.observe(output,{childList:true,characterData:true,subtree:true});
    });
  }
  const [cwd,...results]=output.textContent.trim().split(/\s+\/\s+/);
  const widths=[960,1024,1280,1366,1600,1920];
  if(cwd!=='Lab:/workbench/drafting-board'||results.length!==widths.length)throw Error(output.textContent);
  for(const [i,width] of widths.entries()){
    const expected=dark?['—']:[puzzle.qrDecodeText,'contrast '+puzzle.qrDecodeText];
    if(!expected.some(hit=>results[i]===width+' '+hit))throw Error('Unexpected '+(dark?'dark':'lit')+' read: '+results[i]);
  }
  await report({event:dark?'pass':'lit',dark,results,done:dark});
  // A fresh page follows the exact same game route with its backlight off.
  if(!dark)location.replace(location.pathname+location.search+'&light=off#dark');
}catch(error){await report({event:'fail',dark,error:String(error),done:true})}
