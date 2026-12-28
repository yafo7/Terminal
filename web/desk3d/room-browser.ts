import { assetRoot } from './asset-root.ts';
import { loadPublishedRooms } from './room-package.ts';

export default await loadPublishedRooms(async file=>{
  const url=assetRoot+file.split('/').map(encodeURIComponent).join('/');
  const response=await fetch(url,{cache:'no-store'});
  if(!response.ok||response.headers.get('content-type')?.includes('text/html')){
    throw new Error('Missing room file '+file);
  }
  return response.text();
}).catch(error=>{
  const status=document.querySelector<HTMLOutputElement>('#status');
  if(status)status.value=String(error);
  throw error;
});
