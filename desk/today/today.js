function LHStudyToday({chats,path,router,visible}){
 const h=i.createElement, state=i.useState, skin=/*SKIN*/;
 const [ready,mount]=state(false), [open,show]=state(false), [day,date]=state(""),
 [phase,set]=state("idle"),[left,time]=state(600),[length,duration]=state(600),
 [done,count]=state(0),[reviews,mark]=state(0),[review,ask]=state(false),
 [guide,reveal]=state(false),[later,defer]=state(false),[hidden,auto]=state(false),[hint,say]=state("");
 const end=i.useRef(0), heading=i.useRef(null);
 function today(){return new Date().toDateString()}
 function reset(){
   reveal(false);
   end.current=0; time(length); set("idle"); count(0); mark(0); ask(false); defer(false); auto(false); say("");date(today())
 }
 function tick(pause){
   if(!end.current)return;
   const rest=Math.max(0,Math.ceil((end.current-performance.now())/1000));
   time(rest);
   if(!rest){
     end.current=0;set("idle");count(x=>x+1);reveal(false);ask(true);say("这一段完成了。想休息的话，就停在这里。")
   }else if(pause){
     end.current=0;set("paused")
   }
 }
 i.useEffect(()=>{mount(true);date(today())},[]);
 i.useEffect(()=>{
   if(!ready||(!open&&!active&&!done&&!reviews&&!later&&!review))return;
   function check(){if(day!==today()){reset();return}tick(false)}
   function visibility(){
     if(document.hidden && end.current){tick(true);auto(true)}
     else check()
   }
   const id=setInterval(check,phase==="running"?500:30000);
   if(running)document.addEventListener("visibilitychange",visibility);
   return ()=>{clearInterval(id);document.removeEventListener("visibilitychange",visibility)}
 },[ready,phase,day,length,open,done,reviews,later,review]);
 i.useEffect(()=>{if(open)heading.current?.focus({preventScroll:true})},[review]);
 if(!ready)return null;
 const running=phase==="running",active=phase!=="idle", stamp=new Date();
 const fmt=s=>String(Math.floor(s/60)).padStart(2,"0")+":"+String(s%60).padStart(2,"0");
 const close=()=>{show(false);return "closed"};
 const btn=(label,click,cls="",props={})=>h("button",{type:"button",className:cls,onClick:click,...props},label);
 const entry=btn([h("svg",{key:1,width:18,height:18,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:1.7,strokeLinecap:"round","aria-hidden":true},
 h("path",{d:"M2 17h20M6 21h12M6 14a6 6 0 0 1 12 0M12 2v3M3 6l2 2m16-2-2 2M1 12h2m18 0h2"})),
 running?fmt(left):phase==="paused"?"已暂停 "+fmt(left):review?"回忆一下":"今日学习"],
 ()=>{if(day!==today())reset();show(true)},"lh-no-drag lht-open",{"aria-haspopup":"dialog","aria-expanded":open,"aria-label":"今日学习",tabIndex:visible?0:-1,title:"今日学习"});
 const weekend="日一二三四五"[stamp.getDay()];
 const rows=open?(chats||[]).filter(c=>c&&/^[\w-]+$/.test(c.id)&&typeof c.title==="string"&&c.title.trim()&&Number.isFinite(+new Date(c.updatedAt))&&c.updatedAt!=null).sort((a,b)=>new Date(b.updatedAt)-new Date(a.updatedAt)):[];
 const current=rows.find(c=>path==="/chat/"+c.id), recent=current||rows[0];
 const waiting=rows.find(c=>c!==recent&&(c.pendingQuestion||c.pendingProblem));
 const go=url=>{close();if(url!==path)router.push(url)};
 const practice=()=>go("/chat/new?mode=practice");
 const recall=()=>{reveal(false);ask(true);say("")};
 function focus(){
   const secs=active?left:length;
   end.current=performance.now()+secs*1000;time(secs);set("running");auto(false);say("");close()
 }
 const text=(tag,cls,...children)=>h(tag,{className:cls},...children);
 const art=h("svg",{viewBox:"0 0 200 120",className:"lht-art",fill:"none",stroke:"currentColor",strokeWidth:1.8,strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":true},
 h("circle",{cx:127,cy:48,r:28,stroke:"none",fill:"var(--lh-accent)",opacity:.63}),
 h("path",{d:"M126 11l1-7m27 18 6-6m3 28 9-1M96 24l-6-7M84 41l-7-1",stroke:"var(--lh-accent)"}),
 h("path",{d:"M9 88Q55 65 86 83T190 77M18 98q78 14 164-2",opacity:.3}),
 h("path",{d:"M28 56Q64 44 99 71q24-18 63-12l15 34q-39-4-77 11-28-15-78-13Z",fill:"var(--card)"}),
 h("path",{d:"M29 49q39-7 70 19 22-21 65-17l9 35q-40-1-73 15-25-19-74-16Z",fill:"var(--background)"}),
 h("path",{d:"m99 68 1 32m-56-39q23-2 40 11M42 70q25 0 38 9m37-8q18-11 36-9m-35 17q10-7 23-8",opacity:.55}),
 h("path",{d:"m143 83 1 18 6-6 5 3-2-18Z",fill:"var(--lh-accent)",stroke:"none"}),
 h("path",{d:"M71 46Q59 24 36 23q22-6 34 5 0-12 13-19-10 18-7 30Z",fill:"var(--card)"}));
 const main=review?h(i.Fragment,null,
 text("p","lht-kicker","主动回忆  ·  不必输入答案"),
 text("h2","", "不用看笔记，你能讲出来吗？"),
 text("p","lht-caption",guide?"可以这样开头：「我原来以为……，现在知道……，因为……」":"用自己的话说出一个要点，再举个例子。"),
 text("div","lht-actions",btn("我讲出来了",()=>{mark(x=>x+1);ask(false);defer(false);say("讲过一遍了，放松一下吧。")},"lht-main"),btn(guide?"收起提示":"给我提示",()=>reveal(!guide),"lht-plain"),btn("稍后再学",()=>{ask(false);defer(true);say("")},"lht-plain"))
 ):h(i.Fragment,null,
 text("h2","",recent?(recent.pendingQuestion?"接着回答上次的问题":recent.pendingProblem?"接着做上次的练习":"从上次停下的地方继续"):"从一个问题开始"),
 text("div","lht-actions",recent?btn(current?"回到这节课":"继续学习  →",()=>go("/chat/"+recent.id),"lht-main"):btn("新建教学",()=>go("/chat/new"),"lht-main"),
 btn("做练习",practice,"lht-plain"),btn(later?"继续回忆":"回忆复习",recall,"lht-plain")));
 return h(i.Fragment,null,h("style",null,skin),entry,open&&h(b.N,{open:true,onClose:close,"aria-label":"今日学习",
 backdropProps:{className:"lht-shade"},frame:h("div",{className:"lh-no-drag lht-page",onClick:e=>e.stopPropagation()})},
 text("header","",text("span","","今日学习  ·  "+(stamp.getMonth()+1)+" 月 "+stamp.getDate()+" 日  周"+weekend),
 btn("×",close,"lht-x",{"aria-label":"返回原处"})),
 text("section","lht-intro",text("p","lht-kicker",review?"合上笔记":recent?(current?"当前会话":"最近学习")+"  ·  "+eA(recent):chats?"新的一课":"正在读取会话"),h("h1",{tabIndex:-1,ref:heading,title:review?undefined:recent?.title},review?"留一分钟，想一想。":recent?.title||"今天想弄懂什么？"),art,
 text("p","lht-count",done||reviews?"本窗口今天完成 "+done+" 段专注 · "+reviews+" 次回忆":"可以随时停下，按自己的节奏来。")),
 text("section","lht-course",main),
 !review&&waiting&&btn([text("span","","待作答"),text("strong","",waiting.title),"↗"],()=>go("/chat/"+waiting.id),"lht-wait"),
 (!review||active)&&text("section","lht-focus",text("div","",text("h3","",active?running?"专注中":"已暂停":"专注一小段"),
 text("p","lht-caption",active?(hidden?"页面已隐藏过，计时已暂停。":"切课继续，隐藏页面自动暂停。"):"开始后回到原处，隐藏页面自动暂停。")),
 active?text("div","lht-controls",text("strong","",fmt(left)),btn(running?"暂停":"继续",running?()=>tick(true):focus,"lht-plain"),btn("停止",()=>{end.current=0;time(length);set("idle");auto(false);say("计时已停止，这一段未计入完成。")})):
 text("div","lht-controls",h("select",{"aria-label":"专注时长",value:length,onChange:e=>duration(+e.target.value)},...[300,600,1500].map(n=>h("option",{value:n},n/60+" 分钟"))),btn("开始专注",focus,"lht-plain"))),
 h("footer",null,h("span",{role:"status"},hint||(later?"稍后可点「继续回忆」。":"进度仅在本窗口保留，跨日或刷新清零。")),
 (done||reviews||later)&&!active?btn("清除进度",reset):null)))
}

