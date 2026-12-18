// SPDX-License-Identifier: AGPL-3.0-only
// Offline community gateway smoke test, 2026-12-18.
'use strict'
const fs=require('node:fs'),path=require('node:path'),http=require('node:http')
const assert=require('node:assert/strict'),crypto=require('node:crypto')
delete process.env.DEBUG
delete process.env.PWDEBUG
const {chromium}=require(process.env.PW_CORE||'playwright-core')
const root=path.resolve(process.argv[2],'phone-web')
const shots=process.argv[3] && path.resolve(process.argv[3])
if(shots)fs.mkdirSync(shots)
const publicDir=path.join(root,'ui/public')
const https=require('node:https')
// Use a nonpersistent self-signed certificate inside the test process.
// Child stdout is a private binary pipe and is never inherited or logged.
function tlsOptions(){
 const script=`
 $ErrorActionPreference='Stop'
 $key=[System.Security.Cryptography.RSA]::Create(2048)
 $req=[System.Security.Cryptography.X509Certificates.CertificateRequest]::new('CN=localhost',$key,[System.Security.Cryptography.HashAlgorithmName]::SHA256,[System.Security.Cryptography.RSASignaturePadding]::Pkcs1)
 $san=[System.Security.Cryptography.X509Certificates.SubjectAlternativeNameBuilder]::new()
 $san.AddIpAddress([Net.IPAddress]::Loopback)
 $req.CertificateExtensions.Add($san.Build())
 $now=[DateTimeOffset]::UtcNow
 $cert=$req.CreateSelfSigned($now.AddMinutes(-1),$now.AddMinutes(20))
 $bytes=$cert.Export([System.Security.Cryptography.X509Certificates.X509ContentType]::Pfx)
 [Console]::OpenStandardOutput().Write($bytes,0,$bytes.Length)
 $cert.Dispose()
 $key.Dispose()
 `
 const child=require('node:child_process').spawnSync('pwsh',['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,stdio:['ignore','pipe','ignore']})
 assert.equal(child.status,0)
 return {pfx:child.stdout,passphrase:''}
}
const {startGateway,offlineDevices}=require(path.join(root,'gateway/index.cjs'))
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex')
const expected=sha(fs.readFileSync(path.join(publicDir,'source.zip')))
const lesson={id:'lever',chatId:'lever',kind:'teach',title:'力矩平衡与杠杆',revision:'1',busy:false,current:null,sideChats:[],phase:'teach',
 messages:[
  ['user','为什么坐跷跷板时，轻的人要离支点远一些？'],
  ['assistant','## 从跷跷板看力矩\n\n想象一块水平木板。左边的同学重 **400 N**，坐在离支点 **1.2 m** 的位置。右边的同学重 **300 N**，坐在哪里才能平衡？'],
  ['user','两边的力不一样，但可以让力和力臂的乘积相等。'],
  ['assistant','对。力臂是支点到力的作用线的垂直距离。\n\n### 让两侧力矩相等\n\n$$400\\times1.2=300\\times d$$\n\n解得 **d = 1.6 m**。两人到支点的距离相差 40 cm。'],
  ['user','如果右边只能坐到 1.5 米呢？'],
  ['assistant','这时右侧力矩只有 **450 N·m**，比左侧少 30 N·m，木板会向左倾斜。\n\n试一试，左边的同学向支点移动多少厘米，木板就能重新平衡？']
 ].map(([role,text],i)=>({id:'m'+i,role,text,media:[]}))}

// Draw a force diagram as course media in a blank page, before opening the app.
function figure(){
 const canvas=document.createElement('canvas')
 canvas.width=1080;canvas.height=446
 const c=canvas.getContext('2d')
 c.scale(2,2)
 c.fillStyle='#edf4f6';c.fillRect(0,0,540,223)
 const line=(color,w,...pts)=>{
  c.beginPath();c.strokeStyle=color;c.lineWidth=w
  for(const [x,y] of pts)c.lineTo(x,y)
  c.stroke()
 }
 const label=(s,x,y,col)=>{c.fillStyle=col;c.font='bold 21px "Microsoft YaHei", sans-serif';c.textAlign='center';c.fillText(s,x,y)}
 const ink='#203f56'
 c.lineCap='round';c.lineJoin='round'
 c.fillStyle='#87aabd';c.beginPath();c.moveTo(240,115);c.lineTo(211,164);c.lineTo(269,164);c.fill()
 line(ink,11,[35,113],[506,113]);line(ink,4,[201,165],[279,165])
 c.fillStyle='white';c.beginPath();c.arc(240,113,5,0,Math.PI*2);c.fill()
 for(const [x,f,y,color] of [[60,'400 N',43,'#117775'],[480,'300 N',58,'#c5582e']]){
  label(f,x,30,color)
  line(color,5,[x,y],[x,99]);line(color,5,[x-9,88],[x,100],[x+9,88])
  line('#6c8a9e',1.5,[x,126],[x,191])
 }
 for(const [a,b,txt] of [[60,240,'1.2 m'],[240,480,'d']]){
  const mid=(a+b)/2
  line(ink,1.6,[a,186],[mid-40,186]);line(ink,1.6,[mid+40,186],[b,186])
  label(txt,mid,192,ink)
 }
 line(ink,2,[240,178],[240,194])
 return canvas.toDataURL().split(',')[1]
}
let diagram
lesson.messages[1].media=['lever']
function calendar(year){
 const today=year+'-12-18',days=[]
 const stats=(n,p)=>({events:n,messages:n,answers:p,submissions:0,words:20*n,correct:p?Math.max(0,p-1):0,incorrect:p?1:0,unknown:0})
 for(let i=0;i<352;i++){
  const date=new Date(Date.UTC(year,0,i+1)).toISOString().slice(0,10)
  if(date>today)break
  const n=(i*17+i*i*3)%31
  if(date!==today&&n%4===0&&i<346)continue
  days.push({date,teach:stats(n+1,0),practice:stats(0,0)})
 }
 const row=days.at(-1)
 row.teach=stats(12,0);row.practice=stats(4,5)
 row.courses=[{id:'lever',kind:'teach',title:lesson.title,...row.teach},{id:'math',kind:'practice',title:'二次函数的顶点与对称轴',...row.practice}]
 row.flash={date:today,reviews:12,unique:10,introduced:3,ratingCounts:[1,2,7,2],topics:[{name:'力臂',count:4},{name:'力矩',count:3}]}
 const streak={current:6,longest:12}
 return {today,days,flashAvailable:true,streaks:{all:streak,teach:streak,practice:{current:1,longest:1}}}
}
const adapter={
 async *events(args,{signal}){await new Promise(r=>signal.addEventListener('abort',r,{once:true}))},
 async call(op,args){
  if(op==='statsHeatmap')return calendar(args.year)
  if(op==='media')return {mimeType:'image/png',data:diagram}
  if(op==='home')return {chats:[lesson.title,'浮力与排水体积','二次函数的顶点与对称轴','从速度图像读出位移'].map((title,i)=>({id:['lever','buoyancy','math','velocity'][i],title,kind:i===2?'practice':'teach',updatedAt:Date.now()-i*3600000}))}
  if(op==='chat')return lesson
  if(op==='graph')return {nodes:[],edges:[],links:[]}
  if(op==='statsTimer')return {phase:'idle',selected:{studyMs:1800000},totalMs:1800000}
  if(op==='statsTimerAction')return {}
  return {}
 }
}
let stage='gateway'
async function main(){
 const scratch=fs.mkdtempDisposableSync(path.resolve('isolated-'))
 const stateDir=path.join(scratch.path,'empty')
 fs.mkdirSync(stateDir)
 let pending,gateway,browser,context,external=0,errors=0
 const proxy=https.createServer(tlsOptions(),(req,res)=>{
  if(!gateway||req.headers.host!==new URL(origin).host||!req.url.startsWith('/'))return res.destroy()
  const forward=http.request({host:'127.0.0.1',port:gateway.port,method:req.method,path:req.url,headers:req.headers},up=>{
   res.writeHead(up.statusCode,up.headers)
   up.pipe(res)
  })
  forward.on('error',()=>res.destroy())
  res.on('close',()=>forward.destroy())
  req.pipe(forward)
 })
 await new Promise((resolve,reject)=>proxy.once('error',reject).listen(0,'127.0.0.1',resolve))
 const origin='https://127.0.0.1:'+proxy.address().port
 try{
  gateway=await startGateway({origin,stateDir,publicDir,adapter,onPairRequest:r=>{pending=r}})
  stage='browser'
  for(const key of ['TMP','TEMP','TMPDIR'])process.env[key]=scratch.path
  browser=await chromium.launch({headless:true,args:['--disable-background-networking','--disable-sync','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--no-proxy-server','--force-webrtc-ip-handling-policy=disable_non_proxied_udp']})
  context=await browser.newContext({viewport:{width:412,height:869},isMobile:true,hasTouch:true,deviceScaleFactor:2,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true,ignoreHTTPSErrors:true})
  await context.route('**/*',async route=>{
   const r=route.request(),url=new URL(r.url())
   if(url.origin!==origin){external++;return route.abort()}
   return route.continue()
  })
  const page=await context.newPage()
  diagram=await page.evaluate(figure)
  page.on('pageerror',()=>errors++)
  page.setDefaultTimeout(6000)
  async function download(){
   const link=page.locator('a[href="/source.zip"]')
   await link.waitFor()
   const [file]=await Promise.all([page.waitForEvent('download'),link.click()])
   assert.equal(file.suggestedFilename(),'LearnHarness-Community-source.zip')
   const bytes=fs.readFileSync(await file.path())
   assert.equal(bytes.readUInt32LE(0),0x04034b50)
   assert.equal(sha(bytes),expected)
   console.log('PASS',stage,'download matches release source archive')
  }
  stage='connection'
  await page.goto(origin+'/')
  await page.getByTestId('scan-open').waitFor()
  await download()
  stage='pair request'
  await page.goto(gateway.invite().url)
  for(let i=0;i<40&&!pending;i++)await page.waitForTimeout(100)
  assert(pending)
  const code=await page.getByTestId('session-code').textContent()
  assert(/^\d{6}$/.test(code)&&code===pending.code)
  assert(gateway.approve(pending.id))
  stage='paired home'
  await page.getByRole('button',{name:'设置和通知'}).first().waitFor()
  assert.equal(gateway.devices().length,1)
  console.log('PASS browser paired')
  stage='lesson'
  await page.goto(origin+'/#chat/lever')
  await page.getByText('如果右边只能坐到 1.5 米呢？',{exact:true}).first().waitFor()
  const capture=async name=>{
   await page.evaluate(()=>document.fonts.ready)
   await page.waitForTimeout(500)
   const y=Math.ceil((await page.locator('.single-bar').boundingBox()).height)
   const {width,height}=page.viewportSize()
   if(shots)await page.screenshot({clip:{x:0,y,width,height:height-y},path:path.join(shots,name+'.png'),animations:'disabled'})
  }
  await page.locator('.lesson-photo-frame img').first().waitFor()

  await page.waitForTimeout(350)
  await page.locator('.lh-classroom main').evaluate(el=>el.scrollTop=0)
  await capture('lesson')
  stage='gallery'
  await page.getByRole('button',{name:'图片与我的发言'}).click()
  await page.locator('.mg-panel img').first().waitFor()
  await page.setViewportSize({width:1152,height:886})
  await page.waitForTimeout(400)
  await page.getByRole('button',{name:'切换主题'}).first().click()
  await page.getByRole('button',{name:'固定在上方'}).first().click()
  await page.getByRole('button',{name:'我的发言',exact:true}).click()
  await page.locator('.lh-classroom main').evaluate(el=>el.scrollTop=0)
  await page.locator('.ma-reference img').waitFor()
  assert.equal(await page.locator('.mg-speech').count(),3)
  await capture('records')
  await page.getByRole('searchbox',{name:'搜索我的发言'}).fill('跷跷板')
  await page.locator('.mg-speech').filter({hasText:'跷跷板'}).waitFor()
  assert.equal(await page.locator('.mg-speech').count(),1)
  await page.locator('.mg-speech').click()
  await page.locator('.mg-hit').first().waitFor()
  console.log('PASS gallery, media and filtered speech')
  stage='calendar'
  await page.setViewportSize({width:412,height:869})
  await page.goto(origin+'/#heatmap')
  const course=page.locator('.fb-lesson').filter({hasText:lesson.title})
  await course.waitFor()
  await course.click()
  await page.getByRole('button',{name:'图片与我的发言'}).waitFor()
  await page.goto(origin+'/#heatmap')
  await course.waitFor()
  const styled=await page.locator('.fb-week').evaluate(el=>{
    const css=getComputedStyle(el),buttons=[...el.querySelectorAll('button')].map(b=>b.getBoundingClientRect())
    return css.display==='grid' && css.gridTemplateColumns.split(' ').length===7 &&
      buttons.length===7 && buttons.every((b,i)=>b.width>20 && Math.abs(b.top-buttons[0].top)<1 &&
        (!i||b.left>=buttons[i-1].right-1)) && el.scrollWidth<=el.clientWidth+1
  })
  assert.equal(styled,true,'calendar must have seven aligned columns')
  console.log('PASS calendar seven-column layout')
  if(shots)await capture('calendar')
  
  console.log('PASS calendar course content')
  stage='settings'
  await page.getByRole('button',{name:'设置和通知'}).first().click()
  await download()
  stage='revoke'
  await page.reload()
  await page.getByTestId('settings-content').waitFor()
  assert(gateway.revoke(pending.id))
  await page.reload()
  await page.getByTestId('scan-open').waitFor()
  assert.equal(gateway.devices().length,0)
  assert.equal(external,0)
  assert.equal(errors,0)
  await gateway.close()
  assert.deepEqual(offlineDevices({stateDir,origin}).devices(),[])
  console.log('PASS revoked, no external requests or page errors')
 }finally{
  await context?.close().catch(()=>{})
  await browser?.close().catch(()=>{})
  await gateway?.close().catch(()=>{})
  proxy.closeAllConnections()
  proxy.close()
  scratch.remove()
 }
}
main().catch(e=>{console.error('FAIL',stage,e.name);process.exitCode=1})
