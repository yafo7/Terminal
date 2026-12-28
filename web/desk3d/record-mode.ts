// The order also matches the first three rectangular keys on M-090.
export const recordKeys=['play','stop','reverse'] as const;
export type RecordMode=typeof recordKeys[number];

export function recordMode(input:string){
  const key=input.trim().toLowerCase();
  return key==='pause'?'stop':recordKeys.find(mode=>mode===key);
}
