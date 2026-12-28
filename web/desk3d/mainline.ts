import { INITIAL_CHANNEL, type RadioBand } from './radio-signal.ts';
import { PUZZLE_CONFIG as config } from './puzzleConfig.ts';
import studio from './studio-script.json' with {type:'json'};

export type Station={band:RadioBand,channel:string,tuned:boolean};

// One band per answer. The two readouts remember their last values, but
// only the selected band's frequency can match a station or feed the mic.
function frequency(text:string){
  const match=/^(am|fm)[ \t]*(\d+(?:\.\d+)?)$/i.exec(text.trim());
  if(!match||!Number.isFinite(Number(match[2])))return;
  return {band:match[1].toUpperCase() as RadioBand,value:match[2]};
}

// Compare exact decimal strings, accepting harmless leading/trailing zeros.
// Converting to floats would also accept 97.5000000000000001 as 97.5.
function decimal(value:string){
  const [whole,part='']=value.split('.');
  return whole.replace(/^0+(?=\d)/,'')+'.'+part.replace(/0+$/,'');
}

export function tuneChannel(input:string,previous:string,expected:string=config.targetRadioChannel):Station|undefined{
  const selected=frequency(input);
  if(!selected)return;
  const {band,value}=selected;
  const target=frequency(expected);
  const [am,fm]=(previous||INITIAL_CHANNEL).split(',');
  const channel=band==='AM'?value+','+fm:am+','+value;
  const tuned=band===target?.band&&decimal(value)===decimal(target.value);
  return {channel,band,tuned};
}

export type Transmission={text:string;matched:boolean};
// Both the clue's abbreviated spelling and its spoken form get the whisper.
// Only the selected channel determines whether the scene changes.
export function isBroadcast(input:string,expected:string=config.targetMicPhrase){
  const normalize=(s:string)=>s.trim().toLowerCase().replace(/\s+/g,' ');
  const actual=normalize(input);
  return actual===normalize(expected)||(expected===config.targetMicPhrase&&
    (actual===normalize(studio.echo)||/^dream (?:ur|your) dream$/.test(actual)));
}
