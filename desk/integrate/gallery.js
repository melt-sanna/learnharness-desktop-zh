// The inspector keeps only a layout preference and reference keys for this chat.
// It deliberately has no network client and never persists message text or pixels.
const LHInspectorStyle=__INSPECTOR_CSS__;
function LHMark(name,size=17,filled=false) {
 const d={
  stack:"M4 3.5h16a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1ZM15 4v16M3 15l4-4 4 4 2-2 2 2M10 8h.1",
  dock:"M4 4h16q1 0 1 1v14q0 1-1 1H4q-1 0-1-1V5q0-1 1-1ZM14 4v16M7 12h4m-2-2 2 2-2 2",
  float:"M21 9V5a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h4M11 11h10v9H11z",
  pin:"M8 4h8l-1 2v4l3 3v2H6v-2l3-3V6ZM12 15v6",
  close:"M6 6l12 12M18 6 6 18",find:"M16 16l5 5M10.5 3a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15Z",
  locate:"M12 2v4m0 12v4M2 12h4m12 0h4M12 4a8 8 0 1 0 .01 0ZM12 10a2 2 0 1 0 .01 0Z",
  next:"M9 5l7 7-7 7",prev:"M15 5l-7 7 7 7",back:"M8 4 3 9l5 5M4 9h11a5 5 0 0 1 0 10h-3",
  plus:"M5 12h14m-7-7v14",minus:"M5 12h14",
  image:"M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2ZM3 16l5-5 7 7m-3-3 4-4 5 5M15 8h.1",
  chat:"M19 4H5Q3 4 3 6v10q0 2 2 2h2l-1 3 6-3h7q2 0 2-2V6q0-2-2-2ZM7 9h10M7 13h6",
  up:"M5 12l7-7 7 7M12 5v15",down:"M5 12l7 7 7-7M12 19V4"
 };
 return i.createElement("svg",{width:size,height:size,viewBox:"0 0 24 24","aria-hidden":true,fill:filled?"currentColor":"none",stroke:"currentColor",strokeWidth:1.65,strokeLinejoin:"round",strokeLinecap:"round"},i.createElement("path",{d:d[name]}));
}
function LHInButton(icon,name,action,extra={},label) {
 return i.createElement("button",{type:"button",title:name,"aria-label":name,onClick:action,className:"lh-in-action",...extra},icon&&LHMark(icon,17,icon==="pin"&&extra["aria-pressed"]),label);
}
function LHHighlight(el){
 if(!el?.isConnected)return;
 const opts={duration:1550,easing:"ease-out"};
 try{el.animate([{backgroundColor:"color-mix(in srgb, var(--primary) 19%, transparent)",boxShadow:"0 0 0 3px color-mix(in srgb,var(--primary) 30%,transparent)"},{backgroundColor:"transparent",boxShadow:"0 0 0 3px transparent"}],opts)}catch{}
}
function LHUseInspector(chatId,scopeRef,scrollContextRef,side) {
 const id=i.useId(),trigger=i.useRef(null),previous=i.useRef(null),waiting=i.useRef(null);
 const store=chatId?"lh.inspector.v1."+chatId:null;
 const initial=()=>({chatId,open:false,dock:false,tab:"pictures",pins:[],width:342});
 const [state,update]=i.useState(initial),[room,resize]=i.useState(0),[canBack,back]=i.useState(false),[warning,say]=i.useState("");
 const pref=state.chatId===chatId?state:initial();
 i.useEffect(()=>{
  let next=initial();
  try{
   const p=store&&JSON.parse(localStorage.getItem(store));
   if(p){
    next.dock=p.dock===true;next.open=next.dock&&p.open===true;
    if(p.tab==="remarks")next.tab=p.tab;
    if(Array.isArray(p.pins))next.pins=[...new Set(p.pins.filter(v=>typeof v==="string"&&v.length<550))].slice(0,64);
    if(Number.isFinite(p.width))next.width=Math.max(280,Math.min(p.width,624));
   }
  }catch{}
  previous.current=null;waiting.current=null;back(false);say("");update(next);
  return ()=>{waiting.current=null;previous.current=null};
 },[chatId]);
 function set(patch,save=true) {
  const next={...pref,...patch};
  update(next);
  if(store&&save)try{
    const {dock,open,width,pins,tab}=next;
    if(!dock&&!pins.length&&tab==="pictures"&&width===342)localStorage.removeItem(store);
    else localStorage.setItem(store,JSON.stringify({dock,open:dock&&open,width,pins,tab}));
  }catch{say("当前窗口可用，关闭后可能无法保留固定状态")}
 }
 i.useLayoutEffect(()=>{
  const host=scopeRef.current;
  if(!host||!pref.open)return;
  const measure=()=>resize(Math.max(0,host.clientWidth-(host.querySelector(':scope > [data-testid="side-thread-panel"]')?.offsetWidth||0)));
  const ro=new ResizeObserver(measure);ro.observe(host);measure();
  return ()=>ro.disconnect();
 },[chatId,pref.open,side?.mode]);
 i.useLayoutEffect(()=>{
  const item=waiting.current;
  if(!item||item.chatId!==chatId||side?.threadId!==item.thread)return;
  let frame, tries=0;
  function seek(){
   if(item!==waiting.current)return;
   const matches=Array.from(scopeRef.current?.querySelectorAll('[data-testid="side-thread"] [data-lh-side-id]')||[]).filter(el=>el.dataset.lhSideId===item.id);
   if(matches.length===1){
    const el=matches[0],view=el.closest("[data-side-scroll]");
    if(view){
     view.scrollTo({top:view.scrollTop+el.getBoundingClientRect().top-view.getBoundingClientRect().top-18,behavior:"instant"});
     LHHighlight(el);waiting.current=null;return;
    }
   }
   if(++tries<14)frame=requestAnimationFrame(seek);
   else {say("旁支消息暂时无法定位");waiting.current=null}
  }
  frame=requestAnimationFrame(seek);
  return ()=>cancelAnimationFrame(frame);
 },[chatId,side?.threadId,side?.messages,side?.mode,scopeRef]);
 function remember(){
   const view=scrollContextRef.current?.scrollRef.current;
   if(!view)return;
   const y=view.getBoundingClientRect().top;
   const el=Array.from(view.querySelectorAll(".lh-transcript-column [data-lh-place]")).find(el=>el.getBoundingClientRect().bottom>y+4);
   previous.current={chatId,el,offset:el?el.getBoundingClientRect().top-y:0,top:view.scrollTop};
   back(true);
 }
 function undo(){
   const snap=previous.current,ctx=scrollContextRef.current,view=ctx?.scrollRef.current;
   if(!snap||!view||snap.chatId!==chatId)return;
   ctx.stopScroll();
   const top=snap.el&&view.contains(snap.el)?view.scrollTop+snap.el.getBoundingClientRect().top-view.getBoundingClientRect().top-snap.offset:snap.top;
   view.scrollTo({top,behavior:"instant"});back(false);previous.current=null;
 }
 function close(focus=true){
   set({open:false});
   if(focus)requestAnimationFrame(()=>trigger.current?.focus({preventScroll:true}));
 }
 const limit=Math.min(624,Math.max(280,room-(pref.dock&&room>=724?430:24)));
 return {...pref,id,trigger,waiting,room,limit,set,close,say,warning,canBack,undo,remember,wide:pref.dock&&room>=724,sideMode:side?.mode};
}
function LHInspectorButton({shelf:s}) {
 const h=i.createElement;
 return h(i.Fragment,null,h("style",null,LHInspectorStyle),
   h("button",{type:"button",ref:s.trigger,className:"lh-no-drag lh-in-trigger font-ui","data-testid":"lesson-inspector-toggle",title:"图片与发言","aria-label":"图片与发言","aria-expanded":s.open,"aria-controls":s.open?s.id:void 0,onClick:()=>s.open?s.close():s.set({open:true})},LHMark("stack",16),h("span",null,"图片与发言")),
   !s.open&&s.canBack&&h("button",{type:"button",className:"lh-no-drag lh-in-trigger lh-in-back font-ui",title:"返回刚才的阅读位置","aria-label":"返回刚才的阅读位置",onClick:s.undo},LHMark("back",16),h("span",null,"返回刚才")));
}
function LHInspectIndex(root,threads){
 const images=[],notes=[],keys=new Map,seen=new Set();
 function numbered(key){
   const n=(keys.get(key)||0)+1;keys.set(key,n);return key+"."+n;
 }
 const clean=x=>String(x||"").replace(/\s+/g," ").trim();
 const query=(el,sel)=>clean(el?.querySelector(sel)?.textContent);
 const one=(id,tag,text,el,extra)=>{
  text=clean(text);
  if(!text||seen.has(id))return;
  seen.add(id); notes.push({id,tag,text,el,...extra});
 };
 const threadMap=new Map;
 for(const th of threads||[]){
  if(!th?.id||!th.anchor?.messageId||!Array.isArray(th.messages))continue;
  const k=th.anchor.messageId;
  threadMap.set(k,threadMap.has(k)?null:th);
 }
 function thread(seg,el){
   const th=threadMap.get(seg);if(!th)return;
   for(const m of th.messages)if(m?.role==="user"&&m.id)one(JSON.stringify(["s",th.id,m.id]),"旁支",m.text||m.quotes?.join(" "),el,{msg:m.id,thread:th.id,seg});
   threadMap.delete(seg);
 }
 const nodes=root.querySelectorAll('[data-lh-user-id],[data-lh-thinking-id],[data-lh-answer-id],[data-testid="plugin-question-answered"],[data-testid="plugin-problem-submitted"],[data-side-segment-id],img,.rich-code-blocks--rendered > svg,[data-testid="md-mermaid"] > div:first-child > svg');
 for(const el of nodes){
  if(el.closest('pre,[hidden],[data-lh-ignore],[data-testid="side-thread"]'))continue;
  const d=el.dataset,wrap=el.closest("[data-lh-place],[data-lh-visual-id],[data-lh-thinking-id],[data-lh-submission-id]"),mid=wrap?.dataset.lhPlace||wrap?.dataset.lhVisualId||wrap?.dataset.lhThinkingId||wrap?.dataset.lhSubmissionId;
  if(d.sideSegmentId){thread(d.sideSegmentId,el);continue}
  if(d.lhUserId){
    const cnt=el.querySelectorAll('[data-testid="submitted-images"] img').length;
    one("u:"+d.lhUserId,"提问",query(el,".lh-prose")||(cnt?cnt+" 张图片":""),el,{cnt});continue;
  }
  if(d.lhThinkingId){one("t:"+d.lhThinkingId,"思路",query(el,".lh-prose")||clean(el.textContent),el);continue}
  if(d.lhAnswerId||d.testid==="plugin-question-answered"||d.testid==="plugin-problem-submitted"){
    const texts=Array.from(el.querySelectorAll("[data-lh-picked],[data-lh-answer-text]")).map(t=>clean(t.textContent)).filter(Boolean);
    const cnt=el.querySelectorAll('[data-testid="submitted-images"] img').length;
    if(cnt&&!texts.length)texts.push(cnt+" 张图片");
    if(!texts.length&&el.textContent.includes("已回答「我不知道」。"))texts.push("我不知道");
    const read=el.previousElementSibling?.matches('[data-testid="reading-thinking-block"]')?el.previousElementSibling:null;
    for(const thought of [el.querySelector('[data-testid="your-thinking"]'),read]){
      if(!thought)continue;
      const t=query(thought,'.lh-prose')||query(thought,'button .truncate');
      if(t)texts.push(t);
    }
    if(!texts.length&&d.testid==="plugin-question-answered")texts.push("查看已提交的作答");
    if(!texts.length&&d.testid==="plugin-problem-submitted")texts.push("查看已提交的练习");
    one(numbered(JSON.stringify(["a",mid,d.lhAnswerId||d.lhSubmissionId||d.testid])),"作答",texts.join(" · "),el,{cnt});continue;
  }
  if(!mid||el.closest('[aria-hidden="true"],.katex,button:not([aria-label="全屏打开已提交的图片"]) svg'))continue;
  const svg=el.localName==="svg",mine=!!el.closest('[data-testid="submitted-images"],[data-lh-user-id],[data-lh-thinking-id]');
  let type,label,src="";
  if(svg){
    const lang=el.parentElement?.getAttribute("data-language")||"";
    type=el.closest('[data-testid="md-mermaid"]')?"mermaid":lang;
    label=({tikz:"TikZ",abc:"乐谱",smiles:"分子结构",mermaid:"流程图"})[type]||"图示";
  }else{
    src=el.getAttribute("src")||"";
    if(!/^data:image\/(?:png|jpeg|webp|gif|avif|svg\+xml)(?:;[^,]*)?,/i.test(src))continue;
    type=mine?"sent":el.closest('[data-testid="visual-card"]')?"visual":"image";label=mine?"我发的":type==="visual"?"图示":"课堂图片";
  }
  const caption=query(el.closest('[data-testid="image-card"]'),'[data-testid="image-caption"]');
  const passage=el.closest('[data-source-message-id]');
  const snapshot=el.closest("[data-lh-snapshot-id]")?.dataset.lhSnapshotId;
  const id=numbered(JSON.stringify([mid,passage?.dataset.sourceMessageId||"",type,snapshot||""]));
  images.push({id,el,src,svg,mine,type,label,caption:caption||query(passage,"h1,h2,h3,h4,h5,h6"),no:images.length+1});
 }
 for(const [seg] of threadMap)thread(seg,null);
 notes.forEach((entry,k)=>entry.no=k+1);
 return {images,notes};
}

