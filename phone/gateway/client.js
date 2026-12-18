// Shared by device.js and the isolated desktop renderer. No STUN/TURN.
function lessonRTC(){
  const check = ok=>{if(!ok)throw Error('LAN_UNAVAILABLE')}
  const bounded = (promise,ms)=>new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('LAN_TIMEOUT')),ms)
    promise.then(resolve,reject).finally(()=>clearTimeout(timer))
  })
  const privateIP=ip=>/^(?:192\.168\.\d+|10\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+)\.\d+$/.test(ip)&&
    ip.split('.').every(n=>String(+n)===n&&+n<=255)&&![0,255].includes(+ip.split('.').pop())
  // Exchange only validated fields. Never pass arbitrary remote SDP to ICE.
  async function describe(pc,ip){
    const found=new Promise(resolve=>{
      pc.onicecandidate=({candidate:c})=>{
        if(!c)return resolve(null)
        if(c.type!=='host'||c.protocol!=='udp')return
        if(privateIP(c.address)&&(!ip||ip===c.address))resolve({ip:c.address,port:c.port})
        else if(/^[a-f0-9-]+\.local$/i.test(c.address))resolve({ip:ip||null,port:c.port,masked:true})
      }
    })
    await pc.setLocalDescription()
    const address=await bounded(found,1500)
    check(address)
    const value=k=>pc.localDescription.sdp.split('\r\n').find(l=>l.startsWith(k)).slice(k.length)
    return {...address,u:value('a=ice-ufrag:'),p:value('a=ice-pwd:'),f:value('a=fingerprint:sha-256 ')}
  }
  function remote({ip,port,u,p,f},type,expected){
    check(privateIP(ip)&&ip===expected&&Number.isInteger(port)&&port>=1024&&port<=65535)
    check([u,p,f].every(x=>typeof x==='string'&&!/[\r\n]/.test(x))&&
      /^[A-Za-z0-9+/]{4,64}$/.test(u)&&/^[A-Za-z0-9+/]{22,128}$/.test(p)&&/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(f))
    return {type,sdp:['v=0','o=- 12345 2 IN IP4 127.0.0.1','s=-','t=0 0','a=group:BUNDLE 0',
      'm=application 9 UDP/DTLS/SCTP webrtc-datachannel','c=IN IP4 0.0.0.0',
      'a=ice-ufrag:'+u,'a=ice-pwd:'+p,'a=fingerprint:sha-256 '+f,
      'a=setup:'+(type==='offer'?'actpass':'active'),'a=mid:0','a=sctp-port:5000',
      'a=max-message-size:262144','a=candidate:1 1 udp 2122260223 '+ip+' '+port+' typ host',
      'a=end-of-candidates',''].join('\r\n')}
  }
  async function selected(pc,local,peer,retries=4){
    const s=await pc.getStats()
    const pair=s.get([...s.values()].find(x=>x.type==='transport')?.selectedCandidatePairId)
    // During ICE nomination Chromium can transiently expose an incomplete
    // stats snapshot. Dispatch nothing until the selected pair is verified.
    if(retries&&pc.connectionState==='connected'&&(!pair||['in-progress','waiting'].includes(pair.state))){
      await new Promise(resolve=>setTimeout(resolve,45))
      return selected(pc,local,peer,retries-1)
    }
    check(pair?.state==='succeeded')
    const a=s.get(pair.localCandidateId), b=s.get(pair.remoteCandidateId)
    for(const [c,d] of [[a,local],[b,peer]]){
      const hidden=c===a&&local.masked&&(!c.address||c.address.endsWith('.local'))
      if(c===a&&c.protocol==='udp'&&c.candidateType==='prflx'&&c.port===peer.port&&(!c.address||c.address===peer.ip))continue
      check(c.protocol==='udp'&&c.candidateType==='host'&&(hidden||c.address===d.ip)&&c.port===d.port)
    }
    return {local:a.candidateType,remote:b.candidateType,protocol:a.protocol,bytesSent:pair.bytesSent,bytesReceived:pair.bytesReceived}
  }
  function endpoint(close){
    const pc=new RTCPeerConnection({iceServers:[]})
    pc.onconnectionstatechange=()=>{if(['failed','disconnected','closed'].includes(pc.connectionState))close()}
    return pc
  }
  // Reliable ordered DataChannel, one bounded assembly per direction.
  function frames(c,receive,stop){
    const max=18*1024*1024
    let buf,offset=0,timer,tail=Promise.resolve()
    c.binaryType='arraybuffer'
    c.bufferedAmountLowThreshold=65536
    c.onmessage=({data})=>{
      try{
        check(data instanceof ArrayBuffer&&data.byteLength>0&&data.byteLength<=16384)
        if(!buf){
          check(data.byteLength===4)
          const length=new DataView(data).getUint32(0)
          check(length>0&&length<=max)
          buf=new Uint8Array(length);offset=0
          timer=setTimeout(stop,16000)
          return
        }
        check(offset+data.byteLength<=buf.length)
        buf.set(new Uint8Array(data),offset);offset+=data.byteLength
        if(offset===buf.length){
          clearTimeout(timer)
          const message=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(buf))
          buf=undefined
          receive(message)
        }
      }catch{stop()}
    }
    return (msg,signal)=>{
      const send=async()=>{
        const b=new TextEncoder().encode(JSON.stringify(msg))
        check(b.length<=max)
        signal?.throwIfAborted()
        const header=new DataView(new ArrayBuffer(4))
        header.setUint32(0,b.length);c.send(header.buffer)
        for(let i=0;i<b.length;i+=16384){
          if(c.bufferedAmount>262144){
            await bounded(new Promise(resolve=>{c.onbufferedamountlow=resolve}),3000)
            c.onbufferedamountlow=null
          }
          signal?.throwIfAborted()
          c.send(b.subarray(i,i+16384))
        }
      }
      tail=tail.then(send)
      return tail
    }
  }
  async function answer(offer,config,dispatch,closed){
    const desc=remote(offer,'offer',config.phone)
    let done=false,local,channel
    function stop(){
      if(done)return
      done=true;clearTimeout(timer);pc.close();closed()
    }
    const pc=endpoint(stop),timer=setTimeout(stop,8000)
    pc.ondatachannel=({channel:c})=>{
      if(channel||c.label!=='lh1')return stop()
      channel=c;c.onclose=c.onerror=stop
      c.onopen=async()=>{
        try{await selected(pc,local,offer);check(await dispatch(false));clearTimeout(timer);c.send('ready')}catch{stop()}
      }
      let busy=0
      let last=0
      const send=frames(c,async message=>{
        try{
          const {n,body}=message
          check(Number.isSafeInteger(n)&&n>last&&typeof body==='string'&&++busy<=4)
          last=n
          await selected(pc,local,offer)
          const response=await dispatch(body)
          check(response)
          await selected(pc,local,offer)
          await send({n,...response})
          busy--
        }catch{stop()}
      },stop)
    }
    try{
      await pc.setRemoteDescription(desc)
      local=await describe(pc,config.pc)
      return {local,stop,stats:()=>selected(pc,local,offer)}
    }catch(e){stop();throw e}
  }
  async function dial(signal,closed,progress){
    let done=false,seq=0,local,peer
    const pending=new Map()
    function stop(){
      if(done)return
      done=true;pc.close()
      for(const x of pending.values())x.reject(Error('LAN_DOWN'))
      pending.clear();closed()
    }
    const pc=endpoint(stop),c=pc.createDataChannel('lh1')
    c.onerror=c.onclose=stop
    try{
      local=await describe(pc)
      peer=await signal(local)
      if(local.masked)local.ip=peer.ip
      check(privateIP(local.ip))
      check(peer.ip.split('.').slice(0,3).join('.')===local.ip.split('.').slice(0,3).join('.'))
      c.onopen=()=>progress?.('等待电脑确认直连路由');const ready=new Promise(resolve=>{c.onmessage=e=>{if(e.data==='ready')resolve()}})
      await pc.setRemoteDescription(remote(peer,'answer',peer.ip))
      await bounded(ready,5500);progress?.('正在核对浏览器选中的线路')
      await selected(pc,local,peer)
      const send=frames(c,x=>{
        check(Number.isSafeInteger(x.n)&&typeof x.body==='string')
        pending.get(x.n)?.resolve(new Response(x.body,{status:x.status}))
      },stop)
      return {stop,stats:()=>selected(pc,local,peer),async request(body,abort){
        let n
        try{
          await selected(pc,local,peer)
          abort?.throwIfAborted()
          n=++seq
          return await bounded(new Promise((resolve,reject)=>{
            pending.set(n,{resolve,reject})
            send({n,body},abort).catch(reject)
          }),body.length>20000?15000:2000)
        }finally{pending.delete(n)}
      }}
    }catch(e){stop();throw e}
  }
  return {answer,dial,privateIP}
}
if(typeof module!=='undefined')module.exports=lessonRTC





