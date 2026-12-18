'use strict'
// AGPL-3.0-only · 2026-12-18 · read-only course activity for the public build.
const {setTimeout:delay}=require('node:timers/promises')
const {loadCore}=require('./core.cjs')
const {check,fail,shape,id,str,allowed,visible,summary,image,project}=require('./projection.cjs')
const {frames,live}=require('./stream.cjs')
const {library}=require('./library.cjs')
const {ledger}=require('./turns.cjs')

const extensions=require('../features/index.cjs')
const schemas={...extensions.ops,
  home:'',chat:'chatId',media:'chatId mediaId',paths:'',graph:'',mastery:'',
  status:'requestId turnId',create:'requestId kind title',
  send:'requestId chatId revision text images occurrence selected dontKnow next confidence readingThinking readingImages'
}
function safe(e){
  fail(['invalid','not_found','busy','stale','conflict','unsupported','unavailable','failed','unknown','closed'].includes(e?.code)?e.code:'unavailable')
}
// Keep message bodies and tool payloads inside the adapter. A native message
// timestamp is the write time, independent of later edits to the course.
function activityEvents(messages,index,events,now){
  const seen=new Set()
  const words=text=>str(text).match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]|[\p{Script=Latin}\p{N}]+|[^\s\p{P}\p{S}]/gu)?.length||0
  for(const m of messages){
    if(!visible(m)||!str(m.id)||seen.has(m.id)||!Number.isSafeInteger(m.timestamp)||m.timestamp<0||m.timestamp>now)continue
    let type,volume=0,outcome=0
    if(m.role==='user'){
      const parts=typeof m.content==='string'?[{type:'text',text:m.content}]:Array.isArray(m.content)?m.content:[]
      let speech=false
      for(const part of parts){
        if(!visible(part))continue
        if(part.type==='image')speech=true
        if(part.type==='text'&&str(part.text).trim()){speech=true;volume+=words(part.text)}
      }
      if(!speech)continue
      type=0
    }else{
      const d=m.details
      if(!visible(d)||d.dismissed)continue
      if(m.role==='toolResult'&&m.isError===false&&str(m.toolCallId)){
        const native=['quiz','probe','ask_user_question','recall','explain'].includes(m.toolName)&&
          ['quiz','ask','explain'].includes(d.kind)&&typeof d.dontKnow==='boolean'&&Array.isArray(d.answers)
        if(!native&&!(d.kind==='plugin-question'&&str(d.questionId)&&Object.hasOwn(d,'answer')))continue
        type=1
        if(native)outcome=d.dontKnow?3:d.correct===true?1:d.correct===false?2:0
      }else if(m.role==='custom'&&(
        m.customType==='practice-thinking'&&(str(d.text).trim()||Array.isArray(d.images)&&d.images.some(visible))||
        m.customType==='plugin-problem-submission'&&str(d.problemId))){
        type=2
      }else continue
    }
    seen.add(m.id)
    check(events.length<1000000,'unavailable')
    events.push([m.timestamp,index,type,volume,outcome])
  }
}
function createAdapter({request:transport,stateDir,onSettled,serverRoot}){
  check(typeof transport==='function','unavailable')
  const core=loadCore(serverRoot),stop=new AbortController()
  function context(ctx){
    check(id(ctx?.deviceId))
    check(!stop.signal.aborted&&!ctx.signal?.aborted,'closed')
    return ctx.signal?AbortSignal.any([ctx.signal,stop.signal]):stop.signal
  }
  async function request(route,body,signal,method=body?'POST':'GET'){
    signal.throwIfAborted()
    if(route!=='/api/events'&&!route.endsWith('/stream'))
      signal=AbortSignal.any([signal,AbortSignal.timeout(body?45000:15000)])
    const res=await transport(route,{method,signal,
      ...(body?{body:JSON.stringify(body),headers:{'content-type':'application/json'}}:{})})
    if(res.redirected||!res.ok){
      await res.body?.cancel().catch(()=>{})
      if(route.startsWith('/api/plugins/'))fail('unavailable')
      fail(({400:'invalid',403:'unsupported',404:'not_found',409:'stale',422:'invalid',503:'unavailable'})[res.status]||'unavailable')
    }
    return res
  }
  async function json(route,body,signal){
    return (await request(route,body,signal)).json()
  }
  async function listing(signal){
    const {chats}=await json('/api/chats',undefined,signal)
    check(Array.isArray(chats),'unavailable')
    return chats.filter(c=>allowed(c)&&['teach','practice'].includes(c.kind)).map(summary).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))
  }
  async function courseActivity(signal){
    const list=await listing(signal)
    const sessions=list.map(({chatId,kind})=>({id:chatId,kind}))
    check(sessions.length<=200000&&new Set(sessions.map(row=>row.id)).size===sessions.length,'unavailable')
    const events=[],now=Date.now(),cancel=new AbortController()
    const reading=AbortSignal.any([signal,cancel.signal])
    let next=0
    async function worker(){
      while(next<sessions.length){
        reading.throwIfAborted()
        const index=next++,course=sessions[index]
        const raw=await json('/api/chats/'+course.id,undefined,reading)
        reading.throwIfAborted()
        check(allowed(raw)&&raw.id===course.id&&(raw.kind??'teach')===course.kind&&Array.isArray(raw.messages),'unavailable')
        activityEvents(raw.messages,index,events,now)
      }
    }
    try{
      await Promise.all(Array.from({length:Math.min(3,sessions.length)},worker))
      return {sessions,events}
    }catch(error){
      cancel.abort()
      fail(signal.aborted?'closed':'unavailable')
    }
  }
  async function record(chatId,signal,withCoverage=false){
    check(id(chatId))
    check((await listing(signal)).some(c=>c.chatId===chatId),'not_found')
    const raw=await json('/api/chats/'+chatId,undefined,signal)
    check(raw?.id===chatId,'not_found')
    const p=project(core,raw)
    if(withCoverage&&raw.kind!=='practice'&&raw.coverage){
      try{
        const config=await json('/api/settings',undefined,signal)
        if(config&&!config.fileAccessError&&Object.hasOwn(config,'settings'))p.view.coverage=require('./projection.cjs').coverageView(raw,config.settings?.graph)
      }catch{signal.throwIfAborted()}
    }
    return {raw,p}
  }
  const turns=ledger({stateDir,core,signal:stop.signal,request,record,onSettled})
  async function call(op,args,ctx){
    try{
      const signal=context(ctx)
      check(typeof op==='string'&&Object.hasOwn(schemas,op),'unsupported')
      shape(args,schemas[op])
      if (Object.hasOwn(extensions.ops,op)) {
        return await extensions.run(op,args,{signal,deviceId:ctx.deviceId,listing:()=>listing(signal),
          courseActivity:op==='statsHeatmap'?courseActivity:undefined,
          json:async(route,obj,method,sig)=>{
            const response=await request(route,obj,sig,method)
            return response.status===204 || response.status===205 ? null : response.json()
          }})
      }
      switch(op){
        case 'home':return {chats:await listing(signal)}
        case 'chat':return (await record(args.chatId,signal,true)).p.view
        case 'status':return turns.find(ctx.deviceId,args)
        case 'send':case 'create':return await turns.submit(op,args,ctx.deviceId,signal)
        case 'media':{
          const {chatId,mediaId}=args
          check(/^[0-9a-f]{64}$/.test(str(mediaId)))
          const v=(await record(chatId,signal)).p.media.get(mediaId)
          check(v,'not_found')
          return image(typeof v==='string'?await json('/api/chats/'+chatId+'/images/'+v,undefined,signal):v)
        }
        default:return await library(op,(path,body)=>json(path,body,signal),await listing(signal))
      }
    }catch(e){safe(e)}
  }
  async function* watch(signal){
    const res=await request('/api/events',undefined,signal)
    for await(const {event,data} of frames(res,signal)){
      if(signal.aborted)return
      if(event==='chats-changed'||event==='plugin-message'&&['learning-path','learnharness-mastery'].includes(data?.pluginId)){
        yield {type:'changed',data:{}}
      }else if(['record-changed','turn-started','turn-settled','side-chats-changed','compaction-changed'].includes(event)&&
        id(data?.chatId)&&(await listing(signal)).some(c=>c.chatId===data.chatId)){
        yield {type:'changed',data:{chatId:data.chatId}}
      }
    }
  }
  async function* events(args,ctx){
    const signal=context(ctx)
    try{
      if(args?.watch===true){
        shape(args,'watch')
        yield* watch(signal)
        return
      }
      shape(args,'chatId turnId')
      const {chatId,turnId}=args
      const status=()=>turns.find(ctx.deviceId,{turnId})
      if(turnId!==undefined)check(id(turnId)&&status().chatId===chatId,'not_found')
      const read=async()=>(await record(chatId,signal,true)).p.view
      let view=await read()
      if(view.busy&&(!turnId||status().state==='running')){
        const res=await request('/api/chats/'+chatId+'/stream',undefined,signal)
        for await(const text of live(res,signal)){
          if(signal.aborted)return
          yield {type:'live',data:{chatId,text}}
        }
        view=await read()
      }
      if(turnId&&!view.busy){
        for(let n=0;n<15&&status().state==='running';n++)await delay(100,null,{signal})
      }
      if(signal.aborted)return
      yield {type:'record',data:view}
      const state=view.busy?'running':view.error?'failed':'unknown'
      yield {type:'end',data:turnId?status():{chatId,turnId:'',state}}
    }catch(e){if(!signal.aborted)safe(e)}
  }
  return {call,events,close(){stop.abort()}}
}
module.exports={createAdapter}
