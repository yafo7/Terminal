import { playNow } from './play-clock.ts';
import type { TerminalFrame } from './scene-command-bus';
import type { DvdScreen } from './dvd-screen';
import type { IntroFrame } from './opening';
import { DirectoryIndex, directoryCols, pageStep, type DirectoryLookup } from './directory-index';
import { caretAt, commandPrefix, consoleFace, crtFamily, cell, cellWidth, palettes, pitch, text, wrap, type Row } from './phosphor';
import {lastPageStart,lessonLayout,pageStart,panelLayout,panelProse,panelSize,prosePage} from './panel-layout';
import {noteCapacity} from './lab-note';
import room from './room-script.json' with {type:'json'};

// Canvas textures do not repaint when a font loads. Resolve the shared face
// once, before the cat glyph probe and the first frame of any room.
if(typeof FontFace!=='undefined'){
  const url=new URL('../src/assets/fonts/AdwaitaMono-Regular.ttf',import.meta.url);
  try{
    const face=new FontFace(crtFamily,'url("'+url.href+'")');
    document.fonts.add(await face.load());
  }catch{
    console.warn('CRT font unavailable, using the system monospace font.');
  }
}

// Input stays native for composition, clipboard and selection. The scene bus
// alone owns the directory, the prompt and the text visible on the glass.
export class TerminalScreen {
  readonly bitmap=document.createElement('canvas');
  private ctx=this.bitmap.getContext('2d',{alpha:false})!;
  private root=document.createElement('div');
  private input=document.createElement('input');
  private body=document.createElement('div');
  private listing=document.createElement('div');
  private prompt=document.createElement('label');
  private directory:DirectoryIndex;
  private index:Row[]=[];
  private pageNumber?:Row;
  private sceneRows:Row[]=[];
  private topBar='';
  private archive=false;
  private reading=false;
  private guide:Row[]=[];
  private offset=0;
  private lastPage=0;
  private fullPage=false;
  private capacity=1;
  private pending=true;
  private blink=true;
  private active=false;
  private composing=false;
  private locked=false;
  private executing=false;
  private nextLesson?:IntroFrame;
  private journey?:{frame?:TerminalFrame;lesson?:boolean;intro?:[IntroFrame,boolean]};
  private quiet=false;
  private caretTime=0;
  private anchor={x:.1,y:.9};
  private readonly cols:number;
  private readonly textCols:number;
  private textInset:number;
  private readonly width:number;
  private readonly height:number;
  private readonly edge:number;
  private readonly indent:number;
  private readonly ink:string;
  private readonly stripe:string;
  private readonly inputInk:string;
  private readonly commandInk:string;
  private readonly inputBand:CanvasGradient;

  constructor(private readonly submit:(line:string)=>boolean,private readonly display:'Room'|'Lab'|'Studio',
    private readonly lookup?:DirectoryLookup){
    const lcd=display==='Studio';
    const size=panelSize(display);
    this.cols=size.cols;
    this.textCols=size.textCols;
    this.textInset=size.textInset;
    this.directory=new DirectoryIndex(directoryCols(display));
    this.width=size.width;
    this.height=size.height;
    this.edge=lcd?29:23;
    this.indent=this.edge+4;
    const palette=palettes[display];
    this.ink=palette.ink;
    this.stripe=palette.stripe;
    this.inputInk=palette.prompt;
    this.commandInk=palette.command;
    this.bitmap.width=this.width*2;
    this.bitmap.height=this.height*2;
    this.ctx.scale(2,2);
    this.inputBand=this.ctx.createLinearGradient(this.edge,0,this.width-this.edge,0);
    this.inputBand.addColorStop(0,palette.band[0]);
    this.inputBand.addColorStop(1,palette.band[1]);
    const host=document.getElementById('terminal-source')??document.createElement('div');
    if(!host.isConnected){host.id='terminal-source';document.body.append(host)}
    this.body.setAttribute('role','status');
    this.listing.setAttribute('aria-live','polite');
    this.input.className='tok-term-sink';
    this.input.id='command-'+display;
    this.input.autocomplete='off';
    this.input.spellcheck=false;
    this.input.inputMode='text';
    this.input.enterKeyHint='send';
    this.input.disabled=true;
    this.prompt.htmlFor=this.input.id;
    this.root.hidden=true;
    this.root.append(this.body,this.listing,this.prompt,this.input);
    host.append(this.root);
    this.input.addEventListener('input',()=>this.directory.cancelCompletion());
    this.input.addEventListener('compositionstart',()=>{this.composing=true;this.changed()});
    this.input.addEventListener('compositionend',()=>{this.composing=false;this.changed()});
    for(const event of ['input','select','keyup','selectionchange','focus','blur']){
      this.input.addEventListener(event,()=>this.changed());
    }
  }

