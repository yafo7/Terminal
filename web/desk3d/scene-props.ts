import * as T from 'three';
import { drink } from './desk-motion.ts';
import type { Stage } from './stage';
import type { SceneAction, SceneActionResult } from './scene-command-bus';
import {
  angle,
  diaryLeaf,
  liftCD,
  present,
  ramp,
  releaseBinding,
  slide,
  spinRadians,
  swapDisc,
  type Motion,
} from './prop-motion.ts';

type Animation = {
  start: number;
  duration: number;
  step: Motion;
  done?: (now:number) => void;
};

type ActiveRead = {
  key: string;
  motion: Motion;
  progress: number;
  returning: boolean;
  auto: boolean;
  duration:number;
  returnAt:number;
};

function firstObject(stage: Stage, key: string, index = 0): T.Object3D | undefined {
  return stage.interactive.get(key)?.[index];
}

function findNode(root: T.Object3D, predicate: (node: T.Object3D) => boolean): T.Object3D | undefined {
  let result: T.Object3D | undefined;
  root.traverse(node => {
    if (!result && predicate(node)) result = node;
  });
  return result;
}

function targetBookIndex(target?: string): number {
  const match = /x07-y03-(\d+)/i.exec(target ?? '');
  return match ? Math.max(0, Number(match[1]) - 1) : 3;
}

function cabinetKey(target?: string): string | undefined {
  const match = /^cb[1-4]-[1-5]$/i.exec(target ?? '');
  return match ? `drawer:${match[0].toLowerCase()}` : undefined;
}

/**
 * Runtime animation adapter for the scene hierarchy retained by stage.ts.
 * It deliberately owns transforms only while an item is being inspected.
 */
export class ScenePropController {
  private stage?: Stage;
  private animation?: Animation;
  private activeRead?: ActiveRead;
  private drawers = new Map<T.Object3D,{motion:Motion,amount:number,time:number}>();
  private selectedDrawer?:T.Object3D;
  private spinning = false;
  private spinAngle = 0;
  private spinLast = 0;
  private boardLit = false;
  private receiver = 0;
  private receiverTarget = 0;
  private receiverTime = 0;
  private darkSince?:number;
  private refreshStart?:number;
  onReturn?:(key:string)=>void;

  get viewing(){return !!this.activeRead}
  get receiverOut(){return !!(this.receiver||this.receiverTarget)}
  get returning(){return !!this.activeRead?.returning || (this.receiver>0&&!this.receiverTarget)}
  get autoReturning(){return this.returning||!!this.activeRead?.auto}

  returnToRest(){
    if(this.activeRead&&!this.activeRead.returning)this.closeRead();
    if(this.receiverTarget)this.hang();
  }
  private hang(){
    this.receiverTarget=0;
    this.receiverTime=performance.now();
    if(!this.receiver&&!this.activeRead)this.stage?.setInteractiveLive(false);
  }
  private openedBooks = new Set<string>();
  private cdSpinning = false;
  private cdSpinAngle = 0;
  private cdSpinLast = 0;

  attach(stage: Stage) {
    if (this.receiver) this.stage?.setReceiverMotion(0);
    if (this.activeRead) {
      this.activeRead.motion(0);
      this.finishRead();
    }
    if(this.refreshStart!==undefined)this.stage?.refreshScreen(1);
    this.refreshStart=undefined;
    // The Room keeps its meshes when the camera turns back to the desk.
    this.selectDrawer();
    if(stage!==this.stage){
      for(const drawer of this.drawers.values())drawer.motion(0);
      this.drawers.clear();
      this.darkSince=undefined;
    }
    this.stage = stage;
    this.animation = undefined;
    this.activeRead = undefined;
    this.spinning = false;
    this.spinAngle = 0;
    this.boardLit = false;
    this.receiverTarget = this.receiver = 0;
    this.openedBooks.clear();
    this.cdSpinning = false;
    this.cdSpinAngle = 0;
    this.cdSpinLast = 0;
    stage.setInteractiveLive(false);
  }

