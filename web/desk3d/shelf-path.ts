export const bookshelf='Lab:/bookshelf';
export const drawerBay=bookshelf+'/x02-y02';
export const binderPath=drawerBay+'/box';
export const shelfDrawer=drawerBay+'/cb2-2';
export const inShelfDrawer=(dir:string)=>dir===shelfDrawer||dir.startsWith(shelfDrawer+'/');
export const inBinder=(dir:string)=>dir===binderPath||dir.startsWith(binderPath+'/');
// Physical order from the docked CRT toward the right stile.
export const shelfNotes=['note67','note68','note69'];
export const shelfHint=shelfNotes[0]+'.txt';
export function shelfNote(name:string){
  const stem=name.toLowerCase().replace(/\.txt$/,'');
  return shelfNotes.includes(stem)?stem:undefined;
}
export const onBookshelf=(dir:string)=>dir===bookshelf||dir.startsWith(bookshelf+'/');
export function bayName(column:number,row:number){
  return 'x'+String(column).padStart(2,'0')+'-y'+String(row).padStart(2,'0');
}
export function bayIn(dir:string){
  if(!onBookshelf(dir))return;
  return dir.slice(bookshelf.length+1).match(/^x0[1-7]-y0[1-8](?=\/|$)/)?.[0];
}
