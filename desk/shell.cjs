'use strict'
// Synthetic App Router fixture derived from the desktop shellview harness.
const fs=require('node:fs'),p=require('node:path'),assert=require('node:assert/strict')
const [root,out]=process.argv.slice(2)
const tmp=p.resolve('scratch')
fs.mkdirSync(tmp,{recursive:true})
process.env.TEMP=process.env.TMP=tmp
const {chromium}=require(process.env.PW_MODULE||'playwright')
const origin='https://fixture.invalid',id='lesson-1',now=Date.now()
const day=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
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
async function run(){
 const browser=await chromium.launch({executablePath:process.env.HEADLESS_SHELL,args:['--disable-background-networking','--disable-sync','--host-resolver-rules=MAP * ~NOTFOUND']})
 try{
 const ctx=await browser.newContext({viewport:{width:Number(process.argv[4]||1350),height:850},serviceWorkers:'block'})
 const page=await ctx.newPage(),errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack?.slice(0,350))})
 page.on('console',e=>{if(e.type()==='error'&&!e.text().includes('503 (Service Unavailable)')&&!(process.argv.includes('--parity')&&/409 \(Conflict\)|net::ERR_FAILED/.test(e.text())))errors.push(e.text().slice(0,150))})
 page.setDefaultTimeout(4000)
 await ctx.routeWebSocket('**/*',ws=>ws.close())
 let flash=false,broken=false
 const protection=process.argv.includes('--parity')&&require('./parity.cjs').fixture({records,chats,now,text,assert,page,read})
 await ctx.route('**/*',async r=>{
  const u=new URL(r.request().url()),path=decodeURIComponent(u.pathname)
  if(u.origin!==origin)return r.abort()
  if(protection&&await protection.mock(r,path))return

  const n=chats.findIndex(c=>path==='/chat/'+c.id)
  if(n>=0)return r.fulfill({contentType:'text/html;charset=utf-8',body:documentShell(n)})
  if(path.startsWith('/_next/static/')){
   const body=read('.next/'+path.slice(7))
   return r.fulfill({body,contentType:({js:'text/javascript',css:'text/css',woff2:'font/woff2'})[path.split('.').at(-1)]})
  }
  if(path==='/fonts/cmunbx.ttf')return r.fulfill({body:read('public/fonts/cmunbx.ttf'),contentType:'font/ttf'})
  if(path==='/api/plugins'&&flash)return r.fulfill({json:{conflicts:[],plugins:[{id:'flashcards',origin:'core',enabled:true,status:'active',revision:'synthetic',manifest:{id:'flashcards',name:'Flashcards',main:'main.js',version:'0.1.0'}}]}})
  if(path==='/api/plugins/flashcards/call')return r.fulfill({json:{result:{year:new Date(now).getFullYear(),days:[{date:day(new Date(now)),unique:3,reviews:5,topics:[]}]}}})
  if(path==='/api/events')return r.fulfill({contentType:'text/event-stream',body:'retry: 60000\n\n'})
  const m=chats.findIndex(c=>path==='/api/chats/'+c.id)
  if(m===1&&broken)return r.fulfill({status:503})
  if(m>=0)return r.fulfill({json:{...chats[m],settings:{model},messages:records[m],turns:[],turnInFlight:false}})
  return r.fulfill({json:({'/api/chats':{chats},'/api/plugins':{conflicts:[],plugins:[]},'/api/jobs':{jobs:[]},
   '/api/models':{providers:[{id:'fixture',keyPresent:true}],models:[{...model,name:'示例',contextWindow:128000,supportedLevels:['off'],input:['text','image']}],slots},
   '/api/themes':{themes:[{id:'ivory',mode:'light',colors}]},'/api/settings':{models:slots,appearance:{theme:'ivory'}},
   '/api/activity':{jobs:[],extractions:[],pluginWorkers:[],graphRevision:0},'/api/subscriptions':{subscriptions:[]},
   '/api/graph/sources':{sources:[],folders:[]}})[path]||{result:{},threads:[],answering:{}}})
 })
 const test=id=>page.getByTestId(id)
 const click=name=>page.getByRole('button',{name,exact:true}).click()
 const position=async n=>page.locator('[data-lh-user-id="u'+n+'"]').evaluate(el=>Math.round(el.getBoundingClientRect().top))
 if(process.argv.includes('--parity')){
  await protection.run(origin+'/chat/'+id)
  assert.deepEqual(errors,[])
  return
 }
 await page.goto(origin+'/chat/'+id)
 await test('lesson-inspector-toggle').waitFor()
 const compact=page.viewportSize().width<700
 if(compact){
  await page.getByRole('button',{name:'收起侧栏',exact:true}).click()
  await page.waitForFunction(()=>document.querySelector('aside.sidebar-motion').offsetWidth===0)
 }
 const accessible=await page.evaluate(()=>['lesson-inspector-toggle','today-chat'].map(id=>{
  const el=document.querySelector('[data-testid="'+id+'"]'),b=el.getBoundingClientRect()
  return [id,Math.round(b.x),Math.round(b.right),el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))]
 }))
 console.log('PASS header hit test',page.viewportSize().width,JSON.stringify(accessible))
 assert(accessible.every(row=>row[3]))
 await test('lesson-inspector-toggle').click()
 const panel=test('lesson-inspector')
 await panel.getByRole('button',{name:/放大第 1 张图/}).click()
 await click('放大图片')
 await click('回到原图')
 await page.waitForFunction(()=>document.querySelector('[data-lh-user-id="u0"] img').getBoundingClientRect().top<300)
 const first=await position(0)
 await click('返回刚才的阅读位置')
 await page.waitForFunction(()=>document.querySelector('[data-lh-user-id="u0"]').getBoundingClientRect().top< -300)
 await page.evaluate(()=>document.fonts.ready)
 const visible=await page.evaluate(()=>[...document.querySelectorAll('[data-lh-place]')].find(el=>{
  const rect=el.getBoundingClientRect();return rect.bottom>120&&rect.top<635
 })?.dataset.lhPlace)
 assert(visible)
 const current=()=>page.locator('[data-lh-place="'+visible+'"]').evaluate(el=>Math.round(el.getBoundingClientRect().top))
 const old=await current()
 await test('lesson-inspector-toggle').click()
 await panel.getByRole('tab',{name:/我的发言/}).click()
 assert.equal(await test('lh-remark').count(),24)
 await panel.getByPlaceholder('搜索我的发言').fill('第6问')
 await test('lh-remark').click()
 await page.waitForFunction(()=>{const y=document.querySelector('[data-lh-user-id="u5"]').getBoundingClientRect().top;return y>0&&y<300})
 const speech=await position(5)
 await click('返回刚才的阅读位置')
 await page.waitForFunction(({visible,old})=>Math.abs(document.querySelector('[data-lh-place="'+visible+'"]').getBoundingClientRect().top-old)<6,{visible,old})
 console.log('PASS image, zoom, locate, remark filter and return',JSON.stringify({first,old,speech,visible,restored:await current()}))
 const board=test('daily-board'),rows=test('day-lesson')
 await test('today-chat').click()
 await rows.first().waitFor()
 assert.equal(await rows.count(),2)
 assert.match(await rows.first().innerText(),/发言 24 · 作答 0/)
 assert.match(await rows.last().innerText(),/发言 0 · 作答 1/)
 assert.equal(await test('flash-totals').innerText(),'闪卡记录暂不可用')
 const previous=day(yesterday)
 if(yesterday.getMonth()!==new Date(now).getMonth())await board.getByText('上月').click()
 await board.locator('[aria-label^="'+previous+'，"]').click()
 assert.equal(await rows.count(),1)
 assert.match(await rows.first().innerText(),/发言 1 · 作答 0/)
 await board.getByText('关闭').click()
 if(compact)await click('Open sidebar')
 flash=true
 await test('open-day').click()
 await board.getByText('闪卡 3 张 · 复习 5 次').waitFor()
 await rows.first().waitFor()
 console.log('PASS sidebar, day split, assistant exclusion, no plugin and separate flashcard counts')
 broken=true
 await board.getByText('刷新',{exact:true}).click()
 await board.getByText(/统计不完整/).waitFor()
 broken=false
 await board.getByText('刷新',{exact:true}).click()
 await rows.nth(1).waitFor()
 await board.getByText('关闭').click()
 await test('open-find').click()
 await board.getByPlaceholder('按课程名快找').fill('代数')
 await rows.getByText('代数复习').waitFor()
 assert.equal(await rows.count(),1)
 await board.getByText('今日看板').click()
 await rows.getByText('代数复习').waitFor();flash=false;await rows.getByText('代数复习').click()
 await page.waitForURL(origin+'/chat/lesson-2')
 await page.getByText('昨日提问',{exact:true}).first().waitFor()
 if(compact)await page.getByRole('button',{name:'收起侧栏',exact:true}).click()
 await page.reload()
 await test('lesson-inspector-toggle').click()
 await panel.getByRole('tab',{name:/我的发言/}).click()
 await test('lh-remark').getByText('昨日提问').waitFor()
 await test('lh-remark').getByText('四个单位').waitFor()
 await test('lh-remark').getByText('四个单位').click()
 await test('answered-card').waitFor()
 console.log('PASS partial failures, retry, quick search, course navigation, reload, answered card')
 assert.deepEqual(errors,[])
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
