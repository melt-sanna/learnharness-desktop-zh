'use strict';
const fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto');
function insist(ok,code='failed'){if(!ok)throw Object.assign(Error('Desktop operation refused'),{code})}
const knownOrigin=/^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+\.ts\.net:8443$/;
const label=s=>String(s).replace(/[\p{Cc}\p{Cf}]/gu,'').slice(0,60);
exports.createController=({stateDir,publicDir,serverRoot,request,funnel,protect,createAdapter,startGateway,offlineDevices,qr,show,isCurrent})=>{
  let pref={enabled:false},gateway,adapter,phase='off',pending,invite,reason='',ready=false,disposed=false,queue=Promise.resolve();
  const file=path.join(stateDir,'switch-v1.json');
  const valid=id=>typeof id==='string'&&/^[\w-]{1,128}$/.test(id);
  function write(enabled,origin=pref.origin){
    const next={enabled,origin},tmp=file+'.'+randomUUID();
    fs.writeFileSync(tmp,JSON.stringify(next),{flag:'wx',mode:0o600,flush:true});
    fs.renameSync(tmp,file);pref=next;
  }
  function enqueue(fn){
    const job=queue.then(fn);
    queue=job.catch(()=>{});
    return job;
  }
  async function initialize(){
    await protect(stateDir);
    const stat=fs.lstatSync(file,{throwIfNoEntry:false});
    if(stat){
      insist(stat.isFile()&&!stat.isSymbolicLink()&&stat.nlink===1&&stat.size<512);
      const o=JSON.parse(fs.readFileSync(file,'utf8'));
      insist(typeof o.enabled==='boolean'&&(!o.enabled&&!o.origin||knownOrigin.test(o.origin)));
      // Authorization records survive an app restart. Network exposure does not.
      pref={enabled:false,origin:o.origin};
    }
    if(pref.origin)await protect(path.join(stateDir,'gateway'));
    ready=true;
  }
  async function stop(){
    const g=gateway,a=adapter;gateway=adapter=pending=invite=undefined;
    phase='off';
    await Promise.allSettled([Promise.resolve().then(()=>funnel.stop()),Promise.resolve().then(()=>g?.close())]);
    await a?.close();
  }
  function lost(){
    return enqueue(async()=>{await stop();reason='lost';});
  }
  async function host(origin){
    const dir=path.join(stateDir,'adapter'),store=path.join(stateDir,'gateway');
    await protect(dir);await protect(store);
    adapter=createAdapter({serverRoot,stateDir:dir,request,onSettled:x=>{
      const g=gateway;
      if(phase==='on'&&g)void Promise.resolve().then(()=>g.notify(x)).catch(()=>{});
    }});
    gateway=await startGateway({origin,stateDir:store,publicDir,adapter,onPairRequest:item=>{
      if(disposed||phase!=='on'||!valid(item?.id)||!/^\d{6}$/.test(item.code)||!Number.isSafeInteger(item.expiresAt))throw Error('Unavailable');
      pending={id:item.id,label:label(item.label),code:item.code,expiresAt:item.expiresAt};
      invite=null;show();
    }});
  }
  async function enable(){
    insist(!disposed&&ready&&phase==='off'&&isCurrent());
    phase='starting';reason='';
    try{
      const origin=await funnel.origin();
      insist(knownOrigin.test(origin)&&(!pref.origin||pref.origin===origin),'origin');
      await host(origin);
      insist(!disposed&&isCurrent());
      await funnel.open(origin,gateway.port,lost);
      insist(!disposed&&isCurrent());
      write(true,origin);phase='on';
    }catch(e){await stop();throw e}
  }
  async function devices(g){
    return (await g.devices()).map(d=>({id:d.id,label:label(d.label),createdAt:d.createdAt,pushEnabled:d.pushEnabled===true})).filter(d=>valid(d.id));
  }
  function manager(){
    if(gateway)return gateway;
    if(!pref.origin||!ready||phase!=='off')return null;
    return offlineDevices({stateDir:path.join(stateDir,'gateway'),origin:pref.origin});
  }
  async function view(){
    if(invite?.expiresAt<=Date.now())invite=null;
    if(pending?.expiresAt<=Date.now())pending=null;
    let list=[];
    try{const m=manager();if(m)list=await devices(m)}catch{reason='failed'}
    return {phase,ready,reason,enabled:pref.enabled,origin:pref.origin||'',invite,pending,devices:list};
  }
  async function act(op,id){
    insist(!disposed);
    if(op==='status')return view();
    if(op==='enable')await enable();
    else if(op==='disable'){
      try{if(ready)write(false)}finally{await stop()}
    }else if(op==='revoke'){
      const m=manager();
      insist(m&&valid(id)&&await m.revoke(id));
    }else{
      insist(phase==='on'&&gateway&&isCurrent());
      if(op==='invite'){
        const x=await gateway.invite();
        insist(x.url.startsWith(pref.origin+'/#invite=')&&/^[\w-]{30,100}$/.test(x.url.split('=')[1])&&x.expiresAt>Date.now());
        pending=null;invite={matrix:qr(x.url),expiresAt:x.expiresAt};
      }else if(op==='approve'||op==='reject'){
        insist(valid(id)&&pending?.id===id&&pending.expiresAt>Date.now(),'expired');
        insist(await gateway[op](id),'expired');pending=null;
      }else insist(false);
    }
    reason='';return view();
  }
  function fail(e){
    reason=['origin','signin','occupied','timeout','expired','unavailable'].includes(e.code)?e.code:'failed';
    return view();
  }
  return {
    start:()=>enqueue(async()=>{try{await initialize();return view()}catch(e){return fail(e)}}),
    command:(op,id)=>enqueue(()=>act(op,id).catch(fail)),
    close:()=>{disposed=true;void funnel.stop().catch(()=>{});return enqueue(stop)}
  };
};
