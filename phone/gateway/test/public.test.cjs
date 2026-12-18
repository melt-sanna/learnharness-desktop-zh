// SPDX-License-Identifier: AGPL-3.0-only
// All credentials below are ephemeral. This suite never starts a real tunnel.
'use strict'
const test=require('node:test'), assert=require('node:assert/strict')
const fs=require('node:fs'), path=require('node:path'), os=require('node:os')
const http=require('node:http'), crypto=require('node:crypto')
const resources=process.env.LH_TEST_RESOURCES && path.resolve(process.env.LH_TEST_RESOURCES)
const root=resources ? path.join(resources,'phone-web') : path.resolve(__dirname,'../..')
const get=name=>require(path.join(root,name))
const origin='https://desktop.example.ts.net:8443'
const sha=b=>crypto.createHash('sha256').update(b).digest('hex')
function temp(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lh-public-test-'))
  t.after(()=>fs.rmSync(dir,{force:true,recursive:true}))
  return dir
}
test('opening and reopening desktop controls never starts a tunnel',async t=>{
  const dir=temp(t), counts={gateway:0,launch:0,closed:0}
  const prefs=path.join(dir,'switch-v1.json')
  fs.writeFileSync(prefs,JSON.stringify({enabled:true,origin}))
  const create=()=>get('desktop/controller.cjs').createController({
    stateDir:dir, isCurrent:()=>true, protect:async p=>fs.mkdirSync(p,{recursive:true}),
    funnel:{origin:()=>origin,open:async()=>{counts.launch++},stop:async()=>{}},
    createAdapter:()=>({close:async()=>{}}),
    offlineDevices:()=>({devices:()=>[]}),
    startGateway:async()=>{counts.gateway++;return {port:9200,devices:()=>[],close:()=>{counts.closed++}}}
  })
  const c=create()
  assert.equal((await c.start()).phase,'off')
  assert.equal((await c.command('status')).enabled,false)
  assert.deepEqual(counts,{gateway:0,launch:0,closed:0})
  assert.equal((await c.command('enable')).phase,'on')
  await c.close()
  assert.deepEqual(counts,{gateway:1,launch:1,closed:1})
  const again=create()
  assert.equal((await again.start()).phase,'off')
  await again.close()
  assert.equal(counts.launch,1)
  const controls=fs.readFileSync(path.join(root,'desktop/control.html'),'utf8')
  assert.match(controls,/<dialog /)
  assert.match(controls,/id="cancel-open" autofocus/)
  const QR=get('desktop/qr')
  const sample=new QR(-1,0)
  sample.addData(origin+'/#invite='+crypto.randomBytes(32).toString('base64url'))
  sample.make()
  assert.ok(sample.getModuleCount()>20)
})
test('occupied HTTPS port stops before launching any process',async()=>{
  const instance=get('desktop/funnel.cjs').funnel({
    info:async()=>({Self:{DNSName:'desktop.example.ts.net.'},BackendState:'Running'}),
    status:async()=>({TCP:{8443:{HTTPS:true}}}),
    launch:()=>assert.fail('should not launch')
  })
  await assert.rejects(instance.open(origin,49001,()=>{}),{code:'occupied'})
})
test('revoked preflight never writes, accepted create stays idempotent',async t=>{
  const {ledger}=get('adapter/turns.cjs')
  const localStop=new AbortController(), device=new AbortController(), later=new AbortController()
  const stateDir=temp(t)
  let posts=0
  const turns=ledger({stateDir,core:{},signal:localStop.signal,
    record:async(id,signal)=>{
      if(id==='old'){ assert.equal(signal,device.signal); device.abort(); return {} }
      assert.equal(signal,localStop.signal)
      return {p:{view:{kind:'teach'}}}
    },
    request:async(url,body,signal)=>{
      posts++;assert.equal(url,'/api/chats')
      assert.equal(signal,localStop.signal)
      later.abort()
      return {json:async()=>({id:'new'})}
    }})
  await assert.rejects(turns.submit('send',{requestId:'one',chatId:'old'},'d1',device.signal),{name:'AbortError'})
  assert.deepEqual(fs.readdirSync(stateDir),[])
  assert.equal(posts,0)
  const args={requestId:'two',title:'Example',kind:'teach'}
  assert.deepEqual(await turns.submit('create',args,'d1',later.signal),{chatId:'new'})
  assert.deepEqual(await turns.submit('create',args,'d1'),{chatId:'new'})
  assert.equal(posts,1)
  await assert.rejects(turns.submit('create',{...args,title:'different'},'d1'),{code:'conflict'})
  localStop.abort()
})
function query(port,url,body,auth){
  return new Promise((resolve,reject)=>{
    const headers={'Host':new URL(origin).host,Origin:origin}
    if(body)headers['Content-Type']='application/json'
    if(auth)headers.Authorization='Bearer '+auth
    const req=http.request({host:'127.0.0.1',port,path:url,method:body?'POST':'GET',headers,timeout:6000},res=>{
      const parts=[]
      res.on('data',d=>parts.push(d)).on('error',reject).on('end',()=>{
        const bytes=Buffer.concat(parts)
        resolve({status:res.statusCode,headers:res.headers,bytes,json:()=>JSON.parse(bytes.toString())})
      })
    })
    req.on('error',reject)
    req.on('timeout',()=>req.destroy(new Error('local deadline')))
    req.end(body?JSON.stringify(body):undefined)
  })
}
test('released gateway, served sources, renderer pins, pairing and revocation',
  {skip:!resources,timeout:45000},async t=>{
  const stateDir=temp(t)
  const publicDir=path.join(root,'ui/public')
  const {startGateway,offlineDevices}=get('gateway/index.cjs')
  let pending,entered,aborted=false
  const started=new Promise(r=>{entered=r})
  const gateway=await startGateway({origin,stateDir,publicDir,onPairRequest:r=>{pending=r},
    adapter:{events:async function*(){},async call(op,args,{signal}){
      if(op==='home')return {chats:[]}
      if(op==='send'){
        entered()
        return new Promise((_,reject)=>signal.addEventListener('abort',()=>{
          aborted=true;reject(new Error('cancelled'))
        },{once:true}))
      }
      throw Error('unexpected operation')
    }}})
  t.after(()=>gateway.close())
  const call=(...args)=>query(gateway.port,...args)
  const getJson=async(url,body,auth)=>{const r=await call(url,body,auth);assert.equal(r.status,200,url);return r.json()}
  const app=await call('/assets/app.js?desk=1')
  assert.equal(app.status,200)
  const calendar=fs.readFileSync(path.resolve(__dirname,'../../../web/layers/phone.css'),'utf8').replaceAll('\r\n','\n').trim()
  const calendarPin=crypto.createHash('sha256').update(calendar).digest('base64')
  const page=await call('/')
  const style=page.headers['content-security-policy'].split(';').map(s=>s.trim()).find(s=>s.startsWith('style-src '))
  assert.ok(style.includes("'sha256-"+calendarPin+"'"))
  assert.ok(!style.includes("'unsafe-inline'"))
  assert.ok(app.bytes.toString().includes(JSON.stringify(calendar)))
  assert.equal(app.bytes.toString().split('href:"/source.zip"').length-1,2)
  const source=await call('/source.zip')
  assert.equal(source.status,200)
  assert.equal(source.headers['content-type'],'application/zip')
  assert.match(source.headers['content-disposition'],/^attachment;/)
  assert.equal(sha(source.bytes),sha(fs.readFileSync(path.join(publicDir,'source.zip'))))
  const sw=await call('/sw.js')
  const pins=JSON.parse(sw.bytes.toString().match(/^const files=(.*)$/m)[1])
  assert.equal(Object.keys(pins).length,6)
  for(const [route,hash] of Object.entries(pins)){
    const response=await call(route)
    assert.equal(response.status,200,route)
    assert.equal(sha(response.bytes),hash,route)
  }
  const gatewaySrc=fs.readFileSync(path.join(root,'gateway/index.cjs'),'utf8')
  const renderPaths=Object.keys(JSON.parse(gatewaySrc.split('const pins=new Map(Object.entries(')[1].split(').map(([name,pin])')[0]))
  assert.equal(renderPaths.length,169)
  for(const name of renderPaths){
    const r=await call('/assets/lesson-blocks/'+name)
    assert.equal(r.status,200,name)
    assert.ok(r.bytes.length>0,name)
  }
  const ask={op:'home',args:{}}
  assert.equal((await call('/v1/call',ask)).status,401)
  const keys=crypto.generateKeyPairSync('ec',{namedCurve:'prime256v1'})
  const pub=keys.publicKey.export({format:'jwk'})
  const publicKey=Buffer.concat([Buffer.from([4]),Buffer.from(pub.x,'base64url'),Buffer.from(pub.y,'base64url')]).toString('base64url')
  const invite=gateway.invite().url.split('#invite=')[1]
  const device=await getJson('/v1/pair',{publicKey,invite})
  assert.ok(device.id===pending.id && device.code===pending.code)
  assert.equal((await getJson('/v1/wait',{id:device.id})).approved,false)
  assert.equal(gateway.approve(device.id),true)
  const id=device.id
  const {nonce}=await getJson('/v1/challenge',{id})
  const signature=crypto.sign('sha256',Buffer.from(['LH1',origin,id,nonce].join('\n')),
    {key:keys.privateKey,dsaEncoding:'ieee-p1363'}).toString('base64url')
  const auth=(await getJson('/v1/session',{id,nonce,signature})).token
  assert.deepEqual(await getJson('/v1/call',ask,auth),{chats:[]})
  const unfinished=call('/v1/call',{op:'send',args:{}},auth).then(r=>r.status,()=>0)
  await started
  assert.equal(gateway.revoke(id),true)
  assert.equal(await unfinished,0)
  assert.ok(aborted)
  assert.equal((await call('/v1/call',ask,auth)).status,401)
  await gateway.close()
  assert.deepEqual(offlineDevices({stateDir,origin}).devices(),[])
})
