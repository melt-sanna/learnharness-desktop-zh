const assert=require('node:assert/strict')
function sub(s,a,b){assert.equal(s.split(a).length,2,a);return s.replace(a,()=>b)}
function goalGap({studyMs,goalMinutes}){
 if(!goalMinutes)return '未设置每日目标'
 const left=goalMinutes*MINUTE-studyMs
 if(left<=0)return '今日已达标'
 const minutes=Math.ceil(left/MINUTE),hours=Math.floor(minutes/60)
 return '距目标还差 '+(left<MINUTE?'不到 1 分钟':(hours?hours+' 小时 ':'')+(minutes%60?minutes%60+' 分钟':'')).trim()
}
function timer(s){
 s=sub(s,'function todayLine(summary) {',goalGap.toString()+'\nfunction todayLine(summary) {')
 s=sub(s,'root.append(clock, caption, line, today, actions);', 'const remaining=element(doc,"p","st-sub");root.append(clock, caption, line, today, remaining, actions);')
 s=sub(s,'setText(clock, view ?', 'setShown(remaining,false);setText(clock, view ?')
 s=sub(s,'setText(today, todayLine(client.summary()));','const summary=client.summary();setText(today,todayLine(summary));if(summary&&!container.classList.contains("st-page-status")){setText(remaining,goalGap(summary.today));setShown(remaining,true)}')
 s=sub(s,'setShown(todayGoal, goalMinutes > 0);','setShown(todayGoal,true);')
 s=sub(s,'setText(todayGoal, goalMinutes > 0 ? `of ${formatDuration(goalMinutes * MINUTE)} goal` : "");','setText(todayGoal,(goalMinutes?"目标 "+goalMinutes+" 分钟 · ":"")+goalGap(summary.today));')
 return sub(s,'Math.round(Math.min(1, studyMs / (goalMinutes * MINUTE)) * 100) / 100','Math.min(1, studyMs / (goalMinutes * MINUTE))')
}
function focusUsage(section,table,report,signal){
 const rows=report.breakdown,trs=Array.from(table.tBodies[0].rows)
 if(rows.length!==trs.length||!rows.length)return
 const bar=el('div',{style:'display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;margin:8px 0;font-size:12px;overflow-wrap:anywhere',attrs:{'aria-label':'明细定位',role:'group'}})
 const missing=rows.flatMap((row,i)=>row.costUsd===null&&row.tokens>0?[i]:[])
 let last=null
 function reveal(index){
  if(last){last.style.outline='';last.style.outlineOffset=''}
  last=trs[index]
  last.style.outline='2px solid var(--primary,currentColor)'
  last.style.outlineOffset='-2px'
  last.tabIndex=-1
  last.focus({preventScroll:true})
  last.scrollIntoView({block:'nearest',inline:'nearest'})
 }
 function jump(text,click){
  const button=el('button',{type:'button',className:'ut-link-btn',text,style:'max-width:100%;text-align:left;white-space:normal;overflow-wrap:anywhere'})
  on(button,'click',click,signal)
  bar.append(button)
  return button
 }
 const priced=report.query.metric==='cost'
 const key=priced?'costUsd':'tokens'
 const peak=rows.reduce((top,row,i)=>Number.isFinite(row[key])&&row[key]>0&&(top<0||row[key]>rows[top][key])?i:top,-1)
 if(peak>=0){
  const row=rows[peak],value=priced?formatUsd(row.costUsd,{approx:row.approxCost}):formatTokens(row.tokens)+' tokens'
  const name=report.query.breakdown==='day'&&row.at!==undefined?formatTableDate(row.at,report.bucket):row.label
  jump((priced?'已显示最高估算费用':'已显示最高用量')+' · '+value+' → 第 '+(peak+1)+' 行',()=>reveal(peak)).title=name||''
 }
 if(report.total.unpricedEvents>0){
  const info=report.settings.showApiEquivalent?' 条未计价，费用合计可能偏低':' 条费用隐藏或缺价，合计可能不完整'
  bar.append(el('span',{className:'ut-muted',text:formatInt(report.total.unpricedEvents)+info}))
 }
 if(missing.length){
  let current=-1
  const b=jump('定位无费用数据行（'+missing.length+'）',()=>{
   current=(current+1)%missing.length
   reveal(missing[current])
   b.textContent='无费用数据 '+(current+1)+'/'+missing.length+(missing.length>1?' · 下一行':' · 再次定位')
  })
 }
 if(bar.childElementCount)section.append(bar)
}
function usage(s){
 return sub(s,'tableWrap.appendChild(table),section.appendChild(tableWrap)','tableWrap.appendChild(table),focusUsage(section,table,report,localSignal),section.appendChild(tableWrap)')+'\n'+focusUsage.toString()+'\n'
}
function deskState(item,abort){
 if(abort==='failed'||item.setupNeeded)return '需处理'
 if(abort==='pending')return '停止中'
 return ['queued','waiting'].includes(item.phase)?'等待中':'运行中'
}
function deskFilter(items,states,filter,setFilter){
 const labels=['全部','运行中','等待中','需处理','停止中']
 const buttons=labels.map(label=>{
  const count=label==='全部'?items.length:items.filter(item=>deskState(item,states[item.id])===label).length
  if(!count&&filter!==label)return null
  return (0,r.jsx)('button',{type:'button','aria-pressed':filter===label,className:'rounded-md px-2 py-1 text-xs '+(filter===label?'bg-accent text-card-foreground':'text-muted-foreground hover:bg-accent'),onClick:()=>setFilter(label),children:label+' '+count},label)
 })
 return (0,r.jsx)('div',{role:'group','aria-label':'任务状态',className:'mb-1 flex flex-wrap gap-1',children:buttons})
}
function deskSource(item,state){
 return (0,r.jsxs)('div',{className:'mt-1 flex items-center gap-2 text-muted-foreground',children:[
 (0,r.jsx)('span',{children:state}),
 item.sessionId&&(0,r.jsx)('a',{href:'/chat/'+encodeURIComponent(item.sessionId),className:'ml-auto text-primary hover:underline','aria-label':'打开来源会话 '+item.title,children:'来源会话 →'})
 ]})
}
const start='61518:(e,t,n)=>{n.d(t,{ActivityProvider:()=>b',end=',61650:(e,t,n)=>'
function activity(s){const a=s.indexOf(start),b=s.indexOf(end,a);assert(a>=0&&b>a);return s.slice(a,b)}
function transform(s){
 const original=activity(s)
 assert.equal(sha(original),'1d8905e6b3485870498949db2e7bd782e6978bd4df3eb2830d60f1dfaf2b1b86')
 let m=sub(original,'function k({feed:e}){',[deskState,deskFilter,deskSource].join('\n')+'\nfunction k({feed:e}){')
 m=sub(m,'process:"plugin-worker",jobKind:', 'process:"plugin-worker",phase:n.status,jobKind:')
 m=sub(m,'process:"job",jobKind:', 'process:"job",setupNeeded:!!((0,f.vJV)(e.error)||(0,f.PvN)(e.error)),jobKind:')
 m=sub(m,'return(0,r.jsxs)("section",{"data-testid":"activity-section"', 'const [filter,setFilter]=(0,i.useState)("全部"),shown=a.filter(item=>filter==="全部"||deskState(item,d[item.id])===filter);return(0,r.jsxs)("section",{"data-testid":"activity-section"')
 m=sub(m,'a.length>0&&(0,r.jsx)("div",{className:"flex max-h-[40dvh]', 'a.length>0&&(a.length>1||filter!=="全部")&&deskFilter(a,d,filter,setFilter),a.length>0&&!shown.length&&(0,r.jsx)("button",{type:"button",className:"text-xs text-primary",onClick:()=>setFilter("全部"),children:"当前状态无任务，显示全部"}),a.length>0&&(0,r.jsx)("div",{className:"flex max-h-[40dvh]')
 m=sub(m,'children:a.map(e=>(0,r.jsx)(j,{blob:e','children:shown.map(e=>(0,r.jsx)(j,{blob:e')
 m=sub(m,'n&&(0,r.jsxs)("div",{"data-testid":"activity-blob-detail"','deskSource(e,deskState(e,s)),n&&(0,r.jsxs)("div",{"data-testid":"activity-blob-detail"')
 m=sub(m,',e.sessionId&&(0,r.jsx)("a",{href:`/chat/${encodeURIComponent(e.sessionId)}`,className:"text-primary hover:underline",children:"打开会话 →"})','')
 return sub(s,original,m)
}
module.exports={timer,usage,transform}
const sha=s=>require('node:crypto').createHash('sha256').update(s).digest('hex')
