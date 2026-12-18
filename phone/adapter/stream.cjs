'use strict'
const {check,prose}=require('./projection.cjs')

// Both 121127 event routes use one JSON data line per frame. Never relay
// arbitrary event names, native payloads, model errors or partial tool calls.
async function* frames(response,signal){
  check(response.body&&/^text\/event-stream\b/i.test(response.headers.get('content-type')),'unavailable')
  const reader=response.body.getReader(),decoder=new TextDecoder()
  const stop=()=>reader.cancel().catch(()=>{})
  signal.addEventListener('abort',stop,{once:true})
  let buffer='',event=''
  try{
    while(!signal.aborted){
      const {done,value}=await reader.read()
      if(done||signal.aborted)return
      buffer+=decoder.decode(value,{stream:true})
      check(buffer.length<=32*1024*1024,'unavailable')
      let at
      while((at=buffer.indexOf('\n'))>=0){
        const line=buffer.slice(0,at).trimEnd()
        buffer=buffer.slice(at+1)
        if(!line)event=''
        if(line.startsWith('event:'))event=line.slice(6).trim()
        if(!line.startsWith('data:'))continue
        const raw=line.slice(5).trim()
        if(raw==='[DONE]')return
        yield {event,data:JSON.parse(raw)}
      }
    }
  }finally{
    signal.removeEventListener('abort',stop)
    await stop()
  }
}
async function* live(response,signal){
  let previous='',committed=''
  for await(const {data:m} of frames(response,signal)){
    if(!['message_start','message_update','message_end'].includes(m?.type)||m.message?.role!=='assistant')continue
    const text=prose(m.message)
    const snapshot=[committed,text].filter(Boolean).join('\n\n')
    if(m.type==='message_end')committed=snapshot
    if(previous!==snapshot){
      previous=snapshot
      yield snapshot
    }
  }
}
module.exports={frames,live}
