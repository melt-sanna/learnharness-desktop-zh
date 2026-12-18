const links=new Map()
window.lanHost={
  async start(key,offer,config){
    const link=await lessonRTC().answer(offer,config,body=>lanInvoke(key,body),()=>{
      links.delete(key)
      lanInvoke(key,null).catch(()=>{})
    })
    links.set(key,link)
    return link.local
  },
  stop(key){links.get(key)?.stop()}
}