  update(now: number): boolean {
    const lamp=this.stage?.deskLamp;
    const adapting=!!lamp?.off&&this.darkSince!==undefined;
    if(adapting&&lamp){
      lamp.adaptation=ramp(now-this.darkSince!,260,4450);
      if(lamp.adaptation>=1)this.darkSince=undefined;
    }
    const refreshing=this.refreshStart!==undefined;
    if(refreshing){
      const t=T.MathUtils.clamp((now-this.refreshStart!)/1050,0,1);
      this.stage?.refreshScreen(t);
      if(t>=1)this.refreshStart=undefined;
    }
    if(this.activeRead&&now>=this.activeRead.returnAt){
      this.onReturn?.(this.activeRead.key);
      this.closeRead(now);
    }
    let sliding=false;
    for(const [node,drawer] of this.drawers){
      const target=node===this.selectedDrawer?1:0;
      if(target&&drawer.amount===1)continue;
      const step=Math.max(0,now-drawer.time)/650;
      drawer.time=Math.max(drawer.time,now);
      drawer.amount=target?Math.min(1,drawer.amount+step):Math.max(0,drawer.amount-step);
      drawer.motion(ramp(drawer.amount));
      sliding=true;
      if(drawer.amount===0&&!target)this.drawers.delete(node);
    }
    const lifting = this.receiver !== this.receiverTarget;
    if (lifting && this.stage) {
      const step = Math.max(0, now - this.receiverTime) / 1000;
      this.receiverTime = Math.max(this.receiverTime, now);
      this.receiver = this.receiverTarget ? Math.min(1,this.receiver+step) : Math.max(0,this.receiver-step);
      this.stage.setReceiverMotion(this.receiver);
      if (!this.receiver && !this.activeRead) this.stage.setInteractiveLive(false);
    }
    const animation = this.animation;
    if (animation) {
      const t = T.MathUtils.clamp((now - animation.start) / animation.duration, 0, 1);
      animation.step(t);
      if (t >= 1) {
        this.animation = undefined;
        animation.done?.(now);
      }
    }
    if (this.spinning && this.stage) {
      const player = firstObject(this.stage, 'M-089');
      const spinNode = player && findNode(player, node => node.userData.interaction === 'spin');
      if (spinNode) {
        this.spinAngle += spinRadians(Math.max(0, now - this.spinLast), 33.333333333333336);
        spinNode.rotation.y = this.spinAngle;
      }
      this.spinLast = now;
    }
    if (this.cdSpinning && this.stage) {
      const dvd = firstObject(this.stage, 'M-075');
      const motor = dvd && findNode(dvd, node => node.userData.part === 'cd_motor');
      if (motor) {
        const rpm = Number(motor.userData.preview_rpm) || 34;
        this.cdSpinAngle += spinRadians(Math.max(0, now - this.cdSpinLast), rpm);
        // The spindle, retaining teeth and the disc are children of the same
        // authored motor node. Rotating that node keeps the hub concentric
        // with the recessed tray while the tray is extended.
        motor.rotation.y = this.cdSpinAngle;
      }
      this.cdSpinLast = now;
    }
    return adapting || refreshing || sliding || lifting || !!animation || this.spinning || this.cdSpinning;
  }

  private animate(duration: number, step: Motion, done?: (now:number) => void) {
    this.animation = { start: performance.now(), duration, step, done };
  }

  private finishRead() {
    if(!this.receiverOut)this.stage?.setInteractiveLive(false);
    this.activeRead = undefined;
  }

  private present(key: string, index = 0, orientation = angle('x', 0), auto = false): SceneActionResult {
    const stage = this.stage;
    const object = stage && firstObject(stage, key, index);
    if (!stage || !object) {
      return { handled: false, reply: '[error] 当前场景没有这个对象', description: `未找到可交互对象：${key}` };
    }
    if(this.animation||this.activeRead)return {handled:false,reply:'[busy]',description:'请先放回当前道具。'};
    const isCup=key==='cup';
    // Lift the wide frame above the handle of the mug before moving left.
    const lift=key==='card'?.225:key==='photo1'?.286:key==='photo2'?.242:0;
    const side=key==='photo2'||key==='card'?-1:1;
    const pose=angle('z',.027*side).multiply(angle('y',-.119*side))
      .multiply(angle('x',-.056)).multiply(orientation);
    const motion=isCup&&auto?drink(object,stage.camera):present(object,stage.camera,pose,undefined,true,.74,true,lift);
    stage.setInteractiveLive(true,object);
    const duration=isCup&&auto?2020:1340;
    const read:ActiveRead={key,motion,progress:0,returning:false,auto,duration,returnAt:Infinity};
    this.activeRead=read;
    this.animate(duration,t=>{read.progress=t;motion(t)},now=>{if(auto)read.returnAt=now+3000});
    return {reply:'[ok] 对象已移至镜头前',description:isCup?'现在时间比你更渴了。':auto?'':'输入 q、quit 或按 Esc 放回。'};
  }

