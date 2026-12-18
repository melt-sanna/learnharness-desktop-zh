'use strict'
const {createHash}=require('node:crypto')
const sha=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
function fail(code='invalid'){throw Object.assign(Error(code),{code})}
function check(ok,code){if(!ok)fail(code)}
function shape(v,keys){
  check(v && Object.getPrototypeOf(v)===Object.prototype && Object.keys(v).every(k=>keys.split(' ').includes(k)))
}
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v)
const str=v=>typeof v==='string'?v:''
const list=v=>Array.isArray(v)?v:[]
const unique=v=>[...new Set(v)]
const visible=m=>m&&typeof m==='object'&&
  !['hidden','isHidden','internal','private','revoked','withdrawn','deleted','retracted','redacted','isError','error','errorMessage','pending','stopped','isSystem','system','isTest','test'].some(k=>m[k])&&
  (m.display===undefined||m.display===true)&&(m.visible===undefined||m.visible===true)&&
  (m.visibility===undefined||m.visibility==='visible')&&!['aborted','error','cancelled'].includes(m.stopReason)
function allowed(c){
  return visible(c)&&id(c.id)&&!/(?:^|[_-])(?:qa|test|fixture|synthetic|system|internal)(?:[_-]|$)/i.test(c.id)&&
    !/^\s*(?:\[(?:qa|test|synthetic|system|fixture|测试|系统)\]|合成测试|自动化测试)/i.test(str(c.title))
}
function plain(v){
  return str(v).replace(/(?:^|[\s(])(?:\/(?:Users|home|var|etc|mnt|private|root|tmp|opt)\/|~\/)[^\s<>"]+/gi,' [本机路径]').replace(/(?:api[_-]?key|password|token|secret)\s*[:=]\s*\S+/gi,'[已隐藏]').replace(/(?:file:\/\/|[a-z]:[\\/]|\\\\)[^\s<>"]+/gi,'[本机路径]')
    .replace(/(?:sk-[a-zA-Z0-9_-]{15,}|Bearer\s+[a-zA-Z0-9._~-]{10,})/gi,'[已隐藏]')
}
function summary(c){
  return {chatId:c.id,title:plain(c.title),kind:c.kind||'teach',updatedAt:str(c.updatedAt),
    busy:!!(c.busy||c.compacting),pending:!!(c.pendingQuestion||c.pendingProblem)}
}
function image(v) {
  check(v&&typeof v.data==='string'&&v.data.length>0&&v.data.length<=32*1024*1024)
  const b=Buffer.from(v.data,'base64')
  check(b.toString('base64')===v.data)
  const mime=b.subarray(0,8).toString('hex')==='89504e470d0a1a0a'?'image/png':
    b.subarray(0,3).toString('hex')==='ffd8ff'?'image/jpeg':
    b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP'?'image/webp':null
  check(mime&&mime===v.mimeType)
  return {mimeType:mime,data:v.data}
}
function prose(m,errors=new Set()){
  if(!visible(m)||!['assistant','user'].includes(m.role))return ''
  if(typeof m.content==='string')return plain(m.content)
  const lines=[]
  let previous
  for(const b of list(m.content).filter(visible)){
    const text=b.type==='text'?plain(b.text):
      m.role==='assistant'&&b.type==='toolCall'&&b.name==='send_to_user'&&!errors.has(b.id)&&visible(b.arguments)?plain(b.arguments.message):''
    if(!text)continue
    if(previous?.type===b.type||previous?.text!==text)lines.push(text)
    previous={text,type:b.type}
  }
  return lines.join('\n')
}
function cardFor(core,occ,raw,chatId) {
  const {toolName:tool,toolCallId}=occ
  const kind=tool==='problem'?'problem':core.p68(tool)
  const input=kind==='quiz'?core.xpR(raw):kind==='ask'?core.D_k(raw):kind==='explain'?core.HB(raw):raw
  if(!input)return null
  const text=kind==='problem'?input.statement:input.question
  if(!str(text).trim())return null
  const multi=input.multiSelect===true
  const ordered=core.FGG(['quiz','ask'].includes(kind)?input.options:undefined,kind,multi,toolCallId)
  const mode=ordered.options.length?(multi?'multi-select':'single-select'):'text'
  const q={kind,question:text,mode,...ordered}
  if(kind==='quiz'){
    const answer=core.Tig(input.correctAnswer,q.options)
    if(answer.error)return null
    Object.assign(q,{correctIndices:answer.indices,explanation:input.explanation,questionType:core.zTY(input.type)})
  }
  if(kind==='explain')q.committedAnswer=input.correctAnswer
  const card={occurrence:sha([chatId,occ]),kind,text:plain(text),context:plain(input.details),mode,
    options:q.options.map((o,i)=>({index:i+1,label:plain(o.label)})),media:[]}
  return {occ,q,card}
}
const tools=new Set(['quiz','probe','ask_user_question','recall','explain','problem'])
// Same sequential boundaries as phaseAt3. Use the pinned core's native UI
// parts so that a failed probe_done never opens the teaching phase.
function teaching(core,messages){
  let planned=false
  for(const row of core.vSd(messages))for(const part of row.parts){
    if(!planned&&part.type==='tool-probe_done'&&part.state==='output-available'&&part.output?.ok!==false)planned=true
    if(!planned)continue
    if(part.pluginQuestion!==undefined){
      const node=part.pluginQuestion?.snapshot?.input?.nodeId
      // RJp validates the posed teaching snapshot before accepting the tag.
      if(typeof node==='string'&&node.length&&core.RJp({nodes:[{id:node}]},[{parts:[part]}]).current===node)return true
    }else if(['tool-quiz','tool-explain'].includes(part.type)&&typeof part.input?.nodeId==='string'&&part.input.nodeId.length)return true
  }
  return false
}
// 121127 owns a thread by segment. Its first step can be a failed, empty
// assistant. Only remap to the exact visible text in that same native segment.
function sideProjection(core,c,anchors){
  if(!list(c.sideChats).length)return []
  const ms=c.messages,rows=core.vSd(ms),ends=core.vTJ(ms,rows)
  const groups=[...ends.values()].flatMap(row=>[...row.values()])
  const valid=new Set(groups.filter(k=>core.W9z(ms,k)===k&&groups.filter(id=>id===k).length===1))
  const mapped=new Map()
  for(const row of rows.filter(r=>r.role==='assistant')){
    let step,segment
    for(const [index,part] of row.parts.entries()){
      if(part.type==='step-start'){
        step=ms.find(m=>m.id===part.sourceMessageId)
        segment=step&&core.W9z(ms,step.id)
        continue
      }
      if(part.type!=='text'||!part.text?.trim()||!step||!valid.has(segment)||mapped.has(segment)||
        !anchors.has(step.id)||!['stop','toolUse','length'].includes(step.stopReason))continue
      const end=[...(ends.get(row.id)??[])].find(([at])=>at>index)
      if(end?.[1]!==segment||ms.findIndex(m=>m.id===segment)>ms.indexOf(step))continue
      if(step.content.filter(b=>b.type==='text').some((b,i)=>visible(b)&&b.text===part.text&&part.id===step.id+'-t'+i))
        mapped.set(segment,step.id)
    }
  }
  return c.sideChats.flatMap(s=>{
    if(!visible(s)||!str(s.id)||!visible(s.anchor)||s.chatId!==undefined&&s.chatId!==c.id)return []
    const key=s.anchor.messageId,x=ms.find(m=>m.id===key)
    if(x?.role!=='assistant')return []
    const failed=x.stopReason==='error'&&str(x.errorMessage)&&Array.isArray(x.content)&&!x.content.length&&
      visible({...x,errorMessage:undefined,stopReason:undefined})&&s.id==='side_'+key&&s.anchor.partId===key+'-t0'&&s.anchor.blockIndex===0
    if(!visible(x)&&!failed)return []
    const anchorMessageId=anchors.has(key)?key:mapped.get(key)
    if(!anchorMessageId)return []
    return [{id:s.id,anchorMessageId,messages:list(s.messages).filter(m=>visible(m)&&str(m.id)&&['user','assistant'].includes(m.role))
      .map(m=>({id:m.id,role:m.role,text:plain(m.text),media:[]}))}]
  })
}
// Only display-safe fields leave the paired adapter. Never forward raw tool payloads.
function safeTree(tree,status){
 if(!visible(tree)||!Array.isArray(tree.nodes)||!Array.isArray(tree.edges)||!tree.nodes.length||
    tree.nodes.length>512||tree.edges.length>2048)return null
 const keys=new Map(),nodes=[],edges=[],seen=new Set()
 for(const n of tree.nodes){
  if(!visible(n)||!str(n.id)||keys.has(n.id)||!str(n.title).trim())return null
  const id='p'+nodes.length
  keys.set(n.id,id)
  nodes.push({id,title:plain(n.title).slice(0,320),summary:plain(n.summary).slice(0,1200),
    status:status?(status.current===n.id?'current':status.visited.has(n.id)?'visited':'upcoming'):
      ['current','visited'].includes(n.status)?n.status:'upcoming'})
 }
 for(const e of tree.edges){
  if(!visible(e)||!keys.has(e.from)||!keys.has(e.to)||e.from===e.to)return null
  const from=keys.get(e.from),to=keys.get(e.to),key=from+'>'+to
  if(!seen.has(key)){edges.push({from,to});seen.add(key)}
 }
 return {nodes,edges}
}
function coursePlan(core,c){
 if(c.kind==='practice')return {phase:'practice'}
 try{
  const ms=c.messages.filter(visible).map(m=>{
   if(m.role==='assistant'&&Array.isArray(m.content))return {...m,content:m.content.map(b=>visible(b)&&(b.type!=='toolCall'||visible(b.arguments))?b:{type:'text',text:''})}
   return m
  }).filter(m=>m.role!=='toolResult'||m.details==null||visible(m.details))
  const rows=core.vSd(ms)
  let phase='probe',tree,pending=false
  for(const row of rows)for(const p of row.parts){
   if(p.type==='tool-probe_done'&&p.state==='output-available'&&p.output?.ok!==false)phase='plan'
   if(!p.type.startsWith('tool-plan_'))continue
   pending=p.state==='input-available'||p.state==='input-streaming'
   if(p.state==='output-available'&&p.output?.ok!==false&&Array.isArray(p.output?.tree?.nodes))tree=p.output.tree
  }
  if(phase==='plan'&&teaching(core,ms))phase='teach'
  return {phase,planning:pending&&!!c.turnInFlight,plan:tree?safeTree(tree,core.RJp(tree,rows)):null}
 }catch{return {phase:null}}
}
function coverageView(c,graph){
 const v=c.coverage,chunk=graph?.extractionChunkTokens??4096
 if(c.kind==='practice'||graph?.enabled===false||!visible(v)||!Number.isSafeInteger(chunk)||chunk<=0)return
 const out={chunk,running:v.running===true}
 for(const k of ['totalMessages','coveredCount','uncoveredCount','coveredTokens','uncoveredTokens']){
  if(!Number.isSafeInteger(v[k])||v[k]<0)return
  out[k]=v[k]
 }
 return out
}


function project(core,c) {
  check(allowed(c)&&['teach','practice'].includes(c.kind??'teach')&&Array.isArray(c.messages),'not_found')
  const chatId=c.id,ms=c.messages,messages=[],media=new Map(),anchors=new Set()
  const errors=new Set(ms.filter(m=>m.role==='toolResult'&&m.isError).map(m=>m.toolCallId))
  function attach(items){
    return list(items).filter(v=>visible(v)&&v.type==='image'&&str(v.data)).map(v=>{
      const key=sha([chatId,v.mimeType,v.data])
      media.set(key,v)
      return key
    })
  }
  const question=core.NAP(ms),problem=core.D0N(ms)
  const target=question?{messageId:question.messageId,contentIndex:question.contentIndex,toolCallId:question.toolCallId,toolName:question.tool}:core.koD(ms)
  let blocked=!!(core.yfB(ms).some(v=>['answerable','unreadable'].includes(v.status))||problem?.pluginProblem)
  const calls=new Map()
  let current=null
  for(const m of ms){
    if(!visible(m)||!str(m.id))continue
    if(m.role==='user'||m.role==='assistant'){
      const text=prose(m,errors),pics=m.role==='user'?attach(m.content):[]
      if(text||pics.length)messages.push({id:m.id,role:m.role,text,media:pics})
      if(m.role!=='assistant')continue
      if(text)anchors.add(m.id)
      for(const [contentIndex,b] of list(m.content).entries()){
        if(!visible(b)||b.type!=='toolCall')continue
        const occ={messageId:m.id,contentIndex,toolCallId:b.id,toolName:b.name}
        calls.delete(b.id)
        if(m.lhQuestions?.[contentIndex]||!visible(b.arguments))continue
        if(b.name==='conclude'&&c.kind==='practice'){
          const {outcome,verdict}=b.arguments
          if(['solved','solvedWithHints','movedOn','surrendered'].includes(outcome)&&str(verdict).trim())
            calls.set(b.id,{occ,verdict:plain(verdict)})
          continue
        }
        if(['show_image','visual'].includes(b.name)){calls.set(b.id,{occ});continue}
        if(!tools.has(b.name))continue
        const entry=cardFor(core,occ,b.arguments,chatId)
        if(!entry)continue
        calls.set(b.id,entry)
        if(target&&sha(occ)===sha(target)){
          current=entry
          if(c.kind!=='practice'&&core.PEM(b.name,b.arguments,'teach')&&teaching(core,ms))
            entry.card.requiresReveal=true
        }
      }
    }else if(m.role==='custom'&&m.customType==='plan-block'&&visible(m.details)&&m.details.block?.kind==='full'){
      const snapshot=safeTree(m.details.block)
      if(snapshot)messages.push({id:m.id,role:'assistant',text:'',media:[],snapshot})
    }else if(m.role==='custom'&&m.customType==='subagent-steer'){
      const row=teacherFigure(m,chatId,media)
      if(row)messages.push(row)
    }else if(m.role==='custom'&&m.customType==='practice-thinking'&&visible(m.details)){
      messages.push({id:m.id,role:'user',text:plain(m.details?.text),media:attach(m.details?.images)})
    }else if(m.role==='custom'&&m.customType==='practice-next'){
      messages.push({id:m.id,role:'user',text:'下一题',media:[]})
    }else if(m.role==='toolResult'){
      const entry=calls.get(m.toolCallId)
      if(!entry||entry.occ.toolName!==m.toolName)continue
      calls.delete(m.toolCallId)
      const d=m.details
      if(d!=null&&!visible(d))continue
      if(entry.verdict){
        messages.push({id:m.id,role:'assistant',text:entry.verdict,media:[]})
        continue
      }
      if(!d&&entry.card?.kind!=='problem')continue
      if(!entry.card){
        const pic=m.toolName==='visual'?d.image:d
        if(visible(pic)&&/^[a-f0-9]{64}$/.test(str(pic.snapshotId))){
          const key=sha([chatId,pic.snapshotId])
          media.set(key,pic.snapshotId)
          messages.push({id:m.id,role:'assistant',text:plain(pic.caption),media:[key]})
        }
        continue
      }
      const {card}=entry
      if(card.kind==='problem'){
        if(entry===current)continue
      }else{
        if(d.kind!==card.kind||d.questionText!==entry.q.question)continue
        const shown=core.c0r(d,ms.find(x=>x.id===entry.occ.messageId).content[entry.occ.contentIndex].arguments)
        if(Array.isArray(shown.options))card.options=shown.options.map((o,i)=>({index:i+1,label:plain(o.label)}))
        const correct=list(shown.correctIndices).map(i=>card.options.find(o=>o.index===i)?.label).filter(Boolean)
        const images=visible(d.images)?d.images:undefined
        card.answer={text:d.dismissed?'已跳过':d.dontKnow?'不知道':[d.text,d.other].map(plain).filter(Boolean).join('\n'),
          ...(card.kind==='quiz'&&!d.dismissed&&!d.dontKnow&&Number.isInteger(d.confidence)&&d.confidence>=0&&d.confidence<=100?{confidence:d.confidence}:{}),
          readingThinking:plain(d.readingThinking),readingMedia:attach(images?.readingThinking),
          thinking:plain(d.thinking??d.note),thinkingMedia:attach(images?.thinking),
          selected:list(shown.answers).map(a=>a.index).filter(Number.isSafeInteger),correct:typeof shown.correct==='boolean'?shown.correct:null,
          explanation:d.dismissed?'':correct.length?'正确选项为 '+correct.join('、'):plain(shown.committed),
          media:attach(images?.answer)}
      }
      messages.push({id:m.id,role:'card',text:card.text,media:[],card})
    }
  }
  if(target&&!current)blocked=true
  const sideChats=sideProjection(core,c,anchors)
  const revision=sha([c.id,c.createdAt,c.kind,ms,c.sideChats])
  const view={...coursePlan(core,c),chatId,title:plain(c.title),kind:c.kind||'teach',revision,busy:!!(c.turnInFlight||c.compacting),messages,
    sideChats,current:blocked?null:current?.card??null,error:blocked?'unsupported':c.turnError?'failed':null}
  return {view,media,current,blocked}
}
function inputFor(core,p,args){
  const {current,view,blocked}=p
  check(!view.busy,'busy')
  check(view.revision===args.revision,'stale')
  check(!blocked,'unsupported')
  check(args.text===undefined||typeof args.text==='string'&&args.text.length<=16000)
  for(const k of ['next','dontKnow'])check(args[k]===undefined||typeof args[k]==='boolean')
  const text=str(args.text).trim(),pics=args.images??[],selected=args.selected??[]
  check(Array.isArray(pics)&&pics.length<=4&&Array.isArray(selected)&&selected.length<=26&&selected.length===unique(selected).length)
  const {confidence,readingThinking,readingImages=[]}=args
  if(confidence!==undefined)check(current?.q.kind==='quiz'&&!args.dontKnow&&core.ppT.includes(confidence))
  if(readingThinking!==undefined||args.readingImages!==undefined)check(current?.card.requiresReveal)
  check(readingThinking===undefined||typeof readingThinking==='string'&&readingThinking.length<=16000)
  check(Array.isArray(readingImages)&&pics.length+readingImages.length<=4)
  const photo=v=>{shape(v,'mimeType data');return {type:'image',...image(v)}}
  const images=pics.map(photo),reading=readingImages.map(photo)
  check([...images,...reading].reduce((sum,v)=>sum+Buffer.byteLength(v.data,'base64'),0)<=5*1024*1024)
  const withImages=images.length?{images}:{}
  if(!current){
    check(args.occurrence===undefined&&!selected.length&&!args.dontKnow,'stale')
    if(args.next){check(view.kind==='practice'&&!text&&!images.length);return {type:'next'}}
    check(text||images.length)
    return {type:'text',text,...withImages}
  }
  check(args.occurrence===current.card.occurrence&&!args.next,'stale')
  const {occ:occurrence,q}=current
  if(q.kind==='problem'){
    check(!args.dontKnow&&!selected.length&&(text||images.length))
    return {type:'thinking',problemCallId:occurrence.toolCallId,occurrence,text,...withImages}
  }
  check(selected.every(i=>Number.isSafeInteger(i)&&i>0&&i<=q.options.length))
  check(q.mode==='multi-select'||selected.length<=1)
  check(args.dontKnow?!selected.length:q.options.length?selected.length:text||images.length)
  const answer=core.BoQ(q,{values:selected.map(i=>q.options[i-1].value),dontKnow:args.dontKnow,
    confidence,readingThinking,[q.mode==='text'?'text':'thinking']:text},occurrence.toolName)
  if(images.length||reading.length)answer.images={...(images.length?{answer:images}:{}),...(reading.length?{readingThinking:reading}:{})}
  return {type:'answer',toolCallId:occurrence.toolCallId,occurrence,answer}
}
module.exports={coverageView,sha,check,fail,shape,id,str,list,visible,allowed,plain,summary,image,prose,project,inputFor,unique}

/* sax 1.6.1
# Blue Oak Model License

Version 1.0.0

## Purpose

This license gives everyone as much permission to work with
this software as possible, while protecting contributors
from liability.

## Acceptance

In order to receive this license, you must agree to its
rules.  The rules of this license are both obligations
under that agreement and conditions to your license.
You must not do anything with this software that triggers
a rule that you cannot or will not follow.

## Copyright

Each contributor licenses you to do everything with this
software that would otherwise infringe that contributor's
copyright in it.

## Notices

You must ensure that everyone who gets a copy of
any part of this software from you, with or without
changes, also gets the text of this license or a link to
<https://blueoakcouncil.org/license/1.0.0>.

## Excuse

If anyone notifies you in writing that you have not
complied with [Notices](#notices), you can keep your
license by taking all practical steps to comply within 30
days after the notice.  If you do not do so, your license
ends immediately.

## Patent

Each contributor licenses you to do everything with this
software that would otherwise infringe any patent claims
they can license or become able to license.

## Reliability

No contributor can revoke this license.

## No Liability

***As far as the law allows, this software comes as is,
without any warranty or condition, and no contributor
will be liable to anyone for any damages related to this
software or this license, under any kind of legal claim.***
*/
const teacherFigure=(()=>{
const sax={};
;(function(exports){
;(function (sax) {
  // wrapper for non-node envs
  sax.parser = function (strict, opt) {
    return new SAXParser(strict, opt)
  }
  sax.SAXParser = SAXParser
  sax.SAXStream = SAXStream
  sax.createStream = createStream

  // When we pass the MAX_BUFFER_LENGTH position, start checking for buffer overruns.
  // When we check, schedule the next check for MAX_BUFFER_LENGTH - (max(buffer lengths)),
  // since that's the earliest that a buffer overrun could occur.  This way, checks are
  // as rare as required, but as often as necessary to ensure never crossing this bound.
  // Furthermore, buffers are only tested at most once per write(), so passing a very
  // large string into write() might have undesirable effects, but this is manageable by
  // the caller, so it is assumed to be safe.  Thus, a call to write() may, in the extreme
  // edge case, result in creating at most one complete copy of the string passed in.
  // Set to Infinity to have unlimited buffers.
  sax.MAX_BUFFER_LENGTH = 64 * 1024

  var buffers = [
    'comment',
    'sgmlDecl',
    'textNode',
    'tagName',
    'doctype',
    'procInstName',
    'procInstBody',
    'entity',
    'attribName',
    'attribValue',
    'cdata',
    'script',
  ]

  sax.EVENTS = [
    'text',
    'processinginstruction',
    'sgmldeclaration',
    'doctype',
    'comment',
    'opentagstart',
    'attribute',
    'opentag',
    'closetag',
    'opencdata',
    'cdata',
    'closecdata',
    'error',
    'end',
    'ready',
    'script',
    'opennamespace',
    'closenamespace',
  ]

  function SAXParser(strict, opt) {
    if (!(this instanceof SAXParser)) {
      return new SAXParser(strict, opt)
    }

    var parser = this
    clearBuffers(parser)
    parser.q = parser.c = ''
    parser.bufferCheckPosition = sax.MAX_BUFFER_LENGTH
    parser.encoding = null;
    parser.opt = opt || {}
    parser.opt.lowercase = parser.opt.lowercase || parser.opt.lowercasetags
    parser.looseCase = parser.opt.lowercase ? 'toLowerCase' : 'toUpperCase'
    parser.opt.maxEntityCount = parser.opt.maxEntityCount || 512
    parser.opt.maxEntityDepth = parser.opt.maxEntityDepth || 4
    parser.entityCount = parser.entityDepth = 0
    parser.tags = []
    parser.closed = parser.closedRoot = parser.sawRoot = false
    parser.tag = parser.error = null
    parser.strict = !!strict
    parser.noscript = !!(strict || parser.opt.noscript)
    parser.state = S.BEGIN
    parser.strictEntities = parser.opt.strictEntities
    parser.ENTITIES =
      parser.strictEntities ?
        Object.create(sax.XML_ENTITIES)
      : Object.create(sax.ENTITIES)
    parser.attribList = []

    // namespaces form a prototype chain.
    // it always points at the current tag,
    // which protos to its parent tag.
    if (parser.opt.xmlns) {
      parser.ns = Object.create(rootNS)
    }

    // disallow unquoted attribute values if not otherwise configured
    // and strict mode is true
    if (parser.opt.unquotedAttributeValues === undefined) {
      parser.opt.unquotedAttributeValues = !strict
    }

    // mostly just for error reporting
    parser.trackPosition = parser.opt.position !== false
    if (parser.trackPosition) {
      parser.position = parser.line = parser.column = 0
    }
    emit(parser, 'onready')
  }

  if (!Object.create) {
    Object.create = function (o) {
      function F() {}
      F.prototype = o
      var newf = new F()
      return newf
    }
  }

  if (!Object.keys) {
    Object.keys = function (o) {
      var a = []
      for (var i in o) if (o.hasOwnProperty(i)) a.push(i)
      return a
    }
  }

  function checkBufferLength(parser) {
    var maxAllowed = Math.max(sax.MAX_BUFFER_LENGTH, 10)
    var maxActual = 0
    for (var i = 0, l = buffers.length; i < l; i++) {
      var len = parser[buffers[i]].length
      if (len > maxAllowed) {
        // Text/cdata nodes can get big, and since they're buffered,
        // we can get here under normal conditions.
        // Avoid issues by emitting the text node now,
        // so at least it won't get any bigger.
        switch (buffers[i]) {
          case 'textNode':
            closeText(parser)
            break

          case 'cdata':
            emitNode(parser, 'oncdata', parser.cdata)
            parser.cdata = ''
            break

          case 'script':
            emitNode(parser, 'onscript', parser.script)
            parser.script = ''
            break

          default:
            error(parser, 'Max buffer length exceeded: ' + buffers[i])
        }
      }
      maxActual = Math.max(maxActual, len)
    }
    // schedule the next check for the earliest possible buffer overrun.
    var m = sax.MAX_BUFFER_LENGTH - maxActual
    parser.bufferCheckPosition = m + parser.position
  }

  function clearBuffers(parser) {
    for (var i = 0, l = buffers.length; i < l; i++) {
      parser[buffers[i]] = ''
    }
  }

  function flushBuffers(parser) {
    closeText(parser)
    if (parser.cdata !== '') {
      emitNode(parser, 'oncdata', parser.cdata)
      parser.cdata = ''
    }
    if (parser.script !== '') {
      emitNode(parser, 'onscript', parser.script)
      parser.script = ''
    }
  }

  SAXParser.prototype = {
    end: function () {
      end(this)
    },
    write: write,
    resume: function () {
      this.error = null
      return this
    },
    close: function () {
      return this.write(null)
    },
    flush: function () {
      flushBuffers(this)
    },
  }

  var Stream
  try {
    Stream = require('stream').Stream
  } catch (ex) {
    Stream = function () {}
  }
  if (!Stream) Stream = function () {}

  var streamWraps = sax.EVENTS.filter(function (ev) {
    return ev !== 'error' && ev !== 'end'
  })

  function createStream(strict, opt) {
    return new SAXStream(strict, opt)
  }

  function determineBufferEncoding(data, isEnd) {
    // BOM-based detection is the most reliable signal when present.
    if (data.length >= 2) {
      if (data[0] === 0xff && data[1] === 0xfe) {
        return 'utf-16le'
      }

      if (data[0] === 0xfe && data[1] === 0xff) {
        return 'utf-16be'
      }
    }

    if (data.length >= 3 && data[0] === 0xef && data[1] === 0xbb && data[2] === 0xbf) {
      return 'utf8'
    }

    if (data.length >= 4) {
      // XML documents without a BOM still start with "<?xml", which is enough
      // to distinguish UTF-16LE/BE from UTF-8 by looking at the zero bytes.
      if (data[0] === 0x3c && data[1] === 0x00 && data[2] === 0x3f && data[3] === 0x00) {
        return 'utf-16le'
      }

      if (data[0] === 0x00 && data[1] === 0x3c && data[2] === 0x00 && data[3] === 0x3f) {
        return 'utf-16be'
      }

      return 'utf8'
    }

    return isEnd ? 'utf8' : null
  }

  function SAXStream(strict, opt) {
    if (!(this instanceof SAXStream)) {
      return new SAXStream(strict, opt)
    }

    Stream.apply(this)

    this._parser = new SAXParser(strict, opt)
    this.writable = true
    this.readable = true

    var me = this

    this._parser.onend = function () {
      me.emit('end')
    }

    this._parser.onerror = function (er) {
      me.emit('error', er)

      // if didn't throw, then means error was handled.
      // go ahead and clear error, so we can write again.
      me._parser.error = null
    }

    this._decoder = null
    this._decoderBuffer = null
    streamWraps.forEach(function (ev) {
      Object.defineProperty(me, 'on' + ev, {
        get: function () {
          return me._parser['on' + ev]
        },
        set: function (h) {
          if (!h) {
            me.removeAllListeners(ev)
            me._parser['on' + ev] = h
            return h
          }
          me.on(ev, h)
        },
        enumerable: true,
        configurable: false,
      })
    })
  }

  SAXStream.prototype = Object.create(Stream.prototype, {
    constructor: {
      value: SAXStream,
    },
  })

  SAXStream.prototype._decodeBuffer = function (data, isEnd) {
    if (this._decoderBuffer) {
      // Keep incomplete leading bytes until we have enough data to infer the
      // stream encoding, then decode the buffered prefix together with the next chunk.
      data = Buffer.concat([this._decoderBuffer, data])
      this._decoderBuffer = null
    }

    if (!this._decoder) {
      var encoding = determineBufferEncoding(data, isEnd)
      if (!encoding) {
        // A very short first chunk may not contain enough bytes to detect the
        // encoding yet, so defer decoding until the next write/end call.
        this._decoderBuffer = data
        return ''
      }

      // Store the detected transport encoding so strict mode can compare it
      // with the optional encoding declared in the XML prolog later on.
      this._parser.encoding = encoding
      this._decoder = new TextDecoder(encoding)
    }

    return this._decoder.decode(data, { stream: !isEnd })
  }

  SAXStream.prototype.write = function (data) {
    if (
      typeof Buffer === 'function' &&
      typeof Buffer.isBuffer === 'function' &&
      Buffer.isBuffer(data)
    ) {
      data = this._decodeBuffer(data, false)
    } else if (this._decoderBuffer) {
      // Flush any buffered binary prefix before handling a string chunk.
      // This only matters if the caller mixes Buffer and string writes (used in test).
      var remaining = this._decodeBuffer(Buffer.alloc(0), true)
      if (remaining) {
        this._parser.write(remaining)
        this.emit('data', remaining)
      }
    }

    this._parser.write(data.toString())
    this.emit('data', data)
    return true
  }

  SAXStream.prototype.end = function (chunk) {
    if (chunk && chunk.length) {
      this.write(chunk)
    }
    // Flush any remaining decoded data from the TextDecoder
    if (this._decoderBuffer) {
      var finalChunk = this._decodeBuffer(Buffer.alloc(0), true)
      if (finalChunk) {
        this._parser.write(finalChunk)
        this.emit('data', finalChunk)
      }
    } else if (this._decoder) {
      var remaining = this._decoder.decode()
      if (remaining) {
        this._parser.write(remaining)
        this.emit('data', remaining)
      }
    }
    this._parser.end()
    return true
  }

  SAXStream.prototype.on = function (ev, handler) {
    var me = this
    if (!me._parser['on' + ev] && streamWraps.indexOf(ev) !== -1) {
      me._parser['on' + ev] = function () {
        var args =
          arguments.length === 1 ?
            [arguments[0]]
          : Array.apply(null, arguments)
        args.splice(0, 0, ev)
        me.emit.apply(me, args)
      }
    }

    return Stream.prototype.on.call(me, ev, handler)
  }

  // this really needs to be replaced with character classes.
  // XML allows all manner of ridiculous numbers and digits.
  var CDATAre = /^\[CDATA\[$/i
  var DOCTYPEre = /^DOCTYPE$/i
  var XML_NAMESPACE = 'http://www.w3.org/XML/1998/namespace'
  var XMLNS_NAMESPACE = 'http://www.w3.org/2000/xmlns/'
  var rootNS = { xml: XML_NAMESPACE, xmlns: XMLNS_NAMESPACE }

  // http://www.w3.org/TR/REC-xml/#NT-NameStartChar
  // This implementation works on strings, a single character at a time
  // as such, it cannot ever support astral-plane characters (10000-EFFFF)
  // without a significant breaking change to either this  parser, or the
  // JavaScript language.  Implementation of an emoji-capable xml parser
  // is left as an exercise for the reader.
  var nameStart =
    /[:_A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u02FF\u0370-\u037D\u037F-\u1FFF\u200C-\u200D\u2070-\u218F\u2C00-\u2FEF\u3001-\uD7FF\uF900-\uFDCF\uFDF0-\uFFFD]/

  var nameBody =
    /[:_A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u02FF\u0370-\u037D\u037F-\u1FFF\u200C-\u200D\u2070-\u218F\u2C00-\u2FEF\u3001-\uD7FF\uF900-\uFDCF\uFDF0-\uFFFD\u00B7\u0300-\u036F\u203F-\u2040.\d-]/

  var entityStart =
    /[#:_A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u02FF\u0370-\u037D\u037F-\u1FFF\u200C-\u200D\u2070-\u218F\u2C00-\u2FEF\u3001-\uD7FF\uF900-\uFDCF\uFDF0-\uFFFD]/
  var entityBody =
    /[#:_A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u02FF\u0370-\u037D\u037F-\u1FFF\u200C-\u200D\u2070-\u218F\u2C00-\u2FEF\u3001-\uD7FF\uF900-\uFDCF\uFDF0-\uFFFD\u00B7\u0300-\u036F\u203F-\u2040.\d-]/

  function isWhitespace(c) {
    return c === ' ' || c === '\n' || c === '\r' || c === '\t'
  }

  function isQuote(c) {
    return c === '"' || c === "'"
  }

  function isAttribEnd(c) {
    return c === '>' || isWhitespace(c)
  }

  function isMatch(regex, c) {
    return regex.test(c)
  }

  function notMatch(regex, c) {
    return !isMatch(regex, c)
  }

  var S = 0
  sax.STATE = {
    BEGIN: S++, // leading byte order mark or whitespace
    BEGIN_WHITESPACE: S++, // leading whitespace
    TEXT: S++, // general stuff
    TEXT_ENTITY: S++, // &amp and such.
    OPEN_WAKA: S++, // <
    SGML_DECL: S++, // <!BLARG
    SGML_DECL_QUOTED: S++, // <!BLARG foo "bar
    DOCTYPE: S++, // <!DOCTYPE
    DOCTYPE_QUOTED: S++, // <!DOCTYPE "//blah
    DOCTYPE_DTD: S++, // <!DOCTYPE "//blah" [ ...
    DOCTYPE_DTD_QUOTED: S++, // <!DOCTYPE "//blah" [ "foo
    COMMENT_STARTING: S++, // <!-
    COMMENT: S++, // <!--
    COMMENT_ENDING: S++, // <!-- blah -
    COMMENT_ENDED: S++, // <!-- blah --
    CDATA: S++, // <![CDATA[ something
    CDATA_ENDING: S++, // ]
    CDATA_ENDING_2: S++, // ]]
    PROC_INST: S++, // <?hi
    PROC_INST_BODY: S++, // <?hi there
    PROC_INST_ENDING: S++, // <?hi "there" ?
    OPEN_TAG: S++, // <strong
    OPEN_TAG_SLASH: S++, // <strong /
    ATTRIB: S++, // <a
    ATTRIB_NAME: S++, // <a foo
    ATTRIB_NAME_SAW_WHITE: S++, // <a foo _
    ATTRIB_VALUE: S++, // <a foo=
    ATTRIB_VALUE_QUOTED: S++, // <a foo="bar
    ATTRIB_VALUE_CLOSED: S++, // <a foo="bar"
    ATTRIB_VALUE_UNQUOTED: S++, // <a foo=bar
    ATTRIB_VALUE_ENTITY_Q: S++, // <foo bar="&quot;"
    ATTRIB_VALUE_ENTITY_U: S++, // <foo bar=&quot
    CLOSE_TAG: S++, // </a
    CLOSE_TAG_SAW_WHITE: S++, // </a   >
    SCRIPT: S++, // <script> ...
    SCRIPT_ENDING: S++, // <script> ... <
  }

  sax.XML_ENTITIES = Object.assign(Object.create(null), {
    amp: '&',
    gt: '>',
    lt: '<',
    quot: '"',
    apos: "'",
  })

  sax.ENTITIES = Object.assign(Object.create(null), {
    amp: '&',
    gt: '>',
    lt: '<',
    quot: '"',
    apos: "'",
    AElig: 198,
    Aacute: 193,
    Acirc: 194,
    Agrave: 192,
    Aring: 197,
    Atilde: 195,
    Auml: 196,
    Ccedil: 199,
    ETH: 208,
    Eacute: 201,
    Ecirc: 202,
    Egrave: 200,
    Euml: 203,
    Iacute: 205,
    Icirc: 206,
    Igrave: 204,
    Iuml: 207,
    Ntilde: 209,
    Oacute: 211,
    Ocirc: 212,
    Ograve: 210,
    Oslash: 216,
    Otilde: 213,
    Ouml: 214,
    THORN: 222,
    Uacute: 218,
    Ucirc: 219,
    Ugrave: 217,
    Uuml: 220,
    Yacute: 221,
    aacute: 225,
    acirc: 226,
    aelig: 230,
    agrave: 224,
    aring: 229,
    atilde: 227,
    auml: 228,
    ccedil: 231,
    eacute: 233,
    ecirc: 234,
    egrave: 232,
    eth: 240,
    euml: 235,
    iacute: 237,
    icirc: 238,
    igrave: 236,
    iuml: 239,
    ntilde: 241,
    oacute: 243,
    ocirc: 244,
    ograve: 242,
    oslash: 248,
    otilde: 245,
    ouml: 246,
    szlig: 223,
    thorn: 254,
    uacute: 250,
    ucirc: 251,
    ugrave: 249,
    uuml: 252,
    yacute: 253,
    yuml: 255,
    copy: 169,
    reg: 174,
    nbsp: 160,
    iexcl: 161,
    cent: 162,
    pound: 163,
    curren: 164,
    yen: 165,
    brvbar: 166,
    sect: 167,
    uml: 168,
    ordf: 170,
    laquo: 171,
    not: 172,
    shy: 173,
    macr: 175,
    deg: 176,
    plusmn: 177,
    sup1: 185,
    sup2: 178,
    sup3: 179,
    acute: 180,
    micro: 181,
    para: 182,
    middot: 183,
    cedil: 184,
    ordm: 186,
    raquo: 187,
    frac14: 188,
    frac12: 189,
    frac34: 190,
    iquest: 191,
    times: 215,
    divide: 247,
    OElig: 338,
    oelig: 339,
    Scaron: 352,
    scaron: 353,
    Yuml: 376,
    fnof: 402,
    circ: 710,
    tilde: 732,
    Alpha: 913,
    Beta: 914,
    Gamma: 915,
    Delta: 916,
    Epsilon: 917,
    Zeta: 918,
    Eta: 919,
    Theta: 920,
    Iota: 921,
    Kappa: 922,
    Lambda: 923,
    Mu: 924,
    Nu: 925,
    Xi: 926,
    Omicron: 927,
    Pi: 928,
    Rho: 929,
    Sigma: 931,
    Tau: 932,
    Upsilon: 933,
    Phi: 934,
    Chi: 935,
    Psi: 936,
    Omega: 937,
    alpha: 945,
    beta: 946,
    gamma: 947,
    delta: 948,
    epsilon: 949,
    zeta: 950,
    eta: 951,
    theta: 952,
    iota: 953,
    kappa: 954,
    lambda: 955,
    mu: 956,
    nu: 957,
    xi: 958,
    omicron: 959,
    pi: 960,
    rho: 961,
    sigmaf: 962,
    sigma: 963,
    tau: 964,
    upsilon: 965,
    phi: 966,
    chi: 967,
    psi: 968,
    omega: 969,
    thetasym: 977,
    upsih: 978,
    piv: 982,
    ensp: 8194,
    emsp: 8195,
    thinsp: 8201,
    zwnj: 8204,
    zwj: 8205,
    lrm: 8206,
    rlm: 8207,
    ndash: 8211,
    mdash: 8212,
    lsquo: 8216,
    rsquo: 8217,
    sbquo: 8218,
    ldquo: 8220,
    rdquo: 8221,
    bdquo: 8222,
    dagger: 8224,
    Dagger: 8225,
    bull: 8226,
    hellip: 8230,
    permil: 8240,
    prime: 8242,
    Prime: 8243,
    lsaquo: 8249,
    rsaquo: 8250,
    oline: 8254,
    frasl: 8260,
    euro: 8364,
    image: 8465,
    weierp: 8472,
    real: 8476,
    trade: 8482,
    alefsym: 8501,
    larr: 8592,
    uarr: 8593,
    rarr: 8594,
    darr: 8595,
    harr: 8596,
    crarr: 8629,
    lArr: 8656,
    uArr: 8657,
    rArr: 8658,
    dArr: 8659,
    hArr: 8660,
    forall: 8704,
    part: 8706,
    exist: 8707,
    empty: 8709,
    nabla: 8711,
    isin: 8712,
    notin: 8713,
    ni: 8715,
    prod: 8719,
    sum: 8721,
    minus: 8722,
    lowast: 8727,
    radic: 8730,
    prop: 8733,
    infin: 8734,
    ang: 8736,
    and: 8743,
    or: 8744,
    cap: 8745,
    cup: 8746,
    int: 8747,
    there4: 8756,
    sim: 8764,
    cong: 8773,
    asymp: 8776,
    ne: 8800,
    equiv: 8801,
    le: 8804,
    ge: 8805,
    sub: 8834,
    sup: 8835,
    nsub: 8836,
    sube: 8838,
    supe: 8839,
    oplus: 8853,
    otimes: 8855,
    perp: 8869,
    sdot: 8901,
    lceil: 8968,
    rceil: 8969,
    lfloor: 8970,
    rfloor: 8971,
    lang: 9001,
    rang: 9002,
    loz: 9674,
    spades: 9824,
    clubs: 9827,
    hearts: 9829,
    diams: 9830,
  })

  Object.keys(sax.ENTITIES).forEach(function (key) {
    var e = sax.ENTITIES[key]
    var s = typeof e === 'number' ? String.fromCharCode(e) : e
    sax.ENTITIES[key] = s
  })

  for (var s in sax.STATE) {
    sax.STATE[sax.STATE[s]] = s
  }

  // shorthand
  S = sax.STATE

  function emit(parser, event, data) {
    parser[event] && parser[event](data)
  }

  function getDeclaredEncoding(body) {
    var match = body && body.match(/(?:^|\s)encoding\s*=\s*(['"])([^'"]+)\1/i)
    return match ? match[2] : null
  }

  function normalizeEncodingName(encoding) {
    if (!encoding) {
      return null
    }

    return encoding.toLowerCase().replace(/[^a-z0-9]/g, '')
  }

  function encodingsMatch(detectedEncoding, declaredEncoding) {
    const detected = normalizeEncodingName(detectedEncoding)
    const declared = normalizeEncodingName(declaredEncoding)

    if (!detected || !declared) {
      return true
    }

    if (declared === 'utf16') {
      return detected === 'utf16le' || detected === 'utf16be'
    }

    return detected === declared
  }

  function validateXmlDeclarationEncoding(parser, data) {
    if (
      !parser.strict ||
      !parser.encoding ||
      !data ||
      data.name !== 'xml'
    ) {
      return
    }

    var declaredEncoding = getDeclaredEncoding(data.body)
    if (
      declaredEncoding &&
      !encodingsMatch(parser.encoding, declaredEncoding)
    ) {
      strictFail(
        parser,
        'XML declaration encoding ' +
          declaredEncoding +
          ' does not match detected stream encoding ' +
          parser.encoding.toUpperCase()
      )
    }
  }

  function emitNode(parser, nodeType, data) {
    if (parser.textNode) closeText(parser)
    emit(parser, nodeType, data)
  }

  function closeText(parser) {
    parser.textNode = textopts(parser.opt, parser.textNode)
    if (parser.textNode) emit(parser, 'ontext', parser.textNode)
    parser.textNode = ''
  }

  function textopts(opt, text) {
    if (opt.trim) text = text.trim()
    if (opt.normalize) text = text.replace(/\s+/g, ' ')
    return text
  }

  function error(parser, er) {
    closeText(parser)
    if (parser.trackPosition) {
      er +=
        '\nLine: ' +
        parser.line +
        '\nColumn: ' +
        parser.column +
        '\nChar: ' +
        parser.c
    }
    er = new Error(er)
    parser.error = er
    emit(parser, 'onerror', er)
    return parser
  }

  function end(parser) {
    if (parser.sawRoot && !parser.closedRoot)
      strictFail(parser, 'Unclosed root tag')
    if (
      parser.state !== S.BEGIN &&
      parser.state !== S.BEGIN_WHITESPACE &&
      parser.state !== S.TEXT
    ) {
      error(parser, 'Unexpected end')
    }
    closeText(parser)
    parser.c = ''
    parser.closed = true
    emit(parser, 'onend')
    SAXParser.call(parser, parser.strict, parser.opt)
    return parser
  }

  function strictFail(parser, message) {
    if (typeof parser !== 'object' || !(parser instanceof SAXParser)) {
      throw new Error('bad call to strictFail')
    }
    if (parser.strict) {
      error(parser, message)
    }
  }

  function newTag(parser) {
    if (!parser.strict) parser.tagName = parser.tagName[parser.looseCase]()
    var parent = parser.tags[parser.tags.length - 1] || parser
    var tag = (parser.tag = { name: parser.tagName, attributes: {} })

    // will be overridden if tag contails an xmlns="foo" or xmlns:foo="bar"
    if (parser.opt.xmlns) {
      tag.ns = parent.ns
    }
    parser.attribList.length = 0
    emitNode(parser, 'onopentagstart', tag)
  }

  function qname(name, attribute) {
    var i = name.indexOf(':')
    var qualName = i < 0 ? ['', name] : name.split(':')
    var prefix = qualName[0]
    var local = qualName[1]

    // <x "xmlns"="http://foo">
    if (attribute && name === 'xmlns') {
      prefix = 'xmlns'
      local = ''
    }

    return { prefix: prefix, local: local }
  }

  function attrib(parser) {
    if (!parser.strict) {
      parser.attribName = parser.attribName[parser.looseCase]()
    }

    if (
      parser.attribList.indexOf(parser.attribName) !== -1 ||
      parser.tag.attributes.hasOwnProperty(parser.attribName)
    ) {
      parser.attribName = parser.attribValue = ''
      return
    }

    if (parser.opt.xmlns) {
      var qn = qname(parser.attribName, true)
      var prefix = qn.prefix
      var local = qn.local

      if (prefix === 'xmlns') {
        // namespace binding attribute. push the binding into scope
        if (local === 'xml' && parser.attribValue !== XML_NAMESPACE) {
          strictFail(
            parser,
            'xml: prefix must be bound to ' +
              XML_NAMESPACE +
              '\n' +
              'Actual: ' +
              parser.attribValue
          )
        } else if (
          local === 'xmlns' &&
          parser.attribValue !== XMLNS_NAMESPACE
        ) {
          strictFail(
            parser,
            'xmlns: prefix must be bound to ' +
              XMLNS_NAMESPACE +
              '\n' +
              'Actual: ' +
              parser.attribValue
          )
        } else {
          var tag = parser.tag
          var parent = parser.tags[parser.tags.length - 1] || parser
          if (tag.ns === parent.ns) {
            tag.ns = Object.create(parent.ns)
          }
          tag.ns[local] = parser.attribValue
        }
      }

      // defer onattribute events until all attributes have been seen
      // so any new bindings can take effect. preserve attribute order
      // so deferred events can be emitted in document order
      parser.attribList.push([parser.attribName, parser.attribValue])
    } else {
      // in non-xmlns mode, we can emit the event right away
      parser.tag.attributes[parser.attribName] = parser.attribValue
      emitNode(parser, 'onattribute', {
        name: parser.attribName,
        value: parser.attribValue,
      })
    }

    parser.attribName = parser.attribValue = ''
  }

  function openTag(parser, selfClosing) {
    if (parser.opt.xmlns) {
      // emit namespace binding events
      var tag = parser.tag

      // add namespace info to tag
      var qn = qname(parser.tagName)
      tag.prefix = qn.prefix
      tag.local = qn.local
      tag.uri = tag.ns[qn.prefix] || ''

      if (tag.prefix && !tag.uri) {
        strictFail(
          parser,
          'Unbound namespace prefix: ' + JSON.stringify(parser.tagName)
        )
        tag.uri = qn.prefix
      }

      var parent = parser.tags[parser.tags.length - 1] || parser
      if (tag.ns && parent.ns !== tag.ns) {
        Object.keys(tag.ns).forEach(function (p) {
          emitNode(parser, 'onopennamespace', {
            prefix: p,
            uri: tag.ns[p],
          })
        })
      }

      // handle deferred onattribute events
      // Note: do not apply default ns to attributes:
      //   http://www.w3.org/TR/REC-xml-names/#defaulting
      for (var i = 0, l = parser.attribList.length; i < l; i++) {
        var nv = parser.attribList[i]
        var name = nv[0]
        var value = nv[1]
        var qualName = qname(name, true)
        var prefix = qualName.prefix
        var local = qualName.local
        var uri = prefix === '' ? '' : tag.ns[prefix] || ''
        var a = {
          name: name,
          value: value,
          prefix: prefix,
          local: local,
          uri: uri,
        }

        // if there's any attributes with an undefined namespace,
        // then fail on them now.
        if (prefix && prefix !== 'xmlns' && !uri) {
          strictFail(
            parser,
            'Unbound namespace prefix: ' + JSON.stringify(prefix)
          )
          a.uri = prefix
        }
        parser.tag.attributes[name] = a
        emitNode(parser, 'onattribute', a)
      }
      parser.attribList.length = 0
    }

    parser.tag.isSelfClosing = !!selfClosing

    // process the tag
    parser.sawRoot = true
    parser.tags.push(parser.tag)
    emitNode(parser, 'onopentag', parser.tag)
    if (!selfClosing) {
      // special case for <script> in non-strict mode.
      if (!parser.noscript && parser.tagName.toLowerCase() === 'script') {
        parser.state = S.SCRIPT
      } else {
        parser.state = S.TEXT
      }
      parser.tag = null
      parser.tagName = ''
    }
    parser.attribName = parser.attribValue = ''
    parser.attribList.length = 0
  }

  function closeTag(parser) {
    if (!parser.tagName) {
      strictFail(parser, 'Weird empty close tag.')
      parser.textNode += '</>'
      parser.state = S.TEXT
      return
    }

    if (parser.script) {
      if (parser.tagName !== 'script') {
        parser.script += '</' + parser.tagName + '>'
        parser.tagName = ''
        parser.state = S.SCRIPT
        return
      }
      emitNode(parser, 'onscript', parser.script)
      parser.script = ''
    }

    // first make sure that the closing tag actually exists.
    // <a><b></c></b></a> will close everything, otherwise.
    var t = parser.tags.length
    var tagName = parser.tagName
    if (!parser.strict) {
      tagName = tagName[parser.looseCase]()
    }
    var closeTo = tagName
    while (t--) {
      var close = parser.tags[t]
      if (close.name !== closeTo) {
        // fail the first time in strict mode
        strictFail(parser, 'Unexpected close tag')
      } else {
        break
      }
    }

    // didn't find it.  we already failed for strict, so just abort.
    if (t < 0) {
      strictFail(parser, 'Unmatched closing tag: ' + parser.tagName)
      parser.textNode += '</' + parser.tagName + '>'
      parser.state = S.TEXT
      return
    }
    parser.tagName = tagName
    var s = parser.tags.length
    while (s-- > t) {
      var tag = (parser.tag = parser.tags.pop())
      parser.tagName = parser.tag.name
      emitNode(parser, 'onclosetag', parser.tagName)

      var x = {}
      for (var i in tag.ns) {
        x[i] = tag.ns[i]
      }

      var parent = parser.tags[parser.tags.length - 1] || parser
      if (parser.opt.xmlns && tag.ns !== parent.ns) {
        // remove namespace bindings introduced by tag
        Object.keys(tag.ns).forEach(function (p) {
          var n = tag.ns[p]
          emitNode(parser, 'onclosenamespace', { prefix: p, uri: n })
        })
      }
    }
    if (t === 0) parser.closedRoot = true
    parser.tagName = parser.attribValue = parser.attribName = ''
    parser.attribList.length = 0
    parser.state = S.TEXT
  }

  function parseEntity(parser) {
    var entity = parser.entity
    var entityLC = entity.toLowerCase()
    var num
    var numStr = ''

    if (parser.ENTITIES[entity]) {
      return parser.ENTITIES[entity]
    }
    if (parser.ENTITIES[entityLC]) {
      return parser.ENTITIES[entityLC]
    }
    entity = entityLC
    if (entity.charAt(0) === '#') {
      if (entity.charAt(1) === 'x') {
        entity = entity.slice(2)
        num = parseInt(entity, 16)
        numStr = num.toString(16)
      } else {
        entity = entity.slice(1)
        num = parseInt(entity, 10)
        numStr = num.toString(10)
      }
    }
    entity = entity.replace(/^0+/, '')
    if (
      isNaN(num) ||
      numStr.toLowerCase() !== entity ||
      num < 0 ||
      num > 0x10ffff ||
      !isXmlChar(num)
    ) {
      strictFail(parser, 'Invalid character entity')
      return '&' + parser.entity + ';'
    }

    return String.fromCodePoint(num)
  }

  // Returns true if `num` is a code point that matches the XML `Char`
  // production, false otherwise. Character references that resolve to a
  // character outside this range (e.g. surrogates or restricted control
  // characters) are not well-formed.
  // https://www.w3.org/TR/REC-xml/#NT-Char
  // https://www.w3.org/TR/REC-xml/#wf-Legalchar
  function isXmlChar(num) {
    return (
      num === 0x9 ||
      num === 0xa ||
      num === 0xd ||
      (num >= 0x20 && num <= 0xd7ff) ||
      (num >= 0xe000 && num <= 0xfffd) ||
      (num >= 0x10000 && num <= 0x10ffff)
    )
  }

  function beginWhiteSpace(parser, c) {
    if (c === '<') {
      parser.state = S.OPEN_WAKA
      parser.startTagPosition = parser.position
    } else if (!isWhitespace(c)) {
      // have to process this as a text node.
      // weird, but happens.
      strictFail(parser, 'Non-whitespace before first tag.')
      parser.textNode = c
      parser.state = S.TEXT
    }
  }

  function charAt(chunk, i) {
    var result = ''
    if (i < chunk.length) {
      result = chunk.charAt(i)
    }
    return result
  }

  function write(chunk) {
    var parser = this
    if (this.error) {
      throw this.error
    }
    if (parser.closed) {
      return error(
        parser,
        'Cannot write after close. Assign an onready handler.'
      )
    }
    if (chunk === null) {
      return end(parser)
    }
    if (typeof chunk === 'object') {
      chunk = chunk.toString()
    }
    var i = 0
    var c = ''
    while (true) {
      c = charAt(chunk, i++)
      parser.c = c

      if (!c) {
        break
      }

      if (parser.trackPosition) {
        parser.position++
        if (c === '\n') {
          parser.line++
          parser.column = 0
        } else {
          parser.column++
        }
      }

      switch (parser.state) {
        case S.BEGIN:
          parser.state = S.BEGIN_WHITESPACE
          if (c === '\uFEFF') {
            continue
          }
          beginWhiteSpace(parser, c)
          continue

        case S.BEGIN_WHITESPACE:
          beginWhiteSpace(parser, c)
          continue

        case S.TEXT:
          if (parser.sawRoot && !parser.closedRoot) {
            var starti = i - 1
            while (c && c !== '<' && c !== '&') {
              c = charAt(chunk, i++)
              if (c && parser.trackPosition) {
                parser.position++
                if (c === '\n') {
                  parser.line++
                  parser.column = 0
                } else {
                  parser.column++
                }
              }
            }
            parser.textNode += chunk.substring(starti, i - 1)
          }
          if (
            c === '<' &&
            !(parser.sawRoot && parser.closedRoot && !parser.strict)
          ) {
            parser.state = S.OPEN_WAKA
            parser.startTagPosition = parser.position
          } else {
            if (
              !isWhitespace(c) &&
              (!parser.sawRoot || parser.closedRoot)
            ) {
              strictFail(parser, 'Text data outside of root node.')
            }
            if (c === '&') {
              parser.state = S.TEXT_ENTITY
            } else {
              parser.textNode += c
            }
          }
          continue

        case S.SCRIPT:
          // only non-strict
          if (c === '<') {
            parser.state = S.SCRIPT_ENDING
          } else {
            parser.script += c
          }
          continue

        case S.SCRIPT_ENDING:
          if (c === '/') {
            parser.state = S.CLOSE_TAG
          } else {
            parser.script += '<' + c
            parser.state = S.SCRIPT
          }
          continue

        case S.OPEN_WAKA:
          // either a /, ?, !, or text is coming next.
          if (c === '!') {
            parser.state = S.SGML_DECL
            parser.sgmlDecl = ''
          } else if (isWhitespace(c)) {
            // wait for it...
          } else if (isMatch(nameStart, c)) {
            parser.state = S.OPEN_TAG
            parser.tagName = c
          } else if (c === '/') {
            parser.state = S.CLOSE_TAG
            parser.tagName = ''
          } else if (c === '?') {
            parser.state = S.PROC_INST
            parser.procInstName = parser.procInstBody = ''
          } else {
            strictFail(parser, 'Unencoded <')
            // if there was some whitespace, then add that in.
            if (parser.startTagPosition + 1 < parser.position) {
              var pad = parser.position - parser.startTagPosition
              c = new Array(pad).join(' ') + c
            }
            parser.textNode += '<' + c
            parser.state = S.TEXT
          }
          continue

        case S.SGML_DECL:
          if (parser.sgmlDecl + c === '--') {
            parser.state = S.COMMENT
            parser.comment = ''
            parser.sgmlDecl = ''
            continue
          }

          if (
            parser.doctype &&
            parser.doctype !== true &&
            parser.sgmlDecl
          ) {
            parser.state = S.DOCTYPE_DTD
            parser.doctype += '<!' + parser.sgmlDecl + c
            parser.sgmlDecl = ''
          } else if (CDATAre.test(parser.sgmlDecl + c)) {
            emitNode(parser, 'onopencdata')
            parser.state = S.CDATA
            parser.sgmlDecl = ''
            parser.cdata = ''
          } else if (DOCTYPEre.test(parser.sgmlDecl + c)) {
            parser.state = S.DOCTYPE
            if (parser.doctype || parser.sawRoot) {
              strictFail(
                parser,
                'Inappropriately located doctype declaration'
              )
            }
            parser.doctype = ''
            parser.sgmlDecl = ''
          } else if (c === '>') {
            emitNode(parser, 'onsgmldeclaration', parser.sgmlDecl)
            parser.sgmlDecl = ''
            parser.state = S.TEXT
          } else if (isQuote(c)) {
            parser.state = S.SGML_DECL_QUOTED
            parser.sgmlDecl += c
          } else {
            parser.sgmlDecl += c
          }
          continue

        case S.SGML_DECL_QUOTED:
          if (c === parser.q) {
            parser.state = S.SGML_DECL
            parser.q = ''
          }
          parser.sgmlDecl += c
          continue

        case S.DOCTYPE:
          if (c === '>') {
            parser.state = S.TEXT
            emitNode(parser, 'ondoctype', parser.doctype)
            parser.doctype = true // just remember that we saw it.
          } else {
            parser.doctype += c
            if (c === '[') {
              parser.state = S.DOCTYPE_DTD
            } else if (isQuote(c)) {
              parser.state = S.DOCTYPE_QUOTED
              parser.q = c
            }
          }
          continue

        case S.DOCTYPE_QUOTED:
          parser.doctype += c
          if (c === parser.q) {
            parser.q = ''
            parser.state = S.DOCTYPE
          }
          continue

        case S.DOCTYPE_DTD:
          if (c === ']') {
            parser.doctype += c
            parser.state = S.DOCTYPE
          } else if (c === '<') {
            parser.state = S.OPEN_WAKA
            parser.startTagPosition = parser.position
          } else if (isQuote(c)) {
            parser.doctype += c
            parser.state = S.DOCTYPE_DTD_QUOTED
            parser.q = c
          } else {
            parser.doctype += c
          }
          continue

        case S.DOCTYPE_DTD_QUOTED:
          parser.doctype += c
          if (c === parser.q) {
            parser.state = S.DOCTYPE_DTD
            parser.q = ''
          }
          continue

        case S.COMMENT:
          if (c === '-') {
            parser.state = S.COMMENT_ENDING
          } else {
            parser.comment += c
          }
          continue

        case S.COMMENT_ENDING:
          if (c === '-') {
            parser.state = S.COMMENT_ENDED
            parser.comment = textopts(parser.opt, parser.comment)
            if (parser.comment) {
              emitNode(parser, 'oncomment', parser.comment)
            }
            parser.comment = ''
          } else {
            parser.comment += '-' + c
            parser.state = S.COMMENT
          }
          continue

        case S.COMMENT_ENDED:
          if (c !== '>') {
            strictFail(parser, 'Malformed comment')
            // allow <!-- blah -- bloo --> in non-strict mode,
            // which is a comment of " blah -- bloo "
            parser.comment += '--' + c
            parser.state = S.COMMENT
          } else if (parser.doctype && parser.doctype !== true) {
            parser.state = S.DOCTYPE_DTD
          } else {
            parser.state = S.TEXT
          }
          continue

        case S.CDATA:
          var starti = i - 1
          while (c && c !== ']') {
            c = charAt(chunk, i++)
            if (c && parser.trackPosition) {
              parser.position++
              if (c === '\n') {
                parser.line++
                parser.column = 0
              } else {
                parser.column++
              }
            }
          }
          parser.cdata += chunk.substring(starti, i - 1)
          if (c === ']') {
            parser.state = S.CDATA_ENDING
          }
          continue

        case S.CDATA_ENDING:
          if (c === ']') {
            parser.state = S.CDATA_ENDING_2
          } else {
            parser.cdata += ']' + c
            parser.state = S.CDATA
          }
          continue

        case S.CDATA_ENDING_2:
          if (c === '>') {
            if (parser.cdata) {
              emitNode(parser, 'oncdata', parser.cdata)
            }
            emitNode(parser, 'onclosecdata')
            parser.cdata = ''
            parser.state = S.TEXT
          } else if (c === ']') {
            parser.cdata += ']'
          } else {
            parser.cdata += ']]' + c
            parser.state = S.CDATA
          }
          continue

        case S.PROC_INST:
          if (c === '?') {
            parser.state = S.PROC_INST_ENDING
          } else if (isWhitespace(c)) {
            parser.state = S.PROC_INST_BODY
          } else {
            parser.procInstName += c
          }
          continue

        case S.PROC_INST_BODY:
          if (!parser.procInstBody && isWhitespace(c)) {
            continue
          } else if (c === '?') {
            parser.state = S.PROC_INST_ENDING
          } else {
            parser.procInstBody += c
          }
          continue

        case S.PROC_INST_ENDING:
          if (c === '>') {
            const procInstEndData = {
              name: parser.procInstName,
              body: parser.procInstBody,
            }
            validateXmlDeclarationEncoding(parser, procInstEndData)
            emitNode(parser, 'onprocessinginstruction', procInstEndData)
            parser.procInstName = parser.procInstBody = ''
            parser.state = S.TEXT
          } else {
            parser.procInstBody += '?' + c
            parser.state = S.PROC_INST_BODY
          }
          continue

        case S.OPEN_TAG:
          if (isMatch(nameBody, c)) {
            parser.tagName += c
          } else {
            newTag(parser)
            if (c === '>') {
              openTag(parser)
            } else if (c === '/') {
              parser.state = S.OPEN_TAG_SLASH
            } else {
              if (!isWhitespace(c)) {
                strictFail(parser, 'Invalid character in tag name')
              }
              parser.state = S.ATTRIB
            }
          }
          continue

        case S.OPEN_TAG_SLASH:
          if (c === '>') {
            openTag(parser, true)
            closeTag(parser)
          } else {
            strictFail(
              parser,
              'Forward-slash in opening tag not followed by >'
            )
            parser.state = S.ATTRIB
          }
          continue

        case S.ATTRIB:
          // haven't read the attribute name yet.
          if (isWhitespace(c)) {
            continue
          } else if (c === '>') {
            openTag(parser)
          } else if (c === '/') {
            parser.state = S.OPEN_TAG_SLASH
          } else if (isMatch(nameStart, c)) {
            parser.attribName = c
            parser.attribValue = ''
            parser.state = S.ATTRIB_NAME
          } else {
            strictFail(parser, 'Invalid attribute name')
          }
          continue

        case S.ATTRIB_NAME:
          if (c === '=') {
            parser.state = S.ATTRIB_VALUE
          } else if (c === '>') {
            strictFail(parser, 'Attribute without value')
            parser.attribValue = parser.attribName
            attrib(parser)
            openTag(parser)
          } else if (isWhitespace(c)) {
            parser.state = S.ATTRIB_NAME_SAW_WHITE
          } else if (isMatch(nameBody, c)) {
            parser.attribName += c
          } else {
            strictFail(parser, 'Invalid attribute name')
          }
          continue

        case S.ATTRIB_NAME_SAW_WHITE:
          if (c === '=') {
            parser.state = S.ATTRIB_VALUE
          } else if (isWhitespace(c)) {
            continue
          } else {
            strictFail(parser, 'Attribute without value')
            parser.tag.attributes[parser.attribName] = ''
            parser.attribValue = ''
            emitNode(parser, 'onattribute', {
              name: parser.attribName,
              value: '',
            })
            parser.attribName = ''
            if (c === '>') {
              openTag(parser)
            } else if (isMatch(nameStart, c)) {
              parser.attribName = c
              parser.state = S.ATTRIB_NAME
            } else {
              strictFail(parser, 'Invalid attribute name')
              parser.state = S.ATTRIB
            }
          }
          continue

        case S.ATTRIB_VALUE:
          if (isWhitespace(c)) {
            continue
          } else if (isQuote(c)) {
            parser.q = c
            parser.state = S.ATTRIB_VALUE_QUOTED
          } else {
            if (!parser.opt.unquotedAttributeValues) {
              error(parser, 'Unquoted attribute value')
            }
            parser.state = S.ATTRIB_VALUE_UNQUOTED
            parser.attribValue = c
          }
          continue

        case S.ATTRIB_VALUE_QUOTED:
          if (c !== parser.q) {
            if (c === '&') {
              parser.state = S.ATTRIB_VALUE_ENTITY_Q
            } else {
              parser.attribValue += c
            }
            continue
          }
          attrib(parser)
          parser.q = ''
          parser.state = S.ATTRIB_VALUE_CLOSED
          continue

        case S.ATTRIB_VALUE_CLOSED:
          if (isWhitespace(c)) {
            parser.state = S.ATTRIB
          } else if (c === '>') {
            openTag(parser)
          } else if (c === '/') {
            parser.state = S.OPEN_TAG_SLASH
          } else if (isMatch(nameStart, c)) {
            strictFail(parser, 'No whitespace between attributes')
            parser.attribName = c
            parser.attribValue = ''
            parser.state = S.ATTRIB_NAME
          } else {
            strictFail(parser, 'Invalid attribute name')
          }
          continue

        case S.ATTRIB_VALUE_UNQUOTED:
          if (!isAttribEnd(c)) {
            if (c === '&') {
              parser.state = S.ATTRIB_VALUE_ENTITY_U
            } else {
              parser.attribValue += c
            }
            continue
          }
          attrib(parser)
          if (c === '>') {
            openTag(parser)
          } else {
            parser.state = S.ATTRIB
          }
          continue

        case S.CLOSE_TAG:
          if (!parser.tagName) {
            if (isWhitespace(c)) {
              continue
            } else if (notMatch(nameStart, c)) {
              if (parser.script) {
                parser.script += '</' + c
                parser.state = S.SCRIPT
              } else {
                strictFail(parser, 'Invalid tagname in closing tag.')
              }
            } else {
              parser.tagName = c
            }
          } else if (c === '>') {
            closeTag(parser)
          } else if (isMatch(nameBody, c)) {
            parser.tagName += c
          } else if (parser.script) {
            parser.script += '</' + parser.tagName + c
            parser.tagName = ''
            parser.state = S.SCRIPT
          } else {
            if (!isWhitespace(c)) {
              strictFail(parser, 'Invalid tagname in closing tag')
            }
            parser.state = S.CLOSE_TAG_SAW_WHITE
          }
          continue

        case S.CLOSE_TAG_SAW_WHITE:
          if (isWhitespace(c)) {
            continue
          }
          if (c === '>') {
            closeTag(parser)
          } else {
            strictFail(parser, 'Invalid characters in closing tag')
          }
          continue

        case S.TEXT_ENTITY:
        case S.ATTRIB_VALUE_ENTITY_Q:
        case S.ATTRIB_VALUE_ENTITY_U:
          var returnState
          var buffer
          switch (parser.state) {
            case S.TEXT_ENTITY:
              returnState = S.TEXT
              buffer = 'textNode'
              break

            case S.ATTRIB_VALUE_ENTITY_Q:
              returnState = S.ATTRIB_VALUE_QUOTED
              buffer = 'attribValue'
              break

            case S.ATTRIB_VALUE_ENTITY_U:
              returnState = S.ATTRIB_VALUE_UNQUOTED
              buffer = 'attribValue'
              break
          }

          if (c === ';') {
            var parsedEntity = parseEntity(parser)
            if (
              parser.opt.unparsedEntities &&
              !Object.values(sax.XML_ENTITIES).includes(parsedEntity)
            ) {
              if ((parser.entityCount += 1) > parser.opt.maxEntityCount) {
                error(
                  parser,
                  'Parsed entity count exceeds max entity count'
                )
              }

              if ((parser.entityDepth += 1) > parser.opt.maxEntityDepth) {
                error(
                  parser,
                  'Parsed entity depth exceeds max entity depth'
                )
              }

              parser.entity = ''
              parser.state = returnState
              parser.write(parsedEntity)
              parser.entityDepth -= 1
            } else {
              parser[buffer] += parsedEntity
              parser.entity = ''
              parser.state = returnState
            }
          } else if (
            isMatch(parser.entity.length ? entityBody : entityStart, c)
          ) {
            parser.entity += c
          } else {
            strictFail(parser, 'Invalid character in entity name')
            parser[buffer] += '&' + parser.entity + c
            parser.entity = ''
            parser.state = returnState
          }

          continue

        default: /* istanbul ignore next */ {
          throw new Error(parser, 'Unknown state: ' + parser.state)
        }
      }
    } // while

    if (parser.position >= parser.bufferCheckPosition) {
      checkBufferLength(parser)
    }
    return parser
  }

  /*! http://mths.be/fromcodepoint v0.1.0 by @mathias */
  /* istanbul ignore next */
  if (!String.fromCodePoint) {
    ;(function () {
      var stringFromCharCode = String.fromCharCode
      var floor = Math.floor
      var fromCodePoint = function () {
        var MAX_SIZE = 0x4000
        var codeUnits = []
        var highSurrogate
        var lowSurrogate
        var index = -1
        var length = arguments.length
        if (!length) {
          return ''
        }
        var result = ''
        while (++index < length) {
          var codePoint = Number(arguments[index])
          if (
            !isFinite(codePoint) || // `NaN`, `+Infinity`, or `-Infinity`
            codePoint < 0 || // not a valid Unicode code point
            codePoint > 0x10ffff || // not a valid Unicode code point
            floor(codePoint) !== codePoint // not an integer
          ) {
            throw RangeError('Invalid code point: ' + codePoint)
          }
          if (codePoint <= 0xffff) {
            // BMP code point
            codeUnits.push(codePoint)
          } else {
            // Astral code point; split in surrogate halves
            // http://mathiasbynens.be/notes/javascript-encoding#surrogate-formulae
            codePoint -= 0x10000
            highSurrogate = (codePoint >> 10) + 0xd800
            lowSurrogate = (codePoint % 0x400) + 0xdc00
            codeUnits.push(highSurrogate, lowSurrogate)
          }
          if (index + 1 === length || codeUnits.length > MAX_SIZE) {
            result += stringFromCharCode.apply(null, codeUnits)
            codeUnits.length = 0
          }
        }
        return result
      }
      /* istanbul ignore next */
      if (Object.defineProperty) {
        Object.defineProperty(String, 'fromCodePoint', {
          value: fromCodePoint,
          configurable: true,
          writable: true,
        })
      } else {
        String.fromCodePoint = fromCodePoint
      }
    })()
  }
})(typeof exports === 'undefined' ? (this.sax = {}) : exports)

})(sax);
// Included in the generated projection.cjs inside a private function scope.
const ns='http://www.w3.org/2000/svg'
const tags=new Set('svg g rect circle ellipse line path polyline polygon text tspan title desc image defs marker'.split(' '))
const numbers=new Set('x y dx dy x1 y1 x2 y2 cx cy rx ry r width height stroke-width stroke-dashoffset stroke-miterlimit letter-spacing refX refY markerWidth markerHeight font-size opacity fill-opacity stroke-opacity'.split(' '))
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
function ensure(ok){if(!ok)throw Error('unsupported figure')}
function attribute(k,v,tag){
  if(numbers.has(k))return /^[-+]?(?:\d{1,6}\.?\d*|\.\d+)(?:px|%)?$/.test(v)&&Math.abs(parseFloat(v))<=16384
  if(k==='fill'||k==='stroke'||k==='color')return /^(?:#[a-f0-9]{3,8}|[a-z]{1,24}|rgba?\([\d,. %]{3,40}\))$/i.test(v)
  if(k==='viewBox'&&(tag==='svg'||tag==='marker')){
    const n=v.trim().split(/[\s,]+/).map(Number)
    return n.length===4&&n.every(x=>Number.isFinite(x)&&Math.abs(x)<=16384)&&n[2]>=1&&n[3]>=1
  }
  if(k==='d'&&tag==='path')return /^[MmZzLlHhVvCcSsQqTtAaEe\d.,+\s-]+$/.test(v)
  if(k==='points'||k==='stroke-dasharray')return /^[\d.,+\s-]+$/.test(v)
  if(k==='transform')return /^(?:(?:translate|rotate|scale|matrix|skew[XY])\([\d.,+\s-]{1,100}\)\s*){1,8}$/.test(v)
  if(k==='orient')return /^(auto|auto-start-reverse|-?[0-9]{1,3}(?:\.[0-9]+)?)$/.test(v)
  if(k==='markerUnits')return ['strokeWidth','userSpaceOnUse'].includes(v)
  if(k==='font-family')return /^[\p{L}\d ,_-]{1,80}$/u.test(v)
  return /^(stroke-linecap|stroke-linejoin|fill-rule|text-anchor|dominant-baseline|alignment-baseline|font-weight|font-style|paint-order|vector-effect|preserveAspectRatio)$/.test(k)&&/^[a-zA-Z0-9 -]{1,36}$/.test(v)
}
// Rebuild XML from a small allowlist. Drop no individual shape silently: omit the whole
// drawing if any element cannot be represented safely. Only one image token is legal.
function cleanSvg(src,photo){
  ensure(typeof src==='string'&&src.length>0&&src.length<=128*1024&&!/<!(?!--)|<\?|[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(src))
  const parser=sax.parser(true,{strictEntities:true}),stack=[]
  const markers=new Set(),refs=[]
  const allowedStyle=/^(?:fill|stroke|color|font-(?:size|weight|style|family)|stroke-(?:width|linecap|linejoin|dasharray|opacity)|text-anchor|opacity|paint-order|dominant-baseline)$/
  let xlink=false
  let xml='',count=0,roots=0,photos=0
  parser.oncomment=()=>{} // Never forward author comments.
  parser.onerror=()=>ensure(false)
  parser.ontext=text=>{
    if(!text.trim())return
    ensure(['text','tspan','title','desc'].includes(stack.at(-1))&&plain(text)===text)
    xml+=escape(text)
  }
  parser.onopentag=({name,attributes:a})=>{
    ensure(tags.has(name)&&++count<=1500&&stack.length<24)
    ensure(stack.length?name!=='svg'&&stack.at(-1)!=='image':name==='svg'&&++roots===1)
    stack.push(name)
    xml+='<'+name
    if(name==='defs')ensure(stack.length===2)
    if(name==='marker'){
      ensure(stack.at(-2)==='defs'&&/^[A-Za-z_][\w.-]{0,47}$/.test(a.id??'')&&!markers.has(a.id)&&markers.size<32)
      markers.add(a.id)
    }else if(name!=='defs'&&stack.includes('defs')){
      ensure(stack.includes('marker')&&['path','polygon','polyline','circle','line','rect','g'].includes(name))
    }
    if(name==='svg') {
      if(Object.hasOwn(a,'xmlns:xlink')){
        ensure(a['xmlns:xlink']==='http://www.w3.org/1999/xlink')
        xlink=true
        delete a['xmlns:xlink']
      }
      ensure(!a.xmlns||a.xmlns===ns)
      xml+=' xmlns="'+ns+'"'
      ensure(a.viewBox||(parseFloat(a.width)>0&&parseFloat(a.height)>0))
    }
    if(name==='image'){
      if(xlink&&a['xlink:href']!==undefined){
        ensure(a.href===undefined);a.href=a['xlink:href'];delete a['xlink:href']
      }
      ensure(photo&&++photos===1&&a.href==='learner-image'&&[a.width,a.height].every(x=>/^\d{1,4}$/.test(x)&&+x>0&&+x<=8192)&&+a.width*+a.height<=16000000)
      photo.width=+a.width;photo.height=+a.height
      xml+=' href="learner-image"'
    }
    // Never emit CSS. Rebuild a handful of static presentation properties.
    if(Object.hasOwn(a,'style')){
      const style=a.style
      delete a.style
      for(const decl of style.split(';')){
        if(!decl.trim())continue
        const [k,value,...rest]=decl.split(':').map(x=>x.trim())
        ensure(value&&!rest.length)
        if(name==='svg'&&/^background(-color)?$/.test(k)&&/^(?:white|#fff|#ffffff)$/i.test(value))continue
        ensure(allowedStyle.test(k))
        a[k]=value
      }
    }
    for(const [k,v] of Object.entries(a)){
      if((name==='svg'&&k==='xmlns')||(name==='image'&&k==='href'))continue
      if(k==='id'&&name==='marker'){
        ensure(markers.has(v))
      }else if(/^marker-(start|mid|end)$/.test(k)){
        const match=/^url\(\s*#([A-Za-z_][\w.-]{0,47})\s*\)$/.exec(v)
        ensure(match&&['line','path','polyline','polygon'].includes(name)&&!stack.includes('marker')&&refs.length<128)
        refs.push(match[1])
      }else ensure(v.length<32768&&attribute(k,v,name))
      xml+=' '+k+'="'+escape(v)+'"'
    }
    xml+='>'
  }
  parser.onclosetag=name=>{ensure(stack.pop()===name);xml+='</'+name+'>'}
  parser.write(src).close()
  ensure(roots===1&&!stack.length&&photos===Number(!!photo))
  ensure(refs.every(r=>markers.has(r)))
  return xml
}

return function teacherFigure(m,chatId,media){
  const d=m.details,r=d?.result
  if(!visible(d)||d.kind!=='visual'||!visible(r)||r.image!==undefined&&!visible(r.image))return null
  let result
  try{
    const photo=r.image?{}:null
    result={svg:cleanSvg(r.svg,photo)}
    if(photo){
      const sid=r.image.snapshotId
      ensure(typeof sid==='string'&&/^[0-9a-f]{64}$/.test(sid))
      const mediaId=sha(['teacher-figure',chatId,m.id,sid])
      // Only index this reference. The existing media op reprojects the same chat
      // on demand and resolves its chat-owned snapshot via the native image route.
      media.set(mediaId,sid)
      result.image={snapshotId:mediaId,...photo}
    }
  }catch{
    result={svg:'',notes:'本课图示暂不可用，请在电脑查看。'}
  }
  return {id:m.id,role:'assistant',text:'',media:[],figure:{kind:'visual',result,ui:{inverted:d.ui?.inverted===true}}}
}

})();
