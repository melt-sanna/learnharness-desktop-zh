// One view of the native ledger, shared by the calendar and both timer actions.
function useStudyFocus(i,manager,mode,open,refreshKey){
 const [reviews,mark]=i.useState(0),[guide,reveal]=i.useState(false);
 const day=i.useRef(new Date().toDateString());
 const [reading,display]=i.useState(null),[minutes,select]=i.useState(10),api=i.useRef(null),show=i.useRef(null);
 const enabled=Boolean(LHStudyPlugin(manager));
 show.current=()=>open("focus");
 i.useEffect(()=>{
  display(null);
  if(!enabled)return;
  const bridge=LHStudyController(manager,display,()=>show.current());
  api.current=bridge;
  return ()=>{api.current=null;bridge.dispose()};
 },[manager,enabled]);
 i.useEffect(()=>{api.current?.watch(mode)},[manager,enabled,mode,refreshKey]);
 function reset(){day.current=new Date().toDateString();mark(0);reveal(false)}
 function tick(){if(day.current!==new Date().toDateString())reset()}
 function dayTotal(date){
  if(!enabled)return null;
  const a=reading?.reading;
  const text=a?LHStudyPretty(a.span(...LHStudyPeriod(date.getTime()))):reading?.failed?"暂不可用":"读取中…";
  return i.createElement("p",{"data-testid":"day-study-total",className:"text-sm",style:{fontVariantNumeric:"tabular-nums"}},"学习计时 "+text);
 }
 function panel(button,close){
  const h=i.createElement, v=reading?.v,goal=reading?.goal;
  const small={className:"text-xs text-muted-foreground",style:{lineHeight:1.65}};
  if(!enabled)return h("p",small,"安装并启用 Study Timer 0.1.0 后，可在这里设专注目标。回忆练习随时可用。");
  if(reading?.failed)return h("div",{role:"status"},"计时状态待核对。",button("重新同步",()=>api.current?.refresh(),{"data-testid":"focus-retry"}));
  if(!v)return h("p",{role:"status"},"正在同步学习计时…");
  const busy=reading.busy,rest=v.phase==="休息中",paused=v.phase==="已暂停";
  const cmd=(name,text,extra={})=>button(text,()=>api.current?.command(name,minutes),{
   "data-testid":"focus-"+name,disabled:busy||rest,style:{fontWeight:550,fontSize:14,padding:"7px 14px",borderRadius:8,
    background:name==="end"?"transparent":"var(--foreground)",color:name==="end"?"inherit":"var(--background)"},...extra});
  function details(){
   const action=LHStudyPlugin(manager)?.actions.find(x=>x.id==="open-panel");
   if(!action||busy)return;
   close();
   void manager.runAction("study-timer",action,{placement:"sidebar",surface:"sidebar"});
  }
  const line={style:{display:"flex",gap:6,flexWrap:"wrap",alignItems:"center"}};
  const phase=goal?v.phase:reading.completed?"目标已完成 · "+(v.phase==="已完成"?"学习计时":v.phase):v.phase;
  return h("section",{className:"grid gap-3",style:{borderBottom:"1px solid var(--border)",padding:"6px 0 14px"}},
   h("div",{style:{...line.style,justifyContent:"space-between"}},
    h("span",{className:"text-sm",role:"status"},phase),
    button("计时器与历史",details,{"data-testid":"study-history",disabled:busy,className:"text-xs underline underline-offset-4"})),
   h("div",{style:{display:"flex",alignItems:"end",justifyContent:"space-between",gap:10,flexWrap:"wrap",fontVariantNumeric:"tabular-nums"}},
    h("div",null,h("span",{...small,style:{...small.style,display:"block"}},goal?"本次专注还剩":"本次专注目标"),
     h("strong",{"data-testid":"focus-remain",style:{fontSize:40,fontWeight:510,lineHeight:1.2}},goal?v.left:LHStudyPretty(minutes*60000))),
    h("span",{"data-testid":"study-today",className:"text-sm",style:{paddingBlock:5}},"今日已学 "+v.today)),
   goal&&h("div",{role:"progressbar","aria-valuenow":Math.round(v.portion*100),"aria-label":"本次专注进度",style:{height:4,overflow:"hidden",borderRadius:3,background:"color-mix(in srgb,currentColor 12%,transparent)"}},
    h("div",{style:{width:(100*v.portion)+"%",height:"100%",background:"var(--lh-accent,currentColor)"}})),
   h("div",line,...(!goal?[5,10,25].map(m=>button(m+" 分钟",()=>select(m),{key:m,"aria-pressed":minutes===m,disabled:busy,style:{borderRadius:7,padding:"5px 10px",boxShadow:m===minutes?"inset 0 0 0 1px currentColor":"none"}})):[]),
    !goal&&cmd("start",paused?"继续并开始专注":"开始专注"),
    !goal&&!rest&&(paused?cmd("resume","恢复计时",{style:{fontSize:13}}):cmd("pause","暂停计时",{style:{fontSize:13}})),
    goal&&(paused?cmd("resume","继续"):cmd("pause",v.pending?"确认并暂停":"暂停")),
    goal&&cmd("end","结束专注")),
   h("p",small,rest?"休息不计入学习时间。可在计时器里结束休息。":v.pending?"已到目标时长，等待计时器确认本段活动。":goal?"暂停和休息不计时。结束专注会暂停计时器，已学时间保留。":"只累计计时器记录的有效学习。离开窗口或长时间未操作，进度按原计时器结算。"));
 }
 function content(button,close){
  const h=i.createElement;
  return h("section",{"data-testid":"focus-panel",className:"grid gap-3 py-3"},
   panel(button,close),
   h("h2",{className:"font-medium",style:{paddingTop:5}},"合上笔记，回忆一下"),
   h("p",{className:"text-sm"},guide?"可以这样开头：「我原来以为……，现在知道……，因为……」":"用自己的话说出一个要点，再举个例子。"),
   h("div",{style:{display:"flex",flexWrap:"wrap",gap:8,fontSize:14}},
    button("已完成回忆",()=>{tick();mark(x=>x+1);reveal(false)},{style:{border:"1px solid var(--border)",padding:"6px 12px"}}),
    button(guide?"收起提示":"给我提示",()=>reveal(!guide)),
    button("稍后回忆",close)),
   h("div",{className:"text-xs text-muted-foreground",style:{display:"flex",alignItems:"center",flexWrap:"wrap",gap:5}},
    h("span",{role:"status"},"今天完成 "+reviews+" 次回忆"),h("span",null,"· 仅保留本页记录"),
    reviews?button("清除进度",reset):null));
 }
 return {content,dayTotal,tick,label:enabled?"专注与回忆":"回忆"};
}

