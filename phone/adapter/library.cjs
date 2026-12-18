'use strict'
const {id,check,visible,allowed,list,plain,unique}=require('./projection.cjs')

// ID lookups are local to one paths.get result. A repeated node cannot be
// resolved by a client that only has nodeIds, even if the titles differ.
function projectPath(path,known){
  const inPath=row=>row.pathId===undefined||row.pathId===path.id
  const groups=[]
  const seen=new Set(),ambiguous=new Set()
  for(const m of path.modules){
    if(!visible(m)||!inPath(m)||!allowed({id:m.id??'module',title:m.title}))continue
    const members=[]
    for(const n of list(m.nodes)){
      if(!allowed(n)||!inPath(n)||(n.moduleId!==undefined&&n.moduleId!==m.id))continue
      if(seen.has(n.id))ambiguous.add(n.id)
      seen.add(n.id)
      members.push(n)
    }
    groups.push({m,members})
  }
  const nodes=[],modules=[]
  for(const {m,members} of groups){
    const nodeIds=[]
    for(const n of members){
      if(ambiguous.has(n.id))continue
      const sessions=list(n.childSessions).filter(s=>visible(s)&&inPath(s)&&
        (s.moduleId===undefined||s.moduleId===m.id)&&(s.nodeId===undefined||s.nodeId===n.id)&&known.has(s.chatId))
      nodes.push({
        id:n.id,title:plain(n.title),status:plain(n.progression),chatIds:unique(sessions.map(s=>s.chatId)),
        prerequisites:list(n.prerequisites??n.prerequisiteNodeIds).filter(k=>seen.has(k)&&!ambiguous.has(k))
      })
      nodeIds.push(n.id)
    }
    if(nodeIds.length)modules.push({title:plain(m.title).trim(),nodeIds})
  }
  return {id:path.id,title:plain(path.title),nodes,modules}
}

async function library(op,read,chats){
  const known=new Set(chats.map(c=>c.chatId))
  if(op==='paths'){
    const pathCall=async(operation,input)=>(await read('/api/plugins/learning-path/call',{operation,input})).result
    const listing=await pathCall('paths.list',{})
    check(Array.isArray(listing?.paths),'unavailable')
    const paths=[],owners=new Map(),pathIds=new Set()
    for(const item of listing.paths){
      if(!allowed(item))continue
      check(!pathIds.has(item.id),'unavailable')
      pathIds.add(item.id)
      const {path}=await pathCall('paths.get',{id:item.id})
      check(path?.id===item.id&&Array.isArray(path.modules),'unavailable')
      if(!allowed(path))continue
      const projected=projectPath(path,known)
      paths.push(projected)
      for(const node of projected.nodes)for(const chatId of node.chatIds){
        if(!owners.has(chatId))owners.set(chatId,path.id)
        else if(owners.get(chatId)!==path.id)owners.set(chatId,null)
      }
    }
    // A session can support several nodes of one course. Never cross courses.
    for(const path of paths)for(const node of path.nodes){
      node.chatIds=node.chatIds.filter(chatId=>owners.get(chatId)===path.id)
    }
    return {paths}
  }
  const g=await read('/api/graph')
  check(Array.isArray(g.propositions)&&Array.isArray(g.logicalEdges),'unavailable')
  const byId=new Map()
  for(const n of g.propositions){
    if(!allowed(n))continue
    const refs=unique([...list(g.nodeSessions?.[n.id]),...list(n.provenance).map(v=>v.chatId)].filter(Boolean))
    // The native canvas also includes propositions from imported notes.
    // Retain the learning text only. Never expose file source IDs or paths.
    if(!refs.length||!refs.every(v=>known.has(v)||id(v)&&v.startsWith('src_')&&Object.hasOwn(g.fileSources??{},v)))continue
    byId.set(n.id,{id:n.id,name:plain(n.name),statement:plain(n.statement),chatIds:refs.filter(v=>known.has(v))})
  }
  if(op==='graph')return {nodes:[...byId.values()],edges:g.logicalEdges.filter(e=>visible(e)&&byId.has(e.from)&&byId.has(e.to)).map(e=>({from:e.from,to:e.to}))}
  const {result}=await read('/api/plugins/learnharness-mastery/call',{operation:'graph-report',input:{}})
  check(Array.isArray(result?.nodes),'unavailable')
  return {nodes:result.nodes.filter(n=>visible(n)&&byId.has(n.id)).map(n=>({
    id:n.id,title:plain(n.title)||byId.get(n.id).name,level:[1,2,3,4,5].includes(n.level)?n.level:null,
    eventCount:Number.isSafeInteger(n.eventCount)?n.eventCount:0,lastAssessedAt:Number.isSafeInteger(n.lastAssessedAt)?n.lastAssessedAt:null,
    reviewDue:n.reviewDue===true,prerequisites:list(n.prerequisites).filter(k=>byId.has(k)),chatIds:byId.get(n.id).chatIds
  }))}
}
module.exports={library}
