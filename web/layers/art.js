/* Only trusted component outputs are eligible. No markdown parsing or DOM deserialization. */
const maBlocks=new WeakMap()
function maRegister(ref,kind,result,attempted,attempt){
 Yt.useLayoutEffect(()=>{
  const el=ref.current,root=el?.closest('.lh-classroom main')
  if(!root||!el.closest('.lesson-row'))return
  const ping=()=>root.dispatchEvent(new Event('ma-blocks'))
  const token={kind,result,attempted}
  maBlocks.set(el,token)
  ping()
  return ()=>{maBlocks.delete(el);ping()}
 },[kind,result,attempted,attempt])
}
function maCollect(root){
 const body=root?.querySelector('[data-session-find-root]')
 if(!body)return []
 const indexes=new Map(Array.from(body.children,(e,i)=>[e,i])),out=[],counts=new Map()
 for(const el of body.querySelectorAll('.lh-block,[data-ma-chart]')){
  const token=maBlocks.get(el),parent=el.closest('.lesson-row'),row=indexes.get(parent)
  if(!token||row===undefined||!parent.dataset.message)continue
  const side=el.closest('[data-mg-side]'),detail=side?.parentElement
  const branch=detail?Array.from(parent.querySelectorAll(':scope>details')).indexOf(detail):-1
  const child=side?Array.from(detail.querySelectorAll(':scope>[data-mg-side]')).indexOf(side):-1
  const seq=counts.get(parent)||0
  counts.set(parent,seq+1)
  const key=JSON.stringify(['ma',parent.dataset.message,branch,child,token.kind,seq])
  out.push({key,row,branch,child,el,token,label:({tikz:'技术示意图',abc:'乐谱',smiles:'分子结构',mermaid:'流程与图表'})[token.kind]+' · '+(row+1)})
 }
 return out.reverse()
}
function maView({entry}){
 const h=Yt.createElement,viewer=m0(),{token,el,label}=entry,{kind,result,attempted}=token
 if(!el.isConnected||maBlocks.get(el)!==token)return null
 const chart=kind==='mermaid'
 if(!result||typeof result==='string'&&(!chart||result==='error')){
  const text=result==='disabled'?'电脑端未启用':result?'暂时无法绘制':attempted?'正在绘制…':'在原消息中查看'
  const retry=result&&el.querySelector(chart?'button.mt-3':':scope>button')
  return h('div',{className:'ma-state',role:'status'},text,retry&&h('button',{type:'button',onClick:()=>{
   if(el.isConnected&&maBlocks.get(el)===token)retry.click()
  }},'重试'))
 }
 const preview=chart?h(vm,{chart:true,svg:result,className:'block h-auto w-full'}):h(Cde,{diagram:result})
 const box=chart?JF(result):{w:result.width,h:result.height}
 return h('button',{type:'button',className:'ma-open','aria-label':'放大'+label,'data-art':kind,style:{'--ma-ratio':box.w/box.h},
  onClick:()=>{if(el.isConnected&&maBlocks.get(el)===token)viewer?.openLayer?.(preview,box.w,box.h)}},preview)
}
function maRemember(root){
 const body=root.querySelector('[data-session-find-root]'),top=root.getBoundingClientRect().top
 const rows=body.children
 let lo=0,hi=rows.length
 while(lo<hi){const mid=(lo+hi)>>1;if(rows[mid].getBoundingClientRect().bottom<=top)lo=mid+1;else hi=mid}
 const anchor=rows[lo]
 return {id:anchor?.dataset.message,offset:anchor?anchor.getBoundingClientRect().top-top:0,y:root.scrollTop,tail:root.scrollHeight-root.clientHeight-root.scrollTop<3}
}
function maRestore(root,saved,follow){
 root.dispatchEvent(new Event('lesson-tail'))
 const anchor=saved.id&&Array.from(root.querySelector('[data-session-find-root]').children).find(el=>el.dataset.message===saved.id)
 follow.current=saved.tail
 root.scrollTop=saved.tail?root.scrollHeight:anchor?root.scrollTop+anchor.getBoundingClientRect().top-root.getBoundingClientRect().top-saved.offset:saved.y
}
