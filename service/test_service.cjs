// SPDX-License-Identifier: AGPL-3.0-only
// Offline handler tests, 2026-12-18. No Next startup, disk store or real provider.
'use strict';
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const path = require('node:path').posix;
const chunk = fs.readFileSync(0, 'utf8');
new vm.Script(chunk);
const files = new Set();
const memory = {
  lstatSync(name) {
    if (!files.has(name)) return;
    return {isDirectory:()=>name==='/scope', isFile:()=>name!=='/scope', isSymbolicLink:()=>false, nlink:1};
  },
  mkdirSync(name) { files.add(name); },
  writeFileSync(name) { assert(!files.has(name)); files.add(name); },
  unlinkSync(name) { assert(files.delete(name)); }
};
const policyExports = {};
const child = {env:{}};
vm.runInNewContext(fs.readFileSync(require.resolve('./phone-study.cjs'), 'utf8'), {
  exports:policyExports, process:child, Buffer, Response, require(name) {
    const modules = {'node:path':path, 'node:fs':memory, 'node:crypto':crypto,
                     'node:async_hooks':require('node:async_hooks')};
    assert(Object.hasOwn(modules,name));
    return modules[name];
  }
});
const key = crypto.randomBytes(32).toString('hex');
const env = {LH_DESKTOP_SERVER:'1', LH_DESKTOP_API_SECRET:key};
child.env=env;
assert.throws(()=>policyExports.register('relative'));
policyExports.register('/profile/data');
const descriptor=Object.getOwnPropertyDescriptor(child,Symbol.for('LearnHarness.phoneStudy.v1'));
assert(descriptor && !descriptor.writable && !descriptor.configurable && Object.isFrozen(descriptor.value));
const study = policyExports.policy('/scope', env);
if (process.argv[2]==='proxy') {
  const start=chunk.indexOf('function rA(e=process.env)');
  const end=chunk.indexOf('let rN={...e.i(294824)}',start);
  assert(start>0 && end>start);
  let proxy;
  vm.runInNewContext(chunk.slice(start,end),{
    rC:crypto, Buffer, process:{env}, e:{s:values=>proxy=values[5]},
    rT:{NextResponse:{next:()=>200,json:(_,opts)=>opts.status}}
  });
  for(const method of ['GET','POST']) {
    const call=token=>proxy({method,headers:new Headers({'x-learnharness-desktop':token})});
    assert.equal(call(''),403);
    assert.equal(call('0'.repeat(64)),403);
    assert.equal(call(key),200);
  }
  console.log('PASS original compiled desktop Proxy authentication');
  return;
}
if (process.argv[2]==='ssr') {
  const start=chunk.indexOf('async function Y(a,b,c,k=G.f)');
  const end=chunk.indexOf('(0,m.S)(async(a,b)=>',start);
  assert(start>0 && end>start);
  const id='queued';
  const handler=vm.runInNewContext(chunk.slice(start,end)+';Y',{
    __lhStudy:study,Response,G:{},u:{K:()=>{}},
    s:{F:{chatStore:{getChat:()=>({id,messages:[]})}},U:()=>({models:{}})},
    Q:{j:()=>{},m:()=>{}}, A:{n:()=>({provider:'claude-code'})}
  });
  const body={chatId:id,input:{type:'next'},expectedMessagesSha256:'0'.repeat(64)};
  study.enter(request({}),body,()=>study.claim(id,body.input));
  const restarted=policyExports.policy('/scope',env);
  assert(restarted.run(id,{type:'steers'},()=>restarted.active()));
  Promise.all(['steers','continue'].map(async type=>{
    const res=await handler(id,{type});
    assert.equal(res.status,403);
  })).then(()=>console.log('PASS SSR restricted automatic continuations and persistent scope'))
     .catch(error=>{console.error(error);process.exitCode=1});
  return;
}
// Instantiate only the bundled native input parser, validators and append planner.
const bundle = {module:{},process:{[Symbol.for('LearnHarness.phoneStudy.v1')]:study}};
vm.runInNewContext(chunk,bundle);
const modules = bundle.module.exports;
const native = {};
let problem;
const message = type=>()=>({id:'m'+writes,type});
const projections = {
  O:()=>[], m:()=>null, z:message('text'), J:message('answer'), r:message('thinking'), e:message('next'),
  c:()=>({toolCallId:'question',tool:'quiz'}), L:()=>problem, S:()=>[]
};
assert(modules.indexOf(181215)>=0);
modules[modules.indexOf(181215)+1]({
  i:id=>id===53084?projections:{},
  s:values=>{for(let i=0;i<values.length;i+=3)native[values[i]]=values[i+2];}
});
const sha = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
const record = {id:'sample',kind:'teaching',createdAt:1,messages:[]};
const noop = ()=>{};
const tools = names => names.map(name=>({name,execute:noop}));
const allowed = ['ask_user_question','probe','recall','quiz','explain','probe_done','plan_init',
                 'problem','conclude','send_to_user','list_propositions','list_sessions','find_candidates'];
