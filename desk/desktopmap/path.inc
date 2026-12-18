function lhRoadmap(host,map,path,doc,signal){
 const cards=[...map.querySelectorAll(".lp-node-card")],rows=[];
 let index=0;
 for(const chapter of path.modules)for(const node of chapter.nodes){
  const card=cards[index++];
  if(!card||card.dataset.nodeId!==node.id)return;
  rows.push({node,card,chapter:chapter.title})
 }
 if(!rows.length)return;
 const make=(tag,text)=>{const el=doc.createElement(tag);if(text)el.textContent=text;return el};
 const bar=make("div"),query=make("input"),status=make("span"),filter=make("select");
 bar.style.cssText="display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:0 0 12px;font-size:.82rem";
 query.type="search";query.placeholder="搜章节或节点";query.setAttribute("aria-label",query.placeholder);
 filter.setAttribute("aria-label","节点进度");
 for(const [value,label]of [["","全部"],["in_progress","进行中"],["unstarted","未开始"],["consolidated","已巩固"],["free","未关联会话"]]){
  const option=make("option",label);option.value=value;filter.append(option)
 }
 status.className="lp-muted";status.setAttribute("role","status");
 bar.append(query,filter);
 const button=(text,fn)=>{const b=make("button",text);b.type="button";b.onclick=fn;bar.append(b);return b};
 let matches=[],cursor=-1;
 const locate=row=>{if(signal.aborted||!row)return;cursor=matches.indexOf(row);row.card.focus({preventScroll:true});row.card.scrollIntoView({block:"center",inline:"nearest"})};
 const next=button("定位下一步",()=>locate(matches.find(r=>r.node.progression==="in_progress")||matches.find(r=>r.node.progression==="unstarted")));
 next.title="按章节顺序定位首个进行中节点，其次为未开始节点";
 const reset=button("清空",()=>{query.value="";filter.value="";update();query.focus()});
 for(const item of [query,filter,next,reset])item.style.cssText="color:inherit;background:var(--card,transparent);border:1px solid var(--border,currentColor);border-radius:6px;padding:5px 8px;min-width:0;max-width:100%";
 query.style.flex="1 1 130px";bar.append(status);host.prepend(bar);
 function update(){
  const term=query.value.trim().toLowerCase(),mode=filter.value;
  cursor=-1;
  matches=rows.filter(({node,card,chapter})=>{
   const keep=(chapter+" "+node.title).toLowerCase().includes(term)&&(!mode||(mode==="free"?!node.childSessions.length:mode===node.progression));
   card.style.display=keep?"":"none";return keep
  });
  for(const lane of map.children)lane.style.display=[...lane.querySelectorAll(".lp-node-card")].some(c=>c.style.display!=="none")?"":"none";
  status.textContent=matches.length?"匹配 "+matches.length+"/"+rows.length:"没有匹配节点";
  next.disabled=!matches.some(r=>["in_progress","unstarted"].includes(r.node.progression));
  reset.disabled=!query.value&&!mode
 }
 query.oninput=update;filter.onchange=update;
 query.onkeydown=ev=>{if(ev.key==="Enter"&&!ev.isComposing&&matches.length){ev.preventDefault();locate(matches[(cursor+1)%matches.length])}};
 update()
}
