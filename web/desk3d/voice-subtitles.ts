import { PUZZLE_CONFIG as puzzle } from './puzzleConfig.ts';
import type { CallTrack, PainterTrack } from './sound-mix.ts';
import cues from './voice-subtitles.json' with {type:'json'};

export type SpokenTrack=CallTrack|PainterTrack|'send'|'receive';

// Cue times are offsets into the recording, never into the command or camera cut.
export function subtitleAt(track:SpokenTrack,elapsedMs:number){
  const lines=cues[track];
  for(let i=lines.length-1;i>=0;i--){
    if(elapsedMs>=lines[i].ms)return lines[i].text;
  }
  return '';
}

/** Without a decoded source, give each subtitle the full length of its take. */
export function silentDuration(track:SpokenTrack){
  if(track==='send'||track==='receive')return puzzle.broadcastMs;
  if(track in puzzle.painterLineMs)return puzzle.painterLineMs[track as PainterTrack];
  if(track in puzzle.phoneLineMs)return puzzle.phoneLineMs[track as keyof typeof puzzle.phoneLineMs];
  return puzzle.openingAudio.find(t=>t.file===track)!.ms;
}
