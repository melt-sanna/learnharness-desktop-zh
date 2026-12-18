const head=el("div","db-head",null,board);
			const current=dateOfKey(selected), today=keyOf(new Date());
			const title=el("div","db-caption",null,head);
			title.setAttribute("aria-live","polite");
			el("strong",null,(current.getMonth()+1)+"月"+current.getDate()+"日",title);
			el("span",null,longDate(current).split("日").pop()||WEEKDAYS[mondayIndex(current)],title);
			const nav=el("div","hm-nav",null,head);
			const available=[...days.keys(),...(show?get(selected)?.days?.keys()||[]:[])].filter(k=>yearOf(k)===year&&k<=today).sort();
			const latest=available.at(-1);
			if(latest&&latest!==selected&&latest!==today){
				const recentBtn=button(nav,"fb-latest","最近活跃日",()=>pick(latest,"week"));
				recentBtn.dataset.focus="latest";recentBtn.title="本年最近活跃日 "+latest;
			}
			for(const [label,n] of [["上一天",-1],["下一天",1]]){
				const k=shift(selected,n);
				const b=button(nav,"hm-btn",null,()=>pick(k,"nav"+n));
				icon(b,n<0?"prev":"next");
				b.setAttribute("aria-label",label);b.title=label;
				b.dataset.focus="nav"+n; b.disabled=k>today||yearOf(k)<1970;
			}
			const strip=el("div","db-week",null,board);
			strip.addEventListener("keydown",keys);
			for(const key of week){
				const date=dateOfKey(key), count=days.get(key)?.sessions.size, d=show&&flash(key);
				const b=button(strip,"db-day",null,()=>pick(key,"week"));
				b.dataset.key=key;b.dataset.focus=key;
				b.disabled=yearOf(key)<1970;
				b.setAttribute("aria-pressed",String(key===selected));
				b.title=describe(key,days);b.setAttribute("aria-label",b.title);
				if(key===today)b.setAttribute("aria-current","date");
				el("span","db-weekday",key===today?"今天":WEEKDAYS[mondayIndex(date)],b);
				el("b",null,String(date.getDate()),b);
				const labels=[];
				if(count)labels.push(count+" 课");
				if(d)labels.push(valid(d.unique)?d.unique+" 卡":d.reviews+" 次");
				if(show&&!get(key)?.days&&!get(key)?.failed)labels.push("…");
				el("span","db-sub",labels.join(" · ")||"—",b);
				el("i",count||d?"is-active":"",null,b);
			}
