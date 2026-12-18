const {createSocket}=require('node:dgram')
const {createHmac,timingSafeEqual}=require('node:crypto')
const {privateIP}=require('./rtc.cjs')()
// RFC 8489 short-term credentials. The first datagram must be a binding
// request for this particular negotiated pair. Chromium still verifies ICE.
function valid(b,user,password){
  if(b.length<44||b.readUInt16BE()!==1||b.readUInt32BE(4)!==0x2112a442||b.readUInt16BE(2)!==b.length-20)return false
  let named=false
  for(let i=20;i+4<=b.length;){
    const type=b.readUInt16BE(i),n=b.readUInt16BE(i+2)
    if(i+4+n>b.length)return false
    if(type===6){
      if(named||!b.subarray(i+4,i+4+n).equals(Buffer.from(user)))return false
      named=true
    }
    if(type===8){
      if(!named||n!==20)return false
      const prefix=Buffer.from(b.subarray(0,i))
      prefix.writeUInt16BE(i+4,2)
      return timingSafeEqual(createHmac('sha1',password).update(prefix).digest(),b.subarray(i+4,i+24))
    }
    i+=4+((n+3)&~3)
  }
  return false
}
exports.open=async function({pc,lab},offer,active,stop){
  const s=createSocket('udp4')
  let peer,host,closed=false
  s.on('error',stop)
  await new Promise((resolve,reject)=>{
    s.once('error',reject)
    s.bind(0,pc,resolve)
  }).catch(e=>{try{s.close()}catch{}throw e})
  const port=s.address().port
  let budget=40,until=Date.now()+1000
  s.on('message',(b,r)=>{
    if(!host||closed||b.length>2048||!active())return
    if(r.address===pc&&r.port===host.port){
      if(peer)s.send(b,peer.port,peer.address)
      return
    }
    if(!peer){
      if(Date.now()>until){budget=40;until=Date.now()+1000}
      if(--budget<0||r.port!==offer.port||!privateIP(r.address)||
        r.address.split('.').slice(0,3).join('.')!==pc.split('.').slice(0,3).join('.')||
        (r.address===pc&&!lab)||offer.ip&&offer.ip!==r.address||
        !valid(b,host.u+':'+offer.u,host.p))return
      peer=r
    }
    if(peer.address===r.address&&peer.port===r.port)s.send(b,host.port,pc)
  })
  return {port,attach(a){host=a},peer:()=>peer?.address,close(){if(!closed){closed=true;s.close()}}}
}
exports.valid=valid

