// SPDX-License-Identifier: AGPL-3.0-only
'use strict'
const assert=require('node:assert/strict')
const path=require('node:path')
const code=require('node:fs').readFileSync(path.resolve(__dirname,'../../desk/official/timer.js'),'utf8')
const {ledger,reading,view,period,valid,revision}=new Function(code+
 '\nreturn {ledger:LHStudyLedger,reading:LHStudyReading,view:LHStudyView,period:LHStudyPeriod,valid:LHStudyPlugin,revision:LH_TIMER_REV}')()
const now=new Date(2032,4,18,0,0,0).getTime()
const iso=n=>new Date(now+n*1000).toISOString()
const ms=n=>now+n*1000
const study=(a,b)=>({t:'study',start:iso(a),end:iso(b)})
const info=(n,a,b)=>({revision:'test',now:iso(n),settings:{idleMinutes:5},
 state:{paused:false,break:null,stretch:a==null?null:{start:iso(a),last:iso(b)}}})
const spans=ledger([study(-24,16),study(-24,10),study(1,8),study(11,14),study(20,24),{t:'break'},{t:'skip'},{t:'goal'}])
assert.deepEqual(spans,[[ms(-24),ms(16)],[ms(20),ms(24)]])
const r=reading(info(40,22,30),spans)
assert.equal(r.span(...period(now-1)),24000)
assert.equal(r.span(...period(now)),36000)
assert.equal(r.span(now,ms(40),true),26000)
assert.equal(r.span(ms(24),ms(30),true),6000)
const goal={start:now,size:600000}
const p=info(16);p.state.paused=true
const v=view(reading(p,spans),goal)
assert.equal(v.phase,'已暂停');assert.equal(v.left,'09:44');assert.equal(v.today,'00:16')
assert.equal(view(reading(info(600,0,595),[]),goal).pending,true)
assert.equal(view(reading(info(600,0,600),[]),goal).done,true)
assert.equal(view(reading(info(900),ledger([study(0,595)])),goal).left,'00:05')
assert.equal(view(r,{start:now-1000,size:600000}).expired,true)
assert.throws(()=>ledger([study(1,0)]))
assert.throws(()=>ledger([{t:'unknown'}]))
assert.throws(()=>reading(info(350,0,0),[]))
assert.throws(()=>reading(info(1,0,2),[]))
assert.throws(()=>reading({...p,state:{...p.state,stretch:{start:iso(0),last:iso(0)}}},[]))
const plugin={info:{id:'study-timer',origin:'community',revision,enabled:true,status:'active',manifest:{version:'0.1.0'}},phase:'active'}
const manager={getSnapshot:()=>({plugins:[plugin],conflicts:[],communityEnabled:true})}
assert.equal(valid(manager),plugin)
for(const patch of [{revision:'other'},{enabled:false},{origin:'core'},{restartRequired:true},{manifest:{version:'0.1.1'}}]){
 assert.equal(valid({getSnapshot:()=>({plugins:[{...plugin,info:{...plugin.info,...patch}}]})}),null)
}
for(const patch of [{plugins:[]},{plugins:[plugin,plugin]},{communityEnabled:false},{communityChanging:true},{conflicts:[{id:'study-timer'}]}]){
 assert.equal(valid({getSnapshot:()=>({...manager.getSnapshot(),...patch})}),null)
}
console.log('PASS native ledger: day split, overlap, breaks, idle rollback, confirmation, malformed data and plugin boundaries')
