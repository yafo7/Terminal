import {PUZZLE_CONFIG as puzzle} from './puzzleConfig.ts';

// The author has not supplied tutorial dialogue. Keep the instruction sheet
// separate from puzzle state and only exercise existing, reversible commands.
export const lessons = [
  { command: 'ls', title: '列出当前目录', info: 'Room:/      当前目录\n\n文件夹 /    道具    文本 .txt' },
  { command: 'cd fileroom', title: '打开档案室' },
  { command: 'cd ..', title: '返回上一级' },
  { command: 'run light', title: '关闭台灯', info: 'run <设备>      操作房间里的道具\ncat <文件>      阅读\nquit            放回' },
  { command: 'run light', title: '点亮台灯', info: 'mv <文件> <目录>    移动\necho <内容> > note  写便签\ndel <目标>          删除' },
  { command: 'cat photo1', title: '查看合照', info: 'photo1.png  =  photo1\n\nquit   放回' },
  { command: 'quit', title: '放回合照' },
] as const;

export const transcript=puzzle.openingCalls[0];
export type IntroPhase='tutorial'|'returning'|'ringing'|'listening'|'playing';
export type IntroFrame={
  command:string;
  reply:string;
  description:string;
  hint?:string;
  progress?:string;
};
type OpeningPort={
  callText?:string;
  show:(frame:IntroFrame)=>void;
  execute:(line:string)=>{reply:string;description:string;accepted:boolean};
  ring:()=>void;
  answer:()=>Promise<void>;
  begin:()=>void;
};

function normalized(line:string){
  return line.trim().toLowerCase().replace(/\s+/g,' ')
    .replace(/^q$/,'quit')
    .replace(/^(run (?:phone|light))\.device$/,'$1')
    .replace(/^cat photo1\.(?:txt|png)$/,'cat photo1')
    .replace(/^cd \/?room\/?$/,'cd ..')
    .replace(/^cd fileroom\/$/,'cd fileroom');
}

/** Only the guide's own natural end can hand control to the game clock.
 * No puzzle commands or phone-number prompts are entered during an incoming call. */
export class Opening {
  private step=0;
  private port:OpeningPort;
  phase:IntroPhase='tutorial';
  constructor(port:OpeningPort){this.port=port}
  get active(){return this.phase!=='playing'}
  get locked(){return this.phase==='returning'||this.phase==='listening'}
  get expected(){
    if(this.phase==='ringing')return 'run phone';
    if(this.phase==='tutorial')return lessons[this.step].command;
    return '';
  }
  showLesson(command='',reply='电脑操作教程',description=''){
    const lesson=lessons[this.step];
    const info='info' in lesson ? lesson.info : description;
    this.port.show({
      command,reply,description:info,
      hint:lesson.command,
      progress:`${this.step+1} / ${lessons.length}    ${lesson.title}`
    });
  }
  handle(line:string){
    if(!this.active)return false;
    if(this.locked)return true;
    if(normalized(line)!==normalized(this.expected)){
      if(this.phase==='ringing')this.showRinging(line);
      else this.showLesson(line,'[?] '+this.expected);
      return true;
    }
    if(this.phase==='ringing'){
      this.phase='listening';
      this.port.show({command:line,reply:'[phone] 已接听',description:this.port.callText??transcript});
      void this.listen();
      return true;
    }
    const result=this.port.execute(this.expected);
    if(!result.accepted){
      this.showLesson(line,result.reply,result.description);
      return true;
    }
    this.step++;
    if(this.step===lessons.length){
      // Wait for the actual return animation; do not ring on the Enter key.
      this.phase='returning';
      this.port.show({command:line,...result});
    }else this.showLesson(line,result.reply,result.description);
    return true;
  }
  returned(){
    if(this.phase!=='returning')return;
    this.phase='ringing';
    this.showRinging();
    this.port.ring();
  }
  private showRinging(command='quit'){
    this.port.show({command,reply:'[phone] 来电',description:'',hint:'run phone',progress:'接听电话'});
  }
  private async listen(){
    await this.port.answer();
    this.phase='playing';
    this.port.begin();
    this.port.show({command:'run phone',reply:'[phone] 通话结束',description:this.port.callText??transcript});
  }
}

