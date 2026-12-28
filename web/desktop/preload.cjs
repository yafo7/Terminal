const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('terminalWindow',{
  toggleFullscreen:()=>ipcRenderer.send('window:fullscreen','toggle'),
  onFullscreenChange:listen=>{
    ipcRenderer.on('window:fullscreen',(_event,active)=>listen(active));
    // The player can return to the title without leaving native fullscreen.
    ipcRenderer.send('window:fullscreen','read');
  }
});
contextBridge.exposeInMainWorld('terminalFiles',{
  userName:()=>ipcRenderer.sendSync('player:name'),
  closeGame:()=>ipcRenderer.send('round:complete'),
  expire:()=>ipcRenderer.send('round:expired'),
  exchange:message=>ipcRenderer.invoke('rooms:exchange',message)
});
