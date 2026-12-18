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
  async function dial(signal,closed){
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
      const ready=new Promise(resolve=>{c.onmessage=e=>{if(e.data==='ready')resolve()}})
      await pc.setRemoteDescription(remote(peer,'answer',peer.ip))
      await bounded(ready,5500)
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




