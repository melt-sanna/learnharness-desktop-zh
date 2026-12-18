// No renderer receives a session token, device list or gateway port.
const {BrowserWindow,ipcMain}=require('electron')
const {pathToFileURL}=require('node:url')
const path=require('node:path')
const {randomUUID}=require('node:crypto')
module.exports=async function start(options,startGateway,home){
  const origin=new URL(options.origin)
  const lab=origin.hostname==='127.0.0.1'&&home?.lab===true
  if(!home||!lab&&origin.port!=='8443')return startGateway(options)
  const file=path.join(__dirname,'lan.html'),url=pathToFileURL(file).href
  const channel='lh-lan-'+randomUUID()
  let w,bridge,dispatch,closed
  function dispose(){
    ipcMain.removeHandler(channel)
    if(w&&!w.isDestroyed())w.destroy()
  }
  try{
    if(!lab)home=await home()
    w=new BrowserWindow({show:false,webPreferences:{
      sandbox:true,nodeIntegration:false,contextIsolation:true,backgroundThrottling:false,
      partition:channel,preload:path.join(__dirname,'lan-preload.cjs'),additionalArguments:['--lh-lan='+channel]}})
    const wc=w.webContents
    wc.session.setPermissionRequestHandler((_,__,cb)=>cb(false))
    wc.session.setPermissionCheckHandler(()=>false)
    wc.setWindowOpenHandler(()=>({action:'deny'}))
    wc.on('will-navigate',e=>e.preventDefault())
    wc.on('render-process-gone',()=>{bridge?.drop();dispose()})
    ipcMain.handle(channel,(e,k,b)=>{
      if(e.sender!==wc||!e.senderFrame||e.senderFrame!==wc.mainFrame||e.senderFrame.url!==url)throw Error('Denied')
      return b===null?closed(k):dispatch(k,b).catch(()=>{bridge.stop(k);return false})
    })
    await w.loadFile(file)
    const call=(op,...args)=>wc.executeJavaScript('window.lanHost.'+op+'(...'+JSON.stringify(args)+')')
    bridge=require('../gateway/bridge.cjs')({config:home,renderer:{
      bind(d,c){dispatch=d;closed=c},
      start:(...args)=>call('start',...args),stop:k=>call('stop',k)
    }})
  }catch{dispose();return startGateway(options)}
  try{
    const gw=await startGateway({...options,lan:bridge})
    return {...gw,async close(){try{await gw.close()}finally{dispose()}}}
  }catch(e){dispose();throw e}
}

