const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('terminalFiles',{
  expire:()=>ipcRenderer.send('round:expired'),
  exchange:message=>ipcRenderer.invoke('rooms:exchange',message)
});
