import type {RoomEdit,RoomStorage} from './room-storage';

type Channel={
  expire?():void;
  userName?():string;
  closeGame?():void;
  exchange(message:{files?:RoomStorage['snapshot']['files'],reset?:boolean}):Promise<RoomEdit[]>
};
declare global {interface Window {terminalFiles?:Channel}}

// One ordered queue for all round boundaries. In-flight disk scans cannot
// overwrite newer commands, or reintroduce an item after the clock expires.
export function attachDesktop(storage:RoomStorage,channel:Channel){
  let pending=Promise.resolve(),polling=false,closed=false,epoch=0;
  const send=(write:boolean,reset=false)=>{
    const generation=epoch;
    const snapshot=storage.snapshot;
    pending=pending.then(async()=>{
      if(closed||generation!==epoch)return;
      const edits=await channel.exchange(reset?{reset}:write?{files:snapshot.files}:{});
      if(!closed&&generation===epoch&&edits.length)storage.importExternal(snapshot.revision,edits);
    }).catch(err=>console.error('GameFiles',err));
    return pending;
  };
  const stop=storage.subscribe(change=>{
    if(change.origin==='reset')epoch++;
    // Acknowledge external edits too, so both sides of cb2-2 stay identical.
    void send(true,change.origin==='reset');
  });
  const timer=setInterval(()=>{
    if(!polling){polling=true;void send(false).finally(()=>{polling=false})}
  },450);
  return {
    ready:send(false),
    flush:async()=>{let prev;do{prev=pending;await prev}while(prev!==pending)},
    close(){closed=true;stop();clearInterval(timer)}
  };
}