let lanLink,lanSession,lanNext=0,lanEpoch=0
const pendingDrafts=new Set()
window.addEventListener('lesson-send',({detail:{id,ok}})=>{
 if(ok)pendingDrafts.delete('/chat/'+id);else pendingDrafts.add('/chat/'+id)
 showHint()
})
let recent=''
let sendCount=0,mode='auto',winner='ts',actual='',noticeText='',version=0,requestNo=0
let sample=0,testing=false,times={},lastCheck=0,connecting=false,retryTimer,wakeTimer
const names={auto:'自动',lan:'局域网',ts:'Tailscale'}
const usable=k=>Number.isFinite(times[k])&&(k!=='lan'||!!lanLink)
const chosen=()=>mode==='ts'?'ts':usable('lan')&&(mode==='lan'||winner==='lan')?'lan':'ts'
function invalidate(){version++;actual='';noticeText=''}
function selectMode(value){
 mode=value;invalidate();showHint()
 if(value!=='ts'&&Date.now()-lastCheck>15000)refresh()
}
let panel,trigger,phase='',failure='',misses=0,queued=false,manualRetry=false,manualAt=0
function retryDelay(){return Math.min(90000,15000*2**Math.min(misses,3))}
function requestDial(){
 if(sendCount||connecting||testing){queued=true;showHint();return}
 queued=false
 if(lanLink){++lanEpoch;const old=lanLink;lanLink=undefined;old.stop()}
 times.lan=null;lanNext=0;actual=actual==='lan'?'':actual
 tryLan(session)
}
function drainRetry(){if(queued&&!sendCount&&!testing&&!connecting&&session)requestDial()}
function createSelector(){
 const make=(root,tag,text,style='')=>{
   const e=document.createElement(tag);e.textContent=text;e.style.cssText=style
   if(tag==='button')e.type='button'
   root.append(e);return e
 }
 trigger=make(document.body,'button','')
 trigger.id='lh-lan-status'
 trigger.setAttribute('aria-haspopup','dialog')
 const dialog=make(document.body,'dialog','','position:fixed;inset:0;margin:auto;box-sizing:border-box;width:min(352px,94vw);max-height:90dvh;overflow:auto;border:1px solid #91a6b8;border-radius:18px;background:Canvas;color:CanvasText;padding:16px;font:14px/1.6 system-ui;box-shadow:0 14px 55px #0004')
 dialog.setAttribute('aria-label','课堂线路')
 const bar=make(dialog,'div','','display:flex;justify-content:space-between;align-items:center')
 make(bar,'strong','课堂线路','font-size:18px')
 const button='cursor:pointer;border-radius:10px;min-height:44px;padding:6px 10px;font:inherit;color:inherit;border:1px solid #8396a7;background:transparent'
 const close=make(bar,'button','关闭',button)
 close.onclick=()=>dialog.close()
 dialog.onclick=e=>{if(e.target===dialog){const b=dialog.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close()}}
 const summary=make(dialog,'div','','margin:10px 0;font-weight:600;white-space:pre-line')
 summary.setAttribute('role','status')
 const choices={}
 for(const [key,label] of Object.entries(names)){
   const b=make(dialog,'button','',button+';display:flex;width:100%;align-items:center;justify-content:space-between;margin:7px 0;gap:4px')
   b.setAttribute('aria-label',label)
   make(b,'strong',label)
   choices[key]={b,detail:make(b,'span','')}
   b.onclick=()=>selectMode(key)
 }
 make(dialog,'p','只切换支持的课堂请求。登录、实时更新和单独下载等仍走 Tailscale HTTPS。新开页面恢复自动。','font-size:13px;opacity:.82;margin:12px 0')
 const test=make(dialog,'button','重新测速',button+';width:100%')
 test.onclick=()=>{if(!testing&&!connecting)refresh(true)}
 trigger.onclick=()=>{showHint();dialog.showModal();choices[mode].b.focus()}
 panel={dialog,summary,choices,test}
}
function showHint(){
 if(!document.body||window.top!==window)return
 if(!panel)createSelector()
 const nav=document.querySelector('.line-slot')
 if(!trigger.isConnected||nav&&trigger.parentNode!==nav)(nav||document.body).append(trigger)
 const offline=navigator.onLine===false, target=chosen()
 const fallback=mode==='lan'&&target==='ts'
 const both=times.ts===null&&!usable('lan'),forcedDown=mode==='ts'&&times.ts===null
 const msg=offline?'已离线，请保留草稿':noticeText==='请重新验证'?noticeText:sendCount?'正在发送…':pendingDrafts.has('/'+location.hash.slice(1))?'发送待确认，请保留草稿':noticeText
 const brief={'已离线，请保留草稿':'已离线','正在发送…':'发送中','发送待确认，请保留草稿':'待确认','连接中断，请保留草稿':'已断开','正在核对发送结果':'核对中','请重新验证':'请验证','HTTPS 已确认':'已确认'}
 const state=msg|| (both?'线路不可用':forcedDown?'Tailscale 不可用，可切换至自动':fallback?'局域网暂不可用，下次优先 Tailscale':testing||connecting?'正在检测线路':'')
 const summary=[state,queued?'发送完成后重试直连':connecting?phase:failure,'下次请求 · '+(offline||both||forcedDown?'暂不可用':names[target]),'最近成功 · '+(names[recent]||'等待课堂请求'),'仅限支持的课堂请求，网页和登录仍用 HTTPS'].filter(Boolean).join('\n')
 const short=k=>k==='ts'?'HTTPS':'局域网'
 const confirmed=actual===target&&!testing&&!connecting&&!queued&&!msg&&!fallback
 const label=brief[msg]||(both||forcedDown?'不可用':testing||connecting||queued?'检测中':fallback?(actual==='ts'?'回落 HTTPS':'待走 HTTPS'):confirmed?'上次'+short(actual):'待走'+short(target))
 const text=(innerWidth<380?'课堂':mode==='auto'?'自动':'手选')+' · '+label+' ▾'
 if(trigger.textContent!==text)trigger.textContent=text
 trigger.title=names[mode]+'模式\n'+summary
 trigger.setAttribute('aria-label','课堂线路，'+trigger.title)
 const color=offline||both||forcedDown||fallback||/断|待确认|验证/.test(msg)?'#91471c':confirmed&&actual==='lan'?'#126450':'#375375'
 trigger.style.cssText='cursor:pointer;flex:none;white-space:nowrap;font:600 12px/20px system-ui;color:white;background:'+color+';padding:0 7px;min-height:32px;border:0;border-radius:9px;'+(nav?'':'display:none')
 if(panel.summary.textContent!==summary)panel.summary.textContent=summary
 for(const [k,{b,detail}] of Object.entries(panel.choices)){
   b.setAttribute('aria-pressed',String(k===mode))
   b.style.background=k===mode?'#155d59':'transparent';b.style.color=k===mode?'white':'inherit'
   detail.textContent=(mode===k?'✓  ':'')+(k==='auto'?'优先低延迟':offline?'不可用':testing||k==='lan'&&connecting?'检测中':usable(k)?Math.max(1,Math.round(times[k]))+' 毫秒':times[k]===undefined?'待测':'不可用')
 }
 panel.test.textContent=connecting||testing?'检测中…':'重新测速'
 panel.test.setAttribute('aria-disabled',String(connecting||testing))
}
function lanHint(text){noticeText=text;showHint()}
async function ping(auth,link){
 const nonce=crypto.randomUUID()
 const body=JSON.stringify({op:'routeProbe',args:{nonce}})
 const ctrl=new AbortController()
 const start=performance.now()
 let timer
 try{
   const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{ctrl.abort();reject(Error())},1400)})
   const probe=async()=>{
     const r=link?await link.request(body,ctrl.signal):await fetch('/v1/call',{
       method:'POST',credentials:'omit',mode:'same-origin',redirect:'error',cache:'no-store',
       headers:{Authorization:'Bearer '+auth.token,'Content-Type':'application/json'},body,signal:ctrl.signal})
     if(r.status!==200||r.redirected)throw Error()
     const x=await r.json()
     if(x?.pong!==nonce||Object.keys(x).length!==1)throw Error()
     return performance.now()-start
   }
   return await Promise.race([deadline,probe()])
 }catch{return null}finally{clearTimeout(timer)}
}
async function measure(){
 const auth=session,link=lanLink,id=++sample
 if(!auth||navigator.onLine===false)return
 testing=true;lastCheck=Date.now();showHint()
 const valid=()=>id===sample&&session===auth&&link===lanLink
 const pair=()=>Promise.all([link?ping(auth,link):null,ping(auth)])
 let [lan,ts]=await pair()
 if(!valid())return
 if(link&&lan===null){
   lan=await ping(auth,link)
   if(!valid())return
 }else if(lan!==null&&ts!==null){
   const [a,b]=await pair()
   if(!valid())return
   lan=a===null?lan:Math.min(a,lan);ts=b===null?ts:Math.min(b,ts)
 }
 const old=chosen(),first=!Number.isFinite(times.lan)||!Number.isFinite(times.ts)
 times={lan,ts};testing=false
 if(lan!==null){misses=0;failure='';manualRetry=false;queued=false}
 else if(link){
   misses++;failure='直连探测未通过，可能超时或回执无效'
   if(manualRetry){manualRetry=false;requestDial();return}
 }
 manualRetry=false
 if(lan===null)winner='ts'
 else if(ts===null)winner='lan'
 else if(first||Math.abs(lan-ts)>Math.max(8,Math.min(lan,ts)*.15))winner=lan<ts?'lan':'ts'
 if(old!==chosen())invalidate()
 if(noticeText==='连接中断，请保留草稿'&&(lan!==null||ts!==null))noticeText=''
 showHint();scheduleRetry()
}
function scheduleRetry(){
 clearTimeout(retryTimer)
 if(session&&((session.lan&&!usable('lan'))||!usable('ts'))&&navigator.onLine!==false)
   retryTimer=setTimeout(()=>{
     if(document.hidden||!session||connecting||testing)return
     if(session.lan&&!usable('lan')&&session.renew>performance.now()&&session.wall>Date.now())requestDial()
     else refresh()
   },retryDelay())
}
function refresh(manual=false){
 if(!session||navigator.onLine===false||testing||connecting)return
 if(session.renew<=performance.now()||session.wall<=Date.now()){
   active().catch(()=>{if(!testing&&!connecting)lanHint('请重新验证')})
   return
 }
 if(manual&&session.lan){
   if(!lanLink||!usable('lan')){
     if(Date.now()-manualAt<1500){if(!queued){queued=true;showHint();setTimeout(drainRetry,1500)}return}
     manualAt=Date.now();requestDial();return
   }
   manualRetry=true
 }
 if(!session.lan)failure='当前会话未提供直连'
 if(!manual&&lanLink&&!usable('lan')&&Date.now()>=lanNext)manualRetry=true
 if(!lanLink&&session.lan&&Date.now()>=lanNext)tryLan(session)
 else measure()
}
function networkChange(){
 clearTimeout(wakeTimer)
 if(!session)return
 ++sample;testing=false;times={};invalidate()
 if(!connecting)lanNext=0
 showHint()
 wakeTimer=setTimeout(()=>{if(!document.hidden)refresh()},350)
}
for(const event of ['online','offline'])window.addEventListener(event,networkChange)
navigator.connection?.addEventListener?.('change',networkChange)
function resume(){if(!document.hidden&&(Date.now()-lastCheck>10000||!usable('ts')||session?.lan&&!usable('lan')))refresh()}
document.addEventListener('visibilitychange',resume)
window.addEventListener('pageshow',resume)
for(const event of ['resize','lesson-nav'])window.addEventListener(event,()=>{if(session||panel)showHint()})
function resetLan(){
 recent=''
 ++sample;testing=connecting=queued=manualRetry=false;failure=phase='';misses=manualAt=0;times={};lastCheck=0;invalidate();clearTimeout(retryTimer)
 ++lanEpoch;lanLink?.stop();lanLink=lanSession=undefined;lanNext=0
}
function tryLan(auth){
 if(!auth||auth!==session)return
 if(lanSession!==auth){resetLan();lanSession=auth}
 if(!auth.lan){failure='当前会话未提供直连';if(!testing&&!lastCheck)measure();return}
 if(lanLink||connecting||Date.now()<lanNext||navigator.onLine===false)return
 clearTimeout(retryTimer);connecting=true;phase='正在获取本机直连地址';failure='';lanNext=Date.now()+retryDelay()
 const epoch=++lanEpoch
 showHint()
 const failed=()=>{
   if(epoch!==lanEpoch||session!==auth)return
   const initial=connecting
   failure=initial?(phase==='正在获取本机直连地址'?'浏览器未取得可用直连地址':phase==='正在请求电脑协商'?'电脑协商未完成':phase==='正在等待加密通道'?'直连握手未完成，尚未收到路由校验确认':phase==='等待电脑确认直连路由'?'通道已打开，电脑未确认直连路由':phase==='正在核对浏览器选中的线路'?'浏览器所选线路未通过校验':phase):'直连已断开'
   if(initial)misses++
   lanNext=Date.now()+retryDelay()
   connecting=false;lanLink=undefined;times.lan=null;testing=false;++sample
   if(actual==='lan')actual=''
   showHint()
   if(initial||times.ts===undefined)measure();else scheduleRetry()
 }
 lessonRTC().dial(async offer=>{
    if(epoch!==lanEpoch)throw Error()
    phase='正在请求电脑协商';showHint()
    const r=await fetch('/v1/lan',{method:'POST',credentials:'omit',mode:'same-origin',redirect:'error',
      cache:'no-store',signal:AbortSignal.timeout(3000),headers:{'Content-Type':'application/json',
      Authorization:'Bearer '+auth.token},body:JSON.stringify(offer)})
    if(epoch!==lanEpoch)throw Error()
    if(!r.ok){phase=r.status===429?'协商过于频繁，稍后自动重试':'电脑未接受直连协商';throw Error('NO_LAN')}
    const answer=await r.json()
    if(epoch!==lanEpoch)throw Error()
    phase='正在等待加密通道';showHint();return answer
 },failed,value=>{if(epoch===lanEpoch&&connecting){phase=value;showHint()}}).then(link=>{
    if(epoch!==lanEpoch||session!==auth)return link.stop()
    connecting=false;lanLink=link;phase='';measure()
 }).catch(()=>{if(epoch===lanEpoch&&connecting)failed()})
}


