import rooms from '#rooms';

// The physical sleeve order is stored with the workbench's disc rack.
export const rackFiles=rooms.media;
export type Slot=keyof typeof rackFiles;
export type MediaMove={device:Slot,remove:boolean,index?:number,caseOnly?:boolean};
export function mediaDevice(name:string):Slot|undefined{
  if(name==='player')return 'player';
  if(['dvd','cd-player','cdplayer'].includes(name))return 'dvd';
}
export function caseIndex(device:Slot,file:string){
  const name=file.toLowerCase();
  const match=rackFiles[device].indexOf(name);
  if(match>=0)return match;
  const id=(device==='dvd'?/^(?:cd|dvd)[-_ ]?([1-3])\.mp4$/:/^lp[-_ ]?([1-7])\.mp3$/).exec(name);
  return id?Number(id[1])-1:undefined;
}