  private closeRead(now=performance.now()):SceneActionResult{
    const active=this.activeRead;
    if(!active)return {reply:'[ok] 已退出阅读',description:'当前没有悬浮阅读对象。'};
    if(!active.returning){
      active.returning=true;
      active.returnAt=Infinity;
      const from=active.progress;
      this.animation={start:now,duration:Math.max(1,active.duration*from),
        step:t=>active.motion(from*(1-t)),done:()=>this.finishRead()};
    }
    return {reply:'[ok] 已退出阅读',description:'道具正在沿原路径返回原位。'};
  }

  private selectDrawer(node?:T.Object3D){
    // One track per physical drawer. Reuse its closed pose when reversing
    // or re-entering a directory before the slide has finished.
    if(this.selectedDrawer===node)return;
    const time=performance.now();
    if(this.selectedDrawer)this.drawers.get(this.selectedDrawer)!.time=time;
    this.selectedDrawer=node;
    if(!node)return;
    const current=this.drawers.get(node);
    if(current)current.time=time;
    else this.drawers.set(node,{motion:slide(node),amount:0,time});
  }

  private moveDrawer(target?: string): SceneActionResult | undefined {
    const stage = this.stage;
    const key = cabinetKey(target);
    const shelfDrawer = stage && target?.toLowerCase() === 'x02-y02'
      ? firstObject(stage, 'M-083')
      : undefined;
    if(!key)this.selectDrawer();
    if (!stage || (!key && !shelfDrawer)) return undefined;
    const drawer = shelfDrawer ?? firstObject(stage, key!);
    if (!drawer) return undefined;
    const slideNode = findNode(drawer, node =>
      node.userData.part === 'drawer' ||
      node.userData.travel_axis === '-Y' ||
      node.name === 'Sliding drawer',
    ) ?? drawer;
    if(key)this.selectDrawer(slideNode);
    else{
      const motion=slide(slideNode);
      stage.setInteractiveLive(true);
      this.animate(650,t=>motion(ramp(t)),()=>stage.setInteractiveLive(false));
    }
    return {
      reply: '[ok] 抽屉已打开',
      description: shelfDrawer ? 'x02-y02 单层金属抽屉沿滑轨拉出。' : `${target} 抽屉沿滑轨拉出。`,
    };
  }

  private openBook(key: 'diary' | 'sketchbook'): SceneActionResult | undefined {
    const stage = this.stage;
    const book = stage && firstObject(stage, key);
    if (!stage || !book) return undefined;
    if (this.openedBooks.has(key)) {
      return {
        handled: false, reply: key === 'diary' ? '[ok] 日记已打开' : '[ok] 画册已打开',
        description: key === 'diary' ? '日记页面已经展开。' : '画册封面已经展开。',
      };
    }
    const cover = findNode(book, node => node.userData.book_part === 'cover');
    const band = findNode(book, node => node.userData.book_part === 'fastening');
    if (!cover) return undefined;
    const binding = band ? releaseBinding(cover, band) : (t: number) => {
      cover.rotation.z = cover.userData.open_radians * ramp(t);
    };
    const leaf = key === 'diary'
      ? findNode(book, node => node.userData.part === 'diary_page')
      : undefined;
    const page = leaf ? diaryLeaf(leaf) : undefined;
    this.openedBooks.add(key);
    stage.setInteractiveLive(true);
    this.animate(920, t => {
      const eased = ramp(t);
      binding(eased);
      if (page) page(ramp(t, .42, 1));
    }, () => stage.setInteractiveLive(false));
    return {
      reply: key === 'diary' ? '[ok] 日记已打开' : '[ok] 画册已打开',
      description: key === 'diary' ? '日记本翻开，日期页面已露出。' : '画册封面翻开，画作目录已露出。',
    };
  }

