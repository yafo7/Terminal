import type { CaseSound } from './media-case.ts';
import type { DriveCue } from './optical-drive.ts';
import { BUTTON_MS, CONTACT, RELEASE } from './motor-controller.ts';
import { mix } from './sound-mix.ts';
import type { Cue } from './sound-cues.ts';
import type { LockCue } from './archive-lock.ts';

export const effect=(...args:Parameters<typeof mix.effect>)=>mix.effect(...args);
export function lockSound(cue:LockCue){
  switch(cue){
    case 'lift':effect('brass',.22,-.24,0,1.08);break;
    case 'travel':effect('air',.09,-.08,0,.96);break;
    case 'closeDrawer':drawer(false,-.14,true);break;
    case 'openDrawer':drawer(true,.14,true);break;
    case 'insert':effect('switch',.19,.17,0,1.26);break;
    case 'turn':effect('lock',.26,.18,0,.92);break;
    case 'release':effect('switch',.28,.18,0,.82);break;
    case 'land':effect('lock',.23,.19,0,.74);break;
    case 'rest':effect('brass',.16,.12,0,1.24);break;
  }
}
let keyIndex=0;
const keys=['key1','key3','key2','key1','key2','key3'] as const;
export function typing(enter:boolean,pan=0){
  effect(enter?'enter':keys[keyIndex++%keys.length],enter ? .18 : .095,pan+(enter ? .1 : Math.random()*.18-.09),0,.94+Math.random()*.13);
}
export function floating(material:Cue,back=false,pan=0,contact=.48){
  effect('air',.078,back?pan:pan*.35,0,back?1.13:.96);
  effect(material,material==='ceramic' ? .16 : .24,pan,back ? contact : .02,back ? .88 : 1);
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
  effect('switch',open ? .18 : .11,-.04,0,open?1.16:1.32);
  effect('tray',.16,-.04,.022,open?1.03:1.08);
  effect('switch',open ? .09 : .17,-.04,.766,open?1.14:.89);
}
export function driveSound(cue:DriveCue){
  switch(cue){
    case 'open':case 'close':tray(cue==='open');break;
    case 'lift':
      effect('switch',.1,-.04,0,1.62);
      effect('air',.066,-.04,.1,1.1);
      break;
    case 'seat':
      effect('stylus',.16,-.04,0,1.24);
      effect('switch',.13,-.04,.012,1.54);
      break;
    case 'press':motorClick(true,.08);break;
    case 'spin':mix.bed('dvd','motor',.074,'effects',.38,.08)?.pitch(1.83);break;
    case 'stop':mix.stop('dvd',.31);break;
  }
}
export const caseSound:CaseSound=(cue,cd)=>{
  const side=cd?-.17:-.25;
  switch(cue){
    case 'pull':effect(cd?'slide':'sleeve',.14,side,0,cd?1.9:1.54);break;
    case 'lid':if(cd){effect('switch',.14,side,0,1.42);effect('case',.085,side,0,2.15)}break;
    case 'release':effect(cd?'switch':'sleeve',.15,side,0,cd?1.67:1.88);break;
    case 'seat':effect(cd?'switch':'card',.14,side,0,cd?1.29:.94);break;
    case 'air':effect('air',.085,-.07,0,1.02);break;
    case 'lift':effect('stylus',.13,-.06,0,.94);break;
    case 'land':effect('stylus',.18,-.06,0,.83);effect('card',.082,-.06,.008,.89);break;
    case 'shut':if(cd)effect('switch',.16,side,0,1.16);break;
    case 'file':
      effect(cd?'slide':'sleeve',.12,side,0,2.04);
      effect(cd?'switch':'card',.1,side,.59,cd?1.3:1.03);
      break;
  }
};
export function swap(seconds:number){
  effect('sleeve',.18,.3,seconds*.21,1.4/seconds*1.55);
  effect('card',.15,.21,seconds*.64,1.28);
}
export function paint(cue?:'paint'|'brush'){
  if(cue)return effect('brush',cue==='paint'?.18:.15,-.3,0,cue==='paint'?1.59:1.92);
  effect('brush',.27,-.42,0,1.55);
  effect('sleeve',.2,-.34,.38,1.7);
}
export function motorClick(on:boolean,pan=-.075){
  // The switch recording peaks 38 ms into the sample, before pitch adjustment.
  const strike=(phase:number,level:number,pitch:number)=>
    effect('switch',level,pan,(BUTTON_MS*phase-38/pitch)/1000,pitch);
  strike(CONTACT,.32,on?1.08:.93);
  strike(RELEASE,.095,1.46);
}
export function recordMotor(on:boolean){
  if(on)mix.bed('motor','motor',.066,'effects',.4,.31);
  else mix.stop('motor',.32);
}
export function playRecord(offset:number,reverse:boolean,fade=.3){
  mix.bed('disc',reverse?'reverseRecord':'record',.59,'effects',fade,.24,reverse?-offset:offset);
}
export function recordContact(on:boolean,offset:number,reverse=false){
  effect('stylus',.15,.18);
  if(on)playRecord(offset,reverse);
  else mix.stop('disc',.12);
}

export function previewSound(code:number,open:boolean){
  switch(code){
    case 1:case 24:case 25:case 97:effect('scan',.17);break;
    case 2:case 7:case 101:
      if(open){effect('tune',.18);mix.bed('radio','static',.13,'effects',.25)}
      else mix.stop('radio');
      break;
    case 90:motorClick(open);break;
    case 3:case 81:case 82:case 26:effect('switch',.23,0,0,open?1:.85);break;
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
