const lhIds=(0,x.useMemo)(()=>t.trim()?[...lhVisible].filter(id=>!id.startsWith("arg_")):[],[lhVisible,t]);
const [lhCursor,lhSet]=(0,x.useState)(null);
const lhAt=lhCursor?.query===t?lhIds.indexOf(lhCursor.id):-1;
function lhMove(step){
 if(!lhIds.length)return;
 const index=lhAt<0?(step<0?lhIds.length-1:0):(lhAt+step+lhIds.length)%lhIds.length;
 const id=lhIds[index];
 if(lhMap.current?.lhNavigate(id))lhSet({id,query:t})
}
function lhKey(ev){
 if(ev.nativeEvent.isComposing||ev.keyCode===229||ev.altKey||ev.metaKey||ev.ctrlKey||ev.key!=="Enter")return;
 ev.preventDefault();ev.stopPropagation();lhMove(ev.shiftKey?-1:1)
}
const lhButton=(label,action,title=label)=>(0,f.jsx)("button",{type:"button",className:"shrink-0 rounded-md px-1.5 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground",title,"aria-label":title,onClick:action,children:label});
const lhTools=(0,f.jsxs)("div",{className:"flex flex-wrap items-center justify-end gap-1",children:[
 !!lhIds.length&&(0,f.jsx)("span",{className:"mr-auto text-xs text-muted-foreground","aria-live":"polite",children:lhAt<0?lhIds.length+" 项":(lhAt+1)+"/"+lhIds.length}),
 !!lhIds.length&&lhButton("上个",()=>lhMove(-1),"上个匹配节点（Shift+Enter）"),
 !!lhIds.length&&lhButton("下个",()=>lhMove(1),"下个匹配节点（Enter）"),
 t&&lhButton("清空",()=>{lhSet(null);s("");r.current?.focus()}),
 lhButton("全图",()=>{if(lhMap.current?.lhNavigate(null))lhSet(null)},"复位全图，保留筛选")
]});