async function lessonFetch(path,body,auth,init){
 if(path!=='call'||body.op!=='send')return transport(path,body,auth,init)
 sendCount++;showHint()
 try{return await transport(path,body,auth,init)}finally{sendCount--;drainRetry();showHint()}
}
async function transport(path,body,auth,init){
  const https=()=>fetch('/v1/'+path,init)
  if(path!=='call')return https()
  tryLan(auth)
  const link=lanSession===auth&&chosen()==='lan'&&lanLink
  const write=body.op==='send'&&typeof body.args?.requestId==='string'&&body.args.requestId
  const eligible=write||['home','chat','status','paths','graph','mastery'].includes(body.op)
  let ticket=eligible?++requestNo:0,rev=version
  const current=()=>auth===session&&ticket===requestNo&&rev===version
  const success=k=>{if(eligible&&current()){recent=actual=k;lanHint('')}}
  const payload=link&&eligible&&(typeof init.body==='string'?init.body:
    init.body instanceof ArrayBuffer||ArrayBuffer.isView(init.body)?new TextDecoder('utf-8',{fatal:true}).decode(init.body):null)
  if(payload&&new TextEncoder().encode(payload).length<=16*1024*1024){
    try{
      const r=await link.request(payload,init.signal)
      if(auth===session&&r.status===401){resetLan();lanHint('请重新验证')}
      else if(r.ok)success('lan')
      return r
    }catch{
      const latest=current()
      link.stop()
      if(latest)rev=version
      init.signal?.throwIfAborted()
      if(write){
        // An accepted mutation may outlive the channel. Never retransmit it.
        lanHint('正在核对发送结果')
        try{
          const r=await fetch('/v1/call',{...init,body:JSON.stringify({op:'status',args:{requestId:write}})})
          if(r.status===401)return r
          const x=await r.clone().json()
          if(r.ok&&['running','settled'].includes(x.state)&&x.chatId){lanHint('HTTPS 已确认');return r}
        }catch{}
        lanHint('发送待确认，请保留草稿')
        throw Error('OFFLINE')
      }
    }
  }
  try{
    const r=await https()
    if(auth===session&&r.status===401){resetLan();lanHint('请重新验证')}
    else if(r.ok){
      success('ts')
      if(current()&&times.ts===null){delete times.ts;refresh()}
    }
    return r
  }catch(e){if(current()&&!init.signal?.aborted){actual='';times.ts=null;lanHint('连接中断，请保留草稿');scheduleRetry()};throw e}
}