  get capturing(){return this.active&&!this.root.hidden}
  private get distant(){return this.archive||this.display==='Studio'}
  private refreshIndex(){
    const lines=this.directory.visible;
    const number=this.directory.label;
    this.listing.textContent=[...lines,number].filter(Boolean).join('\n');
    const row=(s:string)=>wrap([{text:s,ink:this.ink}],undefined,cellWidth(s))[0];
    this.index=lines.map(row);
    this.pageNumber=number?row(number):undefined;
    this.pending=true;
  }
  get waiting(){return this.input.readOnly}
  get readingLongText(){return this.reading&&this.lastPage>0}
  // Excerpt synchronised with the current CRT rows, including paragraphs.
  get readingExcerpt(){
    if(!this.readingLongText)return;
    const rows=this.sceneRows.slice(this.offset,this.offset+this.capacity);
    const first=rows.find(row=>row.cells.length)?.cells[0];
    const last=rows.reverse().find(row=>row.cells.length)?.cells.at(-1);
    return first&&last?this.body.textContent.slice(first.index,last.index+last.char.length):'';
  }
  // A walk shares one bitmap between two physical monitors. Keep the source
  // path and listing on that bitmap until the destination camera settles.
  get travelling(){return !!this.journey}
  beginTravel(){
    this.journey={};
    this.nextLesson=undefined;
    this.quiet=this.reading=false;
    this.setExecuting(true);
    this.replace({command:'',reply:'',description:room.travelling},false);
  }
  endTravel(){
    const arrival=this.journey;
    if(!arrival)return;
    this.journey=undefined;
    if(arrival.frame)this.present(arrival.frame,arrival.lesson);
    else this.replace({command:'',reply:'',description:''},false);
    if(arrival.intro)this.showOpening(...arrival.intro);
  }
  present(frame:TerminalFrame,lesson=false){
    if(this.journey){
      this.journey.frame=frame;
      this.journey.lesson=lesson;
      return;
    }
    const {cwd,entries,command,reply,description,lockedBy,quiet,listing}=frame;
    this.quiet=!!quiet&&!this.input.value;
    this.archive=cwd.startsWith('Room:/fileroom');
    this.prompt.textContent=cwd+'$';
    if(this.directory.set(cwd,entries,listing))this.refreshIndex();
    this.pending=true;
    if(lesson)return;
    this.reading=/^cat\s/i.test(command)&&reply.startsWith('[ok]');
    const question=reply.startsWith('do u want')?reply:'';
    this.replace({command,reply,description:[question,description,lockedBy&&'['+lockedBy+']'].filter(Boolean).join('\n')},false);
  }
  showOpening(frame:IntroFrame,locked:boolean){
    if(this.journey){this.journey.intro=[frame,locked];return}
    this.reading=false;
    // A lesson that names a command is also an invitation to type it.
    // Keep it off the glass until the same input lock releases the cursor.
    this.nextLesson=frame.hint&&this.executing&&!locked?frame:undefined;
    this.replace(this.nextLesson?{command:'',reply:'',description:''}:frame,locked);
  }
  private replace(frame:IntroFrame,locked:boolean){
    const {description,guide,hint}=frame;
    this.locked=locked;
    this.input.readOnly=locked||this.executing;
    this.body.textContent=[description,guide,hint&&hint+'  ↵ Enter'].filter(Boolean).join('\n');
    const lesson=hint?lessonLayout(description,guide??'',hint,this.textCols):undefined;
    const prose=panelProse(this.display,lesson?.body??description,this.ink,this.reading,!lesson&&/^help$/i.test(frame.command));
    this.sceneRows=prose.rows;
    this.textInset=prose.inset;
    this.fullPage=prose.full;
    this.guide=lesson?wrap([{text:lesson.hints.join('\n'),ink:this.stripe}],undefined,this.textCols):[];
    this.offset=0;
    this.lastPage=0;
    this.pending=true;
  }
  setExecuting(value:boolean){
    if(this.executing===value)return;
    this.executing=value;
    this.input.readOnly=this.locked||value;
    if(!value&&this.nextLesson)this.showOpening(this.nextLesson,false);
    this.pending=true;
  }
  private changed(){
    if(this.input.value||this.composing)this.quiet=false;
    this.caretTime=playNow();
    this.pending=true;
  }
  mount(show:boolean){
    this.root.hidden=!show;
    if(!show)this.release();
    this.pending=true;
  }
  focus(){
    if(this.root.hidden)return;
    this.active=true;
    this.input.disabled=false;
    this.input.focus({preventScroll:true});
    this.changed();
  }
  release(){
    this.active=false;
    this.input.blur();
    this.input.disabled=true;
    this.pending=true;
  }
  // While the call connects, keep the live index and WAIT cursor, but the
  // phone question has already been answered. Ordinary blur keeps everything.
  depart(){
    this.release();
    this.reading=false;
    this.input.value='';
    this.directory.cancelCompletion();
    this.replace({command:'',reply:'',description:''},false);
  }
  resetFiles(){
    this.journey=undefined;
    this.nextLesson=undefined;
    this.input.value='';
    this.composing=this.reading=false;
    this.replace({command:'',reply:'',description:''},false);
    this.directory.set('',[]);
    this.directory.cancelCompletion();
    this.refreshIndex();
  }
  private complete(){
    const start=this.input.selectionStart;
    if(start===null||start!==this.input.selectionEnd)return;
    const result=this.directory.complete(this.input.value,start,this.lookup);
    if(!result)return;
    this.input.value=result.value;
    this.input.setSelectionRange(result.caret,result.caret);
  }
  scroll(lines:number){
    // The wheel stops when the final line comes into view. From a partial
    // keyboard page, scrolling up still moves one wheel step at a time.
    const limit=Math.max(this.offset,this.sceneRows.length-this.capacity);
    this.offset=Math.max(0,Math.min(limit,this.offset-lines));
    this.pending=true;
  }
  get canNavigate(){return !this.composing&&!this.input.value&&!this.input.readOnly&&!this.waiting}
  key(e:KeyboardEvent){
    const composing=e.isComposing||this.composing||e.keyCode===229;
    const step=pageStep(e.key,e.ctrlKey);
    if(step){
      e.preventDefault();
      if(this.waiting||composing)return;
      if(this.readingLongText){
        this.offset=pageStart(this.offset,this.capacity,step,this.lastPage);
        this.pending=true;
      }else if(this.directory.turn(step))this.refreshIndex();
      return;
    }
    if(composing)return;
    // Empty-line shelf and drawer moves are handled before the terminal.
    // Otherwise keep the current caret and selection on vertical arrows.
    if(e.key==='ArrowUp'||e.key==='ArrowDown'){
      e.preventDefault();
      return;
    }
    if(e.key!=='Tab')this.directory.cancelCompletion();
    if(e.ctrlKey&&(e.key==='End'||e.key==='Home')){
      e.preventDefault();
      this.scroll(e.key==='Home'?Infinity:-Infinity);
      return;
    }
    if(e.key==='Escape'){e.preventDefault();this.release();return}
    if(this.input.readOnly){e.preventDefault();return}
    if(document.activeElement!==this.input)this.focus();
    if(e.key==='Enter'){
      e.preventDefault();
      const line=this.input.value.trim();
      this.input.value='';
      if(line||this.display==='Lab'||this.display==='Studio')this.submit(line);
    }else if(e.key==='Tab'&&!e.shiftKey){
      e.preventDefault();
      this.complete();
    }else if(e.ctrlKey&&e.key.toLowerCase()==='c'&&this.input.selectionStart===this.input.selectionEnd){
      e.preventDefault();
      this.input.value='';
    }
    this.changed();
  }
  get caret(){return this.anchor}
  positionIME(x:number,y:number){
    if(this.capturing){
      const px=Math.round(x)+'px',py=Math.round(y)+'px';
      if(this.input.style.left!==px)this.input.style.left=px;
      if(this.input.style.top!==py)this.input.style.top=py;
    }
  }
  private drawInput(){
    const ctx=this.ctx;
    const waiting=this.input.readOnly;
    const raw=waiting?'<< WAIT >>':this.input.value;
    const a=waiting?raw.length:this.input.selectionStart??raw.length,b=waiting?a:this.input.selectionEnd??a;
    // The ghost lives on the glass only. Enter, clipboard, IME and
    // selection all continue to see exactly what was typed until Tab.
    const ghost=this.active&&!waiting&&!this.composing&&a===b?this.directory.preview(raw,a,this.lookup):'';
    const prompt=commandPrefix(this.prompt.textContent??'',raw+ghost,this.cols);
    const lines=wrap([
      {text:prompt,ink:this.inputInk},
      {text:raw.slice(0,a),ink:this.commandInk},
      {text:raw.slice(a,b),ink:this.commandInk,selected:true},
      {text:raw.slice(b),ink:this.commandInk},
      {text:ghost,ink:this.commandInk+'68'}
    ],undefined,this.cols);
    const {row,col}=caretAt(lines,prompt.length+a,this.cols);
    const count=Math.min(3,Math.max(row+1,lines.length));
    const start=Math.max(0,row-count+1);
    const baseline=this.height-Math.round(this.height*.062)-count*pitch;
    ctx.fillStyle=this.inputBand;
    ctx.fillRect(this.edge,baseline-3,this.width-this.edge*2,count*pitch+6);
    for(let j=0;j<count;j++){
      const line=lines[start+j];
      if(line)text(ctx,line,baseline+j*pitch,this.indent,this.distant,
        this.display==='Lab'?undefined:this.inputInk,this.display==='Lab'?undefined:palettes[this.display].paper);
    }
    const cx=this.indent+col*cell,cy=baseline+(row-start)*pitch;
    const digits=this.display==='Lab'&&raw.match(/^\s*echo\s+['"]?(0x[0-9a-f]+|\d+)/i)?.[1].length;
    const badge=digits&&digits>=noteCapacity?digits+'/'+noteCapacity:ghost?'Tab':'';
    if(badge){
      const tail=lines[start+count-1]?.cells.at(-1);
      const used=Math.max((tail?.x??0)+(tail?.width??0),row===start+count-1?col+1:0);
      const width=(badge.length+1)*cell*.8;
      const x=this.width-this.indent-width;
      if(this.indent+(used+1)*cell<x){
        ctx.save();
        ctx.fillStyle=this.inputInk;
        ctx.globalAlpha=.8;
        ctx.fillRect(x,baseline+(count-1)*pitch+4,width,pitch-8);
        ctx.font='bold 28px '+consoleFace;
        ctx.fillStyle=palettes[this.display].paper;
        ctx.textAlign='center';
        ctx.textBaseline='middle';
        ctx.fillText(badge,x+width/2,baseline+(count-.47)*pitch);
        ctx.restore();
      }
    }
    this.anchor.x=cx/this.width;this.anchor.y=(cy+pitch)/this.height;
    if(this.blink&&a===b&&!waiting){
      ctx.fillStyle=ctx.strokeStyle=this.inputInk;
      if(this.active)ctx.fillRect(cx,cy+5,raw.length===a&&!ghost?cell-2:4,pitch-9);
      else ctx.strokeRect(cx,cy+5,cell-2,pitch-9);
    }
    return baseline;
  }

  private drawLine(row:Row,y:number,size:number,right=false,inset=this.indent){
    const last=row.cells.at(-1);
    if(!last)return;
    const width=(last.x+last.width)*cell;
    const fit=Math.min(size,(this.width-2*inset)/width);
    this.ctx.save();
    this.ctx.translate(right?this.width-inset-width*fit:inset,y);
    this.ctx.scale(fit,size);
    text(this.ctx,row,0,0,this.distant);
    this.ctx.restore();
  }
  // Body rules stay inset. The header fills the glass, including both corners.
  private drawPanels(baseline:number){
    const ctx=this.ctx;
    const band=(y:number,thickness:number)=>{
      ctx.fillStyle=this.stripe;
      // Keep the old centre lines, text baselines and directory grid.
      ctx.fillRect(this.edge,y+thickness/4,this.width-this.edge*2,thickness/2);
    };
    const lcd=this.display==='Studio';
    const {height,rule,lower,gap,upper,top,end,capacity,linePitch,pageHeight}=
      panelLayout(this.display,this.height,baseline,this.guide.length,this.sceneRows.length,this.fullPage);
    const size=(this.cols+1)/directoryCols(this.display);
    const linesHeight=(this.pageNumber?3:this.index.length)*pitch*size;
    ctx.fillStyle=this.stripe;
    ctx.fillRect(0,0,this.width,height);
    const label=this.topBar.trim();
    if(label){
      ctx.save();
      ctx.textAlign='center';
      ctx.textBaseline='alphabetic';
      ctx.font='400 '+Math.round(height*.69)+'px '+consoleFace;
      const metrics=ctx.measureText(label);
      // Account for the bezel on the flat panel and the CRT's overscan.
      const y=height*(lcd?.60:this.archive?.61:this.display==='Lab'?.57:.45);
      const x=(this.width+metrics.actualBoundingBoxLeft-metrics.actualBoundingBoxRight)/2;
      const baseline=y+(metrics.actualBoundingBoxAscent-metrics.actualBoundingBoxDescent)/2;
      // Inverse text loses its thinnest strokes to the bright band.
      ctx.fillStyle=ctx.strokeStyle='#050505';
      ctx.lineWidth=this.distant?1.45:.85;
      ctx.lineJoin='round';
      ctx.strokeText(label,x,baseline);
      ctx.fillText(label,x,baseline);
      ctx.restore();
    }
    band(upper,rule);
    band(lower,rule);
    const indexTop=upper+rule+(gap-linesHeight)/2;
    this.index.forEach((row,i)=>this.drawLine(row,indexTop+i*pitch*size,size));
    if(this.pageNumber)this.drawLine(this.pageNumber,indexTop+2*pitch*size,size,true);

    this.guide.forEach((row,i)=>text(ctx,row,end+i*pitch,this.textInset,this.distant));
    const atEnd=this.lastPage>0&&this.offset===this.lastPage;
    this.capacity=capacity;
    this.lastPage=lastPageStart(this.sceneRows.length,this.capacity);
    this.offset=atEnd?this.lastPage:Math.min(this.offset,this.lastPage);
    this.sceneRows.slice(this.offset,this.offset+this.capacity).forEach((row,i)=>
      this.drawLine(row,top+i*linePitch,1,false,this.textInset));
    if(pageHeight){
      const number=prosePage(this.sceneRows.length,capacity,this.offset);
      const row=wrap([{text:number,ink:this.ink}],undefined,this.cols)[0];
      this.drawLine(row,upper-pageHeight-2,size,true);
    }
  }
  paint(now:number,reduced:boolean,topBar:string,movie?:DvdScreen){
    if(movie?.active&&!this.input.value){
      // Keep the terminal state intact and repaint it on the first frame
      // after playback or when typing an eject command.
      this.pending=true;
      return movie.paint(this.ctx,this.width,this.height,now);
    }
    if(this.input.value)this.quiet=false;
    if(this.quiet&&!this.pending)return false;
    const blink=!this.capturing||reduced||(now-this.caretTime)%1030<615;
    if(!this.pending&&blink===this.blink&&topBar===this.topBar)return false;
    this.topBar=topBar;
    this.pending=false;
    this.blink=blink;
    const ctx=this.ctx;
    ctx.fillStyle=palettes[this.display].paper;
    ctx.fillRect(0,0,this.width,this.height);
    if(!this.quiet)this.drawPanels(this.drawInput());
    return true;
  }
}
