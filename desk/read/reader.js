function LHReadingIndex({scopeRef,scrollContextRef}){
 const id=i.useId(),panel=i.useRef(null),[items,setItems]=i.useState([]);
 function open(event){
  const button=event.currentTarget,box=panel.current;
  if(!box||box.matches(":popover-open"))return;
  const root=scopeRef.current?.querySelector(".lh-transcript-column[data-session-find-root]");
  const rows=[];
  for(const el of root?.querySelectorAll('[data-testid="user-message"],[data-testid="answered-card"],[data-testid="plugin-question-answered"],.lh-source-passage :is(h1,h2,h3,h4,h5,h6)')||[]){
   if(el.closest('[hidden],[aria-hidden="true"],[data-session-find-exclude],pre')||!el.getClientRects().length)continue;
   const kind=el.dataset.testid;
   const src=kind==="user-message"?el.querySelector(".lh-prose"):kind==="answered-card"?el.querySelector(".mb-3.font-medium"):el;
   const text=src?.textContent.replace(/\s+/g," ").trim().slice(0,120);
   rows.push({el,tag:!kind?"讲解":kind==="user-message"?"你":"题目",text:text||(kind==="user-message"?"图片消息":"课堂题目")});
  }
  const pos=button.getBoundingClientRect();
  box.style.top=Math.round(pos.bottom+6)+"px";
  box.style.right=Math.max(8,Math.min(innerWidth-pos.right,innerWidth-364))+"px";
  box.scrollTop=0;
  setItems(rows);
 }
 function go(el){
  panel.current.hidePopover();
  const scope=scopeRef.current,ctx=scrollContextRef.current;
  if(scope?.contains(el)&&ctx?.scrollRef.current?.contains(el)&&el.getClientRects().length)nR(el,scope,ctx);
 }
 return (0,r.jsxs)(i.Fragment,{children:[
  (0,r.jsx)("button",{type:"button",popoverTarget:id,onClick:open,title:"本课目录 · 提问、已答题目与讲解标题",className:"lh-no-drag shrink-0 cursor-pointer rounded-full border border-border/80 px-2 py-0.5 text-xs font-medium text-muted-foreground hover:border-border hover:text-foreground",children:"目录"}),
  (0,r.jsxs)("nav",{id,ref:panel,popover:"auto","aria-label":"本课目录",onToggle:e=>{if(!e.currentTarget.matches(":popover-open"))setItems([])},className:"lh-no-drag rounded-xl border border-border bg-card p-2 font-ui text-foreground shadow-lg",style:{position:"fixed",margin:0,left:"auto",bottom:"auto",width:"min(348px, 94vw)",maxHeight:"60vh",overflowY:"auto",overscrollBehavior:"contain"},children:[
   (0,r.jsx)("div",{className:"px-2 py-1 text-xs text-muted-foreground",children:items.length?"本课目录 · "+items.length:"暂无提问、已答题目或讲解标题"}),
   items.map(({el,tag,text},k)=>(0,r.jsxs)("button",{type:"button",title:text,className:"flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-left text-sm hover:bg-accent",onClick:()=>go(el),children:[
    (0,r.jsx)("span",{className:"shrink-0 text-xs tabular-nums text-muted-foreground",children:(k+1)+" · "+tag}),
    (0,r.jsx)("span",{className:"truncate",children:text})]},k))
  ]})
 ]})
}