// The app and any active plugin get first refusal. Do not claim keystrokes
// during editing, IME composition, modal interaction, or key auto-repeat.
function useCourseShortcut(i,layers,manager,open){
 i.useEffect(()=>{
  function handle(e){
   if(e.defaultPrevented||e.repeat||e.isComposing||e.keyCode===229||e.altKey||e.metaKey||
      !e.ctrlKey||!e.shiftKey||e.key?.toLowerCase()!=="k"||e.getModifierState?.("AltGraph"))return;
   const edit='input,textarea,select,[role="textbox"],[role="combobox"],[role="searchbox"],[contenteditable]:not([contenteditable="false"])';
   if(e.target?.closest?.(edit)||document.activeElement?.closest?.(edit)||document.querySelector('dialog[open],:popover-open,[role="dialog"][aria-modal="true"]'))return;
   if(!layers||layers.getTopLayer()||layers.getActiveModal())return;
   if(manager?.getSnapshot().plugins.some(p=>p.phase==="active"&&p.shortcuts?.some(item=>item.shortcut?.defaultBinding==="mod+shift+k")))return;
   e.preventDefault();open("find");
  }
  window.addEventListener("keydown",handle);
  return ()=>window.removeEventListener("keydown",handle);
 },[layers,manager,open]);
}
