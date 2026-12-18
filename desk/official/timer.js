// SPDX-License-Identifier: AGPL-3.0-only
// The only ledger is Study Timer. Keep a goal (a start instant and a size),
// never a second stopwatch, a second log or a synthetic activity heartbeat.
const LH_TIMER_REV="6c4084ff1867dbccac0be1594b0e6cf87e3408a5523af1e09ab0fcd301aaea0c";
function LHStudyPlugin(manager) {
 const s=manager?.getSnapshot();
 if(!s||s.communityEnabled===false||s.communityChanging||s.conflicts?.some(x=>x.id==="study-timer"))return null;
 const matches=s.plugins.filter(p=>p.info.id==="study-timer");
 const p=matches[0],v=p?.info;
 if(matches.length!==1||p.phase!=="active"||!v.enabled||v.status!=="active"||v.restartRequired||
    v.origin!=="community"||v.manifest?.version!=="0.1.0"||v.revision!==LH_TIMER_REV)return null;
 return p;
}
function LHStudyMs(value){
 if(typeof value!=="string"||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(value)||!Number.isFinite(Date.parse(value)))throw Error();
 return Date.parse(value);
}
function LHStudyPeriod(ms){
 const date=new Date(ms);
 return [new Date(date.getFullYear(),date.getMonth(),date.getDate()).getTime(),
         new Date(date.getFullYear(),date.getMonth(),date.getDate()+1).getTime()];
}
function LHStudyPretty(ms,ceil=false){
 const n=(ceil?Math.ceil:Math.floor)(Math.max(0,ms)/1000);
 const pad=x=>String(x).padStart(2,"0");
 return (n>=3600?Math.floor(n/3600)+":":"")+pad(Math.floor(n/60)%60)+":"+pad(n%60);
}
function LHStudyLedger(entries){
 if(!Array.isArray(entries))throw Error();
 const periods=[];
 for(const e of entries){
  if(["goal","break","skip"].includes(e?.t))continue;
  if(e?.t!=="study")throw Error();
  const a=LHStudyMs(e.start),b=LHStudyMs(e.end);
  if(b<=a)throw Error();
  periods.push([a,b]);
 }
 periods.sort((a,b)=>a[0]-b[0]);
 const merged=[];
 for(const row of periods){
  const end=merged.at(-1);
  if(end&&end[1]>=row[0])end[1]=Math.max(end[1],row[1]);
  else merged.push(row);
 }
 return merged;
}
function LHStudyReading(info,ledger){
 const at=LHStudyMs(info.now),s=info.state,minutes=info.settings?.idleMinutes;
 if(!s||typeof s.paused!=="boolean"||!Number.isInteger(minutes)||minutes<1||minutes>60||!info.revision)throw Error();
 const running=s.stretch;
 const a=running?LHStudyMs(running.start):at,b=running?LHStudyMs(running.last):at;
 if(a>b||b>at||running&&(s.paused||s.break||at-b>minutes*60000))throw Error();
 // An open stretch is provisional until the plugin receives input or closes it.
 function span(from,to,confirmed=false){
  const end=Math.min(at,to),live=Math.max(a,from),until=Math.min(end,confirmed?b:at);
  let sum=Math.max(0,until-live);
  for(let n=ledger.length-1;n>=0;n--){
   const [l,r]=ledger[n];
   if(r<=from)break;
   const x=Math.max(l,from),y=Math.min(r,end);
   if(y>x)sum+=y-x-Math.max(0,Math.min(y,until)-Math.max(x,live));
  }
  return sum;
 }
 return {at,span,phase:s.break?"休息中":s.paused?"已暂停":running?"学习中":"等待活动"};
}
function LHStudyView(reading,goal){
 const {at,phase,span}=reading,[midnight,tomorrow]=LHStudyPeriod(at);
 const today=LHStudyPretty(span(midnight,tomorrow));
 if(!goal||goal.start<midnight||goal.start>at)return {today,phase,expired:Boolean(goal)};
 const left=Math.max(0,goal.size-span(goal.start,at));
 const done=span(goal.start,at,true)>=goal.size;
 return {today,phase:done?"已完成":!left?"等待确认":phase==="学习中"?"专注中":phase,
  left:LHStudyPretty(left,true),done,pending:!done&&!left,portion:1-left/goal.size};
}
function LHStudyController(manager,report,show){
 let closed=false,timeout=0,pending=null,reading=null,ledger=null,rev=null,goal=null;
 let working=false,busy=false,failed=false,watch="",queued=false,completed=false;
 const alive=()=>!closed&&Boolean(LHStudyPlugin(manager));
 const key="lh.study.goal.v1";
 function save(v){
  goal=v;
  try{if(v)sessionStorage.setItem(key,JSON.stringify(v));else sessionStorage.removeItem(key)}catch{}
 }
 try{
  const x=JSON.parse(sessionStorage.getItem(key));
  if(x&&Number.isSafeInteger(x.start)&&[300000,600000,1500000].includes(x.size))goal={start:x.start,size:x.size};
 }catch{}
 const api={title:"",open:()=>{if(!alive())return false;show();return true},refresh:()=>refresh(),command,
  changed(){if(!working&&!failed&&!document.hidden)refresh()},
  watch(mode){watch=mode;refresh()},
  dispose(){
   closed=true;clearTimeout(timeout);pending?.abort();
   if(!LHStudyPlugin(manager))save(null);
   document.removeEventListener("visibilitychange",changed);
   window.removeEventListener("focus",changed);
   window.removeEventListener("blur",changed);
   if(manager.lhStudy===api)delete manager.lhStudy;
   notify();
  }};
 function notify(){window.dispatchEvent(new Event("lh:study-change"))}
 function publish(){
  if(!alive())return;
  const v=reading&&!failed?LHStudyView(reading,goal):null;
  if(v?.expired)save(null);
  if(v?.done){completed=true;save(null)}
  const title=failed?"计时待同步":goal&&v?.left?v.phase+" "+v.left:
   v?.phase==="已暂停"?"已暂停 "+v.today:v?.phase==="休息中"?"休息中":v?"今日 "+v.today:"学习计时";
  if(api.title!==title){api.title=title;notify()}
  report({v,goal,completed,busy,failed,reading:failed?null:reading});
 }
 async function call(operation){
  if(!alive()||!["history","snapshot","pause","resume"].includes(operation))throw Error();
  const ctrl=new AbortController(),limit=setTimeout(()=>ctrl.abort(),6500);
  pending=ctrl;
  try{
   const r=await fetch("/api/plugins/study-timer/call",{method:"POST",headers:{"Content-Type":"application/json"},
     body:JSON.stringify({operation,input:{}}),cache:"no-store",mode:"same-origin",credentials:"same-origin",redirect:"error",signal:ctrl.signal});
   if(!r.ok||!alive())throw Error();
   const {result}=await r.json();
   if(!alive()||!result?.revision)throw Error();
   return result;
  }finally{clearTimeout(limit);if(pending===ctrl)pending=null}
 }
 async function apply(data){
  const fresh=data.revision===rev||Array.isArray(data.entries)?data:await call("history");
  if(fresh.revision!==rev){
   ledger=LHStudyLedger(fresh.entries);rev=fresh.revision;
  }
  reading=LHStudyReading(fresh,ledger);
  failed=false;
 }
 function schedule(){
  clearTimeout(timeout);
  if(!alive()||document.hidden||failed)return;
  if(queued){queued=false;timeout=setTimeout(refresh,0);return}
  // Read the authoritative snapshot. The timeout never advances the clock.
  if(goal||watch==="focus"||watch==="day"||reading?.phase==="学习中"){
   const delay=reading?.phase==="学习中"?1000:watch==="day"&&!goal?10000:2500;
   timeout=setTimeout(refresh,delay);
  }
 }
 function changed(){if(!document.hidden)refresh();else clearTimeout(timeout)}
 async function refresh(){
  if(!alive())return;
  if(working){queued=true;return}
  clearTimeout(timeout);working=true;
  try{await apply(await call(ledger?"snapshot":"history"))}
  catch{failed=true}
  finally{working=false;publish();schedule()}
 }
 async function command(name,size){
  if(!alive()||busy||failed||!reading)return;
  if(name==="start"&&(goal||![5,10,25].includes(size)))return;
  const previousPhase=reading.phase;
  if(!["pause","resume","end","start"].includes(name))return;
  busy=true;clearTimeout(timeout);publish();
  // A click while a read is in flight may supersede the read, never another write.
  if(working){pending?.abort();while(working&&!closed)await new Promise(resolve=>setTimeout(resolve,5))}
  if(!alive())return;
  working=true;clearTimeout(timeout);
  try{
   const latest=await call("snapshot");
   await apply(latest);
   if(!alive()||latest.state.break)return;
   // A concurrent pause in another window takes precedence over a plain Start.
   if(name==="start"&&latest.state.paused&&previousPhase!=="已暂停")return;
   const pause=name==="end"||name==="pause";
   if(pause?!latest.state.paused:latest.state.paused||!latest.state.stretch){
    await apply(await call(pause?"pause":"resume"));
   }
   if(!alive()||reading.phase==="休息中")return;
   if(name==="start"&&reading.phase==="学习中"){
    completed=false;save({start:reading.at,size:size*60000});
   }
   if(name==="end"&&reading.phase==="已暂停"){
    completed=Boolean(LHStudyView(reading,goal).done);save(null);
   }
  }catch{failed=true}
  finally{working=false;busy=false;publish();schedule()}
 }
 document.addEventListener("visibilitychange",changed);
 window.addEventListener("focus",changed);
 window.addEventListener("blur",changed);
 manager.lhStudy=api;
 return api;
}
