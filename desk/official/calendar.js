function nR(el,scope,ctx){
 const view=ctx?.scrollRef.current;
 if(!view?.contains(el)||!scope?.contains(el))return;
 ctx.stopScroll();
 for(let box=el.parentElement;box&&scope.contains(box);box=box.parentElement){
  if(box!==view&&(!/(auto|scroll)/.test(getComputedStyle(box).overflowY)||box.scrollHeight<=box.clientHeight))continue;
  box.scrollTo({top:box.scrollTop+el.getBoundingClientRect().top-box.getBoundingClientRect().top-16,behavior:"instant"});
  if(box===view)break;
 }
}

// Course activity and flashcard reviews use independent local-day buckets.
async function LHMonth(year,signal){
 const get=async(url,options={})=>{
  const response=await fetch(url,{...options,signal,mode:"same-origin",credentials:"same-origin",redirect:"error",cache:"no-store"});
  if(!response.ok)throw Error();
  return response.json();
 };
 async function revision(){
  const state=await get("/api/plugins"),items=state.plugins.filter(p=>p.id==="flashcards");
  const p=items[0];
  if(items.length!==1||state.conflicts.some(c=>c.id==="flashcards")||p.origin!=="core"||p.status!=="active"||!p.enabled||p.restartRequired||!p.revision)throw Error();
  return p.revision;
 }
 const begin=await revision();
 const {result}=await get("/api/plugins/flashcards/call",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({operation:"daily-recaps",input:{year}})});
 if(begin!==await revision()||result?.year!==year||!Array.isArray(result.days)||result.days.length>366)throw Error();
 const days=new Map();
 for(const day of result.days){
  if(!day||typeof day.date!=="string"||!day.date.startsWith(year+"-")||LHDate(new Date(day.date+"T12:00:00"))!==day.date||days.has(day.date)||
    !Number.isSafeInteger(day.unique)||day.unique<0||!Number.isSafeInteger(day.reviews)||day.reviews<day.unique||
    !Array.isArray(day.topics)||!day.topics.every(t=>typeof t?.name==="string"&&Number.isSafeInteger(t.count)&&t.count>0))throw Error();
  days.set(day.date,day);
 }
 return days;
}
function LHDate(d){
 return [d.getFullYear(),d.getMonth()+1,d.getDate()].map(v=>String(v).padStart(2,"0")).join("-");
}
function LHActivity(messages,now){
 const days=new Map(),seen=new Set();
 for(const m of messages){
  if(!m||typeof m.id!=="string"||!m.id||seen.has(m.id)||!Number.isSafeInteger(m.timestamp)||m.timestamp<0||m.timestamp>now)continue;
  const d=m.details;
  const speech=m.role==="user"&&(typeof m.content==="string"?m.content.trim():Array.isArray(m.content)&&m.content.some(c=>c?.type==="image"||c?.type==="text"&&c.text?.trim()));
  const answer=m.role==="toolResult"&&m.isError===false&&m.toolCallId&&d&&(
    (["quiz","probe","ask_user_question","recall","explain"].includes(m.toolName)&&["quiz","ask","explain"].includes(d.kind)&&typeof d.dontKnow==="boolean"&&Array.isArray(d.answers))||
    (d.kind==="plugin-question"&&d.questionId&&Object.hasOwn(d,"answer")));
  const practice=m.role==="custom"&&d&&(
    m.customType==="practice-thinking"&&(d.text?.trim()||d.images?.length)||
    m.customType==="plugin-problem-submission"&&d.problemId);
  if(!speech&&!answer&&!practice)continue;
  seen.add(m.id);
  const key=LHDate(new Date(m.timestamp)),stats=days.get(key)||{speech:0,answers:0,practice:0,last:0};
  stats[speech?"speech":answer?"answers":"practice"]++;
  stats.last=Math.max(m.timestamp,stats.last);
  days.set(key,stats);
 }
 return days;
}
async function LHLessons(signal,quick=false){
 const get=async url=>{
  const res=await fetch(url,{mode:"same-origin",credentials:"same-origin",cache:"no-store",redirect:"error",signal:AbortSignal.any([signal,AbortSignal.timeout(15000)])});
  if(!res.ok)throw Error();
  return res.json();
 };
 const list=(await get("/api/chats")).chats;
 if(!Array.isArray(list))throw Error();
 const lessons=[],seen=new Set(),days=new Map();
 let failed=0,cursor=0;
 for(const row of list){
  if(!row||typeof row.id!=="string"||!row.id||/[/\\?#\x00-\x1f]/.test(row.id)||/^\.+$/.test(row.id)){failed++;continue}
  if(seen.has(row.id))continue;
  seen.add(row.id);
  lessons.push({id:row.id,title:typeof row.title==="string"&&row.title.trim()||"未命名课程",kind:row.kind==="practice"?"练习":"教学"});
 }
 async function load(){
  while(cursor<lessons.length&&!signal.aborted){
   const lesson=lessons[cursor++];
   try{
    const record=await get("/api/chats/"+encodeURIComponent(lesson.id));
    if(record.id!==lesson.id||!Array.isArray(record.messages))throw Error();
    for(const [key,counts] of LHActivity(record.messages,Date.now())){
     const rows=days.get(key)||[];
     rows.push({...lesson,...counts});days.set(key,rows);
    }
   }catch{failed++}
  }
 }
 if(!quick)await Promise.all(Array.from({length:3},load));
 signal.throwIfAborted();
 for(const rows of days.values())rows.sort((a,b)=>b.last-a.last||a.id.localeCompare(b.id));
 return {days,lessons,failed};
}
function LHCalendar(){
 const h=i.createElement,dialog=i.useRef(null),[mode,open]=i.useState(""),[date,pick]=i.useState(()=>new Date()),[query,search]=i.useState("");
 const [cards,setCards]=i.useState(null),[courses,setCourses]=i.useState(null),[tick,retry]=i.useState(0);
 const year=date.getFullYear(),month=date.getMonth(),now=new Date(),key=LHDate(date);
 const layers=eR.C(),{manager}=eI.usePlugins(),focus=useStudyFocus(i,manager,mode,start,tick);
 useCourseShortcut(i,layers,manager,start);
 function start(next){
  focus.tick();
  pick(new Date());search("");setCourses(null);setCards(null);open(next);retry(x=>x+1);
  if(!dialog.current.open)dialog.current.showModal();
 }
 i.useEffect(()=>{
  const show=e=>start(e.detail==="find"?"find":"day");
  window.addEventListener("lh:open-day",show);
  return ()=>window.removeEventListener("lh:open-day",show);
 },[]);
 i.useEffect(()=>{
  if(!mode||mode==="focus")return;
  const request=new AbortController();
  LHLessons(request.signal,mode==="find").then(data=>{if(!request.signal.aborted)setCourses(data)},()=>{if(!request.signal.aborted)setCourses({error:true})});
  return ()=>request.abort();
 },[mode,tick]);
 i.useEffect(()=>{
  if(mode!=="day")return;
  const request=new AbortController(),timer=setTimeout(()=>request.abort(),10000);
  let live=true;
  setCards(null);
  LHMonth(year,request.signal).then(days=>{if(live)setCards({year,days})},()=>{if(live)setCards({year,error:true})}).finally(()=>clearTimeout(timer));
  return ()=>{live=false;clearTimeout(timer);request.abort()};
 },[year,tick,mode]);
 const button=(title,onClick,props={})=>h("button",{type:"button",onClick,className:"rounded-md px-2 py-1 hover:bg-accent",...props},title);
 const move=n=>pick(new Date(year,month+n,1)),quick=mode==="find";
 const dayRows=courses?.days?.get(key)||[],flash=cards?.year===year?cards.days?.get(key):null;
 const rows=quick?(courses?.lessons||[]).filter(x=>x.title.normalize("NFKC").toLowerCase().includes(query.normalize("NFKC").trim().toLowerCase())):dayRows;
 const link=row=>h("a",{key:row.id,href:"/chat/"+encodeURIComponent(row.id),"data-testid":"day-lesson",className:"block rounded-md border p-2 hover:bg-accent",style:{overflowWrap:"anywhere"},onClick:e=>{if(e.currentTarget.pathname===location.pathname){e.preventDefault();dialog.current.close()}}},
   h("strong",null,row.title),h("div",{className:"text-xs text-muted-foreground"},row.kind+(quick?"":" · 发言 "+row.speech+" · 作答 "+row.answers+" · 练习提交 "+row.practice)));
 return h("dialog",{ref:dialog,"data-testid":"daily-board","aria-label":"今日与快找",onClose:()=>{open("");setCourses(null);setCards(null);search("")},
   className:"lh-no-drag rounded-xl border bg-card p-4 text-card-foreground",style:{margin:"auto",width:"min(32rem,96vw)",maxHeight:"90dvh",overflowY:"auto"}},
  mode&&h(i.Fragment,null,
   h("div",{className:"flex flex-wrap items-center justify-between"},button("今日看板",()=>start("day"),{"aria-pressed":mode==="day"}),button("快找课程",()=>start("find"),{"aria-pressed":quick}),button(focus.label,()=>start("focus"),{"data-testid":"focus-tab","aria-label":focus.label,"aria-pressed":mode==="focus"}),mode!=="focus"&&button("刷新",()=>{setCourses(null);setCards(null);retry(x=>x+1)}),button("关闭",()=>dialog.current.close())),
   mode==="focus"?focus.content(button,()=>dialog.current.close()):quick?h("input",{type:"search",autoFocus:true,title:"Ctrl + Shift + K",placeholder:"按课程名快找","aria-label":"按课程名快找",value:query,onChange:e=>search(e.target.value),className:"my-3 w-full rounded-md border bg-background p-2",onKeyDown:e=>{if(e.key==="Enter"&&!e.repeat&&!e.nativeEvent.isComposing&&e.keyCode!==229&&!e.defaultPrevented)dialog.current.querySelector("a")?.click()}}):
   h(i.Fragment,null,
    h("div",{className:"my-2 flex items-center justify-between"},button("上月",()=>move(-1),{disabled:year===1970&&!month}),h("strong",null,year+" 年 "+(month+1)+" 月"),button("下月",()=>move(1),{disabled:year===now.getFullYear()&&month===now.getMonth()})),
    h("p",{className:"my-2 text-xs"},"本机日期 · 底色表示发言与作答次数，圆点表示闪卡复习"),
    h("div",{style:{display:"grid",gridTemplateColumns:"repeat(7,1fr)",gap:4,textAlign:"center"}},
     ...Array.from("一二三四五六日",x=>h("span",{key:x},x)),
     ...Array.from({length:new Date(year,month+1,0).getDate()},(_,idx)=>{
      const n=idx+1,d=new Date(year,month,n),k=LHDate(d),count=(courses?.days?.get(k)||[]).reduce((s,x)=>s+x.speech+x.answers+x.practice,0);
      const mark=cards?.year===year&&cards.days?.get(k)?.reviews;
      return button(n+(mark?"•":""),()=>pick(d),{key:n,disabled:d>now,"aria-pressed":k===key,"aria-label":k+"，"+(courses?.days?"课堂活动 "+count+" 次":"课堂活动未读取")+(cards?.year===year&&cards.days?"，闪卡复习 "+(mark||0)+" 次":"，闪卡未读取"),style:{
       gridColumn:n===1?(d.getDay()+6)%7+1:undefined,paddingInline:0,outline:k===key?"2px solid currentColor":"",background:count?"color-mix(in srgb,var(--primary) "+Math.min(42,8+Math.log2(count+1)*8)+"%,transparent)":"var(--muted)"}});
     })),
    h("h3",{className:"mt-3 font-medium"},key+(courses?.days?" · "+rows.length+" 门课":"")),
    focus.dayTotal(date),
    h("p",{"data-testid":"flash-totals",className:"my-2 text-sm"},!cards||cards.year!==year?"读取闪卡中…":cards.error?"闪卡记录暂不可用":"闪卡 "+(flash?.unique||0)+" 张 · 复习 "+(flash?.reviews||0)+" 次"),
    ...(flash?.topics||[]).map(t=>h("p",{key:t.name,className:"text-xs"},t.name+" × "+t.count))),
   mode==="focus"?null:!courses?h("p",{role:"status"},"正在读取课程…"):courses.error?h("p",{role:"alert"},"课程记录暂不可用，请刷新"):h("div",{style:{display:"grid",gap:6}},
    courses.failed>0&&h("p",{role:"alert"},courses.failed+" 门课读取失败，统计不完整，请刷新"),
    ...rows.map(link),!rows.length&&!courses.failed&&h("p",null,quick?"没有匹配的课程":"当天没有发言或作答记录"))));
}
