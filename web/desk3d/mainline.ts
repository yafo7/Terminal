import { INITIAL_CHANNEL } from './radio-signal.ts';
import { PUZZLE_CONFIG as config } from './puzzleConfig.ts';

// The scope animates two dials. A single FM entry leaves the AM dial alone.
export function tuneChannel(input:string,previous:string,expected:string=config.targetRadioChannel){
  const normalize=(s:string)=>s.toLowerCase().replace(/\s+/g,'').replace(/[，、]/g,',');
  const target=normalize(expected);
  const value=normalize(input);
  const pair=target.includes(',')?/^(?:am)?(\d+),(?:fm)?(\d+(?:\.\d+)?)$/.exec(value):null;
  const single=target.includes(',')?null:/^(?:fm)?(\d{1,3}(?:\.\d+)?)$/.exec(value);
  const fm=pair?.[2]??single?.[1];
  if(!fm)return;
  const am=pair?.[1]??(previous||INITIAL_CHANNEL).split(',')[0];
  const channel=am+','+fm;
  const tuned=target.includes(',')?target===channel:Number(fm)===Number(target.replace(/^fm/,''));
  return {channel,tuned};
}

// A player may speak the diary's words or select the existing script file.
// Never accept an unrelated sentence or a path containing the right substring.
export function isBroadcast(input:string,expected:string=config.targetMicPhrase){
  const normalize=(s:string)=>s.trim().toLowerCase().replace(/\.txt$/,'').replace(/[\s_-]+/g,'');
  const text=normalize(input);
  return text===normalize(expected)||(expected===config.targetMicPhrase&&text===normalize(config.micFilename));
}
