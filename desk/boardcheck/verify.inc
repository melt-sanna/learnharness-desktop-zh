async function checkSource(signal){
		const url=new URL(import.meta.url);
		const response=await fetch("/api/plugins",{mode:"same-origin",credentials:"same-origin",cache:"no-store",redirect:"error",signal});
		if(!response.ok) throw Error();
		const {plugins,conflicts}=await response.json();
		if(!Array.isArray(plugins)||!Array.isArray(conflicts)) throw Error();
		function active(id,origin,version,revision){
			const matches=plugins.filter(p=>p?.id===id), p=matches[0];
			if(matches.length!==1||conflicts.some(c=>c?.id===id)||p.origin!==origin||
				p.manifest?.id!==id||p.manifest.version!==version||p.manifest.main!=="main.js"||
				p.manifest.backend!=="backend.cjs"||p.enabled!==true||p.status!=="active"||
				p.restartRequired||typeof p.revision!=="string"||!/^[a-f0-9]{64}$/.test(p.revision)||
				(revision!==undefined && p.revision!==revision)) throw Error();
			return p.revision;
		}
		if(url.origin!==location.origin||url.pathname!=="/api/plugins/activity-heatmap/assets/main.js"||
			url.searchParams.getAll("revision").length!==1) throw Error();
		active("activity-heatmap","community","1.0.0",url.searchParams.get("revision"));
		return active("flashcards","core","0.1.0");
	}