  private run(target = '', args: string[] = []): SceneActionResult | undefined {
    const stage = this.stage;
    if (!stage) return undefined;
    const key = target.toLowerCase();
    if (key === 'light' && stage.deskLamp) {
      const lamp=stage.deskLamp;
      lamp.off=!lamp.off;
      lamp.adaptation=lamp.off?0:1;
      this.darkSince=lamp.off?performance.now():undefined;
      return {reply:lamp.off?'[ok] 台灯已关闭':'[ok] 台灯已点亮'};
    }
    if(key==='cup'&&firstObject(stage,'cup'))return this.present('cup',0,angle('x',0),true);
    if (key === 'key') return firstObject(stage,'key') ? this.present('key', 0, angle('x', Math.PI / 2),true) : undefined;
    if (key === 'board') {
      this.boardLit = !this.boardLit;
      const board = firstObject(stage, 'M-074');
      if (board) {
        const base = board.scale.clone();
        this.animate(420, t => board.scale.copy(base).multiplyScalar(1 + .015 * ramp(t)));
      }
      if (!args[0]) return;
      return {
        reply: '[ok] 拓图板已点亮',
        description: this.boardLit ? '板面亮度已增强，二维码区域可供查看。' : '拓图板恢复待机亮度。',
      };
    }
    if (key === 'controller'||key==='player') {
      const yes=key==='player'||/^(y|yes)$/i.test(args[0]??'');
      this.spinning = yes;
      this.spinLast = performance.now();
      return {
        reply: yes ? '[ok] 播放开始' : '[ok] 播放停止',
        description: yes ? '黑胶唱片开始旋转，唱针保持在唱片沟槽。' : '唱片停止旋转。',
      };
    }
    if (key === 'dvd') {
      const dvd = firstObject(stage, 'M-075');
      const motor = dvd && findNode(dvd, node => node.userData.part === 'cd_motor');
      if (!dvd || !motor) {
        return {
          handled: false, reply: '[error] 当前场景没有 DVD 播放机',
          description: '请先进入 Lab 工作台。',
        };
      }
      this.cdSpinning = true;
      this.cdSpinLast = performance.now();
      return {
        reply: '[ok] DVD 播放开始',
        description: '托盘中心主轴开始旋转，光盘由圆形槽位和中心柱固定。',
      };
    }
    if (key === 'easel') {
      const easel = firstObject(stage, 'easel');
      if (easel) {
        const base = easel.scale.clone();
        this.animate(820, t => easel.scale.copy(base).multiplyScalar(1 + .02 * Math.sin(Math.PI * ramp(t))));
      }
      if (!args[0]) return;
      return { reply: '[ok] 画架已准备', description: args[0] ? `正在绘制：${args[0]}` : '画布已准备。' };
    }
    if (key === 'diary') return this.present('diary', 0, angle('x', Math.PI / 2),true);
    if (key === 'sketchbook') return this.present('sketchbook', 0, angle('x', .18),true);
    if (key === 'computer') {
      this.refreshStart=performance.now();
      return { reply: '[ok] 屏幕已刷新', description: '电脑从上到下完成一次扫描刷新。' };
    }
    return undefined;
  }

