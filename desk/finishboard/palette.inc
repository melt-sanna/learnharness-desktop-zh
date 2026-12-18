const palette=el("details","fb-palette",null,toolbar);
	const summary=el("summary",null,null,palette);
	summary.title="热力图配色"; summary.setAttribute("aria-label",summary.title);
	const swatches=el("div","hm-swatches",null,palette);
	swatches.setAttribute("role","group"); swatches.setAttribute("aria-label","热力图颜色");
	palette.addEventListener("keydown",event=>{
		if(event.key==="Escape"){palette.open=false;summary.focus();event.stopPropagation()}
	});
	palette.addEventListener("focusout",()=>queueMicrotask(()=>{if(!palette.contains(document.activeElement))palette.open=false}));
