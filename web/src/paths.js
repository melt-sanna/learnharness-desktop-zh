import {createElement} from 'react'
import {createRoot} from 'react-dom/client'
import {StatusBadge} from './components/ui/status-badge'
import {grouped} from './groups.mjs'
function Z(n,r,e,o){let t=n.createElement(r);return e&&(t.className=e),o!==void 0&&(t.textContent=o),t}
export function roadmap(r,paths,e,open,selectedId,memory={}){
 const t=r.ownerDocument
 let a=Z(t,"div","lp-hub");r.append(a);let y=Z(t,"header","lp-header"),g=Z(t,"div","lp-title-block"),P=Z(t,"h1","lp-title","学习路径"),x=Z(t,"p","lp-goal");g.append(P,x),y.append(g);let $=Z(t,"div","lp-header-actions"),S=Z(t,"label","lp-path-field");S.append(Z(t,"span","lp-field-label","学习路径"));let N=Z(t,"select","lp-select lp-path-select");N.setAttribute("aria-label","学习路径"),S.append(N),$.append(S);let F=Z(t,"span","lp-button-host"),j=Z(t,"span","lp-button-host"),R=Z(t,"span","lp-button-host");$.append(F,j,R);let f=Z(t,"p","lp-progress-summary");f.setAttribute("aria-live","polite"),$.append(f),y.append($),a.append(y);let H=Z(t,"p","lp-hub-error");H.setAttribute("role","alert"),H.hidden=!0,a.append(H);let L=Z(t,"div","lp-hub-body"),p=Z(t,"section","lp-overview-pane");p.setAttribute("aria-label","路径总览"),a.append(p);let _=Z(t,"section","lp-path-pane");_.setAttribute("aria-label","路径概览");let M=Z(t,"h2","lp-pane-title","路径概览");_.append(M);let z=Z(t,"div","lp-roadmap-host");z.hidden=!0;let ce=Z(t,"p","lp-empty-state","还没有学习路径。点「创建学习路径」可开始规划。");_.append(z,ce);
 // TopBar owns the page title. Leave the path selector explicitly labelled for screen readers.
 g.remove();S.querySelector('.lp-field-label').classList.add('sr-only')
 F.remove();j.remove();R.remove();p.remove()
 L.append(_);a.append(L)
 const s=false,m=null,be=[],_e={},mt={},Je={unstarted:"未开始",in_progress:"进行中",consolidated:"已巩固"},vt={unstarted:"var(--muted-foreground, #71717a)",in_progress:"var(--chart-3, #f59e0b)",consolidated:"var(--chart-4, #10b981)"}
 const Ke=()=>'',n={ui:{mountBadge(el,{text,color}){if(!text)return {dispose(){}}
 const host=Z(t,'span','');el.append(host);const root=createRoot(host)
 root.render(createElement(StatusBadge,{text,color}))
 return {dispose(){queueMicrotask(()=>root.unmount())}}}}}
 let d
 function fe(id){
 memory.node=id
 selectCard(id)
 const card=cards.find(x=>x.id===id)?.button
 if(!card)return
 const ids=d.modules.flatMap(group=>group.nodes).find(x=>x.id===id)?.chatIds||[]
 if(ids.length===1)return open(ids[0])
 choices.replaceChildren();card.after(choices)
 if(!ids.length)choices.textContent='暂无关联会话'
 ids.forEach((c,i)=>{const button=Z(t,'button','lp-tab','会话 '+(i+1));button.onclick=()=>open(c);choices.append(button)})
 }
 function rt(i){let l=t.createElement("button");l.setAttribute("type","button"),l.dataset.nodeId=i.id;let w=i.id===m,ve=["lp-node-card","lp-roadmap-card"];w&&ve.push("lp-node-card-selected","lp-roadmap-card-selected"),l.className=ve.join(" "),l.setAttribute("aria-pressed",w?"true":"false"),l.append(Z(t,"span","lp-node-card-title",i.title));let he=Z(t,"span","lp-badge-row lp-node-card-badges");l.append(he),be.push(n.ui.mountBadge(he,{text:_e[i.type],color:mt[i.type]},{signal:e})),be.push(n.ui.mountBadge(he,{text:Je[i.progression],color:vt[i.progression]},{signal:e}));let Ee=i.errors.filter(ge=>!ge.resolved).length;if(Ee>0&&be.push(n.ui.mountBadge(he,{text:`${Ee} unresolved`,color:"var(--chart-6, #ef4444)"},{signal:e})),l.append(Z(t,"span","lp-node-card-anchor",Ke(i.sourceAnchor))),i.childSessions.length>0){let ge=i.childSessions.filter(ct=>ct.kind==="teaching").length,Ce=i.childSessions.length-ge,lt=[];ge>0&&lt.push(`${ge} teaching`),Ce>0&&lt.push(`${Ce} 个关联会话`),l.append(Z(t,"span","lp-muted",lt.join(" \xB7 ")))}return l.addEventListener("click",()=>{e.aborted||s||fe(i.id)}),l}function ze(){if(!d)return;let i=Z(t,"div","lp-roadmap");for(let l of d.modules){let w=Z(t,"section","lp-lane");w.setAttribute("aria-label",l.title);let ve=Z(t,"div","lp-lane-header");ve.append(Z(t,"h3","lp-lane-title",l.title));let he=l.nodes.filter(ge=>ge.progression==="consolidated").length;ve.append(Z(t,"span","lp-muted",`已巩固 ${he}/${l.nodes.length}`)),w.append(ve);let Ee=Z(t,"div","lp-lane-cards");for(let ge of l.nodes){
 const button=rt(ge);cards.push({...ge,button,lane:w,chapter:l.title});Ee.append(button)
 }w.append(Ee),i.append(w)}z.append(i)}
 const dispose=()=>be.splice(0).forEach(b=>b.dispose())
 e.addEventListener('abort',dispose,{once:true})
 let cards=[]
 const tools=Z(t,'div','lib-path'), input=Z(t,'input','lp-select'), state=Z(t,'select','lp-select')
 input.type='search';input.placeholder='查找章节或节点';input.setAttribute('aria-label',input.placeholder)
 state.setAttribute('aria-label','筛选路径节点')
 for(const [value,text] of Object.entries({'':'全部状态',...Je,none:'未关联会话'})){
 const option=Z(t,'option','',text);option.value=value;state.append(option)
 }
 const count=Z(t,'span','lp-muted'), next=Z(t,'button','lib-action'), more=Z(t,'button','lib-action'), choices=Z(t,'div','lib-choices')
 count.setAttribute('role','status')
 tools.append(input,state,next,count);M.after(tools)
 function selectCard(id){
 choices.remove()
 for(const {id:key,button} of cards){
 button.classList.toggle('lp-node-card-selected',key===id)
 button.setAttribute('aria-pressed',String(key===id))
 }
 }
 function matches(){
 const q=input.value.trim().toLowerCase(),v=state.value
 return cards.filter(c=>(!v||(v==='none'?!c.chatIds.length:c.progression===v))&&
 (c.title+' '+c.chapter).toLowerCase().includes(q))
 }
 function locate(card){
 if(!card)return
 const index=matches().indexOf(card)
 if(index<0)return
 memory.limit=Math.max(memory.limit||12,12*Math.ceil((index+1)/12))
 memory.node=card.id;filter()
 requestAnimationFrame(()=>{
 if(!e.aborted&&memory.node===card.id&&card.button.isConnected){
 card.button.scrollIntoView({block:'center'});card.button.focus({preventScroll:true})
 }
 })
 }
 function filter(){
 const rows=matches(),limit=memory.limit||12,visible=new Set(rows.slice(0,limit))
 for(const lane of z.querySelectorAll('.lp-lane'))lane.hidden=true
 for(const c of cards){c.button.hidden=!visible.has(c);if(!c.button.hidden)c.lane.hidden=false}
 selectCard(memory.node)
 count.textContent=rows.length?'显示 '+visible.size+' / '+rows.length:'无匹配节点'
 const target=rows.find(c=>c.progression==='in_progress')||rows.find(c=>c.progression==='unstarted')
 next.hidden=!target;next.textContent=target?.progression==='in_progress'?'定位进行中':'定位首个未开始'
 next.onclick=()=>locate(target)
 more.remove()
 if(rows.length>limit){
 more.textContent='再显示 '+Math.min(12,rows.length-limit)+' 个'
 z.append(more)
 }
 }
 more.onclick=()=>{memory.limit=(memory.limit||12)+12;filter()}
 input.oninput=state.onchange=()=>{
 Object.assign(memory,{q:input.value,status:state.value,node:null,limit:12});filter()
 }

 function update(){
 dispose()
 cards=[];tools.hidden=true;choices.remove()
 const path=paths[N.selectedIndex];
 if(!path||path.id!==memory.path||!path.nodes.length){
 Object.assign(memory,{path:path?.id,node:null,q:'',status:'',limit:12})
 }
 input.value=memory.q||'';state.value=memory.status||''
 z.replaceChildren();ce.hidden=!!path;z.hidden=!path;f.replaceChildren()
 if(!path){ce.textContent='暂无学习路径';return}
 d=null
 try{d=grouped(path)}catch{ce.hidden=false;ce.textContent='路径分组数据不完整，请刷新后重试';return}
 if(!d.modules.length){ce.hidden=false;ce.textContent='暂无章节';return}
 if(!path.nodes.length){ce.hidden=false;ce.textContent='暂无路径节点';return}
 ze()
 tools.hidden=false
 const target=selectedId===path.id&&history.state?.courseNode&&!memory.visited?history.state.courseNode:memory.node
 memory.visited=true
 filter()
 if(target)locate(cards.find(x=>x.id===target))
 f.textContent=path.nodes.length+' 个节点 · 进行中 '+path.nodes.filter(x=>x.status==='in_progress').length+' 个'
 }
 for(const p of paths){const option=Z(t,'option','',p.title);option.value=p.id;option.selected=p.id===(selectedId||memory.path);N.append(option)}
 N.onchange=update;update()
}