  handleAction(action: SceneAction): SceneActionResult | void {
    const stage = this.stage;
    if (!stage) return;
    if (action.kind === 'quit') {
      if (action.target === 'phone') {
        this.hang();
        return;
      }
      if (action.target) return;
      return this.closeRead();
    }
    if (action.kind === 'read') {
      const target = (action.target ?? '').toLowerCase();
      if (target === 'photo1' || target === 'photo1.txt') return this.present('photo1');
      if (target === 'photo2' || target === 'photo2.txt') return this.present('photo2');
      if (target === 'card' || target === 'card.txt') return this.present('card', 0, angle('x', Math.PI/2));
      if(target==='cup')return this.present('cup');
      if (target === 'easel' && action.args?.length) return this.closeRead();
      if (target === 'diary' || target.endsWith('.txt') && action.cwd.toLowerCase().includes('/diary')) {
        return this.present('diary', 0, angle('x', Math.PI / 2));
      }
      if (action.cwd.toLowerCase().includes('/sketchbook') &&
        /\.(?:png|jpe?g|webp)$/i.test(target)) {
        return this.present('sketchbook', 0, angle('x', .18));
      }
      if (target === 'easel') return this.present('easel', 0, angle('x', Math.PI / 2));
      if (target === 'sketchbook') return this.present('sketchbook', 0, angle('x', .18));
      if (/^x07-y03-\d+(\.txt)?$/i.test(target)) {
        return this.present('book:x07-y03', targetBookIndex(target), angle('x', Math.PI / 2));
      }
      if (target === 'key' || target === 'key.obj') return this.present('key', 0, angle('x', Math.PI / 2));
      if (target === 'box') return this.present('box', 0, angle('x', Math.PI / 2));
      if (target === 'papers') return this.present('papers', 0, angle('x', Math.PI / 2));
      return;
    }
    if (action.kind === 'change-directory') {
      const target = action.target?.toLowerCase();
      if (target === 'diary' || target === 'sketchbook') {
        return this.openBook(target);
      }
      if (target === 'dvd' || target === 'cd-player' || target === 'cdplayer') {
        return {
          reply: '[ok] 已打开 DVD 目录',
          description: 'DVD 托盘目录已打开，可使用 mv <文件>.mp4 dvd。',
        };
      }
      return this.moveDrawer(action.target);
    }
    if (action.kind === 'phone') {
      this.receiverTarget = action.target === 'phone' ? 1 : 0;
      this.receiverTime=performance.now();
      if (this.receiverTarget) stage.setInteractiveLive(true);
      else if(!this.receiver&&!this.activeRead)stage.setInteractiveLive(false);
      return;
    }
    if (action.kind === 'run') {
      return this.run(action.target, action.args);
    }
    if (action.kind === 'move') {
      const target = (action.args?.[0] ?? '').toLowerCase().split(/[\\/]/).at(-1) ?? '';
      if (target.includes('player')) {
        const player = firstObject(stage, 'M-089');
        const turntableArm = player && findNode(player, node => node.userData.interaction === 'tonearm');
        const vinyl = player && findNode(player, node => node.userData.part === 'vinyl');
        const swap = turntableArm && vinyl ? swapDisc(turntableArm, vinyl) : undefined;
        if (swap) {
          stage.setInteractiveLive(true);
          this.animate(980, t => {
            const eased = ramp(t);
            swap?.(eased);
          }, () => stage.setInteractiveLive(false));
          return {
            reply: '[ok] 已放入 player',
            description: '唱针划开，黑胶沿中轴落到唱盘，唱针随后回到唱片沟槽。',
          };
        }
      }
      if (target === 'dvd' || target === 'cd-player' || target === 'cdplayer') {
        const cdPlayer = firstObject(stage, 'M-075');
        const tray = cdPlayer && findNode(cdPlayer, node => node.userData.interaction === 'slide');
        const motor = cdPlayer && findNode(cdPlayer, node => node.userData.part === 'cd_motor');
        const disc = cdPlayer && findNode(cdPlayer, node => node.userData.part === 'cd_disc');
        const trayMotion = tray ? slide(tray) : undefined;
        if (trayMotion) {
          this.cdSpinning = true;
          this.cdSpinLast = performance.now();
          stage.setInteractiveLive(true);
          this.animate(980, t => {
            const eased = ramp(t);
            trayMotion(eased);
            // Keep the authored disc seated on the optical well. This is
            // deliberately a no-op transform that documents the invariant and
            // prevents future tray edits from detaching the disc and spindle.
            if (disc && motor && disc.parent !== motor) motor.add(disc);
          }, () => stage.setInteractiveLive(false));
          return {
            reply: '[ok] 已放入 DVD',
            description: '托盘拉出，光盘落入圆形槽位，中心固定柱开始旋转。',
          };
        }
      }
      if (target.includes('board')) {
        return this.run('board');
      }
      if (target.includes('sketchbook')) {
        return { reply: '[ok] 已放入 sketchbook', description: '画作已加入画册，可使用 cat easel 或 cat 画作阅读。' };
      }
      return { reply: '[ok] 已移动对象', description: `${action.target ?? ''} → ${action.args?.[0] ?? ''}` };
    }
    return;
  }
}
