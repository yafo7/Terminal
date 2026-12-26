import { mix, type Bus } from './sound-mix';

export function audioPanel(audition:(type:'phone'|'radio')=>Promise<void>|undefined,stop:()=>void){
  const panel=document.querySelector<HTMLElement>('#sound-panel')!;
  const icon=document.querySelector<HTMLButtonElement>('#sound')!;
  const mute=panel.querySelector<HTMLButtonElement>('#mute')!;
  const listen=panel.querySelector<HTMLButtonElement>('#listen')!;
  const broadcast=panel.querySelector<HTMLButtonElement>('#broadcast')!;
  let playing:'phone'|'radio'|undefined;
  const refresh=()=>{
    icon.classList.toggle('muted',mix.silent);
    mute.textContent=mix.isMuted?'取消静音':'静音';
    listen.textContent=playing==='phone'?'停止试听':'试听来电';
    broadcast.textContent=playing==='radio'?'停止试听':'试听播音';
  };
  const names:Record<Bus,string>={master:'总音量',music:'配乐',space:'环境',effects:'音效',speech:'人声'};
  for(const key of Object.keys(names) as Bus[]){
    const label=document.createElement('label');
    label.textContent=names[key];
    const input=document.createElement('input'),value=document.createElement('span');
    input.type='range';
    input.setAttribute('aria-label',names[key]);
    input.value=value.textContent=String(Math.round(100*mix.levels[key]));
    input.oninput=()=>{
      value.textContent=input.value;
      mix.set(key,input.valueAsNumber/100);
      refresh();
    };
    label.append(input,value);
    panel.insertBefore(label,panel.lastElementChild);
  }
  mute.onclick=()=>{mix.mute(!mix.isMuted);refresh()};
  const toggle=async(type:'phone'|'radio')=>{
    if(playing===type){stop();return}
    playing=type;refresh();
    await audition(type);
    if(playing===type){playing=undefined;refresh()}
  };
  listen.onclick=()=>toggle('phone');
  broadcast.onclick=()=>toggle('radio');
  refresh();
  return panel;
}
