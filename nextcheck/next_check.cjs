// SPDX-License-Identifier: AGPL-3.0-only
// 2026-12-18. Executed only inside run.py's disposable copy.
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const net = require('node:net'), dns = require('node:dns'), tls = require('node:tls');
const {randomBytes} = require('node:crypto');
const {pathToFileURL} = require('node:url');
const assert = require('node:assert/strict');
const host = '127.0.0.1';
const root = process.cwd();
const scenario = process.argv[2];
assert(['fresh','enabled'].includes(scenario));
const enabled = scenario==='enabled';
const profile = path.join(__dirname,scenario);
const expected=['coding-questions','drawing-pad','flashcards','rich-code-blocks'];
assert.equal(root,path.join(__dirname,'server'));
assert.equal(process.env.LH_DATA_DIR,path.join(profile,'data'));
assert.equal(process.env.HOSTNAME,host);
assert.equal(process.env.NEXT_TELEMETRY_DISABLED,'1');
assert(process.permission && !process.permission.has('child') && !process.permission.has('worker'));
assert(!process.permission.has('fs.write',root));
assert(!process.permission.has('fs.read',path.dirname(__dirname)));
assert.deepEqual(fs.readdirSync(profile),[]);
const example={id:'lesson7',title:'Fractions',version:2,createdAt:new Date().toISOString(),
  updatedAt:new Date().toISOString(),messages:[{id:'first',role:'user',content:'One half',timestamp:Date.now()}]};
if(enabled){
  const dir=process.env.LH_DATA_DIR;
  fs.mkdirSync(path.join(dir,'chats'),{recursive:true});
  fs.writeFileSync(path.join(dir,'plugins-state.json'),JSON.stringify({version:1,
    enabled:Object.fromEntries(expected.map(id=>[id,true])),communityEnabled:false,catalog:{}}));
  fs.writeFileSync(path.join(dir,'chats',example.id+'.json'),JSON.stringify(example));
}
let listener,port,blocked=0,phase='startup';
const report = process.stdout.write.bind(process.stdout);
const log = message => report(message+'\n');
const safe = value => /^[A-Za-z0-9_]{1,40}$/.test(value) ? value : 'unknown';
function failed(error) {
  log('FAIL '+phase+' '+safe(error?.name)+' '+safe(error?.code));
  process.exit(1);
}
process.on('uncaughtException',failed);
process.on('unhandledRejection',failed);
// Never forward framework output, request dumps, headers or host paths.
for (const stream of [process.stdout,process.stderr]) stream.write=()=>true;
for (const name of ['log','info','warn','error','debug']) console[name]=()=>{};
let complete=false;
process.on('exit',code=>{
  if(!complete)process.exitCode=1;
  if(code || !complete)log('EXIT '+phase+' '+code+' denied='+blocked);
});
function deny() {
  blocked++;
  throw Object.assign(Error('External network disabled'),{code:'NETWORK_BLOCKED'});
}
const listen = net.Server.prototype.listen;
const connect = net.Socket.prototype.connect;
let ready;
const listening = new Promise(resolve=>ready=resolve);
net.Server.prototype.listen=function(requested,ip,...rest){
  if(listener || ip!==host || requested!==Number(process.env.PORT))return deny();
  listener=this;
  this.once('listening',()=>{
    const address=this.address();
    assert.equal(address.address,host);
    port=address.port;
    ready();
  });
  return listen.call(this,0,host,...rest);
};
net.Socket.prototype.connect=function(...args){
  const opts=Array.isArray(args[0])?args[0][0]:args[0];
  if(!port || opts?.host!==host || Number(opts.port)!==port || opts.path || opts.socketPath)return deny();
  return connect.apply(this,args);
};
for(const api of [dns,dns.promises,dns.Resolver.prototype,dns.promises.Resolver.prototype]){
  for(const key of Object.getOwnPropertyNames(api))if(/^(lookup|resolve|reverse)/.test(key))api[key]=deny;
}
dns.lookup=(name,options,cb)=>{
  if(name!==host)return deny();
  const fn=typeof options==='function'?options:cb;
  if(options?.all)process.nextTick(fn,null,[{address:host,family:4}]);
  else process.nextTick(fn,null,host,4);
};
tls.connect=deny;
require('node:dgram').createSocket=deny;
require('node:http2').connect=deny;
const fetchLocal = globalThis.fetch;
globalThis.fetch=(resource,options)=>{
  const url=new URL(resource?.url??resource);
  if(!port||url.origin!=='http://'+host+':'+port)return deny();
  return fetchLocal(resource,{...options,redirect:'error'});
};
require('node:module').syncBuiltinESMExports();
const secret=randomBytes(32).toString('hex');
process.env.LH_DESKTOP_API_SECRET=secret;
process.env.PORT='32123'; // Replaced with a kernel-assigned port at listen time.
setTimeout(()=>failed({code:'TIMEOUT'}),55000).unref();

