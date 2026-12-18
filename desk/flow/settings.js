function LHFlowSettings({sections,plugins,go,content,current,loaded}){
 const h=i.createElement, [text,query]=i.useState(""),[pos,index]=i.useState(0),[target,jump]=i.useState(null),[note,status]=i.useState("");
 const id=i.useId(),ime=i.useRef(false),input=i.useRef(null);
 const choices=sections.filter(s=>!s.id.startsWith("plugin:")).map(s=>[s.id,s.label,"","分类"]);
 choices.push(...[
 ["appearance","主题","row-theme","颜色 深色 浅色 外观"],
 ["appearance","阅读字体","row-font","外观"],
 ["appearance","阅读字号","row-prose-size","文字 大小 外观"],
 ["appearance","紧凑会话列表","row-compact-session-list","历史 侧栏 外观"],
 ["appearance","会话正文宽度","row-transcript-width","阅读 行宽 外观"],
 ["appearance","自适应题目布局","row-adaptive-questions","练习 外观"],
 ["graph","知识提取","graph-row-enabled","知识图谱"],
 ["graph","图谱渲染","graph-row-rendering","知识图谱"],
 ["graph","提取分块预算","graph-row-chunk-tokens","知识图谱"],
 ["general","自动更新","row-auto-update","通用"]
 ]);
 for(const p of plugins.plugins){
   const core=p.info.origin==="core";
   if(!core&&(!plugins.communityEnabled||plugins.communityChanging||p.info.origin!=="community"))continue;
   const label=p.info.manifest?.name||p.info.id;
   const names={"flashcards":"闪卡","activity-heatmap":"每日回顾 热力图","learning-path":"学习路径","learnharness-mastery":"知识掌握","drawing-pad":"画板","usage-tracker":"用量"};
   choices.push([core?"core-plugins":"plugins",label,"plugin-"+p.info.id,(core?"内置插件":"社区插件")+" "+(names[p.info.id]||"")+" "+p.info.id+" "+LHFlowState(p)])
 }
 const norm=v=>v.normalize("NFKC").toLowerCase().trim(),terms=norm(text).split(/\s+/);
 const matches=norm(text)?choices.filter(([_,label,row,more])=>terms.every(k=>norm(label+" "+more).includes(k))):[];
 function navigate(item){
   if(!item||ime.current)return;
   query("");index(0);status("");jump(item);go(item[0])
 }
 i.useLayoutEffect(()=>{
   if(!target)return;
   const [section,label,row]=target;
   if(section!==current){jump(null);return}
   if(!section.endsWith("plugins")&&loaded===undefined)return;
   const root=content.current;
   const node=row?[...root.querySelectorAll("[data-testid]")].find(n=>n.dataset.testid===row):root;
   jump(null);
   if(!node||!node.getClientRects().length){status("此项暂不可用，请检查加载状态。");return}
   if(!row)root.scrollTop=0;
   node.scrollIntoView({block:"center",behavior:"instant"});
   if(row)node.animate([{backgroundColor:"color-mix(in srgb,var(--lh-accent) 24%,transparent)"},{backgroundColor:"transparent"}],{duration:1700});
   status("已定位到"+label)
 },[target,current,loaded]);
 i.useEffect(()=>{document.getElementById(id+"-"+pos)?.scrollIntoView({block:"nearest"})},[text,pos]);
 function keys(e){
   if(ime.current||e.nativeEvent.isComposing||e.keyCode===229){e.stopPropagation();return}
   if(e.ctrlKey||e.shiftKey||e.altKey||e.metaKey)return;
   if(e.key==="Escape"&&text){e.stopPropagation();e.preventDefault();query("");index(0);return}
   if(!text||!["ArrowUp","ArrowDown","Enter"].includes(e.key))return;
   e.preventDefault();e.stopPropagation();
   if(!matches.length)return;
   if(e.key==="Enter"){if(!e.repeat)navigate(matches[pos]);return}
   index((pos+(e.key==="ArrowUp"?-1:1)+matches.length)%matches.length)
 }
 return h("div",{className:"lhf-search"},
 h("style",null,/*STYLE*/),
 h("input",{ref:input,role:"combobox",value:text,placeholder:"查找设置或插件","aria-label":"查找设置或插件","aria-expanded":!!norm(text),"aria-controls":id,"aria-activedescendant":matches[pos]?id+"-"+pos:undefined,autoComplete:"off",onCompositionStart:()=>ime.current=true,onCompositionEnd:()=>ime.current=false,onBlur:()=>{query("");index(0);ime.current=false},onKeyDown:keys,onChange:e=>{query(e.target.value);status("");index(0)}}),
 norm(text)&&h("div",{role:"listbox",id},matches.length?matches.map(([section,label,row],k)=>h("div",{id:id+"-"+k,key:k,role:"option","aria-selected":pos===k,onMouseDown:e=>e.preventDefault(),onClick:()=>navigate(matches[k])},h("span",null,label),h("small",null,row?sections.find(s=>s.id===section)?.label:"分类"))):h("p",null,"没有匹配项，试试「字号」或「插件」。")),
 !text&&note&&h("span",{role:"status",className:note.startsWith("已")?"sr-only":"lhf-note"},note))
}
function LHFlowState(p){
 if(p.busy)return "正在保存";
 if(p.error||p.phase==="error")return "加载异常";
 if(p.phase==="loading")return "正在加载";
 return !p.info.enabled?"已停用":p.phase==="active"?"已启用 · 运行中":"已启用 · 尚未运行"
}