// Browser module. Only a non-extractable signing key and opaque device id persist.
const fail = code => Object.assign(new Error(code), {code})
const encode = data => btoa(String.fromCharCode(...new Uint8Array(data)))
  .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const decode = data => Uint8Array.from(atob(data.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
let session, login, pairing, invitation, notice
function consumeHash() {
  const route = location.hash.match(/^#(invite|notice)=([a-zA-Z0-9_-]{43})$/)
  if (!route) return
  history.replaceState(history.state, '', location.pathname)
  if (route[1] === 'invite') invitation = route[2]
  else notice = route[2]
}
consumeHash()

function keyStore(action, value) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('lh-phone-1', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('device')
    open.onerror = open.onblocked = () => reject(fail('STORAGE_UNAVAILABLE'))
    open.onsuccess = () => {
      const db = open.result
      try {
        const tx = db.transaction('device', action === 'get' ? 'readonly' : 'readwrite')
        const store = tx.objectStore('device')
        const request = action === 'put' ? store.put(value, 'active') : store[action]('active')
        tx.oncomplete = () => resolve(request.result)
        tx.onabort = () => reject(fail('STORAGE_UNAVAILABLE'))
      } catch {
        reject(fail('STORAGE_UNAVAILABLE'))
      } finally { db.close() }
    }
  })
}

async function post(path, body, auth, signal) {
  let response,bar,timer
  const start=performance.now(), meter=globalThis.lessonPhotos
  try{
  if(path!=='events'){
    const controller=new AbortController()
    const photo=body?.op==='send'&&(body.args.images?.length||body.args.readingImages?.length)
    if(photo){bar=meter?.begin('正在发送图片',()=>controller.abort());meter?.mark('submit')}
    timer=setTimeout(()=>{if(bar)meter.mark('timeout');controller.abort()},path==='call'&&body?.op==='send'?18000:12000)
    controller.signal.addEventListener('abort',()=>clearTimeout(timer),{once:true})
    signal?.addEventListener('abort',()=>controller.abort(),{once:true})
    if(signal?.aborted)controller.abort()
    signal=controller.signal
  }
  try {
    response = await lessonFetch(path,body,auth,{
      method: 'POST', mode: 'same-origin', credentials: 'omit', cache: 'no-store',
      redirect: 'error', referrerPolicy: 'same-origin', signal,
      headers: {'Content-Type':'application/json', ...(auth && {Authorization:'Bearer ' + auth.token})},
      body: bar&&globalThis.photoIO?await globalThis.photoIO.compute('body',body):JSON.stringify(body)
    })
  } catch { throw fail('OFFLINE') }
  if(bar)meter.mark('response',performance.now()-start)
  if (response.ok && path === 'events') return response.body
  const result = await response.json().catch(() => { throw fail('OFFLINE') })
  if (!response.ok) {
    if (auth && auth === session && response.status === 401) session = undefined
    throw fail(result.code || 'INTERNAL')
  }
  if(bar)meter.mark('ack',performance.now()-start)
  return result
  }finally{clearTimeout(timer);bar?.done()}
}

async function authenticate() {
  const device = await keyStore('get')
  if (!device) throw fail('PAIR_REQUIRED')
  const {id, privateKey} = device
  const {nonce} = await post('challenge', {id})
  const message = new TextEncoder().encode(['LH1', location.origin, id, nonce].join('\n'))
  const signature = encode(await crypto.subtle.sign({name:'ECDSA', hash:'SHA-256'}, privateKey, message))
  const issued = await post('session', {id,nonce,signature})
  const duration = issued.ttl - 30000
  session = {token:issued.token, renew:performance.now()+duration, wall:Date.now()+duration}
  session.lan=issued.lan===true;tryLan(session)
  return session
}
function active() {
  if (session && session.renew > performance.now() && session.wall > Date.now()) return session
  return login ??= authenticate().finally(() => { login = undefined })
}

// The standalone module runs in parallel with the large UI download. A normal
// launch reuses this in-flight challenge, never a persisted bearer.
export const ordinaryLaunch=!invitation&&!notice
if(ordinaryLaunch&&globalThis.document?.querySelector('script[data-phone-start]')&&globalThis.crypto?.subtle&&globalThis.indexedDB)
  Promise.resolve(active()).catch(()=>{})

async function pair(onPair) {
  const invite = invitation
  invitation = undefined
  const keys = await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'}, false, ['sign','verify'])
  const publicKey = encode(await crypto.subtle.exportKey('raw', keys.publicKey))
  const {id,code} = await post('pair', {invite,publicKey})
  const device = {id,privateKey:keys.privateKey}
  onPair?.({code})
  const until = performance.now() + 121000
  do {
    await new Promise(resolve => setTimeout(resolve, 1500))
    const result = await post('wait', {id})
    if (result.approved) {
      await keyStore('put', device)
      session = undefined
      return
    }
  } while (performance.now() < until)
  throw fail('PAIR_EXPIRED')
}

export async function connect({onPair,scannedInvite} = {}) {
  consumeHash()
  if (!globalThis.crypto?.subtle || !globalThis.indexedDB) throw fail('STORAGE_UNAVAILABLE')
  // A camera invitation never needs to appear in the location bar or history.
  if (scannedInvite !== undefined) {
    if (typeof scannedInvite !== 'string' || !/^[a-zA-Z0-9_-]{43}$/.test(scannedInvite) ||
        invitation || pairing || notice) throw fail('PAIR_REJECTED')
    invitation = scannedInvite
  }
  if (invitation) pairing = pair(onPair).finally(() => { pairing = undefined })
  if (pairing) await pairing
  await active()
  if (!notice) return {}
  const current = notice
  const result = await readOnly('notice', {notice:current})
  if (notice === current) notice = undefined
  return result
}

async function readOnly(path, args, signal) {
  try {
    return await post(path, args, await active(), signal)
  } catch (error) {
    if (error.code !== 'SESSION_EXPIRED' || signal?.aborted) throw error
    return post(path, args, await active(), signal)
  }
}

export async function call(op, args = {}) {
  if (['home','chat','paths','graph','mastery','media','status',"activityAgents","activityFolders","flashLibrary","flashNext","flashReveal","flashWrongNext","flashWrongSelection","flashWrongSubjects","flashQuiz","manageRead","statsHeatmap","statsTimer","statsTimerHistory","statsUsage"].includes(op))
    return readOnly('call', {op,args})
  if(op==='send'){
    const {requestId,revision,...payload}=args
    const key='lh.tool.'+encode(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(payload))))
    const prior=sessionStorage.getItem(key)
    if(prior){
      const old=JSON.parse(prior)
      const state=await call('status',{requestId:old.requestId}).catch(e=>{if(e.code!=='not_found')throw e})
      if(state&&['running','settled'].includes(state.state)&&state.chatId){sessionStorage.removeItem(key);return {...state,toolRequestId:old.requestId}}
      if(state||old.revision!==revision)throw fail('stale')
      args={...args,requestId:old.requestId}
    }
    sessionStorage.setItem(key,JSON.stringify({requestId:args.requestId,revision}))
    let result
    try{result=await post('call',{op,args},await active())}
    catch(e){
      if(e.code!=='OFFLINE'){if(['invalid','busy','stale','unsupported'].includes(e.code))sessionStorage.removeItem(key);throw e}
      result=await call('status',{requestId:args.requestId})
      if(!result?.chatId||!['running','settled'].includes(result.state))throw e
    }
    sessionStorage.removeItem(key)
    return {...result,toolRequestId:args.requestId}
  }
  return post('call', {op,args}, await active())
}

