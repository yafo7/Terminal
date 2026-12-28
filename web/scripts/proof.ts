import {build} from 'vite';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {indexProofs} from './copy-index.ts';
import {proofLayout} from '../desk3d/panel-layout.ts';
const items=indexProofs();
const out=resolve('.build/proof');
mkdirSync(out,{recursive:true});
const result=await build({configFile:false,publicDir:false,logLevel:'error',build:{
  target:'esnext',write:false,lib:{entry:resolve('scripts/proof-ui.ts'),formats:['es'],fileName:'proof'}
}});
const output=Array.isArray(result)?result[0]:result;
if(!('output' in output))throw Error('Unexpected watch build');
const bundle=output.output;
const main=bundle.find(f=>f.type==='chunk'&&f.isEntry);
if(!main||main.type!=='chunk'||bundle.length!==1)throw Error('Proof must be self-contained');
const page=readFileSync('scripts/proof.html','utf8')
  .replace('SCRIPT_HERE',()=>main.code.replace(/<\/script/gi,'<\\/script'))
  .replace('DATA_HERE',()=>JSON.stringify(items).replace(/</g,'\\u003c'));
writeFileSync(out+'/TerminalSeven-proof.html',page);
const records=items.map(r=>{
  const {lines,capacity}=proofLayout(r.scene,r.cwd,r.body,r.kind==='cat');
  return [r.file,r.kind,String(lines),String(capacity),r.notes.join(' / ')];
});
const csv=[['相对 docs/example 的路径','类型','正文行数','首屏容量','校验结果'],...records]
  .map(row=>row.map(c=>'"'+c.replaceAll('"','""')+'"').join(',')).join('\r\n');
writeFileSync(out+'/copy-index.csv','\uFEFF'+csv+'\r\n');
const grouped=Object.fromEntries(['cat','ls','device','空正文','需滚动','自动目录名'].map(t=>
  [t,items.filter(r=>r.kind===t||r.notes.includes(t)).length]));
console.log(out,grouped);
