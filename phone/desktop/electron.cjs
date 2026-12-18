'use strict';
const {app,BrowserWindow,ipcMain}=require('electron'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {createController}=require('./controller.cjs'),{createRequest}=require('./request.cjs');
const {funnel,protect}=require('./funnel.cjs');
const QR=require('./qr');
const channel='lh:phone-control:v1';
const page=path.join(__dirname,'control.html'),url=pathToFileURL(page).href;
function qr(link){
  const code=new QR(-1,0);code.addData(link);code.make();
  return code.modules.map(row=>row.map(value=>value?'1':'0').join(''));
}
exports.attach=({origin,secret,child})=>{
  if(process.platform!=='win32'||!child||child.exitCode!==null)throw Error('Unsupported desktop');
  const isCurrent=()=>child.exitCode===null&&!child.killed&&child.signalCode===null;
  let win,disposed=false;
  function open(){
    if(disposed)return;
    if(win&&!win.isDestroyed()){win.restore();win.show();win.focus();return;}
    win=new BrowserWindow({title:'手机学习 · LearnHarness',width:540,height:750,minWidth:440,minHeight:560,
      backgroundColor:'#f6f7f3',show:false,autoHideMenuBar:true,
      webPreferences:{sandbox:true,nodeIntegration:false,contextIsolation:true,devTools:false,partition:'lh-phone-control',
        preload:path.join(__dirname,'preload.cjs')}});
    win.setMenu(null);
    const current=win,w=current.webContents;
    w.setWindowOpenHandler(()=>({action:'deny'}));
    w.on('will-navigate',e=>e.preventDefault());
    w.on('will-attach-webview',e=>e.preventDefault());
    w.session.setPermissionRequestHandler((wc,p,cb)=>cb(false));
    w.session.setPermissionCheckHandler(()=>false);
    current.on('closed',()=>{if(win===current)win=null});
    current.once('ready-to-show',()=>current.show());
    void current.loadFile(page).catch(()=>{if(!current.isDestroyed())current.destroy()});
  }
  const controller=createController({stateDir:path.join(app.getPath('userData'),'PhoneWeb-v1'),
    publicDir:path.join(__dirname,'../ui/public'),serverRoot:path.join(process.resourcesPath,'server/standalone'),
    request:createRequest({origin,secret,isCurrent}),isCurrent,protect,qr,funnel:funnel(),show:open,
    createAdapter:require('../adapter/index.cjs').createAdapter,startGateway:opts=>require('./electron-lan.cjs')(opts,require('../gateway/index.cjs').startGateway,require('./home.cjs')),
    offlineDevices:require('../gateway/index.cjs').offlineDevices});
  ipcMain.handle(channel,async(e,op,id)=>{
    if(disposed||!win||win.isDestroyed()||e.sender!==win.webContents||!e.senderFrame||
       e.senderFrame!==e.sender.mainFrame||e.senderFrame.url!==url||typeof op!=='string')throw Error('Unavailable');
    try{return await controller.command(op,id)}catch{throw Error('Unavailable')}
  });
  function close(){
    if(disposed)return;disposed=true;
    ipcMain.removeHandler(channel);
    if(win&&!win.isDestroyed())win.destroy();
    void controller.close().catch(()=>{});
  }
  const main=BrowserWindow.getAllWindows()[0];
  main?.once('closed',close);
  app.once('before-quit',close);child.once('exit',close);
  void controller.start().catch(()=>{});
  return {open,close};
};