async function run(){
  await import(pathToFileURL(path.join(root,'server.js')).href);
  await listening;
  assert(process[Symbol.for('LearnHarness.phoneStudy.v1')]);
  const origin='http://'+host+':'+port;
  phase='unauthenticated';
  const res=await fetch(origin+'/api/chats',{signal:AbortSignal.timeout(20000)});
  assert.equal(res.status,403);
  await res.body.cancel();
  const {createRequest}=require('./phone/desktop/request.cjs');
  let current=true;
  const bridge=token=>createRequest({origin,secret:token,isCurrent:()=>current});
  const transport=bridge(secret);
  const wrong=await bridge(randomBytes(32).toString('hex'))('/api/chats');
  assert.equal(wrong.status,403);
  await wrong.body.cancel();
  log('PASS Next loopback only, missing and incorrect desktop authorization refused');
  const permitted=new Map([
    ['/api/plugins/flashcards/call',['daily-recaps','get-state']],
    ['/api/plugins/activity-heatmap/call',['activity']],
    ['/api/plugins/rich-code-blocks/call',['get-settings']]
  ]);
  const reads=new Set(['/api/chats','/api/chats/lesson7','/api/settings','/api/graph','/api/activity',
                       '/api/graph/sources','/api/plugins']);
  let optionalCalls=0,recapCalls=0;
  const request=async(route,init={})=>{
    const method=init.method||'GET';
    if(method!=='GET'){
      assert.equal(method,'POST');
      assert(permitted.get(route)?.includes(JSON.parse(init.body).operation));
      if(route==='/api/plugins/activity-heatmap/call')optionalCalls++;
      if(JSON.parse(init.body).operation==='daily-recaps')recapCalls++;
    }else assert(reads.has(route));
    const response=await transport(route,init);
    if(!response.ok)log('HTTP '+response.status+' '+phase);
    return response;
  };
  phase='adapter';
  const adapter=require('./phone/adapter/index.cjs').createAdapter({
    request,stateDir:path.join(profile,'ledger'),serverRoot:root
  });
  const ctx={deviceId:'local'};
  const call=(op,args={})=>adapter.call(op,args,ctx);
  phase='courses';
  if(enabled){
    const {chats}=await call('home');
    assert.equal(chats.length,1);
    assert.equal(chats[0].chatId,example.id);
    phase='projection';
    const view=await call('chat',{chatId:example.id});
    assert.equal(view.title,example.title);
    assert(JSON.stringify(view).includes('One half'));
  }else assert.deepEqual(await call('home'),{chats:[]});
  phase='graph';
  assert.deepEqual(await call('graph'),{nodes:[],edges:[]});
  log('PASS authorized adapter, courses and graph '+scenario);
  phase='activity';
  assert.deepEqual(await call('activityAgents'),{tasks:[]});
  const folders=await call('activityFolders');
  assert.deepEqual(folders.folders,[]);
  assert.equal(folders.chats.length,Number(enabled));
  log('PASS empty active jobs and course folders');
  phase='plugins';
  const plugins=await (await request('/api/plugins')).json();
  assert.deepEqual(plugins.conflicts,[]);
  for(const id of expected){
    const p=plugins.plugins.find(x=>x.id===id);
    log('CORE '+id+' '+safe(p?.status));
    assert(p?.origin==='core' && p.enabled===enabled && p.status===(enabled?'active':'disabled') && !p.restartRequired);
  }
  phase='calendar';
  const calendar=fs.readFileSync(path.join(__dirname,'calendar.js'),'utf8');
  const methods=calendar.slice(calendar.indexOf('async function LHMonth('),calendar.indexOf('function LHCalendar('));
  const board=vm.runInNewContext(methods+';({LHMonth,LHLessons})',{fetch:request,AbortSignal});
  const signal=AbortSignal.timeout(12000);
  const lessons=await board.LHLessons(signal);
  assert.equal(lessons.failed,0);
  assert.equal(lessons.lessons.length,Number(enabled));
  const year=new Date().getFullYear();
  if(enabled){
    assert.equal([...lessons.days.values()][0][0].speech,1);
    assert.equal((await board.LHMonth(year,signal)).size,0);
    log('PASS desktop calendar and daily-recaps');
    phase='flashLibrary';
    const library=await call('flashLibrary');
    assert.equal(library.propositions.length,0);
    log('PASS mobile flashLibrary');
  }else{
    await assert.rejects(board.LHMonth(year,signal));
    log('PASS empty calendar, disabled flashcards unavailable');
  }
  phase='figures';
  assert.equal((await call('manageFigures')).enabled,enabled);
  log('PASS mobile diagram settings '+scenario);
  phase='optional_heatmap';
  assert(!plugins.plugins.some(p=>p.id==='activity-heatmap'));
  const before=recapCalls;
  if(process.argv[3]==='baseline'){
    await assert.rejects(call('statsHeatmap',{year}),{code:'unavailable'});
    assert.equal(optionalCalls,1);
    log('PASS baseline missing optional activity-heatmap reported unavailable');
  }else{
    const heat=await call('statsHeatmap',{year});
    assert.equal(optionalCalls,0);
    assert.equal(recapCalls-before,Number(enabled));
    assert.equal(heat.flashAvailable,enabled);
    assert.equal(heat.days.length,Number(enabled));
    if(enabled){
      assert.equal(heat.days[0].date,[...lessons.days.keys()][0]);
      assert.equal(heat.days[0].teach.messages,1);
      assert.equal(heat.days[0].courses[0].id,example.id);
      assert(!JSON.stringify(heat).includes('One half'));
    }
    log('PASS statsHeatmap without optional plugin '+scenario);
    if(enabled){
      phase='synthetic_heatmap';
      await require('./heatmap_test.cjs')(profile);
      log('PASS heatmap synthetic dates, visibility, plugin errors, concurrency and revocation');
    }
  }
  phase='revocation';
  await assert.rejects(transport('/api/auth'),{code:'unsupported'});
  current=false;
  await assert.rejects(call('home'),{code:'unsupported'});
  adapter.close();
  await assert.rejects(call('home'),{code:'closed'});
  log('PASS disallowed route, invalidated child, closed adapter');
  log('Blocked outbound attempts '+blocked);
  assert.equal(blocked,0);
  if(enabled)assert.deepEqual(JSON.parse(fs.readFileSync(path.join(profile,'data/chats/lesson7.json'),'utf8')),example);
  listener.closeAllConnections?.();
  listener.close(()=>{
    for(const name of fs.readdirSync(profile,{recursive:true})){
      const file=path.join(profile,name);
      if(fs.lstatSync(file).isFile())assert(!fs.readFileSync(file).includes(secret));
    }
    complete=true;
    log('PASS listener closed, no authorization value in temporary files');
    process.exit(0);
  });
}
run().catch(failed);
