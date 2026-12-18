'use strict'
const fs=require('node:fs')
const path=require('node:path')
const {randomUUID}=require('node:crypto')
const {setTimeout:delay}=require('node:timers/promises')
const {sha,check,fail,id,str,list,visible,inputFor}=require('./projection.cjs')
const {frames}=require('./stream.cjs')

// The native service re-encodes photos. Bind to the exact message prefix,
// native input kind, submitted content and photo count, then pin the new ID.
function inputKey(i){
  if(i.type==='answer'){
    const a=i.answer,key=['answer',i.toolCallId,a.answeredAt,a.answers,a.text,a.thinking,a.images?.answer?.length||0]
    // Preserve receipts from earlier mobile clients when the extra fields are absent.
    if(a.confidence!=null||a.readingThinking||a.images?.readingThinking?.length)
      key.push(a.confidence,a.readingThinking,a.images?.readingThinking?.length||0)
    return sha(key)
  }
  return sha([i.type,i.problemCallId,i.text,i.images?.length||0])
}
function messageKey(m){
  if(m.role==='user')return inputKey({type:'text',text:typeof m.content==='string'?m.content:list(m.content).filter(b=>b.type==='text').map(b=>b.text).join(''),images:list(m.content).filter(b=>b.type==='image')})
  if(m.role==='toolResult'&&!m.isError&&['quiz','probe','recall','explain','ask_user_question'].includes(m.toolName)&&
    ['quiz','ask','explain'].includes(m.details?.kind)&&Array.isArray(m.details.answers)&&typeof m.details.answeredAt==='string')
    return inputKey({type:'answer',toolCallId:m.toolCallId,answer:m.details})
  if(m.role==='custom'&&m.customType==='practice-thinking')return inputKey({type:'thinking',problemCallId:m.details.problemCallId,text:m.details.text,images:m.details.images})
  if(m.role==='custom'&&m.customType==='practice-next')return inputKey({type:'next'})
}
function outcome(t,r,core,view){
  if(r.turnError||t.streamError&&!r.turnInFlight)return 'failed'
  if(sha(r.messages.slice(0,t.count))!==t.before)return 'unknown'
  const tail=r.messages.slice(t.count)
  const at=tail.findIndex(m=>messageKey(m))
  if(at<0||messageKey(tail[at])!==t.input||(t.messageId&&t.messageId!==tail[at].id))return 'unknown'
  t.messageId=tail[at].id
  const after=tail.slice(at+1)
  if(after.some(m=>messageKey(m)))return 'unknown'
  if(r.turnInFlight)return 'running'
  const assistant=after.filter(m=>m.role==='assistant').at(-1)
  if(!assistant)return t.defer&&core.NAP(r.messages)?'saved':'failed'
  if(!visible(assistant)||!['stop','toolUse'].includes(assistant.stopReason))return 'failed'
  const teacherIds=new Set(view.messages.filter(m=>m.role==='assistant'&&(m.text.trim()||m.media.length)).map(m=>m.id))
  const questionId=view.current&&(core.NAP(r.messages)??core.koD(r.messages))?.messageId
  return after.some(m=>teacherIds.has(m.id)||m.id===questionId)?'settled':'failed'
}
function ledger({stateDir,core,signal,request,record,onSettled}){
  check(path.isAbsolute(stateDir),'unavailable')
  fs.mkdirSync(stateDir,{recursive:true,mode:0o700})
  const byKey=new Map(),byTurn=new Map(),locked=new Set(),pending=new Map()
  function save(t,first=false){
    const file=path.join(stateDir,t.key+'.turn')
    const dest=first?file:file+'.'+randomUUID()+'.tmp'
    fs.writeFileSync(dest,JSON.stringify(t),{flag:'wx',mode:0o600,flush:true})
    if(!first)fs.renameSync(dest,file)
    byKey.set(t.key,t)
    if(t.turnId)byTurn.set(t.turnId,t)
  }
  const result=t=>({chatId:t.chatId,turnId:t.turnId,state:t.state,...(t.error?{error:t.error}:{})})
  async function monitor(t){
    const until=Date.now()+15*60*1000
    for(let failures=0;!signal.aborted;){
      if(Date.now()>=until){t.state='unknown';save(t);return}
      try{
        const {raw,p}=await record(t.chatId,signal)
        signal.throwIfAborted()
        const state=outcome(t,raw,core,p.view)
        if(state!=='running'){
          t.state=state==='saved'?'settled':state
          save(t)
          if(state==='settled')void Promise.resolve().then(()=>onSettled?.({deviceId:t.deviceId,chatId:t.chatId,turnId:t.turnId})).catch(()=>{})
          return
        }
        failures=0
        save(t)
        const timeout=AbortSignal.any([signal,AbortSignal.timeout(90000)])
        try{
          const res=await request('/api/chats/'+t.chatId+'/stream',undefined,timeout)
          for await(const frame of frames(res,timeout)){
            // A terminal SSE frame never proves settlement. Re-read the record.
            if(frame.data?.type==='error')t.streamError=true
          }
        }catch(e){
          // Only failure to read the actual record can exhaust recovery.
          if(!timeout.aborted)await delay(900,null,{signal})
        }
      }catch{
        if(signal.aborted)return
        if(t.state!=='running'||++failures>=6){t.state='unknown';save(t);return}
      }
      await delay(failures?Math.min(5000,250*2**failures):100,null,{signal})
    }
  }
  function follow(t){
    locked.add(t.chatId)
    monitor(t).catch(()=>{}).finally(()=>locked.delete(t.chatId))
  }
  for(const file of fs.readdirSync(stateDir).filter(f=>f.endsWith('.turn'))){
    const t=JSON.parse(fs.readFileSync(path.join(stateDir,file),'utf8'))
    check(/^[a-f0-9]{64}\.turn$/.test(file)&&file===t.key+'.turn'&&(!t.chatId||id(t.chatId)),'unavailable')
    byKey.set(t.key,t)
    if(t.turnId)byTurn.set(t.turnId,t)
    if(t.state==='running'){
      if(t.accepted&&t.turnId)follow(t)
      else {t.state='unknown';save(t)}
    }
  }
  function find(deviceId,args){
    check(!!args.turnId!==!!args.requestId&&id(args.turnId??args.requestId))
    const t=args.turnId?byTurn.get(args.turnId):byKey.get(sha([deviceId,args.requestId]))
    check(t&&t.deviceId===deviceId,'not_found')
    return result(t)
  }
  async function submit(op,args,deviceId,preflight=signal){
    preflight.throwIfAborted()
    check(id(args.requestId))
    const key=sha([deviceId,args.requestId]),digest=sha([op,Object.keys(args).sort().map(k=>[k,args[k]])])
    const existing=byKey.get(key)??pending.get(key)
    if(existing){
      check(existing.digest===digest,'conflict')
      if(pending.has(key))return pending.get(key).promise
      if(existing.error)fail(existing.error)
      if(op==='create'){check(existing.state==='settled','unknown');return {chatId:existing.chatId}}
      return result(existing)
    }
    const create=op==='create',chatId=create?'':args.chatId
    if(create)check(['teach','practice'].includes(args.kind)&&str(args.title).trim()&&args.title.length<=500)
    else {check(id(chatId));check(!locked.has(chatId),'busy');locked.add(chatId)}
    const t={key,digest,deviceId,chatId,turnId:create?'':randomUUID(),state:'running'}
    const promise=(async()=>{
      let input
      if(!create){
        const {raw,p}=await record(chatId,preflight)
        preflight.throwIfAborted()
        input=inputFor(core,p,args)
        Object.assign(t,{before:sha(raw.messages),count:raw.messages.length,input:inputKey(input)})
      }
      // Once committed, status recovery belongs to the desktop even if the
      // device disconnects. Until then a revoked device cannot start a turn.
      preflight.throwIfAborted()
      signal.throwIfAborted()
      save(t,true)
      try{
        const res=await request(create?'/api/chats':'/api/chat',create?{kind:args.kind==='teach'?'teaching':'practice',title:args.title.trim()}:
          {chatId,input,expectedMessagesSha256:t.before},signal)
        if(create){
          const created=await res.json()
          check(id(created.id),'unknown')
          t.chatId=created.id
          const {p}=await record(t.chatId,signal)
          check(p.view.kind===args.kind,'unknown')
          t.state='settled';save(t)
          return {chatId:t.chatId}
        }
        if(/^text\/event-stream\b/i.test(res.headers.get('content-type'))){
          check(input.type==='answer','unknown')
          t.defer=true
          await res.body.cancel()
        }else check((await res.json()).ok===true,'unknown')
        t.accepted=true
        save(t)
        follow(t)
        return result(t)
      }catch(e){
        t.state=['stale','busy','invalid','unsupported','not_found'].includes(e.code)?'failed':'unknown'
        t.error=t.state==='failed'?e.code:'unknown'
        save(t)
        fail(t.error)
      }
    })()
    pending.set(key,{digest,promise})
    try{return await promise}finally{
      pending.delete(key)
      if(!create&&(!t.accepted||t.error))locked.delete(chatId)
    }
  }
  return {find,submit}
}
module.exports={ledger}
