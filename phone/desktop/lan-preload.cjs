const {contextBridge,ipcRenderer}=require('electron')
const channel=process.argv.find(v=>v.startsWith('--lh-lan=')).slice(9)
contextBridge.exposeInMainWorld('lanInvoke',(key,body)=>ipcRenderer.invoke(channel,key,body))
