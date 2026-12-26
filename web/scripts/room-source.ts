import { loadRooms } from '../desk3d/room-package.ts';
import { roomPackage } from './room-index.ts';

// Node tests read the same public files as the browser, without starting Vite.
const output=roomPackage();
export default await loadRooms(async path=>{
  const file=output.get(path);
  if(typeof file!=='string')throw new Error('Missing room file '+path);
  return file;
});