export function subscribe(args, {onEvent,onError,onHeartbeat}) {
  const controller = new AbortController()
  const {signal} = controller
  async function read() {
    const attempt=new AbortController()
    const current=AbortSignal.any([signal,attempt.signal])
    let idle=setTimeout(()=>attempt.abort(),35000)
    try {
    const stream = await readOnly('events', args, current)
    const reader = stream.getReader()
    const decoder = new TextDecoder()
    let pending = ''
    try {
      while (!signal.aborted) {
        const {value,done} = await reader.read()
        clearTimeout(idle)
        idle=setTimeout(()=>attempt.abort(),35000)
        if (done) throw fail('STREAM_ENDED')
        pending += decoder.decode(value, {stream:true})
        let next
        while (!signal.aborted && (next = pending.indexOf('\n\n')) >= 0) {
          const frame = pending.slice(0,next)
          pending = pending.slice(next + 2)
          onHeartbeat?.(Date.now())
          if (!frame.startsWith('data:')) continue
          const event = JSON.parse(frame.slice(5))
          if (event.type === 'gateway-error') {
            if (event.data.code === 'SESSION_EXPIRED') session = undefined
            throw fail(event.data.code)
          }
          if(event.type==='live'){
            if(event.data?.chatId!==args.chatId)throw fail('INVALID')
            const text=event.data.text
            if(typeof text==='string'&&lastText?.startsWith(text))continue
            lastText=text
          }
          if(!signal.aborted)onEvent(event)
          if (event.type === 'end') return
        }
      }
    } finally { await reader.cancel().catch(() => {}) }
    } finally { clearTimeout(idle);attempt.abort() }
  }
  let lastText
  async function resume(){
    for(let attempt=0;!signal.aborted;attempt++){
      try{return await read()}
      catch(error){
        const code=typeof error?.code==='string'?error.code:undefined
        if(signal.aborted)return
        if(args.watch||attempt>=3||typeof code==='string'&&!['OFFLINE','STREAM_ENDED','SESSION_EXPIRED'].includes(code))throw error
        await new Promise(resolve=>setTimeout(resolve,[300,850,1800][attempt]))
      }
    }
  }
  resume().catch(error => {
    if (!signal.aborted) onError?.(typeof error.code === 'string' ? error : fail('OFFLINE'))
  })
  return () => controller.abort()
}

export async function enablePush() {
  if (!globalThis.Notification || !globalThis.PushManager || !navigator.serviceWorker) throw fail('PUSH_UNAVAILABLE')
  try {
    if (await Notification.requestPermission() !== 'granted') throw fail('PUSH_DENIED')
    const auth = await active()
    const {key} = await post('push-key', {}, auth)
    const registration = await navigator.serviceWorker.getRegistration('/')
    if (!registration?.active) throw fail('PUSH_UNAVAILABLE')
    const sub = await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decode(key)})
    await post('push', sub.toJSON(), auth)
    return true
  } catch (error) {
    if (typeof error.code === 'string') throw error
    throw fail(error.name === 'NotAllowedError' ? 'PUSH_DENIED' : 'PUSH_UNAVAILABLE')
  }
}

export async function logout() {
  resetLan()
  await post('logout', {}, await active())
  session = undefined
  await keyStore('delete')
  return true
}
