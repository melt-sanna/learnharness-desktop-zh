const row=s.days.find(day=>day.date===h)
 const courses=Array.isArray(row?.courses)?row.courses.slice(0,8).filter(course=>course&&["teach","practice"].includes(course.kind)&&(a==="all"||course.kind===a)):[]
 const flash=s.flashAvailable===true&&row?.flash?.date===h?row.flash:null
 const move=day=>{if(day<v||day>m)r(Number(day.slice(0,4)));i(day)}
 const last=d<m?d:m,end=h>=F$(last,-6)?last:h<"1970-01-04"?"1970-01-07":F$(h,3)
 const latest=E.filter(day=>day<=d&&x.get(day)?.events>0).at(-1)
 const weekday=day=>"日一二三四五六"[new Date(day+"T00:00:00Z").getUTCDay()]
 const icon=kind=>el("svg",{width:18,height:18,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:1.7,strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":true,children:el("path",{d:{next:"M9 5L16 12L9 19",prev:"M15 5L8 12L15 19",teach:"M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20",practice:"M14 5L19 10M4 20L9 19L21 7Q22 6 21 5L19 3Q18 2 17 3L5 15Z"}[kind]})})
 const arrow=(delta,label)=>el("button",{type:"button",className:"fb-arrow","aria-label":label,disabled:delta>0?h>=d:h<="1970-01-01",onClick:()=>move(F$(h,delta)),children:icon(delta>0?"next":"prev")})
 const note=text=>el("p",{className:"fb-sub",children:text})
 const token=h+a,open=expanded===token
 const ratings=Array.from({length:4},(_,j)=>flash?.ratingCounts?.[j])
 const complete=ratings.every(valid)&&ratings.reduce((sum,n)=>sum+n,0)===flash?.reviews&&flash.reviews>0
 const count=key=>valid(key)?key:0
 const lessons=courses.slice(0,open?8:3).map((course,j)=>{
   const link=typeof go==="function"&&typeof course.id==="string"&&/^[a-zA-Z0-9_-]{1,128}$/.test(course.id)
   const name=safe(course.title,48)||"未命名课程"
   const parts=[course.kind==="teach"?"教学":"练习"]
   for(const [field,label,unit] of [["messages","消息",""],["answers","作答"," 题"],["submissions","提交"," 次"]])if(course[field]!==0)parts.push(label+" "+fmt(course[field])+unit)
   const results=[]
   for(const [field,label] of [["correct","答对"],["incorrect","答错"],["unknown","不会"]])if(course[field]!==0)results.push(label+" "+fmt(course[field]))
   const pending=course.answers-course.correct-course.incorrect-course.unknown
   if([course.answers,course.correct,course.incorrect,course.unknown].every(valid)&&pending>0)results.push("未判分 "+fmt(pending))
   return group(link?"button":"div",{className:"fb-lesson",...(link?{type:"button",onClick:()=>go("chat/"+course.id)}:{}),children:[
     icon(course.kind),group("span",{className:"fb-copy",children:[el("strong",{title:name,children:name}),el("span",{className:"fb-sub",children:parts.join(" · ")}),!!results.length&&el("span",{className:"fb-sub",children:results.join(" · ")})]}),link&&icon("next")
   ]},j)
 })
 return group("section",{className:"fb-journal",ref:boardRef,"aria-label":"学习日历",children:[
   el("style",{children:/*CSS*/}),
   group("div",{className:"fb-head",children:[
     group("h2",{"aria-live":"polite",children:[Number(h.slice(5,7))+"月"+Number(h.slice(-2))+"日",el("span",{className:"fb-sub",children:"周"+weekday(h)})]}),
     h!==d&&el("button",{className:"fb-jump",type:"button",onClick:()=>move(d),"aria-label":"回到今天",children:"今天"}),
     h===d&&!!latest&&latest!==h&&el("button",{className:"fb-jump",type:"button",onClick:()=>move(latest),children:"最近记录"}),
     arrow(-1,"前一日"),arrow(1,"后一日")
   ]}),
   el("div",{className:"fb-week",children:Array.from({length:7},(_,j)=>{
     const day=F$(end,j-6),total=x.get(day)?.events,other=day<v||day>m
     return group("button",{type:"button",disabled:day<"1970-01-01","aria-label":day+(other?" 切换年份":" "+count(total)+" 项活动"),"aria-pressed":day===h,"aria-current":day===d?"date":undefined,onClick:()=>move(day),children:[
       el("span",{children:day===d?"今天":"周"+weekday(day)}),el("b",{children:Number(day.slice(-2))}),el("i",{className:total&&!other?"fb-active":""})
     ]},day)
   })}),
   el("h3",{children:"课程"}),
   lessons,
   courses.length>3&&el("button",{type:"button",className:"fb-more","aria-expanded":open,onClick:()=>expand(open?"":token),children:open?"收起课程":"展开其余 "+(courses.length-3)+" 门课程"}),
   !courses.length&&note(k.messages||k.answers||k.submissions?"课程明细暂不可用":"当天没有所选课程活动"),
   valid(row?.courseMore)&&row.courseMore>0&&note("当日另有 "+fmt(row.courseMore)+" 门课程未列出（全部类型）"),
   a==="all"&&group("div",{className:"fb-flash",children:[
     el("h3",{children:"闪卡复习"}),
     s.flashAvailable!==true?note("闪卡统计暂不可用，活动数仅含课程。"):!flash?note(row?.flash?"当日闪卡明细不可用":"当天无闪卡复习记录"):group(gt.Fragment,{children:[
       el("div",{className:"fb-metrics",children:[["不同卡片",flash.unique],["复习次数",flash.reviews],["首次学习",flash.introduced]].map(([label,n])=>group("div",{children:[el("strong",{children:fmt(n)}),el("span",{className:"fb-sub",children:label})]},label))}),
       el("div",{className:"fb-ratings",children:["重来","难","好","易"].map((label,j)=>group("div",{children:[label+" "+fmt(ratings[j]),complete&&el("i",{style:{"--ratio":ratings[j]/flash.reviews*100+"%"}})]},j))}),
       Array.isArray(flash.topics)&&el("div",{className:"fb-topics",children:flash.topics.slice(0,8).map((topic,j)=>safe(topic?.name,32)?group("div",{children:[el("span",{children:safe(topic.name,32)}),el("span",{className:"fb-sub",children:fmt(topic.count)+" 次"})]},j):null)}),
       valid(flash.more)&&flash.more>0&&note("另有 "+fmt(flash.more)+" 个知识点")
     ]}),
     note("按电脑本地零点换日，与 FSRS 学习日可能不同。连续天数仅计课程。")
   ]})
 ]})
})()
