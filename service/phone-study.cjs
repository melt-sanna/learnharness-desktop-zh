'use strict';
// SPDX-License-Identifier: AGPL-3.0-only
// Windows study policy adapted for LearnHarness v0.8.0 on 2026-12-18.
// Loaded by the single trusted Next child before its first request. Each asynchronous
// continuation retains its own policy. Only typed learner input can enter this scope.
const {AsyncLocalStorage}=require('node:async_hooks');
const {createHash,timingSafeEqual}=require('node:crypto');
const fs=require('node:fs'),path=require('node:path');
const digest=b=>createHash('sha256').update(b).digest('hex');
const permitted=new Set(['ask_user_question','probe','recall','quiz','explain','probe_done','plan_init',
  'problem','conclude','send_to_user','list_propositions','list_sessions','find_candidates']);
const reject=status=>Response.json({error:status===409?'stale':'unsupported'},{status});
function policy(root,env=process.env){
  if(!path.isAbsolute(root))throw Error('Private state unavailable');
  const local=new AsyncLocalStorage();
  const active=()=>!!local.getStore();
  const filename=id=>path.join(root,digest(id)+'.scope');
  function marked(id){
    const folder=fs.lstatSync(root,{throwIfNoEntry:false});
    if(!folder)return false;
    if(!folder.isDirectory()||folder.isSymbolicLink())throw Error('Scope unavailable');
    const s=fs.lstatSync(filename(id),{throwIfNoEntry:false});
    if(s&&(!s.isFile()||s.isSymbolicLink()||s.nlink!==1))throw Error('Scope unavailable');
    return !!s;
  }
  function mark(id){
    if(marked(id))return;
    fs.mkdirSync(root,{recursive:true,mode:0o700});
    fs.writeFileSync(filename(id),'study-v1',{flag:'wx',mode:0o600,flush:true});
  }
  function enter(req,body,invoke){
    const key=env.LH_DESKTOP_API_SECRET;
    const supplied=req.headers?.get('x-learnharness-desktop');
    if(env.LH_DESKTOP_SERVER!=='1'||req.method!=='POST'||!key||!supplied||
       !/^[a-f0-9]{64}$/.test(key)||!/^[a-f0-9]{64}$/.test(supplied)||
       !timingSafeEqual(Buffer.from(key),Buffer.from(supplied))||req.signal?.aborted)return reject(403);
    if(!body||typeof body.chatId!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(body.chatId)||
       typeof body.expectedMessagesSha256!=='string'||!/^[a-f0-9]{64}$/.test(body.expectedMessagesSha256)||
       !['text','thinking','answer','next'].includes(body.input?.type))return reject(400);
    return local.run({id:body.chatId,sha:body.expectedMessagesSha256,signal:req.signal},()=>invoke({chatId:body.chatId,input:body.input}));
  }
  function run(id,input,invoke){
    const direct=local.getStore();
    const automatic=['steers','continue'].includes(input.type);
    if(automatic&&(active()||marked(id)))return local.run({id},invoke);
    if(direct&&direct.id!==id)return reject(403);
    return invoke();
  }
  function current(record){
    const ctx=local.getStore();
    return !ctx||(!ctx.signal?.aborted&&ctx.id===record.id&&(!ctx.sha||ctx.sha===digest(JSON.stringify(record.messages))));
  }
  // A queued continuation may have begun before another request marked this chat.
  function admit(record,input){
    return current(record)&&(active()||!['steers','continue'].includes(input.type)||!marked(record.id));
  }
  // Called in the same synchronous region as inputAppends; never clear during remote follow-ups.
  function claim(id,input){
    if(active())mark(id);
    else if(['text','thinking','answer','next'].includes(input.type)&&marked(id))fs.unlinkSync(filename(id));
  }
  function registry(builtins,ordinary){
    if(!active())return ordinary();
    // Do not iterate contributed tools, even if a plugin uses a permitted name.
    const names=new Set();
    const safe=builtins.filter(tool=>permitted.has(tool.name));
    for(const t of safe){
      if(names.has(t.name)||typeof t.execute!=='function')throw Error('Invalid learning tool');
      names.add(t.name);
    }
    if(!safe.length)throw Error('No learning tools');
    return safe;
  }
  return Object.freeze({enter,run,active,current,admit,claim,registry,reject,
    modelAllowed:provider=>!active()||(typeof provider==='string'&&provider.length>0&&provider!=='claude-code')});
}
exports.policy=policy;
exports.register=data=>{
  if(!data||!path.isAbsolute(data))throw Error('Missing desktop data directory');
  const key=Symbol.for('LearnHarness.phoneStudy.v1');
  if(!process[key])Object.defineProperty(process,key,{value:policy(path.resolve(data,'../PhoneStudyTurns'))});
};
