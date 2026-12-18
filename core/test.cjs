'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {createHash}=require('node:crypto')
const base=path.resolve(process.argv[2]||path.join(__dirname,'adapter'))
const target=path.join(base,'core.cjs')
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
assert.equal(sha(fs.readFileSync(target)),require('./release.json').sha256)
const {loadCore}=require(target)
assert.equal(loadCore.length,1)
const core=loadCore('nonexistent-root')
assert.deepEqual(Object.keys(core).sort(),'BoQ D0N D_k FGG HB NAP PEM RJp Tig W9z c0r koD p68 ppT vSd vTJ xpR yfB zTY'.split(' ').sort())
function sample(c){
 const call=(name,args,id=name)=>({role:'assistant',id:'m-'+id,stopReason:'toolUse',content:[{type:'toolCall',name,id,arguments:args}]})
 const ok=(name,details={ok:true})=>({role:'toolResult',id:'r-'+name,toolName:name,toolCallId:name,isError:false,details,content:[]})
 const q={question:'Pick',options:[{label:'B'},{label:'A'}],correctAnswer:'A',explanation:'reason',nodeId:'a'}
 const ask={question:'Pick',options:q.options}
 const explain={question:'Why',correctAnswer:'because',nodeId:'b'}
 const pending=call('quiz',q)
 const quiz=[pending]
 const problem=[call('problem',{statement:'Task'}),ok('problem')]
 const order=c.FGG(q.options,'quiz',false,'quiz')
 const correct=c.Tig(q.correctAnswer,order.options)
 const answer=c.BoQ({kind:'quiz',question:q.question,correctIndices:correct.indices,...order},{values:['A'],confidence:70},'quiz')
 assert(Number.isFinite(Date.parse(answer.answeredAt)))
 answer.answeredAt='2026-01-01T00:00:00.000Z'
 const text=(id,text)=>({role:'assistant',id,content:[{type:'text',text}],stopReason:'stop'})
 const messages=[{role:'user',id:'u',content:'question'},text('one','first'),text('two','second'),pending]
 const rows=c.vSd(messages)
 const plan=c.RJp({nodes:[{id:'a'},{id:'b'}]},[{parts:[{type:'tool-quiz',input:q},{type:'tool-explain',input:explain}]}])
 const malformed=[{...pending,lhQuestions:{0:{}}}]
 const history=[...quiz,ok('quiz',answer)]
 return {
  stops:c.ppT,order,correct,answer,display:c.c0r(answer,q),
  kinds:['probe','quiz','ask_user_question','recall','explain'].map(t=>c.p68(t)),
  types:['check','predict','other'].map(t=>c.zTY(t)),
  reveal:[c.PEM('quiz',q,'teach'),c.PEM('quiz',{...q,type:'predict'},'teach'),c.PEM('quiz',q,'practice')],
  parsed:[c.xpR(q),c.D_k(ask),c.HB(explain),c.xpR({}),c.D_k({}),c.HB({})],
  plan,rows,ends:c.vTJ(messages,rows),segment:c.W9z(messages,'two'),
  active:c.D0N(problem),occurrence:c.koD(problem),dangling:c.D0N(problem.slice(0,1)),
  concluded:c.koD([...problem,call('conclude',{}),ok('conclude')]),
  pending:c.NAP(quiz),answered:c.NAP(history),failed:c.NAP([{...pending,stopReason:'error'}]),
  plugins:c.yfB(quiz),unreadable:c.yfB(malformed),hiddenQuestion:c.NAP(malformed)
 }
}
module.exports={sample}
const result=sample(core)
assert.deepEqual(result.stops,[0,30,50,70,90,100])
assert.deepEqual(result.plan,{current:'b',visited:new Set(['a'])})
assert.deepEqual(result.reveal,[true,false,false])
assert.equal(result.occurrence.toolName,'problem')
assert.equal(result.pending.tool,'quiz')
assert.equal(result.unreadable[0].status,'unreadable')
for(const k of ['answered','failed','dangling','concluded','hiddenQuestion'])assert.equal(result[k],null,k)
assert.deepEqual(result.plugins,[])
assert(result.parsed.slice(0,3).every(Boolean))
assert(result.parsed.slice(3).every(x=>x===undefined))
const encode=object=>JSON.stringify(object,(_,v)=>v instanceof Map?{map:[...v]}:v instanceof Set?{set:[...v]}:v===undefined?{undefined:true}:v)
module.exports.encode=encode
assert.equal(sha(encode(result)),'e2f87f4a32e8c49643ae93707229d16e28f7bec80bdc9cd8e8bd36afdb83103e','legacy synthetic result mismatch')
console.log('PASS offline load, 18 functions and confidence stops')
if(process.argv[2])require('./projection-test.cjs')(base,core)
if(process.argv[2]){
 const {project}=require(path.join(base,'projection.cjs'))
 const digest=require('./matrix.cjs')(project,core,encode)
 assert.equal(digest,'b8cc0fb6ba6e07f5cd0bcd4db0bd7afde701cae4302debe2d5d2729b81f104e2','legacy projection mismatch')
 console.log('PASS 480 synthetic projection cases')
}
