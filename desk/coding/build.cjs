const assert=require('node:assert/strict')
function action(parent,label,click){
 const b=parent.ownerDocument.createElement('button')
 b.type='button'
 b.textContent=label
 b.style.cssText='font:inherit;font-size:12px;line-height:1.5;cursor:pointer;padding:2px 7px;border:1px solid var(--border,currentColor);border-radius:5px;background:transparent;color:inherit'
 b.onclick=()=>click(b)
 parent.append(b)
 return b
}
function copyAction(parent,label,read){
 const b=action(parent,label,async()=>{
  b.disabled=true
  try{await navigator.clipboard.writeText(read());b.textContent='已复制'}
  catch{b.textContent='复制失败，请手动选择'}
  finally{b.disabled=false;clearTimeout(timer);timer=setTimeout(()=>b.textContent=label,2400)}
 })
 let timer
 b.setAttribute('aria-live','polite')
}
function codingBar(header,view,editable){
 header.style.cssText='flex-wrap:wrap;align-items:center;gap:6px'
 const pos=document.createElement('span')
 pos.style.marginInlineStart='auto'
 function refresh(state){
  const head=state.selection.main.head,line=state.doc.lineAt(head)
  pos.textContent='第 '+line.number+' / '+state.doc.lines+' 行 · 第 '+(head-line.from+1)+' 列'
 }
 header.append(pos)
 refresh(view.state)
 copyAction(header,'复制代码',()=>view.state.doc.toString())
 const scroller=view.scrollDOM
 const toggle=action(header,'展开代码',b=>{
  const big=b.getAttribute('aria-expanded')!=='true'
  scroller.style.maxHeight=big?'75vh':''
  b.textContent=big?'收起代码':'展开代码'
  b.setAttribute('aria-expanded',String(big))
  view.requestMeasure()
 })
 toggle.setAttribute('aria-expanded','false')
 if(editable){
  const note=document.createElement('small')
  note.style.cssText='display:block;padding:6px 12px;color:var(--muted-foreground,inherit)'
  note.textContent='若题目带测试，提交后会在本机运行，具有当前用户权限。请只提交可信代码。'
  header.parentNode.append(note)
 }
 return refresh
}
function jumpAction(panel,view,result){
 if(!view||result.status==='passed')return
 const match=(result.stderr+'\n'+(result.message||'')).match(/(?:^|[\\/\s"'])answer\.txt(?:["'],\s*line\s+|:)([1-9]\d*)\b/im)
 if(!match||+match[1]>view.state.doc.lines)return
 const line=view.state.doc.line(+match[1])
 action(panel,'定位答案第 '+line.number+' 行',()=>{
  view.dispatch({selection:{anchor:line.from,head:line.to},scrollIntoView:true})
  view.dom.scrollIntoView({block:'nearest'})
  view.focus()
 })
}
function longPrompt(node,source){
 if(source.length<500&&source.split('\n').length<12)return
 const body=document.createElement('div')
 node.append(body)
 const b=action(node,'收起题目',()=>{
  body.hidden=!body.hidden
  b.textContent=body.hidden?'展开题目':'收起题目'
  b.setAttribute('aria-expanded',String(!body.hidden))
 })
 b.setAttribute('aria-expanded','true')
 node.prepend(b)
 return body
}
function figureTools(root,svg,pre){
 const bar=document.createElement('div')
 bar.style.cssText='display:flex;flex-wrap:wrap;gap:6px;align-items:center;position:sticky;left:0;margin-bottom:6px;color:var(--muted-foreground,inherit)'
 root.prepend(bar)
 const original=svg.style.cssText
 let factor=1,width
 function zoom(scale){
  factor=scale
  if(scale===1)svg.style.cssText=original
  else{
   width=width||svg.getBoundingClientRect().width
   svg.style.maxWidth='none'
   svg.style.width=width*scale+'px'
   svg.style.height='auto'
  }
  reset.textContent=Math.round(scale*100)+'% · 还原'
  minus.disabled=scale<=1
  plus.disabled=scale>=3
  reset.disabled=scale===1
  if(scale===1)width=undefined
 }
 const minus=action(bar,'缩小',()=>zoom(factor-.5))
 const reset=action(bar,'还原',()=>zoom(1))
 const plus=action(bar,'放大',()=>zoom(factor+.5))
 zoom(1)
 action(bar,'查看源码',b=>{
  if(pre.parentNode){pre.remove();b.textContent='查看源码'}
  else{root.append(pre);b.textContent='收起源码'}
  b.setAttribute('aria-expanded',String(!!pre.parentNode))
 }).setAttribute('aria-expanded','false')
 copyAction(bar,'复制源码',()=>pre.textContent)
}
function recoverFigure(root,pre,request,error,retry){
 const {language,source}=request
 const msg=document.createElement('div')
 msg.setAttribute('role','status')
 msg.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px;padding:6px 0'
 const hints={
  smiles:'每块只写一个分子，检查括号和环编号。',
  abc:'检查 X:、M:、L:、K: 四个谱头，每块只写一首曲子。',
  tikz:'检查命令、括号和环境是否配对。若加载超时，可重试。'
 }
 const detail=String(error?.message||error).slice(0,600)
 msg.textContent=language.toUpperCase()+' 渲染失败 · '+(hints[language]||'')+'\n'+detail
 pre.style.cssText='max-height:18rem;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere'
 root.replaceChildren(msg)
 action(root,'重新渲染',async b=>{
  b.disabled=true
  b.textContent='渲染中…'
  await retry()
 })
 copyAction(root,'复制源码',()=>source)
 const line=detail.match(/(?:\bline\s+|\bl\.)([1-9]\d*)\b/i)
 if(line&&source.length<=65536&&+line[1]<=source.split('\n').length){
  const chunks=source.split('\n'),index=+line[1]-1,mark=document.createElement('mark')
  mark.textContent=chunks[index]
  pre.replaceChildren(index?chunks.slice(0,index).join('\n')+'\n':'',mark,index<chunks.length-1?'\n'+chunks.slice(index+1).join('\n'):'')
  action(root,'查看第 '+line[1]+' 行',()=>mark.scrollIntoView({block:'center'}))
 }
 root.append(pre)
}
function transform(s,name){
 function swap(a,b){assert.equal(s.split(a).length,2,a);s=s.replace(a,()=>b)}
 const helpers=[action,copyAction]
 if(name==='coding-questions'){
  helpers.push(codingBar,jumpAction,longPrompt)
  swap('p=new S({parent:s','refreshPosition,p=new S({parent:s')
  swap('C.docChanged&&!f&&!h','(C.docChanged||C.selectionSet)&&refreshPosition?.(C.state),C.docChanged&&!f&&!h')
  swap('x=uo(t);return x?', 'x=uo(t);refreshPosition=codingBar(a,p,!!r);return x?')
  swap('n}function ce(', 'Object.assign(n,{editor:o.view})}function ce(')
  swap('function on(e,t,o,n,r)','function on(e,t,o,n,r,editor)')
  swap('i??s,n,r)','i??s,n,r,editor)')
  swap('function Zt(e,t,o,n,r)','function Zt(e,t,o,n,r,editor)')
  swap('e.append(s);let u,d,f=!1','e.append(s);jumpAction(s,editor,o);let u,d,f=!1')
  swap('r.grading,r.signal,r.headerContainer','r.grading,r.signal,r.headerContainer,s?.editor')
  swap('r.processing,r.signal,r.headerContainer','r.processing,r.signal,r.headerContainer,i?.editor')
  swap('C.textContent=g;let w','C.textContent=g;copyAction(C,"复制输出",()=>k);let w')
  swap('i=t.mountMarkdown(r,{text:o},{signal:n}),s&&','i=t.mountMarkdown(longPrompt(r,o)??r,{text:o},{signal:n}),s&&')
 }else{
  helpers.push(figureTools,recoverFigure)
  swap('return o;try{let m=r.language','return o;const attempt=async()=>{if(this.disposed||i.signal.aborted)return o;try{let m=r.language')
  swap('a.replaceChildren(f),o}catch(m){let s=i.signal.aborted;if(o(),s||this.disposed)return o;throw m}}dispose()', 'a.replaceChildren(f),figureTools(a,f,l),o}catch(m){if(i.signal.aborted||this.disposed)return o(),o;recoverFigure(a,l,r,m,attempt);return o}};return attempt()}dispose()')
 }
 s+='\n'+helpers.join('\n')+'\n'
 return s
}

module.exports={transform}
