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

// The microphone accepts a spoken line, never a filename or a file's contents.
export function isBroadcast(input:string,expected:string=config.targetMicPhrase){
  const normalize=(s:string)=>s.trim().toLowerCase().replace(/\s+/g,' ');
  return normalize(input)===normalize(expected);
}
