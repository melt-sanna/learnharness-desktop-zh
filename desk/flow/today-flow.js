 const flowTrigger=i.useRef(null),flowPending=i.useRef(null),flowLayers=(0,z.km)();
 const [links,setLinks]=state([]);
 const {snapshot:flowSnapshot}=(0,U.qw)();
 const courseKey=i.useMemo(()=>path.startsWith("/chat/")?path:path+"|"+((chats||[]).reduce((best,c)=>c?.title?.trim()&&(!best||c.updatedAt>best.updatedAt)?c:best,null)?.id||""),[path,chats]);
 const courseRef=i.useRef(courseKey);
 i.useLayoutEffect(()=>{
   if(courseRef.current===courseKey)return;
   courseRef.current=courseKey;
   ask(false);defer(false);reveal(false);say("");
 },[courseKey]);
 function flowTools(refresh=false){
   const sidebar=flowTrigger.current?.closest("aside");
   if(!visible||!sidebar)return [];
   return [["activity-heatmap","sidebar-open","heatmap","每日回顾"],["flashcards","open-sidebar","library","闪卡复习"]].flatMap(([plugin,placement,view,name])=>{
     const record=flowSnapshot.plugins.find(p=>p.info.id===plugin);
     if(!record?.info.enabled||record.phase!=="active"||record.info.origin==="community"&&(!flowSnapshot.communityEnabled||flowSnapshot.communityChanging))return [];
     const node=sidebar.querySelector('[data-testid="sidebar-actions"] button[data-plugin-action="'+plugin+'/'+placement+'"][data-lha-command="open"]');
     if(!node||node.matches(":disabled")||node.closest('[hidden],[inert],[aria-busy=true],[aria-disabled=true]')||node.closest(refresh?'[aria-hidden=true]:not([data-aria-hidden=true])':'[aria-hidden=true]')||!node.getClientRects().length||!node.checkVisibility({opacityProperty:true,visibilityProperty:true})||getComputedStyle(node).pointerEvents==="none")return [];
     return [{node,name,url:"/plugins/"+plugin+"/"+view}]
   })
 }
 function flowOpen(){
   if(day!==today())reset();
   setLinks(flowTools());show(true)
 }
 function flowGo(link){
   if(path!==link.url)flowPending.current=link;
   close()
 }
 i.useEffect(()=>{
   if(open){
     const root=flowTrigger.current?.closest("aside")?.querySelector('[data-testid="sidebar-actions"]');
     if(!root)return;
     function refresh(){
       const rows=flowTools(true);
       setLinks(old=>old.length===rows.length&&old.every((x,k)=>x.node===rows[k].node&&x.url===rows[k].url)?old:rows)
     }
     refresh();
     const watcher=new MutationObserver(refresh);
     watcher.observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:["class","style","hidden","inert","disabled","aria-disabled","aria-hidden","aria-busy","data-plugin-action","data-lha-command"]});
     return ()=>watcher.disconnect()
   }
   const link=flowPending.current;flowPending.current=null;
   if(!link||!visible||flowLayers.getTopLayer()||path===link.url)return;
   if(flowTools().some(x=>x.node===link.node&&x.url===link.url))link.node.click();
   else{flowOpen();say("入口已变化，请重新选择。")}
 },[open,visible,flowSnapshot.plugins,flowSnapshot.communityEnabled,flowSnapshot.communityChanging]);

