import * as T from 'three';
import {PUZZLE_CONFIG as puzzle} from './puzzleConfig.ts';
import { mix } from './sound-mix.ts';
import { microphone, MIC_PRESS_MS } from './microphone.ts';
import { BUTTON_MS, controllerKeys, motorButton } from './motor-controller.ts';
import { recordKeys, type RecordMode } from './record-mode.ts';
import { MediaCase, cases } from './media-case.ts';
import { OpticalDrive } from './optical-drive.ts';
import { Turntable } from './turntable.ts';
import { caseSound, driveSound, effect, lockSound, previewSound, tunePreview, recordContact, recordMotor, swap, floating, paint, book } from './prop-sound.ts';
import {inspectLock} from './archive-lock.ts';
import { PropEffects } from './prop-effects.ts';
import { brushCues } from './studio-brush.ts';
import { timed } from './studio-motion.ts';
import { flipTime } from './book-binding.ts';
import type { Entry } from './studio-prints.ts';
import { angle,bookParts,diaryLeaf,liftCD,present,ramp,receiver,releaseBinding,slide,spinRadians,type Motion } from './prop-motion.ts';

const actions:Record<number,string[]>={
  1:['刷新屏幕'],2:['调频','关闭'],3:['调暗','点亮'],7:['调频','关闭'],8:['拿起听筒','挂回听筒'],
  9:['响铃'],10:['查看'],13:['查看'],24:['刷新屏幕'],25:['刷新屏幕'],26:['开启麦克风','关闭麦克风'],
  47:['浮起','放回'],49:['查看合照','放回'],50:['查看独照','放回'],64:['查看'],65:['查看'],
  71:['查看名片','放回'],72:['拉开抽屉','推回抽屉'],74:['增强背光','恢复背光'],
  75:['弹出托盘','收回托盘'],78:['查看钥匙','放回'],79:['抽出阅读','放回'],81:['调暗','点亮'],
  82:['调暗','点亮'],83:['拉开抽屉','推回抽屉'],85:['打开档案盒','合上档案盒'],86:['展开文件','放回'],
  89:['播放','暂停'],90:['按下'],91:['抽出','放回'],92:['查看画作','放回'],96:['展开','合上'],
  97:['刷新屏幕'],98:['查看'],101:['调频','关闭'],102:['翻开','合上'],103:['风动','暂停'],
  104:['开锁','合锁'],
};
const response:Record<number,string>={
  10:'不是在你手中了吗？',13:'不是在你手中了吗？',98:'不是在你手中了吗？',
  47:'现在时间比你更渴了。',49:'这是和你最爱之人的合影',50:'so cute！Just save the world for her',
  64:'旅游时的照片',65:'自拍ing',71:puzzle.labPhone,
};
type Choice={obj:T.Object3D,label:string};

