'use strict';
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('phoneDesk',{
  call:(op,id)=>ipcRenderer.invoke('lh:phone-control:v1',op,id)
});
