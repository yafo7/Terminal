import type { IntroFrame } from './opening';
import { TerminalController } from '../src/tok/terminal.ts';
import { store } from '../src/tok/state.ts';
import { escHtml, formatHelpText, getEntries } from '../src/tok/vfs.ts';
import { caretAt, commandPrefix, colors, cell, COLS, left, pitch, top, text, wrap, type Row, type Run } from './phosphor';

const palette:Record<string,string>={
  't-dir':colors.dir,'t-prompt':colors.prompt,'t-err':colors.error,'t-exec':colors.prompt,
  't-dim':colors.dim,'t-navi':colors.paper,'t-player':colors.command,'t-fyy':colors.dir,
  't-white':colors.key,'t-gold':colors.accent,active:colors.command
};
// Read the actual controller output. Preserve spaces in file listings and help,
// including line breaks which would otherwise be collapsed by the browser.
function rowsFor(el:HTMLElement,cols:number,action?:HTMLElement){
  const parts:Run[]=[];
  function visit(node:Node,ink:string){
    if(node.nodeType===Node.TEXT_NODE){
      parts.push({text:node.textContent??'',ink});
      return;
    }
    if(!(node instanceof HTMLElement))return;
    if(node.tagName==='BR'){parts.push({text:'\n',ink});return}
    for(const name of node.classList)if(palette[name])ink=palette[name];
    if(node.classList.contains('tok-slash-desc'))parts.push({text:'  ',ink});
    for(const child of node.childNodes)visit(child,ink);
  }
  visit(el,colors.paper);
  if(el.firstElementChild?.matches('.t-prompt')&&parts[1]?.text===' '){
    const raw=parts.slice(2).map(p=>p.text).join('');
    parts[0].text=commandPrefix(parts[0].text,raw,cols);
    parts[1].text='';
  }
  return wrap(parts,action,cols);
}

export class TerminalScreen {
  readonly bitmap=document.createElement('canvas');
  private ctx=this.bitmap.getContext('2d',{alpha:false})!;
  private controller:TerminalController;
  private input:HTMLInputElement;
  private log:HTMLElement;
  private choices:HTMLElement;
  private popup:HTMLElement;
  private prompt:HTMLElement;
  private footer:HTMLElement;
  private history:Row[]=[];
  private cache=new WeakMap<HTMLElement,{html:string,rows:Row[]}>();
  private actions:{from:number,to:number,el:HTMLElement}[]=[];
  private offset=0;
  private maxOffset=0;
  private pending=true;
  private blink=true;
  private dirtyLog=true;
  private started=false;
  private visible=false;
  private active=false;
  private composing=false;
  private caretTime=0;
  private anchor={x:.1,y:.9};
  private previousInput='';
  private sceneState?:IntroFrame;
  private sceneRows:Row[]=[];
  private story=new URLSearchParams(location.search).get('story')==='1';

  private readonly cols:number;
  private readonly width:number;
  private readonly height:number;
  constructor(private readonly labCommand?:(line:string)=>boolean,private readonly lcd=false){
    store.transient=true;
    this.cols=lcd?30:COLS;
    this.width=left*2+this.cols*cell;
    this.height=this.width*.75;
    this.bitmap.width=this.width*2;
    this.bitmap.height=this.height*2;
    this.ctx.scale(2,2);
    const host=document.getElementById('terminal-source')??document.createElement('div');
    if(!host.isConnected){host.id='terminal-source';document.body.append(host)}
    this.controller=new TerminalController(host,{
      onShellCommand:labCommand,
      onModuleInstalled:()=>{},onLaunchEyEball:()=>{},onOpenDesktopApp:()=>{}
    });
    const get=(name:string)=>this.controller.root.querySelector<HTMLElement>('.tok-'+name)!;
    this.input=get('term-sink') as HTMLInputElement;
    this.input.inputMode='text';
    this.input.enterKeyHint='send';
    this.input.disabled=true;
    this.log=get('term-log');
    this.log.setAttribute('role','log');
    this.log.setAttribute('aria-live','polite');
    this.prompt=get('term-prompt-row');
    this.choices=get('term-choices');
    this.footer=get('inet-footer');
    this.popup=get('slash-popup');
    const observer=new MutationObserver(records=>{
      if(records.some(r=>this.log.contains(r.target)))this.dirtyLog=true;
      this.pending=true;
    });
    observer.observe(this.controller.root,{subtree:true,childList:true,characterData:true,
      attributes:true,attributeFilter:['style','class']});
    this.input.addEventListener('compositionstart',()=>{this.composing=true});
    this.input.addEventListener('compositionend',()=>{this.composing=false;this.changed()});
    for(const event of ['input','select','keyup','selectionchange','focus','blur']){
      this.input.addEventListener(event,()=>this.changed());
    }
    this.controller.root.hidden=true;
  }

