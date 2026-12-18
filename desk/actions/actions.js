function LHQuickKey(e,layers,manager){
 if(!e.ctrlKey||!e.shiftKey||e.altKey||e.metaKey||e.key?.toLowerCase()!=="k"||e.defaultPrevented||e.repeat||e.isComposing||e.keyCode===229||e.getModifierState?.("AltGraph"))return;
 if((0,O.f3A)(e)||e.target?.closest?.('[role="textbox"],[role="combobox"],[contenteditable="true"]')||!layers||layers.getTopLayer())return;
 const bindings=(0,O.U6B)();
 if(manager?.getSnapshot().plugins.some(p=>p.info.enabled&&p.phase==="active"&&p.shortcuts?.some(x=>(bindings[(0,O.nvK)(p.info.id,x.actionId)]??x.shortcut.defaultBinding)==="mod+shift+k")))return;
 const trigger=document.querySelector('aside[aria-hidden="false"] button[data-lha-open]');
 if(trigger&&layers.isElementEligible(trigger)&&!trigger.disabled&&trigger.getClientRects().length){e.preventDefault();trigger.click()}
}
function LHQuickActions({chats,visible}){
 const h=i.createElement, anchor=i.useRef(null), input=i.useRef(null), pending=i.useRef(null), composing=i.useRef(false), id=i.useId();
 const [items,list]=i.useState(null), [query,search]=i.useState(""), [pos,select]=i.useState(0), [error,warn]=i.useState("");
 const layers=(0,z.km)();
 const [mounted,mount]=i.useState(false);
 i.useEffect(()=>mount(true),[]);
 function available(node){
   return node?.isConnected&&!node.matches(":disabled")&&!node.closest('[hidden],[inert],[aria-hidden=true],[aria-disabled=true],[aria-busy=true]')&&node.getClientRects().length&&node.checkVisibility({opacityProperty:true,visibilityProperty:true})&&getComputedStyle(node).pointerEvents!=="none"
 }
 function collect(){
   const aside=anchor.current?.closest("aside");
   if(!visible||!aside||!available(anchor.current))return [];
   const rows=[];
   function add(target,name,group,aliases=""){
     if(available(target))rows.push({target,name,group,aliases,identity:[target.dataset.sessionId,target.dataset.pluginAction,target.dataset.lhaCommand,target.dataset.testid].join("|")})
   }
   const get=selector=>aside.querySelector(selector);
   add(get("button.lht-open"),"今日学习","学习","专注 复习 回忆 today");
   add(get('button[data-testid="new-session"]'),"新建教学","学习","上课 新课 teach");
   add(get('button[data-testid="new-session-practice"]'),"新建练习","学习","做题 刷题 practice");
   add(get('button[data-testid="settings-entry"]'),"设置","偏好","外观 主题 插件 模型 settings");
   const tools=[
     ["flashcards/open-sidebar","open","闪卡","错题 单词 复习 flashcards"],
     ["learning-path/paths-sidebar","open-paths","学习路径","路径图 paths"],
     ["learnharness-mastery/sidebar-open","open","知识掌握","掌握度 mastery"],
     ["activity-heatmap/sidebar-open","open","学习热力图","活动 日历 heatmap"],
     ["usage-tracker/usage-sidebar","open-usage","用量","统计 usage"]
   ];
   for(const [key,command,name,aliases] of tools){
     const node=get('[data-testid="sidebar-actions"] button[data-plugin-action="'+key+'"][data-lha-command="'+command+'"]');
     add(node,name,"工具",aliases)
   }
   const sessions=new Map((chats||[]).map(c=>[c.id,c]));
   for(const node of aside.querySelectorAll('button[data-session-id]:is([data-testid=session-row],[data-testid=session-row-kbd])')){
     const c=sessions.get(node.dataset.sessionId);
     if(c&&/^[\w-]+$/.test(c.id)&&typeof c.title==="string"&&c.title.trim())add(node,c.title,c.kind==="practice"?"练习":"教学","会话 历史 课程 "+(c.pendingQuestion||c.pendingProblem?"待答":""))
   }
   return rows
 }
 function open(message=""){
   composing.current=false;search("");select(0);warn(message);list(collect())
 }
 function close(){list(null);return "closed"}
 function recover(){
   if(!visible||!anchor.current?.isConnected)return;
   warn("入口已变化，请重新选择。");list(collect());select(0)
 }
 function run(row){
   if(!row||pending.current||composing.current)return;
   pending.current=row;close()
 }
 i.useEffect(()=>{
   if(items||!pending.current)return;
   const row=pending.current;pending.current=null;
   if(layers.getTopLayer())return;
   const live=collect().find(x=>x.target===row.target&&x.identity===row.identity&&x.name===row.name);
   if(!live){recover();return}
   live.target.click()
 },[items]);
 i.useEffect(()=>{if(!visible){pending.current=null;close()}},[visible]);
 const norm=s=>s.normalize("NFKC").toLowerCase().replace(/\s+/g,"");
 const terms=query.trim().split(/\s+/).map(norm);
 const matches=(items||[]).filter(x=>{const key=norm(x.name+" "+x.group+" "+x.aliases);return terms.every(t=>key.includes(t))});
 const chosen=matches[pos],listId=id+"-rows";
 i.useEffect(()=>{if(items)document.getElementById(id+"-"+pos)?.scrollIntoView({block:"nearest"})},[pos,query,items]);
 function keys(e){
   if(composing.current||e.nativeEvent.isComposing||e.keyCode===229){e.stopPropagation();return}
   if(e.ctrlKey||e.altKey||e.metaKey||e.shiftKey)return;
   if(["ArrowDown","ArrowUp","Enter"].includes(e.key)){
     e.preventDefault();e.stopPropagation();
     if(!matches.length)return;
     if(e.key==="Enter"){if(!e.repeat)run(chosen)}
     else select((pos+(e.key==="ArrowDown"?1:-1)+matches.length)%matches.length)
   }
 }
 if(!mounted)return null;
 const span=(className,value)=>h("span",{className},value);
 return h(i.Fragment,null,h("style",null,/*CSS*/),
 h("button",{ref:anchor,type:"button","data-lha-open":"","aria-haspopup":"dialog","aria-label":"快速查找",title:"快速查找  Ctrl+Shift+K",tabIndex:visible?0:-1,className:"lha-trigger",onClick:()=>open()},"快找"),
 items&&h(b.N,{open:true,onClose:close,initialFocusRef:input,"aria-label":"快速查找",backdropProps:{className:"lha-shade"},frame:h("div",{className:"lha-panel lh-no-drag",onClick:e=>e.stopPropagation()})},
 h("header",null,h("svg",{width:20,height:20,fill:"none",stroke:"currentColor",strokeWidth:1.8,viewBox:"0 0 24 24","aria-hidden":true},h("circle",{cx:10,cy:10,r:7}),h("path",{d:"m15 15 6 6"})),
 h("input",{ref:input,role:"combobox","aria-label":"搜索会话和操作",placeholder:"找会话、学习工具或设置",autoComplete:"off",spellCheck:false,"aria-expanded":true,"aria-controls":listId,"aria-activedescendant":chosen?id+"-"+pos:undefined,value:query,onChange:e=>{search(e.target.value);select(0);warn("")},onCompositionStart:()=>composing.current=true,onCompositionEnd:()=>composing.current=false,onKeyDown:keys}),
 h("button",{type:"button",onClick:close,"aria-label":"关闭快速查找"},"Esc")),
 error&&h("p",{role:"alert"},error),
 h("div",{role:"listbox",id:listId,"aria-label":"可用入口"},matches.length?matches.map((x,k)=>h("div",{id:id+"-"+k,role:"option","aria-selected":k===pos,key:k,title:x.name,onMouseDown:e=>e.preventDefault(),onClick:()=>run(x)},span("lha-group",x.group),span("lha-name",x.name),k===pos&&span("lha-return","↵"))):h("p",null,"没有匹配项，换个关键词或检查侧栏筛选。")),
 h("footer",null,span("","当前侧栏 · "+matches.length+" 项"),span("","↑ ↓ 选择　↵ 打开"))))
}

