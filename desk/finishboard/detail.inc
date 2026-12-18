function icon(parent,key){
		const paths={book:"M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20",pen:"M14 5L19 10M4 20L9 19L21 7Q22 6 21 5L19 3Q18 2 17 3L5 15Z",next:"M9 5L16 12L9 19",prev:"M15 5L8 12L15 19"};
		const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
		const p=document.createElementNS(svg.namespaceURI,"path");
		p.setAttribute("d",paths[key]);svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("aria-hidden","true");
		svg.append(p);parent.append(svg);
	}
	let openDay="";
	function courses(panel,day){
		const list=el("section","db-list",null,panel);
		const items=[...(day?.sessions||[])].sort((a,b)=>b[1].last-a[1].last);
		const header=el("div","db-head",null,list);
		el("strong",null,"课程",header);
		if(items.length)el("span","db-sub",items.length+" 门",header);
		if(!items.length)el("p","db-sub",filter==="all"?"当天没有课程活动。":"当天没有符合筛选的课程。",list);
		const open=openDay===selected;
		for(const [i,row] of items.slice(0,open?items.length:5)){
			const session=data.sessions[i];
			const b=button(list,"db-course",null,()=>ctx.app.openSession(session.id));
			b.dataset.focus="course"+i;
			const practice=session.kind==="practice";
			icon(b,practice?"pen":"book");
			const desc=el("span","db-desc",null,b);
			const title=session.title==="Untitled session"?"未命名课程":session.title;
			el("b","db-title",title,desc).title=title;
			const parts=[practice?"练习":"教学"];
			row.counts.forEach((n,i)=>{if(n) parts.push([n+" 条消息","作答 "+n+" 题","提交 "+n+" 次"][i])});
			el("span","db-sub",parts.join(" · "),desc);
			const scores=[];
			for(const i of [1,2,3,0])if(row.results[i])scores.push(["未判分 ","答对 ","答错 ","不会 "][i]+row.results[i]);
			if(scores.length)el("span","db-sub",scores.join(" · "),desc);
			icon(b,"next");b.title="回到课程 · "+title;
		}
		if(items.length>5){
			const more=button(list,"fb-more",open?"收起课程":"展开其余 "+(items.length-5)+" 门课程",()=>{openDay=open?"":selected;repaint()});
			more.dataset.focus="more";more.setAttribute("aria-expanded",String(open));
		}
	}
	function cards(panel){
		const box=el("section","db-flash",null,panel);
		const header=el("div","db-head",null,box);
		el("strong",null,"闪卡",header);
		const entry=get(selected),d=flash(selected);
		if(!d){
			el("p","db-sub",entry?.failed?"闪卡暂不可用。":entry?.days?"当天没有复习闪卡。":"正在读取闪卡…",box);
			if(entry?.failed) button(box,"hm-btn","重试",()=>{loadCards(year);repaint()});
			return;
		}
		const metrics=el("div","db-metrics",null,box);
		for(const [label,n] of [["不同卡片",d.unique],["复习次数",d.reviews],["首次学习",d.introduced]]){
			const m=el("div",null,null,metrics);
			el("b",null,fmt(n),m);el("span","db-sub",label,m);
		}
		const ratings=Array.from({length:4},(_,i)=>d.ratingCounts?.[i]);
		const row=el("div","db-ratings",null,box);
		const complete=ratings.every(valid)&&ratings.reduce((a,b)=>a+b,0)===d.reviews;
		ratings.forEach((n,i)=>{
			const item=el("span",null,null,row);
			el("span",null,["重来","难","好","易"][i]+" "+fmt(n),item);
			if(complete)el("i",null,null,item).style.setProperty("--portion",n/d.reviews*100+"%");
		});
		const topics=Array.isArray(d.topics)?d.topics.slice(0,8).filter(t=>typeof t?.name==="string"&&t.name.trim()):[];
		if(topics.length){
			const tags=el("div","db-topics",null,box);
			for(const t of topics.slice(0,5)){
				const name=Array.from(t.name.slice(0,64)).slice(0,32).join("");
				const tag=el("div",null,null,tags);
				el("span",null,name,tag).title=name;el("span","db-sub",fmt(t.count)+" 次",tag);
			}
			const more=Math.max(0,topics.length-5)+(valid(d.more)?d.more:0);
			if(more) el("small","db-sub","另有 "+more+" 个主题",tags);
		}else el("p","db-sub","暂无可显示的主题。",box);
	}
