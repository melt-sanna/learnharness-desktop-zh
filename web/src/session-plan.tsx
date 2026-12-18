import {call} from './session'
import React,{useState,useRef,useEffect,useLayoutEffect} from 'react'
import {WaypointsIcon,EllipsisIcon} from 'lucide-react'
import {PlanBlock,PlanPopup} from './components/plan-block'
import {PlanMarginalia} from './components/plan-window'
import {DrawButton} from './drawing'
const phases={probe:'探查中',plan:'规划中',teach:'教学中',practice:'练习'}
export function usePlan(rec){
 const [open,set]=useState(false)
 const id=rec?.chatId
 useEffect(()=>{
   const back=()=>set(false)
   window.addEventListener('popstate',back)
   return ()=>window.removeEventListener('popstate',back)
 },[])
 const close=()=>{set(false);if(history.state?.courseMap===id)history.back()}
 const show=()=>{if(!rec.plan||open)return
   history.pushState({...history.state,courseMap:id},'');set(true)}
 useEffect(()=>{if(open&&!rec?.plan)close()},[open,rec])
 return {open,show,close}
}
export function PlanRow({data,plan,rec}){
 return <div className="course-snapshot"><PlanBlock data={data} onOpen={plan.show} disabled={!rec.plan}/></div>
}
export function CourseMap({plan,rec}){
 const dialog=useRef(null)
 useLayoutEffect(()=>{const d=dialog.current;d.showModal();return()=>d.close()},[])
 return <dialog className="course-map" ref={dialog} aria-label="知识依赖图" onCancel={e=>{e.preventDefault();plan.close()}} onTouchStart={e=>e.stopPropagation()} onTouchMove={e=>e.stopPropagation()}>
  <PlanPopup messages={rec.plan} onClose={plan.close}/>
 </dialog>
}
export function Glance({plan,rec}){
 return <button className="course-glance" aria-label="展开本课计划" onClick={plan.show}><PlanMarginalia messages={rec.plan}/></button>
}
export function SessionActions({plan,rec,go,find,tail}){
 const menu=useRef(null),coverage=rec.coverage
 const [minutes,setMinutes]=useState(null),[mode,setMode]=useState(''),[paths,list]=useState([]),[pathId,pick]=useState(''),[nodeId,select]=useState(''),[notice,note]=useState(''),[title,edit]=useState(''),[saving,lock]=useState(false)
 const owner=useRef(0)
 useEffect(()=>()=>{owner.current++},[])
 const launch=(mode='')=>{
  const token=++owner.current
  note('');edit(rec.title);setMode(mode);setMinutes(null)
  menu.current.showModal()
  call('statsTimer').then(x=>{if(owner.current===token&&Number.isFinite(x.minutes))setMinutes(x.minutes)}).catch(()=>{})
 }
 const path=paths.find(p=>p.id===pathId)
 const openPath=(p,n)=>{close();go('paths',{coursePath:p.id,courseNode:n.id})}
 const load=async attach=>{
  const token=++owner.current
  note('正在读取学习路径…')
  try{
   const {paths}=await call('paths')
   if(token!==owner.current||!menu.current?.open)return
   for(const p of paths){
    const n=p.nodes.find(n=>n.chatIds.includes(rec.chatId))
    if(n){
     if(!attach)return openPath(p,n)
     return note('已关联到「'+p.title+'」的「'+n.title+'」')
    }
   }
   if(!attach)return note('本课尚未关联学习路径')
   const available=paths.filter(p=>p.nodes.length)
   if(!available.length)return note('暂无可关联的学习路径节点')
   list(available);pick(available[0].id);select('');setMode('link');note('')
  }catch{if(token===owner.current)note('暂时无法读取路径，请稍后重试')}
 }
 const save=async()=>{
  if(saving)return
  const id=rec.chatId,rename=mode==='rename'
  lock(true)
  try{
   if(rename)await call('courseRename',{chatId:id,title:title.trim(),before:rec.title})
   else await call('courseAttach',{chatId:id,pathId,nodeId})
   window.dispatchEvent(new CustomEvent('lh-change',{detail:{chatId:id}}))
   setMode('');note(rename?'已更新标题':'已关联到所选节点')
  }catch(e){note(e.code==='conflict'?'会话已有所属路径，请重新查看。':'未能确认更改，请重新查看后再操作。')}
  finally{lock(false)}
 }


 const close=()=>menu.current.close()
 const run=f=>()=>{close();f()}
 return <div className="course-actions">
  {rec.plan&&<button className="course-chip" data-testid="plan-chip" aria-expanded={plan.open} onClick={plan.show}><WaypointsIcon size={15}/>计划</button>}
  {coverage&&<button className="course-meter" data-running={coverage.running} aria-label="知识提取覆盖情况" onClick={()=>launch()}>
   <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="3"><circle cx="12" cy="12" r="9" opacity=".18"/><circle cx="12" cy="12" r="9" transform="rotate(-90 12 12)" pathLength="100" strokeDasharray={Math.min(100,100*coverage.uncoveredTokens/coverage.chunk)+' 100'}/></svg></button>}
  {rec.phase&&<span data-testid="phase-chip" data-phase={rec.phase}>{rec.planning?'生成计划中':phases[rec.phase]}</span>}
  <button aria-label="会话菜单" onClick={()=>launch()}><EllipsisIcon size={20}/></button>
  <dialog ref={menu} className="quick-tools course-menu" aria-label="会话菜单">
   <div><strong>{rec.title}</strong><button onClick={close}>关闭</button></div>
   <p>{phases[rec.phase]}{rec.kind!=='practice'&&!rec.plan&&(rec.planning?' · 正在生成计划':' · 暂无计划')}</p>
   {coverage&&<div className="course-coverage"><b>知识提取{coverage.running?'中':''}</b><p>待提取 {coverage.uncoveredTokens} / {coverage.chunk} tokens</p><p>已覆盖 {coverage.coveredCount} / {coverage.totalMessages} 条消息 · {coverage.coveredTokens} tokens</p></div>}
   {notice&&<p role="status">{notice}</p>}
   {mode?<div className="course-form">
    {mode==='rename'?<label>会话标题<input maxLength={200} value={title} onChange={e=>edit(e.target.value)}/></label>:<>
     <label>学习路径<select value={pathId} onChange={e=>{pick(e.target.value);select('')}}>{paths.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select></label>
     <label>关联节点<select value={nodeId} onChange={e=>select(e.target.value)}><option value="">选择节点</option>{path?.nodes.map(n=><option key={n.id} value={n.id}>{n.title}</option>)}</select></label>
    </>}
    <section><button disabled={saving} onClick={()=>{note('');setMode('')}}>取消</button><button disabled={saving||(mode==='rename'?(!title.trim()||title.trim()===rec.title):!nodeId)} onClick={save}>{mode==='rename'?'保存标题':'确认关联'}</button></section>
   </div>:<section>
    <button onClick={()=>{edit(rec.title);setMode('rename');note('')}} disabled={/\[(本机路径|已隐藏)\]/.test(rec.title)}>重命名</button>
    <button onClick={run(()=>go('timer'))}>{minutes===null?'学习计时':'学习 '+minutes+' 分钟'}</button>
    <button onClick={()=>load(false)}>打开所属学习路径</button>
    <button onClick={()=>load(true)}>将会话关联到路径</button>
    {rec.plan&&<button onClick={run(plan.show)}>知识依赖图</button>}
    <button onClick={run(find)}>在会话内查找</button><button onClick={run(tail)}>回到底部</button>
    <div onClick={close}><DrawButton place="menu"/></div>
    {Object.entries({mastery:'掌握等级',paths:'学习路径',graph:'知识图谱',flash:'闪卡与错题',usage:'用量',folders:'文件夹',agents:'后台任务'}).map(([k,v])=><button key={k} onClick={run(()=>go(k))}>{v}</button>)}
   </section>}
  </dialog>
 </div>
}
