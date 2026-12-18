// Scoped to this mount. Only activity already returned to this view and bounded daily totals.
	const years = new Map();
	const valid = n => Number.isSafeInteger(n) && n>=0;
	const fmt = n => valid(n)?number(n):"—";
	const shift = (key,n) => {
		const d=dateOfKey(key); d.setDate(d.getDate()+n); return keyOf(d);
	};
	const recent = () => {
		const now=keyOf(new Date());
		const end=selected>=shift(now,-6)?now:selected<"1970-01-04"?"1970-01-07":shift(selected,3);
		return Array.from({length:7},(_,i)=>shift(end,i-6));
	};
	const yearOf = key => Number(key.slice(0,4));
	const get = key => years.get(yearOf(key));
	const flash = key => get(key)?.days?.get(key);
	let repaint, pick;
	function keepVisible(){
		const cell=body.querySelector(".hm-grid .hm-selected");
		if(!cell) return;
		const scroller=cell.parentElement.parentElement;
		if(scroller.scrollWidth<=scroller.clientWidth) return;
		const x=cell.getBoundingClientRect().left-scroller.getBoundingClientRect().left;
		if(x<4 || x>scroller.clientWidth-20) scroller.scrollLeft+=x-scroller.clientWidth/2;
	}
	const observer=new ResizeObserver(keepVisible);
	observer.observe(root);
	el("style",null,`/*CSS*/`,root);

	function resetYears(){
		for (const entry of years.values()) entry.controller.abort();
		years.clear();
	}
	function ensureYears(){
		if(filter!=="all") return;
		const wanted=new Set([year,...recent().map(yearOf)]);
		for(const [y,e] of years) if(!wanted.has(y)){ e.controller.abort(); years.delete(y); }
		for(const y of wanted) if(!years.has(y) && y>=1970) loadCards(y);
	}
	async function loadCards(y){
		const entry={controller:new AbortController()};
		years.set(y,entry);
		const timeout=setTimeout(()=>entry.controller.abort(),10000);
		try {
			const response=await fetch("/api/plugins/flashcards/call",{
				method:"POST", mode:"same-origin", credentials:"same-origin", redirect:"error", cache:"no-store",
				headers:{"Content-Type":"application/json"},
				body:JSON.stringify({operation:"daily-recaps",input:{year:y}}),signal:entry.controller.signal
			});
			if(!response.ok) throw Error();
			const {result}=await response.json();
			if(result?.year!==y || !Array.isArray(result.days) || result.days.length>366) throw Error();
			const days=new Map();
			for(const d of result.days){
				if(typeof d?.date!=="string" || d.date.length!==10 || yearOf(d.date)!==y ||
					keyOf(dateOfKey(d.date))!==d.date || days.has(d.date) || !valid(d.reviews)) throw Error();
				if(d.reviews) days.set(d.date,d);
			}
			entry.days=days;
		} catch { entry.failed=true; }
		finally { clearTimeout(timeout); }
		if(alive && !signal.aborted && years.get(y)===entry) repaint?.();
	}
	function describe(key,days){
		const d=flash(key);
		let label=longDate(dateOfKey(key))+" · 课程 "+fmt(days.get(key)?.total??0)+" 次操作";
		if(filter==="all") label+=d?" · 闪卡 "+fmt(d.reviews)+" 次":get(key)?.failed?" · 闪卡暂不可用":"";
		return label;
	}
	function button(parent,css,text,run){
		const b=el("button",css,text,parent);
		b.type="button"; b.addEventListener("click",run); return b;
	}
	function courses(panel,day){
		const list=el("section","db-list",null,panel);
		const items=[...(day?.sessions||[])].sort((a,b)=>b[1].last-a[1].last);
		const header=el("div","db-head",null,list);
		el("strong",null,"课程足迹",header);
		el("span","db-sub",items.length?items.length+" 门 · 最近在前":"",header);
		if(!items.length) el("p","db-sub",filter==="all"?"当天没有课程活动。":"当天没有符合筛选的课程。",list);
		for(const [i,row] of items){
			const session=data.sessions[i];
			const b=button(list,"db-course",null,()=>ctx.app.openSession(session.id));
			const practice=session.kind==="practice";
			el("span","db-tag"+(practice?" db-practice":""),practice?"练习":"教学",b);
			const desc=el("span","db-desc",null,b);
			const title=session.title==="Untitled session"?"未命名课程":session.title;
			el("b","db-title",title,desc).title=title;
			const parts=row.counts.map((n,i)=>n?[n+" 条消息","作答 "+n+" 题","提交 "+n+" 次"][i]:null).filter(Boolean);
			row.results.forEach((n,i)=>{if(n) parts.push(["未判分 ","答对 ","答错 ","不会 "][i]+n)});
			el("span","db-sub",parts.join(" · "),desc);
			el("span","db-arrow","›",b).setAttribute("aria-hidden","true");
			b.title="回到课程 · "+title;
		}
	}
	function cards(panel){
		const box=el("section","db-flash",null,panel);
		const header=el("div","db-head",null,box);
		el("strong",null,"闪卡复盘",header);
		const entry=get(selected), d=flash(selected);
		if(!d){
			el("p","db-sub",entry?.failed?"闪卡暂不可用，课程记录仍可查看。":entry?.days?"当天没有复习闪卡。":"正在读取闪卡…",box);
			if(entry?.failed) button(box,"hm-btn","重试",()=>{ loadCards(year); repaint(); });
			return;
		}
		const metrics=el("div","db-metrics",null,box);
		for(const [label,n] of [["不同卡片",d.unique],["复习次数",d.reviews],["首次学习",d.introduced]]){
			const m=el("div",null,null,metrics);
			el("b",null,fmt(n),m); el("span","db-sub",label,m);
		}
		const ratings=Array.from({length:4},(_,i)=>d.ratingCounts?.[i]);
		const track=el("div","db-track",null,box);
		const row=el("div","db-ratings",null,box);
		const complete=ratings.every(valid)&&ratings.reduce((a,b)=>a+b,0)===d.reviews;
		ratings.forEach((n,i)=>{
			const c=["#e17470","#e8ad48","var(--hm-accent)","#6996dc"][i];
			if(complete&&n) el("span",null,null,track).style.cssText="background:"+c+";flex:"+n;
			const item=el("span",null,null,row);
			el("i",null,null,item).style.background=c;
			el("span",null,["重来","难","好","易"][i]+" "+fmt(n),item);
		});
		if(!complete) track.remove();
		const topics=Array.isArray(d.topics)?d.topics.slice(0,8).filter(t=>typeof t?.name==="string"&&t.name.trim()):[];
		if(topics.length){
			const tags=el("div","db-topics",null,box);
			for(const t of topics.slice(0,5)) {
				const name=Array.from(t.name.slice(0,64)).slice(0,32).join("");
				const tag=el("span",null,null,tags);
				el("span",null,name,tag).title=name;
				el("b",null,"×"+fmt(t.count),tag);
			}
			const more=Math.max(0,topics.length-5)+(valid(d.more)?d.more:0);
			if(more) el("small","db-sub","另有 "+more+" 个主题",tags);
		} else el("p","db-sub","暂无可显示的主题。",box);
	}
	function attach(days,grid,card,legend,tiles){
		const board=el("section","hm-card db-board",null,body);
		body.append(tiles);
		const note=el("span","db-note",null,legend);
		legend.firstChild.after(note);
		const cells=[...grid.querySelectorAll("[data-key]")];

		pick=(key,focus)=>{
			if(key>keyOf(new Date())||yearOf(key)<1970) return;
			selected=key;
			tooltip.hidden=true;
			if(year!==yearOf(key)){year=yearOf(key);render();}
			else {ensureYears();repaint();}
			const target=focus==="grid"?body.querySelector(".hm-selected"):
				body.querySelector('[data-focus="'+focus+'"]:enabled')||body.querySelector(".db-day[aria-pressed=true]");
			target?.focus({preventScroll:true});
		};
		const keys=e=>{
			if(e.altKey||e.metaKey||e.ctrlKey||e.shiftKey) return;
			const map=e.currentTarget===grid;
			const delta=(map?{ArrowLeft:-7,ArrowRight:7,ArrowUp:-1,ArrowDown:1}:{ArrowLeft:-1,ArrowRight:1})[e.key];
			if(!delta) return;
			e.preventDefault(); e.stopPropagation();
			pick(shift(e.target.dataset.key||selected,delta),map?"grid":"week");
		};
		grid.addEventListener("keydown",keys);
		repaint=()=>{
			const show=filter==="all";
			const focused=board.contains(document.activeElement)?document.activeElement.dataset.focus:null;
			const week=recent();
			note.textContent=!show?"":get(selected)?.failed?"闪卡暂不可用":get(selected)?.days?"●  有闪卡复习":"正在读取闪卡…";
			for(const cell of cells){
				const k=cell.dataset.key, active=k===selected;
				cell.classList.toggle("hm-selected",active);
				cell.classList.toggle("db-dot",show&&!!flash(k));
				cell.tabIndex=active?0:-1;
				cell.setAttribute("aria-selected",String(active));
				if(!cell.dataset.ready || cell.dataset.mark!==String(show&&!!flash(k)) || cell.dataset.fail!==String(!!get(k)?.failed)){
					cell.dataset.ready="1"; cell.dataset.mark=String(show&&!!flash(k));cell.dataset.fail=String(!!get(k)?.failed);
					cell.setAttribute("aria-label",describe(k,days));
				}
			}
			keepVisible();
			board.replaceChildren();
			const head=el("div","db-head",null,board);
			const title=el("div","db-caption",null,head);
			el("strong",null,"每日回顾",title);
			el("span",null,longDate(dateOfKey(selected)),title).setAttribute("aria-live","polite");
			const nav=el("div","hm-nav",null,head);
			for(const [label,n] of [["‹ 上一天",-1],["下一天 ›",1]]){
				const k=shift(selected,n);
				const b=button(nav,"hm-btn",label,()=>pick(k,"nav"+n));
				b.dataset.focus="nav"+n; b.disabled=k>keyOf(new Date())||yearOf(k)<1970;
			}
			const strip=el("div","db-week",null,board);
			strip.addEventListener("keydown",keys);
			for(const key of week){
				const date=dateOfKey(key), count=days.get(key)?.sessions.size, d=show&&flash(key);
				const b=button(strip,"db-day",null,()=>pick(key,"week"));
				b.dataset.key=key; b.dataset.focus=key;
				b.disabled=yearOf(key)<1970;
				b.setAttribute("aria-pressed",String(key===selected));
				b.title=describe(key,days);
				el("b",null,(key===keyOf(new Date())?"今天":WEEKDAYS[mondayIndex(date)])+" "+(date.getMonth()+1)+"/"+date.getDate(),b);
				const labels=[];
				if(count) labels.push(count+" 课");
				if(d) labels.push(valid(d.unique)?d.unique+" 卡":d.reviews+" 次复习");
				if(show&&!get(key)?.days) labels.push(get(key)?.failed?"卡片未知":"…");
				el("span","db-sub",labels.join(" · ")||"—",b);
			}
			const panel=el("div",show?"db-panel":"db-single",null,board);
			courses(panel,days.get(selected));
			if(show) cards(panel);
			el("div","db-foot",show?"按本机自然日统计，可能与 FSRS 学习日不同。连续天数与下方统计仅计课程。":"只显示所选课程类型，切回「全部」可查看闪卡。",board);
			if(focused) [...board.querySelectorAll("[data-focus]")].find(b=>b.dataset.focus===focused)?.focus({preventScroll:true});
		};
		repaint();
	}

