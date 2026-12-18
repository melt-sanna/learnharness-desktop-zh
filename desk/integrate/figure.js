function figureTools(root,svg,pre){
 const doc=root.ownerDocument
 const bar=doc.createElement("div")
 bar.className="lh-study-figure"
 bar.setAttribute("role","group")
 bar.setAttribute("aria-label","图形查看工具")
 const ss=doc.createElement("style")
 ss.textContent='.lh-study-figure{position:sticky;left:0;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:2px;margin:8px auto 0;max-width:100%;color:var(--muted-foreground,inherit);font-variant-numeric:tabular-nums}.lh-study-figure button{min-height:28px;min-width:28px;white-space:nowrap}.lh-study-figure button:not(:disabled):hover,.lh-study-figure button[aria-pressed=true],.lh-study-figure button[aria-expanded=true]{background:color-mix(in srgb,currentColor 10%,transparent)!important;color:var(--foreground,inherit)!important}.lh-study-figure button:focus-visible{outline:2px solid currentColor;outline-offset:1px}.lh-study-figure button:disabled{cursor:default!important;opacity:.55}.lh-study-figure span{height:12px;border-left:1px solid currentColor;opacity:.3;margin-inline:4px}.lh-study-paper > svg{background:#fff;color:#1c2026;--rich-code-blocks-black:#1c2026;--rich-code-blocks-carbon:#1c2026;--rich-code-blocks-hydrogen:#1c2026;outline:7px solid #fff;border-radius:1px}.lh-study-figure~pre{max-height:24rem;overflow:auto;padding:12px;border-radius:8px;background:color-mix(in srgb,currentColor 6%,transparent)}@media(pointer:coarse){.lh-study-figure button{min-height:40px;min-width:40px}}'
 root.classList.remove("lh-study-paper")
 root.append(ss,bar)
 const original=svg.style.cssText
 let factor=1,width
 function zoom(n){
  if(n===1){
   svg.style.cssText=original
   width=undefined
   root.scrollLeft=0
  }else{
   width=width||svg.getBoundingClientRect().width
   if(!Number.isFinite(width)||width<1)return
   svg.style.maxWidth="none"
   svg.style.width=width*n+"px"
   svg.style.height="auto"
  }
  factor=n
  reset.textContent=Math.round(n*100)+"%"
  reset.title=n===1?"原始大小":"还原到原始大小"
  reset.setAttribute("aria-label","缩放 "+reset.textContent+"，还原")
  minus.disabled=n<=.5
  plus.disabled=n>=3
  reset.disabled=n===1
 }
 function button(c,tip,cb){
  const b=action(bar,c,cb)
  b.title=tip
  b.setAttribute("aria-label",tip)
  return b
 }
 const minus=button('−','缩小',()=>zoom(Math.max(.5,Math.floor(factor*2-.0001)/2)))
 const reset=button("100%","还原",()=>zoom(1))
 const plus=button('+','放大',()=>zoom(Math.min(3,Math.ceil(factor*2+.0001)/2)))
 bar.append(doc.createElement("span"))
 const fit=button("适宽","适应可用宽度",()=>{
   const css=getComputedStyle(root)
   const inner=root.clientWidth-parseFloat(css.paddingInlineStart)-parseFloat(css.paddingInlineEnd)
   const w=width||svg.getBoundingClientRect().width
   if(w>0&&inner>30)zoom(Math.min(3,Math.max(.01,Math.floor(inner/w*1000)/1000)))
 })
 button("白底","切换图形白底",b=>b.setAttribute("aria-pressed",String(root.classList.toggle("lh-study-paper")))).setAttribute("aria-pressed","false")
 bar.append(doc.createElement("span"))
 const show=button("源码","查看源码",b=>{
   if(pre.parentNode){pre.remove();b.textContent="源码"}
   else{root.append(pre);b.textContent="收起源码"}
   b.setAttribute("aria-expanded",String(!!pre.parentNode))
   b.setAttribute("aria-label",pre.parentNode?"收起源码":"查看源码")
   b.title=b.getAttribute("aria-label")
   copy.hidden=!pre.parentNode
 })
 show.setAttribute("aria-expanded","false")
 copyAction(bar,"复制源码",()=>pre.textContent)
 const copy=bar.lastElementChild
 copy.hidden=true
 for(const btn of bar.querySelectorAll("button")){
   btn.style.border="none"
   btn.style.borderRadius="6px"
   btn.style.paddingInline="6px"
   if(btn===minus||btn===plus)btn.style.fontSize="16px"
 }
 zoom(1)
}