  get capturing(){return this.active&&this.visible}
  showSceneState(command:string,reply:string,description:string){
    this.sceneState={command,reply,description};
    this.sceneRows=wrap([{text:description,ink:colors.paper}],undefined,this.cols);
    this.offset=0;
    this.controller.showSceneState(command,reply,description);
    this.pending=true;
  }
  showOpening(frame:IntroFrame,locked:boolean){
    const {command,reply,description,progress,hint}=frame;
    this.input.readOnly=locked;
    this.input.value='';
    this.sceneState=frame;
    this.sceneRows=wrap([{text:description,ink:colors.paper}],undefined,this.cols);
    this.offset=0;
    this.controller.showSceneState(command,reply,[description,progress,hint&&hint+'  ↵ Enter'].filter(Boolean).join('\n'));
    this.changed();
  }
  setPrompt(prompt?:string){
    this.controller.setPromptOverride(prompt);
    this.pending=true;
  }
  private changed(){
    this.caretTime=performance.now();
    this.pending=true;
    if(this.previousInput!==this.input.value){
      this.previousInput=this.input.value;
      this.offset=0;
    }
  }
  mount(show:boolean){
    this.visible=show;
    this.controller.root.hidden=!show;
    if(!show){this.release();return}
    if(!this.started){
      this.started=true;
      if(this.labCommand)this.controller.enterFreeShell();
      else if(this.story&&!this.lcd)void this.controller.startStory();
      else{
        this.controller.appendHtml(`<div class="t-out">${escHtml(formatHelpText())}</div>`);
        this.controller.enterFreeShell();
        if(this.lcd)this.offset=Infinity;
      }
    }
    if(!this.labCommand&&!this.lcd)this.focus();
    this.dirtyLog=true;
  }
  focus(){
    if(!this.visible)return;
    this.active=true;
    this.input.disabled=false;
    this.controller.focus();
    this.changed();
  }
  release(){
    this.active=false;
    this.input.blur();
    this.input.disabled=true;
    this.pending=true;
  }
  private complete(){
    const value=this.input.value;
    if(!value||this.input.selectionStart!==value.length)return;
    const word=value.split(/\s+/).at(-1)??'';
    const names=Object.keys(getEntries(store.loop.cwd)).filter(s=>s.toLowerCase().startsWith(word.toLowerCase()));
    if(names.length===1){
      this.input.value=value.slice(0,value.length-word.length)+names[0];
      this.input.dispatchEvent(new Event('input'));
    }
  }
  scroll(lines:number){
    this.offset=Math.max(0,Math.min(this.maxOffset,this.offset+lines));
    this.pending=true;
  }
  key(e:KeyboardEvent){
    if(e.isComposing||this.composing||e.keyCode===229)return;
    if(e.key==='PageUp'||e.key==='PageDown'){
      e.preventDefault();
      this.scroll(e.key==='PageUp'?9:-9);
      return;
    }
    if(e.key==='End'&&e.ctrlKey){e.preventDefault();this.scroll(-Infinity);return}
    if(e.key==='Escape'){e.preventDefault();this.release();return}
    if(this.input.readOnly||(e.key==='Enter'&&!this.input.value.trim()&&this.sceneState)){
      e.preventDefault();return;
    }
    if(e.key==='Enter')this.sceneState=undefined;
    if(e.key==='Enter'||e.key==='ArrowUp'||e.key==='ArrowDown')this.offset=0;
    // Keep editing, IME, paste, selection and cursor movement native.
    if(!this.controller.handleKeyDown(e)&&e.key==='Tab'&&!e.shiftKey){
      e.preventDefault();
      if(this.prompt.style.display!=='none')this.complete();
    }
    this.changed();
  }
  hit(y:number){
    const action=this.actions.find(a=>y*this.height>=a.from&&y*this.height<a.to);
    if(!action)return false;
    this.offset=0;
    action.el.click();
    return true;
  }
  get caret(){return this.anchor}
  positionIME(x:number,y:number){
    if(this.capturing){
      const px=Math.round(x)+'px',py=Math.round(y)+'px';
      if(this.input.style.left!==px)this.input.style.left=px;
      if(this.input.style.top!==py)this.input.style.top=py;
    }
  }
  private logRows(el:HTMLElement){
    // Streaming text changes the last line, leaving completed lines intact.
    const html=el.className+'\n'+el.innerHTML;
    const cached=this.cache.get(el);
    if(cached?.html===html)return cached.rows;
    const rows=rowsFor(el,this.cols);
    this.cache.set(el,{html,rows});
    return rows;
  }
  private updateHistory(){
    const rows:Row[]=[];
    for(const node of this.log.children){
      if(!(node instanceof HTMLElement))continue;
      if(node.matches('.tok-cc-boot,.tok-avatar-header')){
        for(const part of node.querySelectorAll<HTMLElement>('.tok-cc-head,.tok-cc-row,.tok-avatar-name')){
          rows.push(...this.logRows(part));
        }
      }else rows.push(...this.logRows(node));
    }
    if(this.offset>0)this.offset=Math.max(0,this.offset+rows.length-this.history.length);
    this.history=rows;
    this.dirtyLog=false;
  }
  private drawInput(){
    const ctx=this.ctx;
    const raw=this.input.value;
    const prompt=commandPrefix(this.prompt.querySelector('.tok-term-prompt')!.textContent??'',raw,this.cols);
    const a=this.input.selectionStart??raw.length,b=this.input.selectionEnd??a;
    const lines=wrap([
      {text:prompt,ink:colors.prompt},
      {text:raw.slice(0,a),ink:colors.command},
      {text:raw.slice(a,b),ink:colors.command,selected:true},
      {text:raw.slice(b),ink:colors.command}
    ],undefined,this.cols);
    const {row,col}=caretAt(lines,prompt.length+a,this.cols);
    const count=Math.min(3,Math.max(row+1,lines.length));
    const start=Math.max(0,row-count+1);
    const baseline=this.height-(this.lcd?24:48)-count*pitch;
    ctx.fillStyle=this.lcd?'#0b191f':'#243438';
    ctx.fillRect(40,baseline-4,this.width-80,count*pitch+6);
    for(let j=0;j<count;j++){
      const line=lines[start+j];
      if(line)text(ctx,line,baseline+j*pitch);
    }
    const cx=left+col*cell,cy=baseline+(row-start)*pitch;
    this.anchor.x=cx/this.width;this.anchor.y=(cy+pitch)/this.height;
    if(this.blink&&a===b&&!this.input.readOnly){
      ctx.fillStyle=colors.prompt;
      if(this.input===document.activeElement)ctx.fillRect(cx,cy+5,raw.length===a?cell-2:4,pitch-9);
      else ctx.strokeRect(cx,cy+5,cell-2,pitch-9);
    }
    return baseline;
  }
  private drawScenePanels(bottom:number,first:number){
    const ctx=this.ctx;
    const state=this.sceneState;
    if(!state)return;
    const rule=(y:number,color:string)=>{
      ctx.fillStyle=color;
      ctx.fillRect(42,y,this.width-84,3);
    };
    const label=(value:string,y:number)=>{
      ctx.fillStyle=this.labCommand?'#6baeb1':'#bf8a4d';
      ctx.font='bold 17px Consolas, monospace';
      ctx.textAlign='left';
      ctx.textBaseline='middle';
      ctx.fillText(value,42,y);
    };
    const commandRows=wrap([
      {text:state.command,ink:colors.command},
      {text:'  ',ink:colors.paper},
      {text:state.reply,ink:colors.prompt},
    ],undefined,this.cols);
    label('CURRENT COMMAND',first+18);
    let y=first+48;
    // Give longer listings the rows available above the description. Leave
    // room for its first line, the input and any opening tutorial controls.
    const limit=bottom-(state.hint?240:150);
    const count=Math.max(1,Math.floor((limit-y-8)/pitch));
    for(const row of commandRows.slice(0,count)){
      text(ctx,row,y,this.lcd);
      y+=pitch;
    }
    const divider=Math.min(Math.max(first+174,y+8),limit);
    rule(divider,this.labCommand?'#356f73':'#75532f');
    label(state.hint?'TERMINAL OK  /  '+(state.hint==='run phone'?'PHONE':'TUTORIAL'):'DESCRIPTION',divider+22);
    const top=divider+48;
    const end=bottom-(state.hint?123:18);
    if(state.hint){
      const progress=wrap([{text:state.progress??'',ink:colors.key}],undefined,this.cols);
      text(ctx,progress[0],bottom-113,this.lcd);
      const hint=wrap([{text:'> ',ink:colors.dim},{text:state.hint,ink:colors.prompt},
        {text:'    [Enter]',ink:colors.dir}],undefined,this.cols);
      text(ctx,hint[0],bottom-65,this.lcd);
    }
    const capacity=Math.max(1,Math.floor((end-top)/pitch));
    this.maxOffset=Math.max(0,this.sceneRows.length-capacity);
    this.offset=Math.min(this.offset,this.maxOffset);
    const start=Math.max(0,this.maxOffset-this.offset);
    for(const [index,row] of this.sceneRows.slice(start,start+capacity).entries()){
      text(ctx,row,top+index*pitch,this.lcd);
    }
    if(this.maxOffset){
      const h=capacity*pitch;
      const thumb=Math.max(12,h*capacity/this.sceneRows.length);
      ctx.fillStyle=this.labCommand?'#315a5f':'#6f4d2f';
      ctx.fillRect(this.width-43,top,4,h);
      ctx.fillStyle=this.labCommand?'#8fc9ce':colors.paper;
      ctx.fillRect(this.width-46,top+(h-thumb)*start/this.maxOffset,9,thumb);
    }
    // Keep the three authored regions visually distinct. The input bar has
    // its own background from drawInput(), so place the second rule just above
    // that background without covering the final description row.
    const inputDivider=Math.max(top+pitch, bottom-10);
    rule(inputDivider,this.labCommand?'#356f73':'#75532f');
  }
  // Redraw only on terminal changes. CRT scan and noise run independently.
  paint(now:number,reduced:boolean){
    const typing=this.prompt.style.display!=='none';
    const blink=!this.capturing||!typing||reduced||(now-this.caretTime)%1030<615;
    if(!this.pending&&blink===this.blink)return false;
    this.pending=false;
    this.blink=blink;
    if(this.dirtyLog)this.updateHistory();
    const ctx=this.ctx;
    const first=this.lcd?66:top;
    ctx.fillStyle=this.lcd?'#071117':this.labCommand?'#071e24':'#130f12';
    ctx.fillRect(0,0,this.width,this.height);
    ctx.fillStyle=this.lcd?'#abd4d4':this.labCommand?'#7bdcde':'#efb354';
    if(!this.lcd)ctx.fillRect(42,36,940,38);
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    ctx.font=this.lcd?'bold 38px Consolas,monospace':'bold 30px Consolas,monospace';
    if(!this.lcd)ctx.fillStyle=this.labCommand?'#133539':'#52260f';
    const inet=this.footer.style.display!=='none';
    const title=inet?this.footer.firstElementChild?.textContent:'TERMINAL OK';
    ctx.fillText(title??'TERMINAL OK',this.width/2,this.lcd?36:56);
    const bottom=typing?this.drawInput():this.height-44;
    if(this.sceneState){
      this.drawScenePanels(bottom,first);
      return true;
    }
    const limit=Math.floor((bottom-18-first)/pitch);
    const options:Row[]=[];
    for(const entry of this.choices.querySelectorAll<HTMLElement>('.tok-choice-item'))options.push(...rowsFor(entry,this.cols,entry));
    if(this.popup.style.display!=='none'){
      for(const opt of this.popup.querySelectorAll<HTMLElement>('.tok-slash-opt'))options.push(...rowsFor(opt,this.cols,opt));
    }
    const capacity=Math.max(1,limit-options.length);
    this.maxOffset=Math.max(0,this.history.length-capacity);
    this.offset=Math.min(this.offset,this.maxOffset);
    const start=this.maxOffset-this.offset;
    const lines=this.history.slice(start,start+capacity).concat(options);
    this.actions=[];
    for(const [i,line] of lines.entries()){
      const y=first+i*pitch;
      text(ctx,line,y,this.lcd);
      if(line.action)this.actions.push({from:y,to:y+pitch,el:line.action});
    }
    if(typing){
      ctx.fillStyle=this.lcd?'#456068':this.labCommand?'#78c7cf':'#edae54';
      ctx.fillRect(42,bottom-19,this.width-84,4);
    }
    if(this.maxOffset){
      const h=capacity*pitch;
      const thumb=Math.max(12,h*capacity/this.history.length);
      ctx.fillStyle=this.lcd?'#344850':'#aa7334';
      ctx.fillRect(this.width-43,first,4,h);
      ctx.fillStyle=this.lcd?'#7da4ad':colors.paper;
      ctx.fillRect(this.width-46,first+(h-thumb)*start/this.maxOffset,9,thumb);
    }
    return true;
  }
}
