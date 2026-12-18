// SPDX-License-Identifier: AGPL-3.0-only
// 2026-12-18. Synthetic transport only. Invoked in run.py's temporary tree.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {setTimeout:delay}=require('node:timers/promises');
const {createAdapter}=require('./phone/adapter/index.cjs');
const features=require('./phone/features/index.cjs');
const year=2024;
const early=new Date(year,1,28,23,59).getTime();
const late=new Date(year,1,29,0,1).getTime();
const speech={role:'user',id:'one',timestamp:early,content:'private sample'};
const answer={role:'toolResult',id:'a',timestamp:late,isError:false,toolName:'quiz',toolCallId:'turn',
  details:{kind:'quiz',answers:[],correct:true,dontKnow:false}};
const practice={role:'custom',id:'p',timestamp:late,customType:'practice-thinking',details:{text:'private work'}};
const courses=Array.from({length:7},(_,i)=>({id:'course'+i,title:'Math',kind:i===1?'practice':'teach',
  updatedAt:new Date().toISOString()}));
courses.push({id:'hidden',hidden:true,kind:'teach'},{id:'fixture-only',kind:'teach'});
const core=['flashcards','drawing-pad','rich-code-blocks','coding-questions'];
function item(id,origin='core'){
  return {id,origin,manifest:{id},enabled:true,status:'active',revision:'a'.repeat(64)};
}
const catalog=()=>({plugins:core.map(id=>item(id)),communityEnabled:true,conflicts:[],catalogUninstallableIds:[]});
const installed=()=>({...catalog(),plugins:[...catalog().plugins,item('activity-heatmap','community')]});
const response=data=>Response.json(data);
const error=status=>new Response(null,{status});
function fixture(opt={}){
  const stop=new AbortController();
  const counts={details:0,parallel:0,max:0,flash:0,plugin:0,catalog:0,listing:0};
  async function request(url,init){
    if(url==='/api/plugins'){
      counts.catalog++;
      if(opt.catalogError)return error(opt.catalogError);
      return response(opt.info?.(counts.catalog)??catalog());
    }
    if(url==='/api/chats'){
      counts.listing++;
      return response({chats:opt.remove&&counts.listing===2?courses.slice(1):courses});
    }
    if(url.startsWith('/api/chats/')){
      const row=courses.find(c=>url==='/api/chats/'+c.id);
      assert(courses.slice(0,7).includes(row));
      assert.equal(init.method,'GET');
      counts.details++;
      counts.max=Math.max(counts.max,++counts.parallel);
      try{
        if(opt.abort)stop.abort();
        await delay(2,null,{signal:init.signal});
        if(opt.detailError)return error(403);
        const messages=row===courses[0]?[speech,speech,answer,{...speech,id:'f',timestamp:Date.now()+60000},
          {...speech,id:'e',content:' '},{...speech,id:'g',content:[{type:'text',hidden:true,text:'private'}]},
          {...answer,id:'b',details:{...answer.details,revoked:true}},{...answer,id:'c',isError:true},
          {...speech,id:'r',withdrawn:true},{...speech,id:'old',timestamp:new Date(2023,2,2).getTime()},
          {...speech,id:'teacher',role:'assistant'}]:row===courses[1]?[practice,practice]:[];
        return response({...row,private:!!opt.hidden,messages});
      }finally{counts.parallel--}
    }
    if(url==='/api/plugins/activity-heatmap/call'){
      counts.plugin++;
      if(opt.pluginError)return error(opt.pluginError);
      return response({result:{sessions:[{id:'course0',kind:'teach'}],events:[[late,0,0,3,0]]}});
    }
    if(url==='/api/plugins/flashcards/call'){
      assert.deepEqual(JSON.parse(init.body),{operation:'daily-recaps',input:{year}});
      counts.flash++;
      return response({result:{year,days:[{date:'2024-02-29',reviews:3,unique:2,introduced:1,
        ratingCounts:[0,1,2,0],topics:[],more:0}]}});
    }
    throw Error('Unexpected read');
  }
  const adapter=createAdapter({request,stateDir:path.join(opt.home,'mock'),serverRoot:'unused'});
  const run=()=>adapter.call('statsHeatmap',{year},{deviceId:'local',signal:stop.signal}).finally(()=>adapter.close());
  return {run,counts};
}
module.exports=async home=>{
  assert.equal(features.permit('/api/chats/course0','GET'),false);
  const make=options=>fixture({home,...options});
  const local=make();
  const heat=await local.run();
  assert.equal(local.counts.max,3);
  assert.equal(local.counts.details,7);
  assert.equal(local.counts.flash,1);
  assert.equal(local.counts.plugin,0);
  assert.equal(local.counts.listing,2);
  assert.equal(local.counts.catalog,2);
  assert.deepEqual(heat.days.map(d=>d.date),['2024-02-28','2024-02-29']);
  assert.equal(heat.days[0].teach.events,1);
  assert.equal(heat.days[0].teach.messages,1);
  assert.equal(heat.days[1].teach.answers,1);
  assert.equal(heat.days[1].teach.correct,1);
  assert.equal(heat.days[1].practice.submissions,1);
  assert.equal(heat.days[1].flash.reviews,3);
  assert.equal(heat.streaks.all.longest,2);
  assert(!JSON.stringify(heat).includes('private'));
  const active=make({info:installed});
  assert.equal((await active.run()).days.length,1);
  assert.equal(active.counts.details,0);
  assert.equal(active.counts.plugin,1);
  for(const status of [403,404,500]){
    for(const opt of [{catalogError:status},{info:installed,pluginError:status}]){
      const test=make(opt);
      await assert.rejects(test.run());
      assert.equal(test.counts.details,0);
    }
  }
  for(const info of [
    ()=>({}),()=>({...catalog(),plugins:[]}),()=>({...catalog(),communityModeError:'error'}),
    ()=>({...catalog(),conflicts:[{id:'activity-heatmap'}]}),
    ()=>({...installed(),communityEnabled:false}),
    ...[{enabled:false,status:'disabled'},{status:'error'},{restartRequired:true}].map(fields=>()=>{
      const c=installed();Object.assign(c.plugins.at(-1),fields);return c;
    })
  ]){
    const test=make({info});
    await assert.rejects(test.run(),{code:'unavailable'});
    assert.equal(test.counts.details+test.counts.plugin,0);
  }
  for(const opt of [{detailError:true},{hidden:true},{abort:true}]){
    const test=make(opt);
    await assert.rejects(test.run());
    assert(test.counts.details<=3);
  }
  const revoked=await make({remove:true}).run();
  assert(!JSON.stringify(revoked).includes('course0'));
  await assert.rejects(make({info:n=>n===1?catalog():installed()}).run(),{code:'unavailable'});
  const changed=await make({info:n=>{const c=catalog();if(n===2)c.plugins[0].revision='b'.repeat(64);return c}}).run();
  assert(!changed.flashAvailable && changed.days.every(d=>d.flash===null));
};
