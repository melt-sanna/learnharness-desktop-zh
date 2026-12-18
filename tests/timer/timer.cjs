'use strict'
// AGPL-3.0-only. App Router fixture adapted from desk/shell.cjs.
const fs=require('node:fs'),p=require('node:path'),assert=require('node:assert/strict')
const {execFileSync}=require('node:child_process')
const sha=b=>require('node:crypto').createHash('sha256').update(b).digest('hex')
const [root,archive,lockFile,delta]=process.argv.slice(2)
assert(lockFile,'Usage: node timer.cjs standalone study-timer.zip plugins.lock.json [delta]')
assert.equal(JSON.parse(fs.readFileSync(p.join(root,'package.json'))).version,'0.8.0')
const key='study-timer', lock=JSON.parse(fs.readFileSync(lockFile)).plugins[key]
const input=fs.readFileSync(archive)
assert.equal(lock.version,'0.1.0')
assert.equal(sha(input),lock.sha256)
function asset(name){
 const path='study-timer/dist/'+name
 const bytes=execFileSync(process.env.BSDTAR||'tar',['-xOf',archive,path],{windowsHide:true})
 assert.equal(sha(bytes),lock.files[path])
 return bytes.toString()
}
const manifest=JSON.parse(asset('manifest.json'))
assert.equal(manifest.id,key)
assert.equal(manifest.version,lock.version)
const assets={'main.js':asset('main.js'),'styles.css':asset('styles.css')}
const revision='6c4084ff1867dbccac0be1594b0e6cf87e3408a5523af1e09ab0fcd301aaea0c'
assert.match(assets['main.js'],/var ACTION_ID = "open-panel"/)
const backend={exports:{}}
require('node:vm').compileFunction(asset('backend.cjs'),['module','require'])(backend,require)
function memory(){
 const entries=[]
 return {
  settings:{remindersEnabled:true,studyMinutes:25,shortBreakMinutes:5,longBreakMinutes:15,
   roundsBeforeLong:4,snoozeMinutes:5,idleMinutes:5,soundEnabled:true,dailyGoalMinutes:60},
  state:{version:1,stretch:null,paused:false,carriedMs:0,snoozeUntilMs:null,rounds:0,lastStudyEnd:null,break:null},
  saveState(value){this.state=value},saveSettings(value){this.settings=value},
  append(rows){entries.push(...structuredClone(rows))},readLog(){return structuredClone(entries)}
 }
}
const {chromium}=require(process.env.PW_MODULE||'playwright')
process.env.TZ='UTC'
const origin='https://fixture.invalid',id='lesson-1',now=Date.parse('2032-05-17T23:59:40Z')
let out=root
const yesterday=new Date(now);yesterday.setDate(yesterday.getDate()-1)
const chats=['几何练习','代数复习','仅教师讲解'].map((title,i)=>({title,id:'lesson-'+(i+1),kind:'teach',createdAt:yesterday.toISOString(),updatedAt:new Date(now).toISOString(),messageCount:2}))
const text=text=>({type:'text',text})
const picture={type:'image',mimeType:'image/svg+xml',data:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="90"><path d="M10 10L100 80H10Z" fill="teal"/></svg>').toString('base64')}
const messages=Array.from({length:24},(_,n)=>[{id:'u'+n,role:'user',timestamp:now,content:[text('第'+(n+1)+'问 三角形内角和'),...(n===0?[picture]:[])]},{id:'a'+n,role:'assistant',timestamp:now,content:[text('课堂示例。'.repeat(45))],stopReason:'stop'}]).flat()
const records=[messages,[{id:'older',role:'user',timestamp:+yesterday,content:[text('昨日提问')]},{role:'assistant',id:'pose',timestamp:now,content:[{type:'toolCall',id:'quiz1',name:'explain',arguments:{question:'2+2'}}],stopReason:'toolUse'},{role:'toolResult',id:'ans',toolName:'explain',toolCallId:'quiz1',isError:false,timestamp:now,details:{text:'四个单位',kind:'explain',answers:[],dontKnow:false,questionText:'2+2'},content:[text('4')]}],[messages[1]]]
const read=rel=>{
 assert(!rel.includes('..')&&!/[\\:]/.test(rel)&&!rel.startsWith('/'))
 return fs.readFileSync(p.join(fs.existsSync(p.join(out,rel))?out:root,rel))
}
const refs=JSON.parse(read('.next/server/app/chat/[id]/page_client-reference-manifest.js').toString().split('] = ').at(-1).trim().replace(/;$/,''))
const template=read('.next/server/app/_global-error.html').toString()
const colors={background:"#faf9f5",surface:"#f0eee6",border:"#e0ddd2",text:"#3d3d3a",textMuted:"#83827d",accent:"#d97757",bold:"#3266c9",italic:"#3f8f6b",code:"#c4613f",error:"#c43d3d",success:"#3f8f6b",warning:"#b8822a"},model={id:'offline',provider:'fixture'},slots=Object.fromEntries(['strong','cheap','vision'].map(k=>[k,{model,thinkingLevel:'off'}]))
function documentShell(n){
 const flight=Array.from(template.matchAll(/self.__next_f.push\((.+?)\)<\/script>/g),m=>JSON.parse(m[1])[1]).join('')
 const rows=Object.fromEntries(flight.trim().split('\n').map(line=>[line.split(':')[0],line.slice(line.indexOf(':')+1)]))
 const elem=(type,props)=>['$',type,null,props]
 let index=32
 function component(id,name,props){
  const m=Object.values(refs.clientModules).find(m=>m.id===id),key=(index++).toString(16)
  rows[key]='I'+JSON.stringify([id,m.chunks,name,...(m.async?[1]:[])])
  return elem('$L'+key,props)
 }
 const root=JSON.parse(rows[0]),leaf=JSON.parse(rows[6]),chat=chats[n]
 root.c=['','chat',chat.id]
 const route=segment=>[['children',{s:segment,h:528,d:structuredClone(root.t.t.d),c:null}]]
 const a=route('chat'),b=route(chat.id)
 a[0][1].c='$Q1f';b[0][1].c='$Q1e'
 rows['1f']=JSON.stringify(b)
 leaf[0][1].d.r=component(133207,'Chat',{chatId:chat.id,title:chat.title,kind:chat.kind,initialMessages:records[n],initialConfigured:true,initiallyInFlight:false,initiallyCompacting:false})
 rows['1e']=JSON.stringify(leaf)
 rows[6]=JSON.stringify(a)
 let children=root.t.t.d.r
 for(const [mod,name,props] of [[153199,'AppShell'],[499064,'ActivityProvider'],[153199,'SidebarProvider'],[367366,'AppearanceProvider',{initialAppearance:{theme:'ivory'},initialTheme:{id:'ivory',mode:'light',name:'Ivory',builtin:true,colors}}],[517344,'PluginsProvider'],[216765,'ServerEventsProvider']])children=component(mod,name,{...props,children})
 root.t.t.d.r=elem('html',{lang:'zh-CN',children:[elem('head',{children:elem('link',{rel:'stylesheet',href:'/_next/'+refs.entryCSSFiles['[project]/app/layout'][0].path})}),elem('body',{children})]})
 rows[0]=JSON.stringify(root);rows[5]='X'
 const payload=Object.entries(rows).sort(([a],[b])=>a==='0'?1:b==='0'?-1:0).map(([k,v])=>k+':'+v+'\n').join('')+'5:C\n'
 const scripts=Array.from(template.matchAll(/<script src="(\/_next\/static\/chunks\/(?!polyfills)[^"]+)"/g),m=>'<script defer src="'+m[1]+'"></script>').join('')
 return '<!doctype html><html id="__next_error__"><head>'+scripts+template.match(/<script[^>]*>\(globalThis\["TURBOPACK"\].*?<\/script>/)[0]+'</head><body><script>self.__next_f=[[0],'+JSON.stringify([1,payload]).replaceAll('<','\\u003c')+']</script></body></html>'
}
async function exercise(browser,mode){
 out=mode==='original'?root:delta
 const enabled=mode!=='disabled',store=memory(),handlers=new Map(),calls=[],errors=[],loaded=new Set()
 let ms=now,cleanup,failRead=false
 const ctx=await browser.newContext({viewport:{width:1350,height:850},timezoneId:'UTC',serviceWorkers:'block'})
 const page=await ctx.newPage()
 page.setDefaultTimeout(5000)
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,160))})
 await page.clock.setFixedTime(ms)
 await ctx.routeWebSocket('**/*',ws=>ws.close())
 await page.addInitScript(()=>{
  const sources=new Set()
  window.EventSource=class extends EventSource{
   constructor(...args){super(...args);sources.add(this)}
   close(){sources.delete(this);super.close()}
  }
  window.fixtureEvent=frame=>{
   if(!sources.size)throw Error('No server event subscription')
   for(const s of sources)s.dispatchEvent(new MessageEvent('plugin-message',{data:JSON.stringify(frame)}))
  }
 })
 let events=Promise.resolve()
 if(enabled)backend.exports.activate({
  dataDirectory:'memory',handle:(k,fn)=>handlers.set(k,fn),cleanup:fn=>cleanup=fn,
  events:{emit(topic,data){
   events=events.then(()=>page.evaluate(frame=>window.fixtureEvent(frame),{pluginId:key,topic,data}))
    .catch(e=>errors.push(e.message))
  }}
 },{now:()=>ms,open:()=>store})
 const info={id:key,origin:'community',enabled,status:enabled?'active':'disabled',manifest,revision}
 await ctx.route('**/*',async r=>{
  try{
  const req=r.request(),u=new URL(req.url()),path=decodeURIComponent(u.pathname)
  if(u.origin===origin&&path==='/plugin-loader.js')return r.fulfill({body:read('public/plugin-loader.js'),contentType:'text/javascript'})
  if(u.origin!==origin)return r.abort()
  if(path==='/api/plugins')return r.fulfill({json:{communityEnabled:true,conflicts:[],plugins:[info]}})
  if(path.startsWith('/api/plugins/'+key+'/')){
   assert(enabled)
   if(path==='/api/plugins/'+key+'/call'){
    assert.equal(req.method(),'POST')
    const {operation,input}=req.postDataJSON()
    calls.push({operation,client:input?.client})
    assert(handlers.has(operation),operation)
    if(!input?.client){
     assert.deepEqual(input,{})
     assert(['history','snapshot','pause','resume'].includes(operation))
     if(failRead&&['snapshot','history'].includes(operation)){
      failRead=false
      return r.fulfill({json:{result:null}})
     }
    }
    return r.fulfill({json:{result:handlers.get(operation)(input)}})
   }
   const name=path.split('/').at(-1)
   assert.equal(path,'/api/plugins/'+key+'/assets/'+name)
   assert.equal(u.searchParams.get('revision'),revision)
   assert(Object.hasOwn(assets,name))
   loaded.add(name)
   return r.fulfill({contentType:name.endsWith('.js')?'text/javascript':'text/css',body:assets[name]})
  }

  const n=chats.findIndex(c=>path==='/chat/'+c.id)
  if(n>=0)return r.fulfill({contentType:'text/html;charset=utf-8',body:documentShell(n)})
  if(path.startsWith('/_next/static/')){
   const body=read('.next/'+path.slice(7))
   return r.fulfill({body,contentType:({js:'text/javascript',css:'text/css',woff2:'font/woff2'})[path.split('.').at(-1)]})
  }
  if(path==='/fonts/cmunbx.ttf')return r.fulfill({body:read('public/fonts/cmunbx.ttf'),contentType:'font/ttf'})
  if(path.startsWith('/api/plugins/'))throw Error('Unexpected plugin path: '+path)
  if(path==='/api/events')return r.fulfill({contentType:'text/event-stream',body:'retry: 60000\n\n'})
  const m=chats.findIndex(c=>path==='/api/chats/'+c.id)
  if(m>=0)return r.fulfill({json:{...chats[m],settings:{model},messages:records[m],turns:[],turnInFlight:false}})
  return r.fulfill({json:({'/api/chats':{chats},'/api/plugins':{conflicts:[],plugins:[]},'/api/jobs':{jobs:[]},
   '/api/models':{providers:[{id:'fixture',keyPresent:true}],models:[{...model,name:'示例',contextWindow:128000,supportedLevels:['off'],input:['text','image']}],slots},
   '/api/themes':{themes:[{id:'ivory',mode:'light',colors}]},'/api/settings':{models:slots,appearance:{theme:'ivory'}},
   '/api/activity':{jobs:[],extractions:[],pluginWorkers:[],graphRevision:0},'/api/subscriptions':{subscriptions:[]},
   '/api/graph/sources':{sources:[],folders:[]}})[path]||{result:{},threads:[],answering:{}}})
  }catch(e){errors.push(e.message);await r.abort().catch(()=>{})}
 })
 const button=name=>page.getByRole('button',{name,exact:true})
 const test=id=>page.getByTestId(id)
 const controls=page.locator('[data-plugin-action*="study-timer"]')
 const advance=async seconds=>{ms+=seconds*1000;await page.clock.setFixedTime(ms)}
 const wait=async predicate=>{
  for(let n=0;n<100;n++){
   if(await predicate())return
   await new Promise(resolve=>setTimeout(resolve,40))
  }
  assert.fail('Timeout: '+predicate)
 }
 try{
  await page.goto(origin+'/chat/'+id)
  const side=page.locator('aside [data-plugin-action="study-timer/sidebar"]')
  const top=page.locator('[data-plugin-action="study-timer/session-top-bar"]')
  const dialog=page.getByRole('dialog')
  const iso=()=>new Date(ms).toISOString()
  const spans=()=>store.readLog().map(e=>[e.t,(Date.parse(e.start)-now)/1000,(Date.parse(e.end)-now)/1000])
  const external=async operation=>{
   const n=calls.length
   handlers.get(operation)({client:'another-window'})
   await events
   await wait(()=>calls.slice(n).some(c=>c.operation==='snapshot'&&c.client))
  }
  if(enabled){
   await side.waitFor()
   await top.waitFor()
   await wait(()=>calls.some(c=>c.operation==='snapshot'&&c.client))
   assert.deepEqual(loaded,new Set(Object.keys(assets)))
   assert.equal(await controls.count(),2)
  }
  if(mode==='original'){
   await side.click()
   await button('Pause').waitFor()
   await wait(()=>store.state.stretch?.start===iso())
   await advance(90)
   await button('Pause').click()
   await button('Resume').waitFor()
   assert.deepEqual(spans(),[['study',0,90]])
   await dialog.getByText(/Today 1 min/).waitFor()
   await page.keyboard.press('Escape')
   await dialog.waitFor({state:'hidden'})
   await top.click()
   await advance(40)
   await button('Resume').click()
   await wait(()=>store.state.stretch?.start===iso())
   await advance(20)
   await button('Take a break now').click()
   await button('End break now').waitFor()
   await advance(35)
   await button('End break now').click()
   await wait(()=>store.state.stretch?.start===iso())
   await advance(16)
   await page.mouse.move(500,400)
   await wait(()=>store.state.stretch?.last===iso())
   await advance(301)
   await external('snapshot')
   assert.equal(store.state.stretch,null)
   assert.deepEqual(spans(),[['study',0,90],['study',130,150],['break',150,185],['study',185,201]])
   await external('pause')
   assert(store.state.paused)
   assert(calls.some(c=>c.operation==='history'))
   console.log('PASS original: both actions, midnight, pause/resume, break, idle cutoff, plugin-message',spans())
  }
  const focus=test('focus-panel')
  const close=async()=>{
   await test('daily-board').getByRole('button',{name:'关闭',exact:true}).click()
   await focus.waitFor({state:'hidden'})
  }
  const see=async (name,text)=>test(name).filter({hasText:text}).first().waitFor()
  const start=test('focus-start').first()
  const writes=()=>calls.filter(c=>!c.client&&['pause','resume'].includes(c.operation)).map(c=>c.operation)
  if(mode==='merged'){
   await wait(()=>calls.some(c=>c.operation==='history'&&!c.client))
   await side.click()
   await focus.waitFor()
   await wait(()=>store.state.stretch?.start===iso())
   await button('25 分钟').click()
   await start.click()
   await test('focus-end').waitFor()
   await see('focus-remain','25:00')
   await advance(90)
   await see('study-today','01:10')
   await start.waitFor()
   await close()
   await top.click()
   await focus.waitFor()
   await button('10 分钟').click()
   await start.click()
   const remaining=test('focus-remain')
   await test('focus-end').waitFor()
   const initial=await remaining.innerText()
   await advance(16)
   await test('focus-pause').click()
   await test('focus-resume').waitFor()
   await see('study-today','01:26')
   if(process.env.LH_TIMER_SCREENSHOT)await test('daily-board').screenshot({path:process.env.LH_TIMER_SCREENSHOT})
   const paused=await remaining.innerText()
   assert.equal(initial,'10:00')
   assert.equal(paused,'09:44')
   await advance(40)
   await close()
   await test('today-chat').click()
   await see('day-study-total','01:26')
   await test('focus-tab').click()
   await focus.waitFor()
   assert.equal(await remaining.innerText(),paused)
   await test('focus-resume').click()
   await wait(()=>store.state.stretch?.start===iso())
   await advance(16)
   await page.mouse.move(500,400)
   await wait(()=>store.state.stretch?.last===iso())
   await advance(301)
   await see('study-today','01:42')
   await wait(()=>!store.state.stretch)
   assert.deepEqual(spans(),[['study',0,106],['study',146,162]])
   await see('focus-remain','09:28')
   await test('focus-end').click()
   await wait(()=>store.state.paused)
   await start.waitFor()
   assert.deepEqual(writes(),['pause','resume','pause'])
   failRead=true
   await test('focus-retry').click()
   await see('study-today','01:42')
   await test('study-history').click()
   await button('Resume').waitFor()
   assert.deepEqual(writes(),['pause','resume','pause'])
   await page.keyboard.press('Escape')
   await dialog.waitFor({state:'hidden'})
   await side.click()
   await button('5 分钟').click()
   await start.click()
   await test('focus-end').waitFor()
   await see('focus-remain','05:00')
   for(const x of [470,480]){
    await advance(150)
    await page.mouse.move(x,410)
    await wait(()=>store.state.stretch?.last===iso())
   }
   await focus.getByText(/目标已完成/).waitFor()
   await see('study-today','06:42')
   assert.deepEqual(writes(),['pause','resume','pause','resume'])
   assert.equal(store.state.paused,false)
   console.log('PASS merged: both actions, board, day split, 25/10/5 min, pause, resume, idle, end, retry, native panel, completion')
  }
  if(!enabled){
   await test('today-chat').click()
   await test('focus-tab').click()
   await focus.waitFor()
   assert.equal(await controls.count(),0)
   assert.equal(await page.locator('[data-testid="focus-start"]:enabled').count(),0)
   await button('已完成回忆').click()
   await focus.getByText(/今天完成 1 次回忆/).waitFor()
   assert.deepEqual(calls,[])
   console.log('PASS disabled: no action or plugin traffic, recall available')
  }
  await events
  assert.deepEqual(errors,[])
 }catch(e){
  console.error(mode,errors,calls.slice(-12).map(c=>c.operation),store.state,await test('focus-panel').allInnerTexts())
  throw e
 }finally{cleanup?.();await ctx.close()}
}
async function run(){
 const browser=await chromium.launch({executablePath:process.env.HEADLESS_SHELL,args:['--disable-background-networking','--disable-sync','--host-resolver-rules=MAP * ~NOTFOUND']})
 try{
  await exercise(browser,'original')
  if(delta)for(const mode of ['merged','disabled'])await exercise(browser,mode)
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
