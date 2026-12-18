'use strict';
const {spawn,execFile}=require('node:child_process'),{promisify}=require('node:util');
const path=require('node:path'),{setTimeout:pause}=require('node:timers/promises');
const cli=String.raw`C:\Program Files\Tailscale\tailscale.exe`;
const owner=path.join(__dirname,'FunnelOwner.exe');
const system=()=>Object.fromEntries(['SystemRoot','WINDIR','SystemDrive','TEMP','TMP','USERPROFILE','ProgramData','LOCALAPPDATA'].map(k=>[k,process.env[k]]));
function check(ok,code='unavailable'){if(!ok)throw Object.assign(Error('Phone link unavailable'),{code});}
async function command(exe,args){
  try{return (await promisify(execFile)(exe,args,{env:system(),windowsHide:true,timeout:6000,maxBuffer:2048*1024})).stdout}
  catch{check(false)}
}
exports.protect=dir=>command(owner,['init',dir]);
const local={
  info:async()=>JSON.parse(await command(cli,['status','--json','--peers=false'])),
  status:async()=>JSON.parse(await command(cli,['serve','status','--json'])),
  launch(port,onExit){
    const child=spawn(owner,['serve',String(port)],{windowsHide:true,env:system(),stdio:['pipe','ignore','ignore']});
    child.stdin.on('error',()=>{});
    let live=true;
    const closed=new Promise(resolve=>{
      const end=()=>{if(live){live=false;resolve();onExit();}};
      child.once('error',end);child.once('exit',end);
    });
    return {alive:()=>live,stop:async()=>{
      child.stdin.end('\n');
      if(await Promise.race([closed.then(()=>false),pause(2000,true)])&&live)child.kill();
      await closed;
    }};
  }
};
function configs(s){
  check(s&&typeof s==='object'&&!Array.isArray(s));
  return [s,...Object.values(s.Foreground||{})];
}
function busy(s){
  return configs(s).some(c=>Object.hasOwn(c.TCP||{},'8443')||
    [c.AllowFunnel,c.Web].some(w=>Object.keys(w||{}).some(k=>k.endsWith(':8443'))));
}
function owns(s,target,port){
  const hits=configs(s).filter(c=>c.TCP?.[8443]);
  if(hits.length!==1||hits[0]===s)return false;
  const c=hits[0],handlers=c.Web?.[target]?.Handlers;
  return c.TCP[8443].HTTPS===true&&c.AllowFunnel?.[target]===true&&handlers&&Object.keys(handlers).length===1&&
    ['http://127.0.0.1:'+port,'http://127.0.0.1:'+port+'/'].includes(handlers['/']?.Proxy);
}
exports.funnel=function(driver=local){
  let session,monitor;
  async function origin(){
    const info=await driver.info();
    const host=info?.Self?.DNSName?.replace(/\.$/,'').toLowerCase();
    check(info?.BackendState==='Running'&&typeof host==='string'&&/^[a-z0-9][a-z0-9-]*(?:\.[a-z0-9-]+)+\.ts\.net$/.test(host),'signin');
    return 'https://'+host+':8443';
  }
  async function stop(){
    clearInterval(monitor);
    const old=session;session=null;
    if(old)await old.stop();
  }
  async function open(expected,port,lost){
    check(!session&&Number.isInteger(port)&&port>1024&&port<65536);
    check(expected===await origin(),'origin');
    check(!busy(await driver.status()),'occupied');
    let started=false;
    const target=new URL(expected).host;
    const child=driver.launch(port,()=>{if(started&&session===child)lost();});
    session=child;
    try{
      for(let i=0;i<30;i++){
        check(child.alive()&&session===child);
        const status=await driver.status();
        if(owns(status,target,port)){
          check(child.alive()&&session===child);
          started=true;
          monitor=setInterval(async()=>{
            try{if(session===child&&(!owns(await driver.status(),target,port)||expected!==await origin())&&session===child)lost();}
            catch{if(session===child)lost();}
          },15000);
          monitor.unref();
          return;
        }
        check(!busy(status),'occupied');
        await pause(400);
      }
      check(false,'timeout');
    }catch(err){await stop();throw err}
  }
  return {origin,open,stop};
};