function LHCopyDiagram(el){
 // The TeX glyphs use local document fonts. Build a passive geometry-only SVG tree
 // under its own shadow root so IDs in the source diagram cannot be shadowed.
 const ns="http://www.w3.org/2000/svg";
 const tags=new Set("svg g defs path line rect circle ellipse polygon polyline text tspan title desc use clipPath linearGradient radialGradient stop marker pattern mask symbol image".split(" "));
 const attrs=new Set("id x y z x1 y1 x2 y2 dx dy width height viewBox preserveAspectRatio d points cx cy r rx ry fx fy offset rotate transform fill fill-rule fill-opacity stroke stroke-opacity stroke-width stroke-linecap stroke-linejoin stroke-miterlimit stroke-dasharray stroke-dashoffset color opacity font-size font-family font-style font-weight text-anchor textLength lengthAdjust letter-spacing dominant-baseline baseline-shift vector-effect gradientTransform gradientUnits spreadMethod stop-color stop-opacity clip-rule clip-path clipPathUnits mask markerUnits markerWidth markerHeight marker-end marker-start marker-mid orient refX refY patternUnits patternTransform version".split(" "));
 const paint=(v)=>!/[\u0000-\u001f\\<>@;]/.test(v)&&!/url\s*\(/i.test(v.replace(/url\(\s*['"]?#[a-z0-9_.:-]+['"]?\s*\)/ig,""))&&!/(?:https?|data|javascript|file):/i.test(v);
 let limit=22000;
 function copy(n){
  if(--limit<0)throw Error("oversize");
  if(n.nodeType===3)return document.createTextNode(n.textContent);
  if(n.namespaceURI!==ns||!tags.has(n.localName))return null;
  const c=document.createElementNS(ns,n.localName);
  for(const a of Array.from(n.attributes)){
   if(a.localName==="href"){
    if(/^#[\w.:-]+$/.test(a.value)||n.localName==="image"&&/^data:image\/(png|jpeg|webp);base64,/i.test(a.value))
      c.setAttributeNS(a.namespaceURI,a.name,a.value);
   }else if(attrs.has(a.name)&&paint(a.value))c.setAttribute(a.name,a.value);
  }
  for(const k of n.style||[]){
   const v=n.style.getPropertyValue(k);
   if((attrs.has(k)||/^--rich-code-blocks-[a-z-]+$/.test(k))&&paint(v))c.style.setProperty(k,v);
  }
  for(const child of n.childNodes){const s=copy(child);if(s)c.append(s)}
  return c;
 }
 const shape=copy(el);
 if(!shape.hasAttribute("viewBox")){
   const w=parseFloat(el.getAttribute("width")),h=parseFloat(el.getAttribute("height"));
   if(w>0&&h>0)shape.setAttribute("viewBox","0 0 "+w+" "+h);
 }
 shape.setAttribute("preserveAspectRatio","xMidYMid meet");
 shape.setAttribute("width","100%");shape.setAttribute("height","100%");
 shape.style.cssText="display:block;width:100%;height:100%;max-width:none;overflow:visible";
 return shape;
}
function LHInMedia({item,eager=false}){
 const h=i.createElement,host=i.useRef(null);
 const [show,visible]=i.useState(eager),[failed,fail]=i.useState(false);
 i.useEffect(()=>{
   if(eager||!host.current||typeof IntersectionObserver==="undefined"){visible(true);return}
   const obs=new IntersectionObserver(([v])=>visible(v.isIntersecting),{rootMargin:"240px"});
   obs.observe(host.current);
   return ()=>obs.disconnect();
 },[eager]);
 const vector=item.svg&&item.type!=="mermaid";
 i.useLayoutEffect(()=>{fail(false)},[item.el,item.src]);
 i.useLayoutEffect(()=>{
   if(!show||!vector)return;
   const holder=host.current;
   try{
    const box=holder.shadowRoot||holder.attachShadow({mode:"open"});
    const clone=LHCopyDiagram(item.el);box.replaceChildren(clone);fail(false);
    return ()=>box.replaceChildren();
   }catch{fail(true)}
 },[item.el,show,vector]);
 const src=i.useMemo(()=>{
  if(!show||vector)return "";
  if(!item.svg)return item.src;
  // Mermaid uses HTML labels. As a passive image, no script is inserted in the host.
  const doc=new XMLSerializer().serializeToString(item.el);
  return "data:image/svg+xml;charset=utf-8,"+encodeURIComponent(doc);
 },[item.el,item.src,show,vector]);
 return h("span",{className:"lh-in-canvas"+(vector?" is-code":item.type==="visual"?" is-visual":"")},
   h("span",{className:"lh-in-medium",ref:host},!failed&&src&&h("img",{src,decoding:"async",alt:item.caption||item.label,draggable:false,onError:()=>fail(true)})),
   failed&&h("span",{className:"lh-in-fallback"},"请回原文查看"));
}
function LHInViewer({item,all,onClose,onChoose,onPin,onGo,isPinned}){
 const h=i.createElement,dlg=i.useRef(null),view=i.useRef(null),drag=i.useRef(null);
 const [zoom,scale]=i.useState(1);
 const pos=all.findIndex(m=>m.id===item.id);
 const shift=n=>{if(all.length>1)onChoose(all[(pos+n+all.length)%all.length].id)};
 i.useLayoutEffect(()=>{
   const box=dlg.current;if(!box)return;
   box.showModal();
   return ()=>{if(box.open)box.close()};
 },[]);
 i.useLayoutEffect(()=>{scale(1);if(view.current)view.current.scrollTo(0,0)},[item.id]);
 function size(next){
   const sc=view.current;if(!sc)return;
   const x=(sc.scrollLeft+sc.clientWidth/2)/zoom,y=(sc.scrollTop+sc.clientHeight/2)/zoom;
   const value=Math.min(6,Math.max(1,next));scale(value);
   requestAnimationFrame(()=>{if(sc.isConnected)sc.scrollTo(x*value-sc.clientWidth/2,y*value-sc.clientHeight/2)});
 }
 function down(e){
  if(e.button!==0||zoom===1||e.pointerType!=="mouse")return;
  const sc=e.currentTarget;drag.current={x:e.clientX+sc.scrollLeft,y:e.clientY+sc.scrollTop};sc.setPointerCapture(e.pointerId);
 }
 function keys(e){
   if(e.altKey||e.ctrlKey||e.metaKey||e.nativeEvent.isComposing)return;
   if(e.key==="ArrowLeft")shift(-1);else if(e.key==="ArrowRight")shift(1);
   else if(e.key==="+"||e.key==="=")size(zoom+.5);else if(e.key==="-")size(zoom-.5);else if(e.key==="0")size(1);else return;
   e.preventDefault();e.stopPropagation();
 }
 return h("dialog",{ref:dlg,"data-testid":"lh-image-viewer",className:"lh-in-viewer lh-no-drag font-ui","aria-label":"查看图片",onCancel:e=>{e.preventDefault();onClose()},onKeyDown:keys,onClick:e=>{if(e.target===dlg.current)onClose()}},
   h("div",{className:"lh-in-vbar"},
    LHInButton("prev","上一张",()=>shift(-1),{disabled:all.length<=1}),
    h("span",{role:"status"},(pos+1)+" / "+all.length),
    LHInButton("next","下一张",()=>shift(1),{disabled:all.length<=1}),
    h("span",{className:"lh-in-gap"}),LHInButton("minus","缩小图片",()=>size(zoom-.5),{disabled:zoom<=1}),
    LHInButton(null,"还原图片",()=>size(1),{className:"lh-in-action lh-in-ratio"},Math.round(zoom*100)+"%"),
    LHInButton("plus","放大图片",()=>size(zoom+.5),{disabled:zoom>=6}),
    h("span",{className:"lh-in-gap"}),LHInButton("close","关闭大图",onClose)),
   h("div",{ref:view,className:"lh-in-varea","data-zoomed":zoom>1,
    onDoubleClick:()=>size(zoom===1?2:1),onPointerDown:down,
    onPointerMove:e=>{if(drag.current)e.currentTarget.scrollTo(drag.current.x-e.clientX,drag.current.y-e.clientY)},
    onLostPointerCapture:()=>drag.current=null},
    h("div",{className:"lh-in-vpage",style:{width:zoom*100+"%",height:zoom*100+"%"}},h(LHInMedia,{item,eager:true,key:item.id}))),
   h("div",{className:"lh-in-vbar lh-in-vfoot"},
    h("span",{className:"lh-in-caption"},item.caption||item.label),
    LHInButton("pin",isPinned?"取消置顶":"置顶此图",()=>onPin(item),{"aria-pressed":isPinned},isPinned?"已置顶":"置顶"),
    LHInButton("locate","回到原图",()=>onGo(item),{},"回到原文")));
}

function LHInspector({shelf:s,scopeRef,scrollContextRef,side,threads,onSide,mic}){
 const h=i.createElement,ref=i.useRef(null),list=i.useRef(null),finder=i.useRef(null),drag=i.useRef(null);
 const [index,refresh]=i.useState({images:[],notes:[]}),[search,type]=i.useState(""),[image,choose]=i.useState(null);
 const [source,filter]=i.useState("all"),[newFirst,reverse]=i.useState(true),[selected,pick]=i.useState(null);
 const [cap,more]=i.useState(60),[fold,tuck]=i.useState(false),[refKey,showReference]=i.useState(null);
 const nextThreads=i.useRef(threads);nextThreads.current=threads;
 const pict=s.tab==="pictures",width=Math.min(s.limit,s.width);
 const getRoot=()=>scopeRef.current?.querySelector(".lh-transcript-column[data-session-find-root]");
 const recheck=i.useCallback(()=>{
  const root=scopeRef.current?.querySelector(".lh-transcript-column[data-session-find-root]");
  if(!root){refresh({images:[],notes:[]});return}
  const {images,notes}=LHInspectIndex(root,nextThreads.current);
  refresh(old=>{
   const same=(a,b)=>a.length===b.length&&a.every((m,n)=>m.id===b[n].id&&m.el===b[n].el&&m.text===b[n].text&&m.src===b[n].src&&m.caption===b[n].caption&&m.cnt===b[n].cnt);
   return same(images,old.images)&&same(notes,old.notes)?old:{images,notes};
  });
 },[scopeRef]);
 i.useLayoutEffect(recheck,[recheck,threads]);
 i.useEffect(()=>{
  const parent=scopeRef.current?.querySelector(".lh-transcript-column[data-session-find-root]")?.parentElement;
  if(!parent)return;
  let timer;
  const selectors='[data-lh-place],[data-lh-visual-id],[data-lh-submission-id],[data-lh-thinking-id],[data-lh-answer-id],[data-side-segment-id],img,[data-testid="md-mermaid"],.rich-code-blocks--rendered,[data-lh-picked],[data-lh-answer-text],[data-testid="reading-thinking-block"],[data-testid="plugin-question-answered"]';
  const relevant=n=>n.nodeType===1&&(n.matches(selectors)||n.querySelector(selectors));
  const obs=new MutationObserver(rows=>{
   if(timer)return;
   for(const record of rows){
    if(record.type==="attributes"||record.target.parentElement?.closest("[data-lh-user-id],[data-lh-answer-id],[data-lh-thinking-id]")||
       record.target.closest?.('[data-lh-user-id],[data-lh-answer-id],[data-lh-thinking-id],[data-testid="md-mermaid"],.rich-code-blocks--rendered')||
       Array.from(record.addedNodes).some(relevant)||Array.from(record.removedNodes).some(relevant)){
      timer=setTimeout(()=>{timer=0;recheck()},100);break;
    }
   }
  });
  obs.observe(parent,{childList:true,subtree:true,attributes:true,characterData:true,attributeFilter:["src","data-lh-place","data-lh-picked","data-lh-answer-id","data-lh-user-id","data-lh-visual-id","data-lh-snapshot-id","data-lh-submission-id"]});
  return ()=>{obs.disconnect();clearTimeout(timer)};
 },[recheck,scopeRef]);
 i.useEffect(()=>{
   if(s.wide||image)return;
   const host=scopeRef.current;
   const outside=e=>{if(!ref.current?.contains(e.target)&&!s.trigger.current?.contains(e.target)&&!e.target.closest?.("dialog"))s.close(false)};
   const esc=e=>{if(e.key==="Escape"&&!e.isComposing&&!e.defaultPrevented&&!document.querySelector("dialog[open],:popover-open")&&!ref.current?.contains(e.target)){e.preventDefault();e.stopPropagation();s.close()}};
   host?.addEventListener("pointerdown",outside);
   host?.addEventListener("keydown",esc);
   return ()=>{host?.removeEventListener("pointerdown",outside);host?.removeEventListener("keydown",esc)};
 },[s.wide,image,s]);
 const curr=i.useRef(null);
 i.useEffect(()=>{curr.current?.focus({preventScroll:true})},[]);
 const images=index.images;
 const registry=new Map(images.map(m=>[m.id,m]));
 const pins=s.pins.map(k=>registry.get(k)).filter(Boolean);
 const top=pins.find(m=>m.id===refKey)||pins[0];
 const active=registry.get(image);
 const norm=t=>t.normalize("NFKC").toLowerCase().replace(/\s+/g," ").trim();
 const wanted=norm(search);
 let entries=pict?images.filter(m=>source==="all"||m.mine===(source==="mine")):index.notes.filter(m=>!wanted||norm(m.text).includes(wanted)||m.tag.includes(wanted));
 if(newFirst)entries.reverse();
 const travel=pict&&active&&entries.includes(active)?entries:images;
 i.useEffect(()=>{if(image&&!active)choose(null)},[image,active]);
 function reset(){pick(null);more(60);if(list.current)list.current.scrollTop=0}
 function tab(k,focus=false){
   if(s.tab===k)return;
   reset();s.say("");s.set({tab:k});
   if(focus)requestAnimationFrame(()=>curr.current?.focus({preventScroll:true}));
 }
 function pin(item){
   const root=getRoot(),live=root&&LHInspectIndex(root,nextThreads.current).images.find(m=>m.id===item.id);
   if(!live||live.el!==item.el||live.src!==item.src){choose(null);recheck();s.say("这张图已更新，请重新选择");return}
   const adding=!s.pins.includes(item.id);
   if(adding&&s.pins.length>=64&&pins.length>=64){s.say("最多置顶 64 张图，请先取消一张");return}
   const next=adding?[item.id,...s.pins].slice(0,64):s.pins.filter(k=>k!==item.id);
   if(adding){tuck(false);showReference(item.id)}else if(refKey===item.id)showReference(null);
   s.say("");s.set({pins:next,dock:adding||s.dock});
 }
 function go(m){
   const root=getRoot(),ctx=scrollContextRef.current,host=scopeRef.current;
   if(!root||!host||!ctx?.scrollRef.current?.contains(root))return;
   const fresh=LHInspectIndex(root,nextThreads.current);
   const mine=(m.no&&m.label?fresh.images:fresh.notes).filter(x=>x.id===m.id);
   if(mine.length!==1||mine[0].el!==m.el||mine[0].src!==m.src||mine[0].text!==m.text||(!m.thread&&!m.el?.isConnected)){
     choose(null);recheck();s.say("原消息已更新，请重新选择");return;
   }
   if(m.thread){
    if((side?.answering||mic)&&m.thread!==side?.threadId){s.say("侧边正在回复或听写，请稍后再定位");return}
    if(!m.el||m.el.dataset.sideSegmentId!==m.seg||m.el.disabled){s.say("这条旁支的原位置暂时不可用");return}
   }
   choose(null);s.say("");pick(m.id);s.remember();
   if(m.thread){
    s.waiting.current={id:m.msg,chatId:s.chatId,thread:m.thread};
    nR(m.el,host,ctx);
    onSide({sourceMessageId:m.seg,anchor:{kind:"element",element:m.el}});
    // An already-open thread can have unchanged state, so settle it immediately.
    if(side?.threadId===m.thread){
      for(const field of host.querySelectorAll("[data-lh-side-id]"))if(field.dataset.lhSideId===m.msg){
        const sc=field.closest("[data-side-scroll]");
        if(sc){sc.scrollTop+=field.getBoundingClientRect().top-sc.getBoundingClientRect().top-18;LHHighlight(field);s.waiting.current=null}
      }
    }
    if(!s.wide||side?.mode==="panel"&&s.room<780)s.close(false);
    return;
   }
   const el=m.el,view=ctx.scrollRef.current;
   const anchor=el.closest?.('[data-testid="image-card"],[data-testid="visual-card"],.rich-code-blocks--rendered,[data-testid="md-mermaid"]')||el;
   if(!s.wide)s.close(false);
   // Use the same host navigation as its transcript finder. Correct once for
   // content-visibility and fonts when the earlier row materializes.
   nR(anchor,host,ctx);
   const init=view.scrollTop;
   requestAnimationFrame(()=>requestAnimationFrame(()=>{
     if(!host.isConnected||!root.contains(el)||!view.contains(anchor))return;
     const y=anchor.getBoundingClientRect().top-view.getBoundingClientRect().top;
     if(Math.abs(y-16)>4&&Math.abs(view.scrollTop-init)<3)nR(anchor,host,ctx);
     LHHighlight(anchor);
   }));
 }
 function switchPin(dir){
   const p=pins.indexOf(top);
   if(pins.length)showReference(pins[(p+dir+pins.length)%pins.length].id);
 }
 function keys(e){
   if(e.nativeEvent.isComposing||e.keyCode===229||e.metaKey||e.altKey||e.ctrlKey||active)return;
   const k=e.key;
   if(k==="Escape"){
    e.preventDefault();e.stopPropagation();
    if(search&&!pict){type("");reset();finder.current?.focus()}else s.close();
    return;
   }
   if(!pict&&e.target===finder.current&&["Enter","ArrowUp","ArrowDown"].includes(k)){
     e.preventDefault();e.stopPropagation();
     if(!entries.length)return;
     let j=entries.findIndex(m=>m.id===selected);
     if(k==="Enter")return go(entries[Math.max(j,0)]);
     j=j<0?(k==="ArrowDown"?0:entries.length-1):(j+(k==="ArrowDown"?1:-1)+entries.length)%entries.length;
     pick(entries[j].id);
     if(j>=cap)more(j+30);
     requestAnimationFrame(()=>list.current?.querySelector('[aria-current="true"]')?.scrollIntoView({block:"nearest"}));
   }
 }
 const chip=(k,label,count)=>h("button",{type:"button",key:k,id:s.id+"-"+k,ref:s.tab===k?curr:null,
   role:"tab","aria-controls":s.id+"-panel","aria-selected":s.tab===k,tabIndex:s.tab===k?0:-1,
   "aria-label":label,onClick:()=>tab(k)},label,h("span",{"aria-hidden":true},count));
 const pinBtn=m=>LHInButton("pin",s.pins.includes(m.id)?"取消置顶":"置顶此图",()=>pin(m),{"data-testid":"lh-pin","aria-pressed":s.pins.includes(m.id)});
 const locate=m=>LHInButton("locate","回到第 "+m.no+" 张图的原位置",()=>go(m),{"data-testid":"lh-locate"});
 const thumb=(m,preview=false)=>h("button",{type:"button","data-testid":preview?"lh-reference":"lh-thumb",
   className:"lh-in-thumb",title:m.caption||m.label,"aria-label":"放大第 "+m.no+" 张图，"+(m.caption||m.label),onClick:()=>choose(m.id)},h(LHInMedia,{item:m,eager:preview,key:m.id}));
 const card=m=>h("div",{key:m.id,className:"lh-in-figure","data-current":selected===m.id},
   thumb(m),h("div",{className:"lh-in-meta"},h("span",{title:m.caption||m.label},m.caption||m.label),pinBtn(m),locate(m)));
 const note=m=>{
  const pos=wanted?norm(m.text).indexOf(wanted):-1;
  const start=pos>26?pos-18:0,pre=start?"…":"",cut=m.text.slice(start,start+245);
  const safe=pos>=0&&norm(m.text.slice(pos,pos+wanted.length))===wanted;
  const words=safe?h(i.Fragment,null,pre,cut.slice(0,pos-start),h("mark",null,cut.slice(pos-start,pos-start+wanted.length)),cut.slice(pos-start+wanted.length)):pre+cut;
  return h("button",{key:m.id,type:"button","data-testid":"lh-remark",className:"lh-in-remark","aria-current":selected===m.id?"true":undefined,title:"回到原消息",onClick:()=>go(m)},
    h("span",{className:"lh-in-kind"},m.tag,m.cnt>0&&h("span",null,LHMark("image",13),m.cnt),h("span",{className:"lh-in-number"},"#"+m.no),LHMark("next",13)),
    h("span",{className:"lh-in-words"},words));
 };
 const order=LHInButton(newFirst?"down":"up",newFirst?"最新在前，切换为最早在前":"最早在前，切换为最新在前",()=>{reset();reverse(!newFirst)});
 const warn=s.warning||(!s.wide&&s.dock?"拉宽窗口后，侧栏会自动固定":"");
 return h("aside",{ref,id:s.id,className:"lh-in lh-no-drag font-ui "+(s.wide?"lh-in-docked":"lh-in-floating"),"data-testid":"lesson-inspector","data-session-find-exclude":"","aria-label":"图片与发言",style:{"--in-width":width+"px"},onKeyDown:keys},
  s.wide&&h("div",{className:"lh-in-handle",role:"separator","aria-label":"调整侧栏宽度","aria-orientation":"vertical","aria-valuenow":width,"aria-valuemin":280,"aria-valuemax":s.limit,tabIndex:0,
    onPointerDown:e=>{if(e.button!==0)return;e.preventDefault();drag.current={x:e.clientX,width};e.currentTarget.setPointerCapture(e.pointerId)},
    onPointerMove:e=>{if(drag.current)ref.current.style.setProperty("--in-width",Math.round(Math.max(280,Math.min(s.limit,drag.current.width+drag.current.x-e.clientX)))+"px")},
    onLostPointerCapture:()=>{if(drag.current){drag.current=null;s.set({width:Math.round(ref.current?.offsetWidth||width)})}},
    onKeyDown:e=>{if(!["ArrowLeft","ArrowRight"].includes(e.key))return;e.stopPropagation();e.preventDefault();s.set({width:Math.max(280,Math.min(s.limit,width+(e.key==="ArrowLeft"?24:-24)))})}}),
  h("div",{className:"lh-in-head"},
    h("div",{role:"tablist","aria-label":"本课记录",onKeyDown:e=>{
     if(["ArrowLeft","ArrowRight","Home","End"].includes(e.key)){
      e.stopPropagation();e.preventDefault();tab(e.key==="Home"?"pictures":e.key==="End"?"remarks":pict?"remarks":"pictures",true)
     }
    }},chip("pictures","图片",images.length),chip("remarks","我的发言",index.notes.length)),
    h("span",{className:"lh-in-gap"}),
    LHInButton(s.dock?"float":"dock",s.dock?"浮动查看":"固定到右侧",()=>s.set({dock:!s.dock}),{"aria-pressed":s.dock}),
    LHInButton("close","关闭图片与发言",()=>s.close())),
  warn&&h("div",{className:"lh-in-note",role:"status"},warn),
  top&&h("div",{className:"lh-in-reference"},
    h("div",{className:"lh-in-meta"},
      h("button",{type:"button",className:"lh-in-fold","aria-expanded":!fold,onClick:()=>tuck(!fold)},LHMark(fold?"next":"down",14),"置顶",pins.length>1&&" "+(pins.indexOf(top)+1)+"/"+pins.length),
      h("span",{className:"lh-in-gap"}),
      pins.length>1&&LHInButton("prev","上一张置顶",()=>switchPin(-1)),
      pins.length>1&&LHInButton("next","下一张置顶",()=>switchPin(1)),
      pinBtn(top),locate(top)),
    !fold&&thumb(top,true)),
  h("div",{id:s.id+"-panel",className:"lh-in-body",role:"tabpanel","aria-labelledby":s.id+"-"+s.tab},
   pict?h("div",{className:"lh-in-tools"},["all","given","mine"].map((k,j)=>h("button",{type:"button","aria-pressed":source===k,key:k,onClick:()=>{filter(k);reset()}},["全部","课堂生成","我发的"][j])),h("span",{className:"lh-in-gap"}),order):
   h("div",{className:"lh-in-tools"},h("label",{className:"lh-in-search"},LHMark("find",15),h("input",{type:"text",placeholder:"搜索我的发言","aria-label":"搜索我的发言",value:search,spellCheck:false,ref:finder,onChange:e=>{type(e.target.value);reset()}}),
    search&&LHInButton("close","清空搜索",()=>{type("");reset();finder.current?.focus()})),order),
   h("div",{ref:list,className:"lh-in-list",onScroll:e=>{const v=e.currentTarget;if(cap<entries.length&&v.scrollHeight-v.scrollTop-v.clientHeight<160)more(cap+50)}},
    entries.length?h("div",{className:pict?"lh-in-grid":"lh-in-log"},entries.slice(0,cap).map(pict?card:note)):
    h("div",{className:"lh-in-empty",role:"status"},LHMark(pict?"image":"chat",27),pict?(source==="all"?"本课还没有图片":"没有这类图片"):wanted?"没有匹配的发言":"本课还没有发言"),
    cap<entries.length&&h("button",{className:"lh-in-load",type:"button",onClick:()=>more(cap+60)},"显示更多")),
   s.canBack&&h("div",{className:"lh-in-footer"},LHInButton("back","返回刚才的阅读位置",s.undo,{},"返回刚才"))),
  active&&h(LHInViewer,{item:active,all:travel,onClose:()=>choose(null),onChoose:choose,onPin:pin,onGo:go,isPinned:s.pins.includes(active.id)}));
}
