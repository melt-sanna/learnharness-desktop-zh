// Parse XML off-document. Only a single inert image is ever handed to React.
// Keep Pele's generated MathML in its fixed foreignObject > div shell only.
const svgNS='http://www.w3.org/2000/svg'
const mathNS='http://www.w3.org/1998/Math/MathML'
const htmlNS='http://www.w3.org/1999/xhtml'
const names=(s:string)=>new Set(s.split(' '))
const shapes=names('svg g rect circle ellipse line path polyline polygon text tspan title desc image defs marker')
const diagram=names('clipPath linearGradient radialGradient stop pattern mask symbol foreignObject')
const math=names('math semantics mrow mi mn mo mtext mspace msup msub msubsup mfrac msqrt mroot mover munder munderover mtable mtr mtd menclose mpadded mstyle mphantom mmultiscripts mprescripts none')
const raster=/^data:image\/(?:jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/
const localPaint=/^url\(\s*#[\w.-]+\s*\)$/
function check(el:Element,chart:boolean){
 const tag=el.localName, parent=el.parentElement
 if(el.namespaceURI===svgNS){
  if(!shapes.has(tag)&&!(chart&&diagram.has(tag)))throw Error('不支持的图形元素')
  if(parent && (parent.namespaceURI!==svgNS||parent.localName==='foreignObject'))throw Error('图形嵌套无效')
 }else if(chart&&el.namespaceURI===htmlNS&&tag==='div'&&parent?.localName==='foreignObject'){
  // The only HTML element in Pele's math shell.
 }else if(!(chart&&el.namespaceURI===mathNS&&math.has(tag)&&
   (parent?.namespaceURI===mathNS||parent?.localName==='div')))throw Error('图形命名空间无效')
 for(const a of Array.from(el.attributes)){
  const key=a.localName.toLowerCase(), value=a.value
  if(a.namespaceURI==='http://www.w3.org/2000/xmlns/')continue
  if(key==='href' && !chart && tag==='image' && raster.test(value))continue
  if(/^on/.test(key)||['href','src','srcset','base','action','formaction','ping','background','cursor'].includes(key))
   throw Error('图形中禁止链接和事件')
  if(key==='style'&&!chart)throw Error('图形中禁止自定义样式')
  if((/url\s*\(|\\|\/\*|@import|image-set|expression\s*\(/i.test(value)&&!localPaint.test(value)) &&
     !key.startsWith('data-') && !key.startsWith('aria-'))throw Error('图形中禁止引用外部资源')
 }
}
// Blob SVGs inherit the gateway's style-src restriction. Put colors directly
// in SVG presentation attributes so visibility never depends on inline CSS.
function paint(root:Element){
 const theme=getComputedStyle(document.documentElement)
 const colors:Record<string,string>={fg:'#1f1f1f',bg:'#fff',l:'#1f1f1f',m:'#6e6e6e',s:'#f3f3f3',a:'#e6e6e6',b:'#8a8a8a',c:'#5b7bd5'}
 for(const [key,part] of Object.entries({fg:'fg',bg:'bg',l:'line',m:'muted',s:'surface',a:'surface-alt',b:'border',c:'accent'})){
  const color=theme.getPropertyValue('--pele-'+part).trim()
  if(/^[\w.%,#() /+-]+$/.test(color)&&CSS.supports('color',color))colors[key]=color
 }
 root.setAttribute('color',colors.fg)
 root.setAttribute('font-size','16')
 root.setAttribute('font-family',theme.fontFamily||'sans-serif')
 for(const el of [root,...root.querySelectorAll('*')]){
  if(el.namespaceURI===mathNS&&el.localName==='math')el.setAttribute('mathcolor',colors.fg)
  if(el.namespaceURI===svgNS){
   for(const item of (el.getAttribute('style')||'').split(';')){
    const [key,value]=item.trim().split(':')
    if(value&&/^(?:font-weight|font-size|font-family|font-style|fill|stroke|opacity|text-anchor|stroke-width|rx|ry)$/.test(key))
     el.setAttribute(key,value.trim())
   }
   for(const a of Array.from(el.attributes)){
    if(!a.value.includes('var(')||a.name==='style'||a.namespaceURI)continue
    a.value=a.value.replace(/var\(--_(\w+)\)/g,(_,key)=>key==='r'?'4':key==='fm'?'monospace':Object.hasOwn(colors,key)?colors[key]:colors.fg)
   }
  }
  el.removeAttribute('style')
 }
}
export function checkedSvg(source:string,chart=false){
 if(/<!DOCTYPE|<!ENTITY|<\?(?!xml\s)/i.test(source))throw Error('图形声明无效')
 const root=new DOMParser().parseFromString(source,'image/svg+xml').documentElement
 if(root.localName!=='svg'||root.namespaceURI!==svgNS)throw Error('图形格式无效')
 check(root,chart)
 for(const el of root.querySelectorAll('*'))check(el,chart)
 if(chart)paint(root)
 return new XMLSerializer().serializeToString(root)
}
