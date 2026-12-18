 const search=i.useRef(null),list=i.useRef(null),[query,change]=i.useState(""),[active,select]=i.useState(0);
 const [mark,remember]=i.useState(null),[note,say]=i.useState("");
 const key=chatId?"lh.read.place.v1."+chatId:null;
 const norm=v=>v.normalize("NFKC").toLowerCase().replace(/\s+/g," ").trim();
 const needle=norm(query),matches=needle?items.filter(row=>norm(row.text).includes(needle)):items;
 function preview(text){
  const pos=needle?norm(text).indexOf(needle):-1;
  return pos>12?"…"+text.slice(pos-8):text
 }
 function filter(value){change(value);select(0);if(list.current)list.current.scrollTop=0}
 function clear(){filter("");search.current?.focus({preventScroll:true})}
 function keys(e){
  if(e.nativeEvent.isComposing||e.keyCode===229||e.ctrlKey||e.altKey||e.metaKey)return;
  if(e.key==="Escape"&&query){e.preventDefault();e.stopPropagation();clear();return}
  if(!["ArrowDown","ArrowUp","Enter"].includes(e.key))return;
  e.preventDefault();e.stopPropagation();
  if(!matches.length)return;
  if(e.key==="Enter"){go(matches[active].el);return}
  const next=(active+(e.key==="ArrowDown"?1:-1)+matches.length)%matches.length;
  select(next);
  list.current?.children[next]?.scrollIntoView({block:"nearest"});
 }
 function nodes(){
  const view=scrollContextRef.current?.scrollRef.current;
  return view?[...view.querySelectorAll(".lh-transcript-column [data-lh-place]")].filter(el=>el.dataset.lhPlace&&el.getClientRects().length):[];
 }
 function save(){
  const view=scrollContextRef.current?.scrollRef.current,rect=view?.getBoundingClientRect();
  const el=nodes().find(node=>{const b=node.getBoundingClientRect();return b.bottom>rect.top+1&&b.top<rect.bottom});
  if(!el){say("当前画面没有可标记的消息");return}
  const value={id:el.dataset.lhPlace,offset:rect.top-el.getBoundingClientRect().top};
  remember(value);
  try{sessionStorage.setItem(key,JSON.stringify(value));say("已记住此处 · 本窗口有效")}catch{say("存储不可用，仅本次打开课程有效")}
 }
 function restore(){
  const el=nodes().find(node=>node.dataset.lhPlace===mark.id),ctx=scrollContextRef.current;
  if(!el||!scopeRef.current?.contains(el)){say("未找到原消息，加载后可重试");return}
  panel.current.hidePopover();
  const view=ctx.scrollRef.current;
  ctx.stopScroll();
  const rect=el.getBoundingClientRect();
  view.scrollTo({top:view.scrollTop+rect.top-view.getBoundingClientRect().top+Math.min(rect.height-1,Math.max(-view.clientHeight+1,mark.offset)),behavior:"instant"});
 }
 function forget(){
  try{sessionStorage.removeItem(key)}catch{say("存储不可用，暂时无法移除");return}
  remember(null);say("已移除阅读位置")
 }
 function prepare(){
  filter("");say("");
  try{const value=key&&JSON.parse(sessionStorage.getItem(key));if(!mark&&value&&typeof value.id==="string"&&value.id&&Number.isFinite(value.offset))remember(value)}catch{}
  requestAnimationFrame(()=>{if(panel.current?.matches(":popover-open"))search.current?.focus({preventScroll:true})})
 }
 const action="shrink-0 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground";
 const controls=(0,r.jsxs)(i.Fragment,{children:[
  (0,r.jsxs)("div",{className:"flex items-center gap-1 px-2 py-1",children:[
   (0,r.jsx)("input",{ref:search,value:query,onChange:e=>filter(e.target.value),onKeyDown:keys,"aria-label":"搜索本课目录",placeholder:"搜题干或标题 · ↑↓ 选择，回车跳转",className:"lh-input min-w-0 flex-1 bg-transparent text-sm outline-none",spellCheck:false}),
   query&&(0,r.jsx)("button",{type:"button",className:action,onClick:clear,children:"清空"})
  ]}),
  key&&(0,r.jsxs)("div",{className:"flex items-center gap-1",children:[
   (0,r.jsx)("button",{type:"button",className:action,onClick:save,children:"记住此处"}),
   mark&&(0,r.jsx)("button",{type:"button",className:action,onClick:restore,children:"回到标记"}),
   mark&&(0,r.jsx)("button",{type:"button",className:action,onClick:forget,children:"移除标记"})
  ]}),
  note&&(0,r.jsx)("div",{role:"status",className:"px-2 py-1 text-xs text-muted-foreground",children:note})
 ]});
