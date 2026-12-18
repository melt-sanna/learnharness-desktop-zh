// Staged as pad/capture.ts with the APK's original ink and PNG export routines.
import {abortable} from './abort'
import {paintInk} from './strokes'
import {exportBounds,exportRaster,referenceBounds} from './geometry'
import type {Capture} from './state'

// MathML is a single unbreakable object in Chromium. Split long rows between
// operands, keeping fractions, scripts and radicals intact. Only scale a
// remaining indivisible group when it cannot fit on a line by itself.
function fitNotation(root:HTMLElement){
 for(const node of root.querySelectorAll<HTMLElement>('math,.lh-structure')){
   const width=node.closest('.lh-rich')!.getBoundingClientRect().width-4
   if(width<=0)continue
   const row=node.querySelector(':scope > semantics > mrow')
   // The allowlist drops stretchy=false. Keep f(x) independent of the
   // height of a following cases table.
   for(const op of node.querySelectorAll('mo')){
     const end=op.nextElementSibling?.nextElementSibling
     if(op.textContent==='('&&op.nextElementSibling?.matches('mi,mn')&&end?.textContent===')'){
       op.setAttribute('stretchy','false')
       end.setAttribute('stretchy','false')
     }
   }
   const parts=[node]
   if(row&&node.getBoundingClientRect().width>width){
     let group=row
     for(const item of Array.from(row.children).slice(1)){
       if(group.children.length&&item.localName==='mo'&&/^[+−=±≤≥→,]$/.test(item.textContent!)){
         const next=node.cloneNode(false) as HTMLElement
         group=row.cloneNode(false) as Element
         next.append(group)
         parts.at(-1)!.after(document.createElement('wbr'),next)
         parts.push(next)
       }
       if(group!==row)group.append(item)
     }
   }
   for(const part of parts){
     const size=Math.max(part.scrollWidth,part.getBoundingClientRect().width)
     if(size>width)part.style.zoom=String(width/size)
   }
 }
}

// MathML rules and radicals are browser paint operations, not text nodes.
// Follow the engine's actual layout including nested script sizes and zoom.
function paintRules(ctx:CanvasRenderingContext2D,root:HTMLElement,bounds:DOMRect){
 for(const el of root.querySelectorAll('mfrac,msqrt,mroot')){
   const r=el.getBoundingClientRect(),style=getComputedStyle(el)
   const x=r.left-bounds.left
   const first=el.firstElementChild!.getBoundingClientRect()
   const em=parseFloat(style.fontSize)*(el.currentCSSZoom||1)
   ctx.strokeStyle=style.color
   ctx.lineWidth=Math.max(.85,em*.062)
   ctx.beginPath()
   if(el.localName==='mfrac'){
     const center=(first.bottom+el.lastElementChild!.getBoundingClientRect().top)/2-bounds.top
     ctx.moveTo(x,center)
     ctx.lineTo(x+r.width,center)
   }else{
     const left=first.left-bounds.left,top=first.top-bounds.top-em*.08
     const hook=el.localName==='mroot' ? .62 : .88
     const start=Math.max(x,left-em*hook),w=left-start,h=first.height+em*.08
     ctx.moveTo(start,top+h*.58)
     ctx.lineTo(start+w*.22,top+h*.5)
     ctx.lineTo(start+w*.45,top+h*.95)
     ctx.lineTo(left,top)
     ctx.lineTo(x+r.width,top)
   }
   ctx.stroke()
 }
}

