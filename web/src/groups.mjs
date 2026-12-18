// Only a missing field identifies a legacy response. Never guess chapter boundaries.
export function grouped(path) {
 const byId=new Map(path.nodes.map(n=>[n.id,n]))
 if(byId.size!==path.nodes.length)throw Error('重复节点')
 const layout=Object.hasOwn(path,'modules')?path.modules:[{title:'知识点',nodeIds:path.nodes.map(n=>n.id)}]
 if(!Array.isArray(layout))throw Error('章节格式错误')
 const modules=layout.map(group=>{
  if(typeof group.title!=='string'||!Array.isArray(group.nodeIds))throw Error('章节格式错误')
  const nodes=group.nodeIds.map(id=>{
   const x=byId.get(id)
   if(!x)throw Error('章节节点不匹配')
   byId.delete(id)
   return {...x,progression:x.status,errors:[],childSessions:x.chatIds.map(chatId=>({chatId,kind:'unknown'}))}
  })
  return {title:group.title,nodes}
 })
 if(byId.size)throw Error('章节节点不完整')
 return {modules}
}
