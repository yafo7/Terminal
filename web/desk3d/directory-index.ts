import { cellWidth, COLS } from './phosphor.ts';
import type { SceneKey } from './room-package.ts';
import { onBookshelf } from './shelf-path.ts';

const itemRows=2;
const preferredGap=4, minGap=2;
export const bodyCols=(scene:SceneKey)=>scene==='Studio'?30:COLS;
export const directoryCols=(scene:SceneKey)=>bodyCols(scene)+10;
export const pagingHelp='Ctrl+U / Ctrl+D (or PgUp / PgDn)  -  目录翻页';

// Start with the existing row order and spacing, then share tab stops across
// every page. A final name can use the rest of the line (or a line of its own).
export function directoryRows(names:readonly string[],cols=directoryCols('Room')){
  const items=names.map(name=>({name,width:cellWidth(name)}));
  for(let limit=items.length;limit>1;){
    const rows:(typeof items)[]=[];
    let used=0;
    for(const item of items){
      const row=rows.at(-1);
      if(!row||row.length>=limit||used+preferredGap+item.width>cols){
        rows.push([item]);
        used=item.width;
      }else{
        row.push(item);
        used+=preferredGap+item.width;
      }
    }
    // Balance a two-line listing when both halves fit. E.g. six items
    // are easier to scan as 3 + 3 than 4 + 2 on the Studio display.
    if(rows.length===2&&rows[0].length>Math.ceil(items.length/2)){
      const half=Math.ceil(items.length/2);
      const tail=items.slice(half);
      if(tail.reduce((n,item)=>n+item.width,preferredGap*(tail.length-1))<=cols){
        rows[0]=items.slice(0,half);
        rows[1]=tail;
      }
    }
    const widths:number[]=[];
    for(const row of rows){
      for(let i=0;i<row.length-1;i++)widths[i]=Math.max(widths[i]??0,row[i].width);
    }
    for(let gap=preferredGap;gap>=minGap;gap--){
      const starts=[0];
      for(const width of widths)starts.push(starts.at(-1)!+width+gap);
      if(rows.some(row=>row.length>1&&starts[row.length-1]+row.at(-1)!.width>cols))continue;
      return rows.map(row=>row.map(({name,width},i)=>
        i===row.length-1?name:name+' '.repeat(widths[i]-width+gap)
      ).join(''));
    }
    // If aligning uneven rows would overflow, wrap one column earlier.
    limit=widths.length;
  }
  return names.slice();
}

export function pageStep(key:string,ctrl:boolean){
  if(key==='PageUp'||(ctrl&&key.toLowerCase()==='u'))return -1;
  if(key==='PageDown'||(ctrl&&key.toLowerCase()==='d'))return 1;
  return 0;
}

export type CompletionMode='local'|'move-source'|'move-target';
export type DirectoryLookup=(scope:string,mode:CompletionMode)=>readonly string[];
type Completion={before:string;after:string;options:string[];index:number};

export class DirectoryIndex {
  private cols:number;
  private path='';
  private entries:readonly string[]=[];
  private rows:string[]=[];
  private page=0;
  private listing='';
  private readonly pages=new Map<string,number>();
  private cycle?:Completion;
  constructor(cols:number){this.cols=cols}
  // The radio desk's two pinned photos fill one more line. Put it in
  // the existing page-counter space without shrinking the terminal type.
  private get perPage(){return this.path==='Lab:/'&&this.rows.length===itemRows+1?itemRows+1:itemRows}
  get total(){return Math.max(1,Math.ceil(this.rows.length/this.perPage))}
  get label(){return this.total>1?(this.page+1)+'/'+this.total:''}
  get visible(){return this.rows.slice(this.page*this.perPage,(this.page+1)*this.perPage)}
  set(path:string,names:readonly string[],listing=path){
    const moved=path!==this.path||listing!==this.listing;
    if(!moved&&this.entries.length===names.length&&names.every((n,i)=>this.entries[i]===n))return false;
    if(!path)this.pages.clear();
    else if(moved&&this.listing)this.pages.set(this.listing,this.page);
    this.path=path;
    this.listing=listing;
    this.entries=names.slice();
    this.rows=directoryRows(names,this.cols);
    this.page=Math.min(moved?this.pages.get(listing)??0:this.page,this.total-1);
    this.cancelCompletion();
    return true;
  }
  turn(step:number){
    const next=Math.max(0,Math.min(this.total-1,this.page+step));
    if(next===this.page)return false;
    this.page=next;
    return true;
  }
  cancelCompletion(){this.cycle=undefined}

