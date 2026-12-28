import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {playableShot,shots,setNumber} from '../desk3d/shots.ts';
import {PUZZLE_CONFIG as puzzle} from '../desk3d/puzzleConfig.ts';
import {pawClips} from '../desk3d/cat-play.ts';

import workshop from '../desk3d/workshop-tracks.json' with {type:'json'};

export const publicRoot=fileURLToPath(new URL('../desk3d/public/',import.meta.url));
export const playerOut=fileURLToPath(new URL('../.build/player/',import.meta.url));
export const fullOut=fileURLToPath(new URL('../desk3d/dist/',import.meta.url));
export const playableSets=shots.flatMap((_,id)=>playableShot(id)?[setNumber(id)]:[]);

// Camera 12 shares desk.glb with 01 and 14 shares the Lab model with 13.
// These archive props share the original catalogue GLBs.
export const sharedModels={key:'M-078',lock:'M-104',album:'M-096',diary:'M-102'};
export const playerFiles=[
  'AdwaitaMono-LICENSE.txt','desk.glb','library/diary.json',
  ...Object.values(sharedModels).map(id=>'library/'+id+'.glb'),
  puzzle.dreamNormalTexture.slice(1),puzzle.dreamQrLitTexture.slice(1),
  ...Object.keys(workshop).map(id=>'audio/workshop/'+id+'.mp3'),
  ...puzzle.openingAudio.map(t=>'audio/'+t.file+'.wav'),
  ...Object.keys(puzzle.phoneLineMs).map(role=>'audio/'+role+'.wav'),
  ...Object.keys(puzzle.painterLineMs).map(role=>'audio/'+role+'.wav'),
  ...['foley','approach','receive','send'].map(key=>'audio/'+key+'.wav'),
  'audio/cats.mp3',...pawClips.map(key=>'audio/'+key+'.wav'),
  ...['flat','hum','lab','rain','record','room','station','studio','title'].map(key=>'audio/'+key+'.mp3'),
  ...playableSets.flatMap(set=>{
    const names=['rig.json','main.webp'];
    if(set!==15)names.push('left.webp','right.webp');
    if(set===13||set===15||set===16)names.push('stage.glb');
    if(set===1)names.push('card.json','corner.webp','desk-clear.webp','desk-lit.webp','desk-left.webp',
      'desk-right.webp','night-clear.webp','night-lit.webp','night-left.webp','night-right.webp');
    if(set===16)names.push('desk-clear.webp','room.webp','velvet.webp','voile.webp','water.webp');
    return names.map(n=>'sets/'+String(set).padStart(2,'0')+'/'+n);
  })
];
export function* playerAssets(){
  for(const fileName of playerFiles)yield {fileName,source:readFileSync(join(publicRoot,fileName))};
}
