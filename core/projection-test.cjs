'use strict'
const assert=require('node:assert/strict')
const path=require('node:path')
module.exports=function checkProjection(base,core){
const {project,inputFor}=require(path.join(base,'projection.cjs'))
const call=(name,args)=>({id:'m-'+name,role:'assistant',stopReason:'toolUse',
  content:[{type:'thinking',thinking:'NEVER'},{type:'toolCall',id:name,name,arguments:args}]})
const done=[call('probe_done',{}),{id:'ok',role:'toolResult',toolName:'probe_done',toolCallId:'probe_done',isError:false,details:{ok:true},content:[]}]
const quiz={question:'较大的分数？',options:[{label:'1/3'},{label:'1/2'}],correctAnswer:'1/2',explanation:'NEVER',nodeId:'n'}
const chat=(messages,kind='teach')=>project(core,{id:'lesson',kind,messages})
const make=(tool='quiz',args=quiz,pre=done)=>[...pre,call(tool,args)]
const pending=chat(make())
const submit=(p,args)=>inputFor(core,p,{revision:p.view.revision,occurrence:p.view.current?.occurrence,...args})
const image={mimeType:'image/png',data:'iVBORw0KGgo='}
const invalid=(p,args)=>assert.throws(()=>submit(p,args),{code:'invalid'})
const history=(details,extra={})=>chat([...make(),{id:'answer',role:'toolResult',toolName:'quiz',toolCallId:'quiz',details,content:[],...extra}])
assert.equal(pending.view.current.requiresReveal,true)
assert(!JSON.stringify(pending.view).includes('NEVER'))
for(const p of [chat(make('probe')),chat(make('quiz',{...quiz,type:'predict'})),chat(make('quiz',quiz,[])),
  chat(make('quiz',{...quiz,nodeId:undefined})),chat(make('quiz',quiz,[done[0],{...done[1],details:{ok:false}}])),
  chat(make('quiz',quiz,[done[0],{...done[1],isError:true}])),chat(make(),'practice')]){
  assert(!p.view.current.requiresReveal)
  invalid(p,{selected:[1],readingThinking:'不应提交'})
  invalid(p,{selected:[1],readingImages:[image]})
}
const explain=chat(make('explain',{nodeId:'n',question:'为什么？',correctAnswer:'解释'}))
assert(explain.view.current.requiresReveal)
assert.equal(submit(explain,{text:'解释',readingThinking:'想法'}).answer.readingThinking,'想法')
invalid(explain,{text:'解释',confidence:50})
invalid(explain,{readingThinking:'还没有回答',readingImages:[image]})
invalid(chat([]),{text:'消息',confidence:0})
invalid(chat([]),{text:'消息',readingThinking:'不是检查题'})
for(const confidence of [-1,1,49.5,51,101,null,'0',false])invalid(pending,{selected:[1],confidence})
for(const readingThinking of [12,null,'a'.repeat(16001)])invalid(pending,{selected:[1],readingThinking})
invalid(pending,{dontKnow:true,confidence:50})
invalid(pending,{selected:[1],readingImages:[image,image],images:[image,image,image]})
invalid(pending,{selected:[1],readingImages:[{...image,data:'PHN2Zz4='}]})
for(const confidence of [0,30,50,70,90,100]){
  const {answer}=submit(pending,{selected:[1],confidence,text:'理由',readingThinking:'  阅读笔记  ',readingImages:[image]})
  assert.equal(answer.readingThinking,'阅读笔记')
  assert.equal(answer.confidence,confidence)
  assert.equal(answer.images.readingThinking.length,1)
  assert(!answer.images.answer)
  const h=history(answer),a=h.view.messages.at(-1).card.answer
  assert.equal(a.confidence,confidence)
  assert.equal(a.readingThinking,'阅读笔记')
  assert.equal(a.thinking,'理由')
  assert.equal(h.media.get(a.readingMedia[0]).data,image.data)
  assert(!JSON.stringify(h.view).includes('NEVER'))
}
const skip=submit(pending,{dontKnow:true,readingThinking:'我还没懂'}).answer
assert.equal(skip.confidence,undefined)
assert.equal(skip.readingThinking,'我还没懂')
const old=submit(pending,{selected:[1]}).answer
for(const d of [old,{...old,confidence:300},{...skip,confidence:50},{...old,confidence:50,dismissed:true}])
  assert.equal(history(d).view.messages.at(-1).card.answer.confidence,undefined)
assert.equal(history({...old,confidence:62}).view.messages.at(-1).card.answer.confidence,62)
const protectedData={...old,readingThinking:'X:'+String.fromCharCode(92)+'hidden.txt',images:{readingThinking:[{type:'image',...image,hidden:true}]}}
assert(!JSON.stringify(history(protectedData).view).includes('hidden.txt'))
assert.equal(history(protectedData).media.size,0)
for(const h of [history({...protectedData,hidden:true}),history(protectedData,{hidden:true}),history({...protectedData,questionText:'其他题'})])
  assert(!h.view.messages.some(x=>x.card))
console.log('PASS native reveal, six stops, independent thoughts and photos, legacy history, privacy and input guards')

const assistant=(id,content,stopReason='stop')=>({role:'assistant',id,content,stopReason})
const failure={...assistant('failed',[],'error'),errorMessage:'NEVER_EXPORT'}
const good=assistant('good',[{type:'text',text:'同一轮可见答复'}])
const prompt={id:'u1',role:'user',content:'问题'}
const thread={id:'side_failed',anchor:{messageId:'failed',partId:'failed-t0',blockIndex:0},messages:[{id:'s1',role:'user',text:'为什么'}]}
const sides=(messages,side=thread)=>project(core,{id:'chat_1',messages,sideChats:[side]}).view.sideChats
assert.equal(sides([prompt,failure,good])[0].anchorMessageId,'good')
for(const test of [
 [prompt,{...failure,hidden:true},good],
 [prompt,failure,{...good,hidden:true}],
 [prompt,failure,{...prompt,id:'u2'},good],
 [prompt,failure,assistant('good',[{type:'text',text:'NEVER_EXPORT',hidden:true}])],
 [prompt,{...failure,content:[{type:'text',text:'NEVER_EXPORT'}]},good]
])assert.deepEqual(sides(test),[])
assert.deepEqual(sides([prompt,failure,good],{...thread,hidden:true}),[])
assert.deepEqual(sides([prompt,failure,good],{...thread,chatId:'other'}),[])
console.log('failed segment mapped, crossed turn and hidden anchors denied')
const tree={nodes:[{id:'n',title:'One'},{id:'m',title:'Two'}],edges:[{from:'n',to:'m'}]}
const plan=[call('plan_init',{}),{id:'plan-ok',role:'toolResult',toolName:'plan_init',toolCallId:'plan_init',isError:false,details:{ok:true,tree},content:[]}]
const lesson=chat([...done,...plan,call('quiz',quiz)]).view
assert.equal(lesson.phase,'teach')
assert.deepEqual(lesson.plan.nodes.map(n=>n.status),['current','upcoming'])
assert.deepEqual(lesson.plan.edges,[{from:'p0',to:'p1'}])
assert.equal(chat([...done,...plan]).view.phase,'plan')
assert.equal(chat([...done,...plan,{...call('quiz',quiz),hidden:true}]).view.phase,'plan')
assert.equal(chat([...done,plan[0],{...plan[1],hidden:true}]).view.plan,null)
assert.equal(chat([...done,...plan],'practice').view.phase,'practice')
assert.equal(chat([{...call('quiz',quiz),lhQuestions:{1:{}}}]).view.error,'unsupported')
console.log('PASS plan phases, hidden plan data, malformed plugin annotations')
}

