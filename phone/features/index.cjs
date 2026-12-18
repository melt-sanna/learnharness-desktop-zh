'use strict'
// AGPL-3.0-only · 2026-12-18 · scope local activity to the existing heatmap action.
// Only these compiled-in modules are reachable from an enrolled browser.
// Session-scoped actions. Recheck ownership on every write, including stale tabs.
const sessionRoute='/api/plugins/learning-path/call'
const validId=x=>typeof x==='string'&&/^[\w-]{1,128}$/.test(x)
const exactFields=(v,keys)=>v&&Object.getPrototypeOf(v)===Object.prototype&&Object.keys(v).sort().join(' ')===keys
const validTitle=t=>typeof t==='string'&&t.trim()===t&&t.length>0&&t.length<=200&&!/[\x00-\x1f\x7f]/.test(t)&&require('../adapter/projection.cjs').plain(t)===t
const course={
 ops:{courseAttach:'chatId pathId nodeId',courseRename:'chatId title before'},
 writes:['courseAttach','courseRename'],
 permit(route,method,obj){
  if(method==='PUT')return /^\/api\/chats\/[\w-]{1,128}$/.test(route)&&exactFields(obj,'title')&&validTitle(obj.title)
  if(method!=='POST'||route!==sessionRoute||!exactFields(obj,'input operation'))return false
  const i=obj.input
  switch(obj.operation){
   case 'paths.list':return exactFields(i,'')
   case 'paths.get':return exactFields(i,'id')&&validId(i.id)
   case 'sessions.forChat':return exactFields(i,'chatId')&&validId(i.chatId)
   case 'sessions.link':return exactFields(i,'chatId kind nodeId pathId')&&[i.chatId,i.nodeId,i.pathId].every(validId)&&['teaching','practice'].includes(i.kind)
   default:return false
  }
 },
 async run(op,args,{listing,json}){
  const {chatId,pathId,nodeId,title,before}=args
  check(validId(chatId))
  const chats=await listing(),chat=chats.find(c=>c.chatId===chatId)
  check(chat,'not_found')
  if(op==='courseRename'){
   check(validTitle(title)&&chat.title===before&&!/\[(本机路径|已隐藏)\]/.test(before),'stale')
   const res=await json('/api/chats/'+chatId,{title},'PUT')
   check(res?.title===title,'unavailable')
   return {ok:true}
  }
  check(op==='courseAttach'&&validId(pathId)&&validId(nodeId))
  const {paths}=await require('../adapter/library.cjs').library('paths',json,chats)
  check(paths.some(p=>p.id===pathId&&p.nodes.some(n=>n.id===nodeId)),'not_found')
  const existing=await json(sessionRoute,{operation:'sessions.forChat',input:{chatId}})
  check(existing?.result?.exists===true&&existing.result.link===null,'conflict')
  const input={pathId,nodeId,chatId,kind:chat.kind==='practice'?'practice':'teaching'}
  const res=await json(sessionRoute,{operation:'sessions.link',input})
  check(res?.result?.link?.chatId===chatId,'unavailable')
  return {ok:true}
 }
}

const features = {course,
  activity: require('./activity/data.cjs'),
  flash: require('./flash/data.cjs'),
  stats: require('./stats/data.cjs'),
  manage: require('./manage/data.cjs')
}
const table = Object.create(null), ops = Object.create(null), writes = new Set()
const check = (ok,code='invalid')=>{
 if (!ok) throw Object.assign(Error('Unsupported mobile action'),{code})
}
for(const [prefix,f] of Object.entries(features)){
 check(typeof f.permit==='function' && typeof f.run==='function' && Array.isArray(f.writes))
 for(const [op,keys] of Object.entries(f.ops)){
  check(op.startsWith(prefix) && /^[a-z][a-zA-Z0-9]{1,63}$/.test(op) && !table[op])
  check(typeof keys==='string' && /^(?:[a-zA-Z0-9_]+(?: [a-zA-Z0-9_]+)*)?$/.test(keys))
  table[op]=f; ops[op]=keys
 }
 for(const op of f.writes){check(table[op]===f); writes.add(op)}
}
function allow(f,route,method,obj){
 if(typeof route!=='string'||!/^\/api\/[A-Za-z0-9_/-]+(?:\?[A-Za-z0-9_=&:.,%-]+)?$/.test(route)
   || route.length>1200 || route.includes('//')||!['GET','POST','PUT','PATCH'].includes(method))return false
 try{return f.permit(route,method,obj)===true}catch{return false}
}
function permit(route,method,obj){
 return Object.values(features).some(f=>allow(f,route,method,obj))
}
// Serialize state-changing actions. Never replay a write on a renewed session.
let changing=false
async function run(op,args,ctx){
 const feature=table[op],write=writes.has(op)
 check(feature,'unsupported')
 check(Buffer.byteLength(JSON.stringify(args))<=128*1024)
 if(write){check(!changing,'busy');changing=true}
 try{
  const signal=AbortSignal.any([ctx.signal,AbortSignal.timeout(30000)])
  const json=async(route,obj,method=obj==null?'GET':'POST')=>{
   signal.throwIfAborted()
   check(allow(feature,route,method,obj),'unsupported')
   check(write||method==='GET'||method==='POST','unsupported')
   return ctx.json(route,obj,method,signal)
  }
  const result=await feature.run(op,args,{json,listing:ctx.listing,deviceId:ctx.deviceId,signal,
    ...(op==='statsHeatmap'?{courseActivity:()=>ctx.courseActivity(signal)}:{})})
  signal.throwIfAborted()
  check(result!==undefined,'unavailable')
  return result
 }finally{if(write)changing=false}
}
module.exports={ops,writes,run,permit}