export async function captureBackground(root:HTMLElement|undefined,slots:HTMLElement[],width:number,height:number,
 backgroundColor:string,signal:AbortSignal){
 let pixelRatio=Math.max(1,Math.min(window.devicePixelRatio||1,2))
 signal.throwIfAborted()
 if(!root)return {background:'',backgroundColor,width:0,height:0,pixelRatio}
 root.style.width=Math.min(670,width-32)+'px'
 await abortable(Promise.all(slots.map(slot=>slot.ready)),signal)
 await abortable(document.fonts.ready,signal)
 for(const formula of root.querySelectorAll('.katex')){
  const max=root.getBoundingClientRect().width-36
  if(formula.scrollWidth>max)formula.style.fontSize=(parseFloat(getComputedStyle(formula).fontSize)*max/formula.scrollWidth)+'px'
 }
 fitNotation(root)
 const bounds=root.getBoundingClientRect()
 width=Math.ceil(bounds.width)
 height=Math.ceil(bounds.height)
 if(!width||!height||height>8192)throw Error('reference size')
 // Keep small exponents legible on 1x screens without changing world
 // coordinates, the empty drawing session, or the plugin's export cap.
 if(root.querySelector('math,sub,sup,.lh-structure,.katex'))pixelRatio=2
 pixelRatio=Math.min(pixelRatio,8192/height)
 const canvas=document.createElement('canvas')
 canvas.width=Math.ceil(width*pixelRatio)
 canvas.height=Math.ceil(height*pixelRatio)
 const ctx=canvas.getContext('2d')!
 ctx.scale(pixelRatio,pixelRatio)
 ctx.fillStyle=backgroundColor
 ctx.fillRect(0,0,width,height)
 for(const box of root.querySelectorAll<HTMLElement>('.drawing-pad-reference-option,.drawing-pad-reference-mark')){
   const r=box.getBoundingClientRect()
   ctx.strokeStyle=getComputedStyle(box).borderColor
   ctx.strokeRect(r.left-bounds.left+.5,r.top-bounds.top+.5,r.width-1,r.height-1)
 }
 paintRules(ctx,root,bounds)
 for(const line of root.querySelectorAll('.frac-line,.overline-line,.underline-line')){
  const r=line.getBoundingClientRect()
  ctx.fillStyle=getComputedStyle(line).color
  ctx.fillRect(r.left-bounds.left,r.top-bounds.top,r.width,Math.max(1,r.height))
 }
 for(const svg of root.querySelectorAll('.katex svg')){
   const r=svg.getBoundingClientRect(), v=svg.viewBox.baseVal
   if(!v.width||!v.height)continue
   const m=svg.getScreenCTM(), c=svg.parentElement.getBoundingClientRect()
   if(!m)continue
   ctx.save();ctx.translate(-bounds.left,-bounds.top)
   ctx.beginPath();ctx.rect(c.left,c.top,c.width,c.height);ctx.clip()
   ctx.transform(m.a,m.b,m.c,m.d,m.e,m.f)
   ctx.fillStyle=getComputedStyle(svg).color
   for(const path of svg.querySelectorAll('path'))ctx.fill(new Path2D(path.getAttribute('d')||''))
   ctx.restore()
 }
 const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT)
 const range=document.createRange()
 ctx.textBaseline='middle'
 for(let node=walker.nextNode();node;node=walker.nextNode()){
   const parent=node.parentElement!
   const style=getComputedStyle(parent)
   const em=parseFloat(style.fontSize)*(parent.currentCSSZoom||1)
   const italic=parent.localName==='mi'&&!parent.hasAttribute('mathvariant')?'italic':style.fontStyle
   ctx.font=italic+' '+style.fontWeight+' '+em+'px '+style.fontFamily
   ctx.fillStyle=style.color
   // Use the browser's line breaks and measured glyph positions, including
   // wrapping CJK text. Never serialize HTML or load an SVG into a canvas.
   let offset=0
   for(const glyph of node.nodeValue||''){
     range.setStart(node,offset)
     offset+=glyph.length
     range.setEnd(node,offset)
     const r=range.getBoundingClientRect()
     if(!r.width||!glyph.trim())continue
     const x=r.left-bounds.left,y=r.top-bounds.top+r.height/2
     if(parent.localName==='mo'&&/[{}()[\]]/.test(glyph)&&parent.getBoundingClientRect().height>em*1.5){
       const box=parent.getBoundingClientRect()
       ctx.save()
       ctx.translate(box.left-bounds.left,box.top-bounds.top+box.height/2)
       ctx.scale(1,box.height/em)
       ctx.fillText(glyph,0,0,box.width)
       ctx.restore()
     }else if(parent.localName==='mo'&&/[→←⇌↔⇒]/.test(glyph)){
       const m=ctx.measureText(glyph),box=parent.getBoundingClientRect()
       ctx.fillText(glyph,x,box.top-bounds.top+box.height/2+(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2,r.width+1)
     }else ctx.fillText(glyph,x,y,r.width+1)
   }
 }
 for(const image of root.querySelectorAll('img')){
   const r=image.getBoundingClientRect()
   ctx.drawImage(image,r.left-bounds.left,r.top-bounds.top,r.width,r.height)
 }
 // Match exportSheet: Chromium may defer the toBlob idle callback for
 // seconds while the sheet is being opened. Only Blob URLs reach <img>.
 signal.throwIfAborted()
 const data=canvas.toDataURL('image/png').split(',')[1]
 if(!data)throw Error('reference PNG')
 const background=new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],{type:'image/png'})
 return {background,backgroundColor,width,height,pixelRatio}
}

export function hasVisibleInk(canvas: HTMLCanvasElement): boolean {
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Could not read the drawing canvas.");
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
  return pixels.some((value, index) => index % 4 === 3 && value > 0);
}
/** Freeze both layers from one immutable attempt snapshot. No toolbar/chrome. */
export async function exportSheet(captured: Capture, signal: AbortSignal): Promise<{ type: "image"; mimeType: "image/png"; data: string }> {
  signal.throwIfAborted();
  const draft = captured.draft;
  const bounds = exportBounds(draft.width, draft.height, draft.strokes);
  if (!bounds) throw new Error("No visible ink could be captured. Your drawing has been kept.");
  const raster = exportRaster(bounds, draft.pixelRatio, captured.imageScale);
  const ink = document.createElement("canvas"); ink.width = raster.width; ink.height = raster.height;
  paintInk(ink, bounds.width, bounds.height, draft.strokes, captured.color, { x: -bounds.x, y: -bounds.y });
  if (!hasVisibleInk(ink)) throw new Error("No visible ink could be captured at the export resolution. Your drawing has been kept.");
  const combined = document.createElement("canvas"); combined.width = raster.width; combined.height = raster.height;
  const context = combined.getContext("2d");
  if (!context) throw new Error("Could not export your drawing. Your drawing has been kept.");
  context.fillStyle = draft.backgroundColor; context.fillRect(0, 0, combined.width, combined.height);
  if (draft.background) {
    const image = new Image(); const url = URL.createObjectURL(draft.background); image.src = url;
    try { await abortable(image.decode(), signal); } finally { URL.revokeObjectURL(url); }
    const reference = referenceBounds(draft.width, draft.height);
    const sx = raster.width / bounds.width, sy = raster.height / bounds.height;
    context.setTransform(sx, 0, 0, sy, -bounds.x * sx, -bounds.y * sy);
    context.drawImage(image, reference.x, reference.y, reference.width, reference.height);
    context.resetTransform();
  }
  context.drawImage(ink, 0, 0);
  signal.throwIfAborted();
  const data = combined.toDataURL("image/png").split(",")[1];
  if (!data) throw new Error("Could not encode your drawing. Your drawing has been kept.");
  return { type: "image", mimeType: "image/png", data };
}
