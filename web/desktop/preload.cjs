const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('terminalFiles',{
  exchange:message=>ipcRenderer.invoke('rooms:exchange',message)
});
