const http=require('node:http')
const {randomUUID}=require('node:crypto')
const {networkInterfaces}=require('node:os')
const {privateIP}=require('./rtc.cjs')()
module.exports=function bridge({config,renderer}){
  const {pc}=config
  if(!privateIP(pc))throw Error('Invalid home')
  const links=new Map()
  function atHome(){
    return Object.values(networkInterfaces()).flat().some(x=>x.address===pc&&x.netmask==='255.255.255.0')
  }
  function stop(key){
    const old=links.get(key);if(!links.delete(key))return
    clearTimeout(old.timer);old.pin?.close()
    Promise.resolve().then(()=>renderer.stop(key)).catch(()=>{})
  }
  function drop(id){for(const [key,x] of links)if(!id||x.id===id)stop(key)}
  async function dispatch(key,body){
    const x=links.get(key)
    const peer=x?.pin?.peer()
    if(!peer||!atHome()||!x.active())throw Error('Denied')
    if(!(x.validUntil>Date.now())){
      const verified=config.lab===true&&peer===pc&&new URL(x.origin).hostname==='127.0.0.1'||
        await config.check(pc,peer)
      if(!verified||!links.has(key)||!x.active()||!atHome())throw Error('Denied')
      x.validUntil=Date.now()+30000
    }
    if(body===false)return true
    if(typeof body!=='string'||Buffer.byteLength(body)>16*1024*1024)throw Error('Denied')
    const {op,args}=JSON.parse(body)
    if(!['home','chat','paths','graph','mastery','status','routeProbe'].includes(op)&&
       !(op==='send'&&typeof args?.requestId==='string'&&args.requestId))throw Error('Denied')
    return new Promise((resolve,reject)=>{
      const r=http.request({host:'127.0.0.1',port:x.port,path:'/v1/call',method:'POST',
        headers:{host:new URL(x.origin).host,origin:x.origin,authorization:x.authorization,
          'content-type':'application/json','content-length':Buffer.byteLength(body)}},res=>{
        let size=0,parts=[]
        res.on('data',part=>{size+=part.length;if(size>8*1024*1024)res.destroy(Error('Large'));else parts.push(part)})
        res.on('error',reject)
        res.on('end',()=>{
          if(!links.has(key)||!x.active()||!atHome())return reject(Error('Closed'))
          resolve({status:res.statusCode,body:Buffer.concat(parts).toString()})
        })
      })
      r.on('error',reject);r.setTimeout(12000,()=>r.destroy());r.end(body)
    })
  }
  renderer.bind(dispatch,key=>stop(key))
  return {stop,drop,async signal(offer,x){
    const phone=pc
    if(!atHome()||!Number.isInteger(offer.port)||offer.port<1024||offer.port>65535||
       !(offer.ip===null&&offer.masked===true||privateIP(offer.ip)&&offer.ip.split('.').slice(0,3).join('.')===pc.split('.').slice(0,3).join('.'))||!x.active()||links.size>=8)throw Error('Unavailable')
    const key=randomUUID()
    links.set(key,x)
    try{
      const {u,p,f}=offer
      x.pin=await require('./pin.cjs').open(config,offer,x.active,()=>stop(key))
      if(!links.has(key)){x.pin.close();throw Error('Closed')}
      const answer=await renderer.start(key,{ip:pc,port:x.pin.port,u,p,f,masked:offer.masked===true},{pc,phone})
      if(!links.has(key)||!x.active()||answer.ip!==pc)throw Error('Closed')
      x.pin.attach(answer)
      const timer=x.timer=setTimeout(()=>stop(key),Math.max(1,x.until-Date.now()))
      timer.unref()
      return {...answer,port:x.pin.port}
    }catch(e){stop(key);throw e}
  }}
}