const builtins = tools([...allowed,'read_file','web_search','job']);
const input = {type:'text',text:'sample'};
const payload = (value=input) => ({chatId:record.id,input:value,expectedMessagesSha256:sha(record.messages)});
function request(body, token=key, signal) {
  return new Request('http://127.0.0.1:10000/api/chat', {
    method:'POST',body:JSON.stringify(body),signal,
    headers: token ? {'x-learnharness-desktop':token} : {}
  });
}
let writes=0, busy=false, compaction=false, hook=noop, provider='test', plugins=0, launched=0;
const chatStore = {
  getChat:()=>record,
  saveMessages(id,messages) { assert.equal(id,record.id); writes++; record.messages=messages; }
};
const engine = {model:{provider,id:'local'}};
const scope = {
  Response, console, crypto, process:{env:{}}, __lhStudy:study,
  z:noop, W:noop, I:{K:noop}, T:{f:{snapshot:()=>[]}},
  E:{F:{chatStore},U:()=>({models:{},compaction:{},agent:{}})},
  P:native,
  v:{n:()=>({provider}),S:()=>false}, s:{y:()=>false}, B:{providerKeyPresent:()=>true},
  i:{piEngineForSpec:()=>engine}, b:{t:noop,D:noop,R:noop},
  _:{catalogContextLimits:()=>new Map()}, U:{$:noop,A:()=>hook(),G:()=>compaction},
  n:{B:()=>'',x:(opts,agent)=>scope.n.D(opts.jobs,agent),D:(opts,agent)=>{
    assert.equal(study.active(),true);
    assert.equal(agent.pluginContributions,undefined);
    assert.throws(()=>opts.spawn({id:'x'},{}),/Study only/);
    return {};
  }},
  A:{s:()=>true,w:x=>x,y:messages=>messages.at(-1)?.type==='answer'},
  D:{t:()=>busy,i:()=>!busy,v:noop}, N:{F:()=>[]}, H:{V:noop}, M:{H:()=>new Response(),o:noop,Q:noop},
  y:{A:()=>{plugins++;}}, h:{G:noop,V:noop,w:noop}, m:{t:noop}, d:{u:()=>{launched++;}},
  f:{S:()=>[]}, C:{}, k:{B:noop}
};
async function test() {
  // Evaluate the complete patched request and turn functions extracted from the pinned runtime.
  const start=chunk.indexOf('async function K(e,t,r=T.f)');
  const end=chunk.indexOf('(0,h.S)(async(e,t)=>',start);
  assert(start>0 && end>start);
  const handler=vm.runInNewContext(chunk.slice(start,end)+';K',scope);
  const send=(value=payload(),token=key,signal)=>handler(request({phoneLearningV1:value},token,signal));
  const check=async(p,status)=>assert.equal((await p).status,status);
  await check(send(payload(),''),403);
  await check(send(payload(),'f'.repeat(64)),403);
  env.LH_DESKTOP_SERVER='0';
  await check(send(),403);
  env.LH_DESKTOP_SERVER='1';
  for(const type of ['retry','steers','continue','plugin-problem-submission','plugin-question-answer'])
    await check(send(payload({type})),400);
  await check(send(payload({type:'text',text:' '})),400);
  await check(send(payload({type:'next'})),400);
  await check(send(payload({type:'answer',toolCallId:'wrong',answer:{}})),400);
  await check(send({...payload(),expectedMessagesSha256:'0'.repeat(64)}),409);
  provider='claude-code';
  await check(send(),403);
  provider='test';
  busy=true;
  await check(send(),409);
  busy=false;
  compaction=true;
  await check(send(),409);
  compaction=false;
  const abort=new AbortController();
  hook=()=>abort.abort();
  await check(send(payload(),key,abort.signal),409);
  await check(send(payload(),key,abort.signal),403);
  hook=()=>record.messages.push({id:'desktop'});
  await check(send(),409);
  assert.equal(writes,0);
  hook=noop;
  const same=payload();
  const results=await Promise.all([send(same),send(same)]);
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  assert.equal(writes,1);
  assert.equal(launched,1);
  await check(send(same),409);
  const answer={type:'answer',toolCallId:'question',answer:{}};
  await check(send(payload(answer)),200);
  record.kind='practice';
  await check(send(payload({type:'next'})),200);
  problem={toolCallId:'exercise'};
  await check(send(payload({type:'thinking',problemCallId:'exercise',text:'sample'})),200);
  assert.equal(writes,4);
  assert.equal(plugins,0);
  const active=()=>study.run(record.id,{type:'continue'},()=>study.active());
  assert(active());
  const evaluateTools=vm.runInNewContext('(x,__lhStudy)=>'+chunk.match(/tools:(__lhStudy\.registry\(x,.*?\)),messages:/)[1],{});
  await study.enter(request({}),payload(),async()=>{
    await Promise.resolve();
    assert.deepEqual(Array.from(evaluateTools(builtins,study),t=>t.name),allowed);
    assert.throws(()=>study.registry(tools(['quiz','quiz']),noop));
    assert.throws(()=>study.registry(tools(['job']),noop));
    assert(!study.modelAllowed('claude-code'));
    assert.equal(study.run('another',input,noop).status,403);
  });
  assert(!study.active());
  assert(study.modelAllowed('claude-code'));
  assert.equal(study.registry([],()=>42),42);
  // Trusted desktop path (the upstream Proxy authenticates it before this function).
  await check(handler(request({chatId:record.id,input:answer})),200);
  assert.equal(plugins,1);
  assert(!active());
  assert.equal(writes,5);
  console.log('PASS handler admission, stale/replay, concurrent save, abort, jobs, tools, continuation, desktop');
}
test().catch(e=>{console.error(e);process.exitCode=1});