export class PropPreview{
  readonly code:number;
  readonly effects:PropEffects;
  readonly choices:Choice[]=[];
  private readonly root:T.Group;
  private readonly camera:T.PerspectiveCamera;
  private readonly nodes:T.Object3D[]=[];
  private readonly refresh:()=>void;
  private readonly rest=new Map<T.Object3D,()=>void>();
  private flight?:Motion;
  private animation?:{start:number,duration:number,step:Motion,done?:()=>void};
  private loop?:(now:number)=>void;
  private opened=false;
  private reading=false;
  private tuneValue=.5;
  private mic?:ReturnType<typeof microphone>;
  private active=-1;
  private selection=0;
  private deck?:Turntable;
  private dvd?:OpticalDrive;
  private dvdDemo=false;
  private sleeve?:MediaCase;
  private previewZoom?:number;
  private lastTick=0;
  private motorMode:RecordMode='stop';
  private cdLift?:Motion;
  private curtains?:T.AnimationMixer;
  private pictureFlight?:Motion;
  private offEasel=false;
  private page=0;
  private readonly leaves:Motion[]=[];
  private readonly entries:Entry[];
  message='';
  changed=()=>{};
  chooseFile=()=>{};
  constructor(id:string,root:T.Group,camera:T.PerspectiveCamera,refresh:()=>void,entries:Entry[]=[]){
    this.code=Number(id.slice(2));this.root=root;this.camera=camera;this.refresh=refresh;
    this.entries=entries;
    root.traverse(n=>this.nodes.push(n));
    this.effects=new PropEffects(this.nodes,refresh);
    const parts=(role:string)=>this.nodes.filter(n=>n.userData.part===role);
    switch(this.code){
      case 26:this.mic=microphone(root);break;
      case 72:this.choices=parts('drawer').sort((a,b)=>a.userData.slot-b.userData.slot)
        .map(obj=>({obj,label:`第 ${obj.userData.slot} 层`}));break;
      case 75:
        this.dvd=new OpticalDrive();
        this.dvd.bind(root);
        this.dvd.onKey=(key,depth)=>this.effects.shadeButton(key,depth);
        this.dvd.onCue=cue=>{
          driveSound(cue);
          if(cue==='spin'||cue==='stop')this.effects.led(cue==='spin'?1:0);
        };
        break;
      case 79:
        this.choices=bookParts(parts('volume'));
        this.selection=Math.max(0,this.choices.findIndex(c=>c.label==='x07-y03-4'));break;
      case 86:this.choices=parts('folder').sort((a,b)=>b.position.y-a.position.y)
        .map((obj,i)=>({obj,label:`文件 ${i+1}`}));break;
      case 89:
        this.deck=new Turntable();
        this.deck.bind(root);
        this.deck.onMotor=recordMotor;
        this.deck.onContact=recordContact;
        this.deck.onSwap=swap;
        this.deck.onCaseSound=caseSound;
        break;
      case 90:this.choices=controllerKeys(root)
        .map((obj,i)=>({obj,label:['播放键','停止键','倒放键'][i]??`按键 ${i+1}`}));break;
      case 91:this.choices=(['player','dvd'] as const).flatMap(device=>cases(root,device)
        .map((obj,i)=>({obj,label:`${device==='player'?'黑胶':'CD'} ${i+1}`})));break;
      case 102:
        this.choices=parts('diary_page').sort((a,b)=>a.userData.slot-b.userData.slot)
          .map((obj,i)=>({obj,label:entries[i]?.date??String(i+1)}));
        this.leaves=this.choices.map(({obj})=>diaryLeaf(obj));
        break;
    }
  }
  get index(){return this.selection}
  get label(){
    if(this.code===92&&this.offEasel)return '放回画作';
    if(this.code===91)return this.opened&&this.active===this.selection?'装回并归架':'抽出并取盘';
    if(this.deck?.ejected)return '放入唱片';
    if(this.dvd?.ejected)return '装盘';
    const list=actions[this.code];
    return list?.[this.opened&&this.active===this.selection&&list.length>1?1:0]??'';
  }
  get secondary(){
    switch(this.code){
      case 74:return '更换图纸';
      case 75:return '选择 MP4';
      case 89:return this.deck?.ejected?'':'换盘';
      case 92:return '更换画作';
      case 96:return this.pictureFlight?'放回画作':'取出画作';
      case 102:return this.reading?'放回':'悬浮阅读';
      default:return '';
    }
  }
  get busy(){return !!this.animation||!!this.deck?.swapping||!!this.dvd?.busy}
  get optionLabel(){
    if(this.code===75)return this.opened?(this.cdLift?'放回光盘':'取出光盘'):this.dvdDemo?'退盘':'装盘并播放';
    if(this.deck&&!this.deck.ejected)return '取出唱片';
    if(this.code===92&&!this.offEasel)return '取下画作';
    if(this.code===96)return '放入新画';
    return '';
  }
  get isRadio(){return [2,7,101].includes(this.code)}
  get tuning(){return this.tuneValue}
  get on(){return this.opened}
  select(i:number){
    if(this.busy||!this.choices[i])return;
    this.selection=i;
    if(this.code===102){
      if(!this.opened)this.openBook(()=>this.turnPages(i));
      else this.turnPages(i);
    }
    this.changed();
  }
  private turnPages(to:number,done?:()=>void){
    const from=this.page;
    this.active=this.selection=to;
    if(from===to){done?.();return}
    const count=Math.abs(to-from);
    const perPage=flipTime(count);
    for(let i=0;i<count;i++)effect('turn',.19,Math.sign(to-from)*.12,i*perPage/1000,1.7);
    for(const {obj} of this.choices)this.remember(obj);
    this.message='';
    this.move(perPage*count,t=>{
      const pos=T.MathUtils.lerp(from,to,t);
      this.leaves.forEach((turn,i)=>turn(T.MathUtils.clamp(pos-i,0,1)));
    },()=>{
      this.page=to;
      if(this.reading)this.message=this.entries[to]?.text??'';
      done?.();
    });
  }
  private remember(obj:T.Object3D){
    if(this.rest.has(obj))return;
    const p=obj.position.clone(),q=obj.quaternion.clone(),s=obj.scale.clone(),visible=obj.visible;
    this.rest.set(obj,()=>{
      obj.position.copy(p);obj.quaternion.copy(q);obj.scale.copy(s);obj.visible=visible;
      if(obj instanceof T.Mesh&&obj.morphTargetInfluences)obj.morphTargetInfluences.fill(0);
    });
  }
  private find(key:string,value:string){
    const node=this.nodes.find(o=>o.userData[key]===value)!;
    this.remember(node);return node;
  }
  private move(duration:number,step:Motion,done?:()=>void){
    this.animation={start:performance.now(),duration,step,done};
    this.changed();this.refresh();
  }
  update(now:number){
    const a=this.animation;
    if(a){
      const t=T.MathUtils.clamp((now-a.start)/a.duration,0,1);
      a.step(t);
      if(t>=1){this.animation=undefined;a.done?.();this.changed()}
    }
    const swapping=this.deck?.swapping;
    const moving=this.deck?.update(now);
    if(swapping&&!this.deck?.swapping)this.changed();
    const busy=this.dvd?.busy;
    const optical=this.dvd?.update(now);
    if(optical&&this.dvd){
      if(this.dvd.seconds!==undefined)this.effects.dvdTime(this.dvd.seconds);
      this.frameTray(this.dvd.extension);
    }
    if(busy&&!this.dvd?.busy)this.changed();
    this.loop?.(now);
    return !!(this.loop||this.animation||moving||optical);
  }
  private flip(duration:number,motion:()=>Motion,done?:()=>void){
    const forward=!this.opened;
    if(forward){
      this.flight=motion();this.active=this.selection;
    }
    const step=this.flight!;
    this.opened=forward;
    this.move(duration,t=>step(forward?t:1-t),()=>{
      if(!forward){this.flight=undefined;this.message='';this.active=-1}
      done?.();
    });
  }
  private frameTray(extension:number){
    // Only the isolated prop needs extra room below the fascia. The Lab
    // camera never moves. Restore the viewer's zoom as the tray goes in.
    if(this.previewZoom===undefined)return;
    this.camera.zoom=this.previewZoom*(1-.20*extension);
    this.camera.updateProjectionMatrix();
    if(!extension&&!this.dvd?.busy)this.previewZoom=undefined;
  }
  private cdSpin(){
    mix.bed('dvd','motor',.065,'effects',.35,.22)?.pitch(1.83);
    const motor=this.find('part','cd_motor');
    this.lastTick=performance.now();
    this.loop=now=>{
      motor.rotation.y+=spinRadians(Math.max(0,now-this.lastTick),motor.userData.preview_rpm);
      this.lastTick=now;
    };
  }
  private takeCD(close=false){
    this.loop=undefined;
    const replace=!!this.cdLift;
    mix.stop('dvd');
    effect('stylus',.18,0,replace?.7:0);
    const lift=this.cdLift??=liftCD(this.find('part','cd_disc'));
    this.move(840,t=>lift(replace?1-t:t),()=>{
      if(replace){
        this.cdLift=undefined;
        if(close)this.act();else this.cdSpin();
      }
    });
  }
  option(){
    if(this.busy)return;
    if(this.deck){this.vinyl(true);return}
    if(this.dvd){
      if(this.opened)this.takeCD();
      else{
        this.effects.reset();
        this.previewZoom=this.camera.zoom;
        if(this.dvdDemo)this.dvd.eject();
        else{this.dvd.load();this.dvd.play()}
        this.dvdDemo=!this.dvdDemo;
        this.changed();this.refresh();
      }
      return;
    }
    if(this.code===96)this.chooseFile();
    if(this.code===92){
      if(!this.opened)floating('folio');
      const hide=()=>{
        effect('folio',.23,-.33);
        this.offEasel=true;this.opened=false;
        this.move(660,t=>this.removePrint!(ramp(t)));
      };
      if(this.opened)hide();
      else this.showEasel(hide);
    }
  }
  private removePrint?:Motion;
  private showEasel(done?:()=>void){
    const sheet=this.find('part','easel_sheet');
    if(this.offEasel){
      this.offEasel=false;this.opened=true;
      this.move(660,t=>this.removePrint!(1-ramp(t)),()=>this.showEasel(done));
      return;
    }
    this.flip(820,()=>present(sheet,this.camera,new T.Quaternion(),undefined,false,.49),()=>{
      if(this.opened){
        const p=sheet.position.clone();
        const slide=new T.Vector3(-this.camera.position.length(),0,0).applyQuaternion(this.camera.quaternion);
        const exit=sheet.parent!.worldToLocal(sheet.getWorldPosition(new T.Vector3()).add(slide));
        this.removePrint=t=>{sheet.position.lerpVectors(p,exit,t);sheet.visible=t<1};
      }
      done?.();
    });
  }
  private viewPortfolio(done?:()=>void){
    if(!this.opened){this.openBook(()=>this.viewPortfolio(done));return}
    const returning=!!this.pictureFlight;
    floating('folio',returning);
    const fly=this.pictureFlight??=present(this.find('part','folio_sheet'),this.camera,angle('x',Math.PI/2),
      undefined,false,.48);
    this.move(800,t=>fly(returning?1-t:t),()=>{
      if(returning)this.pictureFlight=undefined;
      done?.();
    });
  }
  async picture(file:File){
    if(!await this.effects.picture(file)||this.busy)return;
    if(this.code===74)effect('folio',.23,-.3);
    if(this.code===92){
      const sequence=timed({duration:puzzle.paintMs,step:this.effects.paint()},paint,brushCues);
      const begin=()=>this.move(sequence.duration,sequence.step);
      if(this.offEasel)this.showEasel(begin);
      else begin();
    }
    if(this.code===96){
      if(this.pictureFlight)this.viewPortfolio();
      else this.viewPortfolio(()=>this.viewPortfolio());
    }
  }
  extra(){
    if(this.busy)return;
    this.remember(this.root);
    if(this.code===89){
      this.deck?.exchange(2350);
      this.changed();this.refresh();
    }else if(this.code===96)this.viewPortfolio();
    else if(this.code===102){
      if(!this.opened){this.openBook(()=>this.extra());return}
      this.readDiary();
    }else this.chooseFile();
  }
  private readDiary(done?:()=>void){
    if(!this.reading){
      this.diary=present(this.root,this.camera,angle('x',Math.PI/2),undefined,false,1);
    }
    floating('leaf',this.reading);
    this.reading=!this.reading;
    this.message=this.reading?this.entries[this.page]?.text??'':'';
    this.move(850,t=>this.diary!(this.reading?t:1-t),done);
  }
  private diary?:Motion;
  private openBook(done?:()=>void){
    book(!this.opened);
    this.flip(1300,()=>{
      const hinge=releaseBinding(this.find('book_part','cover'),this.find('book_part','fastening'));
      // The easel portfolio stands upright, the small notebook lies flat.
      return present(this.root,this.camera,angle('x',this.code===96?.18:1.07),hinge,false,1);
    },done);
  }
  private vinyl(remove:boolean){
    if(this.deck?.transfer(remove)){
      this.opened=false;
      this.changed();this.refresh();
    }
  }
  private casePreview(chosen:T.Object3D){
    const back=this.opened,again=back&&this.active!==this.selection;
    if(!back){
      this.active=this.selection;
      this.sleeve=new MediaCase(chosen,this.camera);
    }
    const cd=this.choices[this.active].obj.userData.part==='cd';
    this.opened=!back;
    let previous=-1;
    this.move(2360,t=>{
      const ms=t*2360;
      this.sleeve?.pose(back?2360-ms:ms);
      const cue=(at:number,kind:Parameters<typeof caseSound>[0])=>{
        if(previous<at&&ms>=at&&ms-at<350)caseSound(kind,cd);
      };
      if(back){cue(110,'air');cue(678,'seat');cue(1280,'shut');cue(1650,'file')}
      else{cue(0,'pull');cue(1080,'lid');cue(1680,'release')}
      previous=ms;
    },()=>{
      if(back){this.sleeve?.dispose();this.sleeve=undefined;this.active=-1}
      if(again)this.act();
    });
  }
  private pick(obj:T.Object3D){
    this.remember(obj);
    const lid=obj.children.find(o=>['folder_lid','volume_lid'].includes(o.userData.part));
    if(lid)this.remember(lid);
    const turn=lid?.userData.open_radians??2.99;
    const orient=angle('y',lid?Math.PI/2:1.16);
    return present(obj,this.camera,orient,lid?t=>{lid.rotation.y=t*turn}:undefined,true,.48);
  }
  tune(value:number){
    this.tuneValue=T.MathUtils.clamp(value,0,1);
    if(!this.opened){this.radio();return}
    tunePreview(this.tuneValue);
    if(this.code===101){
      const dial=this.find('part','tuning'),pointer=this.find('part','tuner_pointer');
      const [a,b]=pointer.userData.tuning_bounds;
      pointer.position.x=T.MathUtils.lerp(a,b,this.tuneValue);
      dial.rotation.z=dial.userData.open_radians*this.tuneValue;

      this.changed();this.refresh();return;
    }
    for(const node of this.nodes){
      if(node.userData.part==='tuning'){
        this.remember(node);node.rotation.z=-this.tuneValue*4.8;
      }else if(node.name.startsWith('Needle')){
        this.remember(node);
        node.position.x=(this.tuneValue-.72)*.33;
      }else if(/^Dial_index/.test(node.name)&&this.code!==7){
        const bounds=new T.Box3().setFromObject(node);
        const center=node.worldToLocal(bounds.getCenter(new T.Vector3()));
        if(center.x<.16)continue;
        this.remember(node);
        node.rotation.z=-this.tuneValue*5.6;
        const hub=new T.Vector3(.188,.162,0);
        node.position.copy(hub).sub(hub.clone().applyQuaternion(node.quaternion));
      }
    }
    this.changed();this.refresh();
  }
  private radio(){
    if(this.opened){this.reset();effect('switch',.22);return}
    this.opened=true;this.active=this.selection;
    previewSound(this.code,true);this.effects.led(.65);
    const start=this.tuneValue;
    this.move(620,t=>this.tune(start*ramp(t)));
  }
  act(hit?:T.Object3D){
    if(this.busy||!this.label)return;
    if(hit&&!this.opened&&this.dvd?.isPlayKey(hit)){this.option();return}
    this.remember(this.root);
    if(hit&&this.choices.length&&this.code!==102){
      let index=-1;
      for(let p:T.Object3D|null=hit;p&&index<0;p=p.parent){
        const part=p;
        index=this.choices.findIndex(c=>c.obj===part);
      }
      if(index>=0)this.selection=index;
    }
    const code=this.code,chosen=this.choices[this.selection]?.obj;
    if(code===91){this.casePreview(chosen);return}
    if(this.deck?.ejected){this.vinyl(false);return}
    if(this.dvd?.ejected){
      this.previewZoom=this.camera.zoom;
      this.dvd.load();
      this.dvdDemo=true;
      this.changed();this.refresh();return;
    }
    if(this.opened&&this.active!==this.selection){
      previewSound(code,false);
      this.flip(660,()=>this.flight!,()=>this.act());
      return;
    }
    if(![2,7,89,90,101,104].includes(code)&&!(code===75&&this.cdLift))previewSound(code,!this.opened);
    this.message=this.opened?'':response[code]??'';
    switch(code){
      case 1:case 24:case 25:case 97:
        this.move(980,this.effects.scan(),()=>this.effects.reset());break;
      case 2:case 7:case 101:this.radio();break;
      case 3:case 81:case 82:
        this.flip(310,()=>t=>this.effects.lamp(ramp(t)));break;
      case 8:
        this.flip(1040,()=>{
          const lift=receiver(this.find('part','receiver'),this.find('part','cord') as T.Mesh);
          const p=this.root.position.clone(),s=this.root.scale.clone();
          return t=>{
            lift(t);
            const k=ramp(t),fit=1-.12*k;
            this.root.scale.copy(s).multiplyScalar(fit);
            this.root.position.copy(p).multiplyScalar(fit).add(new T.Vector3(.095*k,-.045*k,-.084*k));
          };
        });break;
      case 9:this.move(550,()=>{});break;
      case 26:
        if(this.mic)this.flip(MIC_PRESS_MS,()=>this.mic!.set);
        break;
      case 47:
        this.flip(660,()=>{
          const y=this.root.position.y;
          return t=>{this.root.position.y=y+.135*ramp(t)};
        });break;
      case 49:case 50:case 71:case 78:
        this.flip(880,()=>present(this.root,this.camera,angle('x',
          code===49||code===50?.222:Math.PI/2)));break;
      case 75:
        if(!this.opened){
          this.dvd?.reset();this.dvdDemo=false;
          this.effects.reset();
        }
        if(this.cdLift){this.takeCD(true);break}
        mix.stop('dvd');
        this.loop=undefined;
        this.flip(850,()=>{
          const tray=this.find('travel_axis','-Y'),open=slide(tray);
          return present(this.root,this.camera,angle('x',.59).multiply(angle('y',.29)),
            t=>open(ramp(t,.05,.95)),false,1);
        },()=>{if(this.opened)this.cdSpin()});
        break;
      case 72:case 83:
        this.flip(620,()=>{
          const node=chosen??this.find('travel_axis','-Y');
          this.remember(node);
          const move=slide(node);
          const p=this.root.position.clone(),s=this.root.scale.clone();
          const dz=node.userData.travel_local??node.userData.travel_m/node.parent!.scale.z;
          const extra=dz*node.parent!.getWorldScale(new T.Vector3()).z;
          return t=>{
            const k=ramp(t),zoom=1/(1+extra*k*.31);
            move(k);
            this.root.scale.copy(s).multiplyScalar(zoom);
            this.root.position.copy(p).multiplyScalar(zoom);
            this.root.position.z-=extra*zoom*k*.5;
          };
        });break;
      case 74:this.flip(390,()=>t=>this.effects.brighten(ramp(t)));break;
      case 79:case 86:this.flip(1200,()=>this.pick(chosen));break;
      case 85:this.flip(960,()=>{
        const lid=this.find('interaction','hinge');
        return present(this.root,this.camera,angle('x',2.14),t=>{lid.rotation.x=lid.userData.open_radians*t},false,1);
      });break;
      case 89:
        this.opened=!this.opened;
        this.active=this.selection;
        this.deck?.setPlaying(this.opened);
        break;
      case 90:{
        this.remember(chosen);
        const move=motorButton(chosen);
        const before=this.motorMode;
        const mode=recordKeys[this.selection]??(before==='stop'?'play':'stop');
        this.motorMode=mode;
        previewSound(code,mode!=='stop');
        this.move(BUTTON_MS,t=>{
          const depth=move(t);
          this.effects.motor(chosen,depth,mode,mode===before?1:t);
        });
        break;
      }
      case 92:this.showEasel();break;
      case 96:
        if(this.pictureFlight)this.viewPortfolio(()=>this.openBook());
        else if(this.opened&&hit&&this.find('part','folio_sheet').getObjectById(hit.id))this.viewPortfolio();
        else this.openBook();
        break;
      case 102:{
        const close=()=>this.turnPages(0,()=>this.openBook());
        if(this.reading)this.readDiary(close);
        else if(this.opened&&hit&&this.choices[this.page].obj.getObjectById(hit.id))this.readDiary();
        else if(this.opened)close();
        else this.openBook();
        break;
      }
      case 104:{
        const opening=!this.opened;
        lockSound(opening?'turn':'land');
        this.flip(1020,()=>{
          this.find('part','shackle');
          this.find('part','core');
          const motion=inspectLock(this.root);
          let last=0;
          return t=>{
            if((last<.32)!==(t<.32))lockSound('release');
            last=t;
            motion(t);
          };
        });
        break;
      }
      case 103:
        if(!this.curtains){
          this.curtains=new T.AnimationMixer(this.root);
          for(const clip of this.root.animations)this.curtains.clipAction(clip).play();
        }
        this.opened=!this.opened;this.active=this.selection;
        this.lastTick=performance.now();
        this.loop=this.opened?now=>{
          this.curtains!.update(Math.max(0,now-this.lastTick)/1000);
          this.lastTick=now;
        }:undefined;
        break;
    }
    this.changed();this.refresh();
  }
  reset(){
    mix.clear();
    this.animation=undefined;this.loop=undefined;
    this.cdLift=undefined;this.dvdDemo=false;
    this.sleeve?.dispose();this.sleeve=undefined;
    this.pictureFlight=undefined;this.offEasel=false;this.removePrint=undefined;
    if(this.code===102)this.page=this.selection=0;
    this.curtains?.stopAllAction();this.curtains?.uncacheRoot(this.root);this.curtains=undefined;
    this.diary=undefined;this.flight=undefined;
    this.reading=this.opened=false;
    this.motorMode='stop';
    this.deck?.reset();
    this.dvd?.reset();
    this.frameTray(0);
    this.active=-1;this.tuneValue=.5;this.message='';
    for(const restore of this.rest.values())restore();
    this.rest.clear();this.effects.reset();this.mic?.set(0);
    this.changed();this.refresh();
  }
  dispose(){this.changed=()=>{};this.reset();this.mic?.dispose()}
}