  // Drawing a hint must never advance Tab's cycle, even on a cursor blink.
  // Only the end of the input can accept a non-destructive inline suffix.
  preview(value:string,caret:number,lookup?:DirectoryLookup){
    if(!value||caret!==value.length)return '';
    const match=this.resolve(value,caret,'preview',lookup);
    if(!match||!match.value.toLowerCase().startsWith(value.toLowerCase()))return '';
    return match.value.slice(caret);
  }
  complete(value:string,caret:number,lookup?:DirectoryLookup){
    const match=this.resolve(value,caret,'tab',lookup);
    this.cycle=match?.cycle;
    if(match)return {value:match.value,caret:match.caret};
  }

  // Do not use the visible slice for completion. The optional scope lookup
  // resolves an explicitly typed path without changing directory or camera.
  private resolve(value:string,caret:number,action:'preview'|'tab',lookup?:DirectoryLookup){
    let cycle=this.cycle;
    if(cycle&&value===cycle.before+cycle.options[cycle.index]+cycle.after&&
       caret===cycle.before.length+cycle.options[cycle.index].length){
      // A committed name is final on screen. Only another Tab can cycle siblings.
      if(action==='preview'||cycle.options.length===1)return;
      cycle={...cycle,index:(cycle.index+1)%cycle.options.length};
    }else{
      const typed=value.slice(0,caret);
      if(!typed.trim())return;
      // cd/cat take the full name, even when it contains spaces. For mv
      // complete just the argument at the cursor and preserve the other one.
      const cmd=typed.trimStart().split(/\s+/,1)[0]?.toLowerCase();
      const head=cmd==='echo'?typed.match(/^\s*echo\b[^>]*>\s*/i):typed.match(/^\s*(?:cat|cd)\s+["']?/i);
      if(cmd==='echo'&&!head)return;
      const start=head?.[0].length??typed.search(/[^\s"']*$/);
      const word=typed.slice(start);
      const slash=Math.max(word.lastIndexOf('/'),word.lastIndexOf('\\'))+1;
      const scope=word.slice(0,slash),prefix=word.slice(slash).toLowerCase();
      // Each argument and each path component needs a prefix of its own.
      if(!prefix.trim())return;
      const mount=/^(mount|umount|unmount)$/.test(cmd);
      const mode=cmd!=='mv'?'local':/^\s*mv\s+["']?$/i.test(typed.slice(0,start))?'move-source':'move-target';
      const names=mount?(onBookshelf(this.path)&&!scope?['computer']:[]):
        lookup?.(scope,mode)??(scope?[]:this.entries);
      const options:string[]=[];
      for(const name of names){
        if(!name.toLowerCase().startsWith(prefix))continue;
        const folder=name.endsWith('/');
        if(mode==='move-source'&&!folder&&!name.includes('.')&&name!=='drafting1')continue;
        if(mode==='move-target'&&!folder)continue;
        if(cmd==='echo'&&(scope||name!=='note.txt'))continue;
        if(cmd==='cd'&&!folder&&name!=='easel')continue;
        if(cmd==='run'&&((name.includes('.')&&name!=='key.obj')||(folder&&!/^(player|dvd)\/$/i.test(name))))continue;
        if(cmd==='cat'&&!folder&&!name.includes('.')&&!['easel','drafting1'].includes(name))continue;
        const object=cmd==='run'||(cmd==='cat'&&['diary/','sketchbook/','box/'].includes(name));
        options.push(object&&folder?name.slice(0,-1):name);
      }
      if(!options.length)return;
      const before=value.slice(0,start+slash);
      const after=value.slice(caret).replace(/^[^\s"'\\/]*/,'');
      cycle={before,after,options,index:0};
    }
    const {before,after,options,index}=cycle;
    const option=options[index];
    const filled=before+(option.endsWith('/')&&/^[/\\]/.test(after)?option.slice(0,-1):option);
    return {value:filled+after,caret:filled.length,cycle};
  }
}
