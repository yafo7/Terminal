import { mix } from './sound-mix.ts';
import type { Cue } from './sound-cues.ts';

export const effect=(...args:Parameters<typeof mix.effect>)=>mix.effect(...args);
let keyIndex=0;
const keys=['key1','key3','key2','key1','key2','key3'] as const;
export function typing(enter:boolean,pan=0){
  effect(enter?'enter':keys[keyIndex++%keys.length],enter ? .18 : .095,pan+(enter ? .1 : Math.random()*.18-.09),0,.94+Math.random()*.13);
}
export function floating(material:Cue,back=false,pan=0){
  effect('air',.078,back?pan:pan*.35,0,back?1.13:.96);
  effect(material,material==='ceramic' ? .16 : .24,pan,back ? .48 : .02,back ? .88 : 1);
}
export function book(open:boolean){
  if(open){
    effect('peel',.14,-.13,0,.78);
    effect('leather',.18,0,.12,1.26);
    effect('turn',.18,.18,.47,1.45);
  }else effect('cover',.28,-.1,.15,1.2);
}
export function drawer(open:boolean,pan:number,metal=false){
  if(open){
    effect('switch',.18,pan);
    effect(metal?'drawer':'slide',.31,pan,.035,metal?1.95:1.65);
  }else{
    effect('air',.1,pan,0,1.35);
    effect('shut',.32,pan,.36);
  }
}
export function clockBeep(){
  for(let i=0;i<3;i++)effect('beep',.19,-.12,.17*i);
}
export function tray(open:boolean){
  effect('switch',.17,.25);
  effect('tray',.16,.26,.04,open?1:1.12);
  effect('card',.21,.26,open ? .67 : .59,.85);
}
export function swap(seconds:number){
  effect('stylus',.12,.21);
  effect('sleeve',.18,.3,seconds*.21,1.4/seconds*1.55);
  effect('card',.15,.21,seconds*.64,1.28);
  effect('stylus',.18,.21,seconds*.93);
}
export function paint(){
  effect('brush',.27,-.42,0,1.55);
  effect('sleeve',.2,-.34,.38,1.7);
}
export function record(on:boolean,offset=0,needle=true){
  if(needle)effect('stylus',.15,.18);
  if(on){
    mix.bed('disc','record',.59,'effects',.3,.24,offset);
    mix.bed('motor','motor',.066,'effects',.4,.31);
  }else{
    mix.stop('disc',.16);mix.stop('motor',.32);
  }
}

export function previewSound(code:number,open:boolean){
  switch(code){
    case 1:case 24:case 25:case 97:effect('scan',.17);break;
    case 2:case 7:case 101:
      if(open){effect('tune',.18);mix.bed('radio','static',.13,'effects',.25)}
      else mix.stop('radio');
      break;
    case 3:case 81:case 82:case 26:case 90:effect('switch',.23,0,0,open?1:.85);break;
    case 8:effect(open?'lift':'hang',.32,0,open?0:.68);break;
    case 9:clockBeep();break;
    case 10:case 13:case 98:typing(true);break;
    case 47:floating('ceramic',!open);break;
    case 49:case 50:case 71:floating('card',!open);break;
    case 92:floating('folio',!open);break;
    case 64:case 65:effect('card',.11);break;
    case 72:case 83:drawer(open,0,code===83);break;
    case 74:effect('switch');effect('scan',.075,0,.03,1.7);break;
    case 75:tray(open);break;
    case 78:floating('brass',!open);break;
    case 79:floating(open?'leather':'cover',!open);break;
    case 85:floating(open?'case':'cover',!open);break;
    case 86:case 91:floating(open?'sleeve':'leaf',!open);break;
    case 103:
      if(open)mix.bed('wind','cloth',.11,'space');
      else mix.stop('wind',.5);
      break;
  }
}
export function tunePreview(value:number){
  const signal=Math.max(0,1-Math.abs(value-.72)*9);
  const hiss=mix.bed('radio','static',.14-.13*signal,'effects',.07);
  hiss?.pitch(.64+value*.6);
  if(signal>0)mix.bed('station','station',signal*.48,'effects',.12);
  else mix.stop('station');
}
