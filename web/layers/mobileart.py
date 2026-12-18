from pathlib import Path
import hashlib,json,re
here=ROOT=Path(__file__).resolve().parent
def sha(b):return hashlib.sha256(b).hexdigest()
def check(ok,msg):
    if not ok:raise ValueError(msg)
def sheet():return (here/'art.css').read_text('utf8')
def apply_css(data:bytes)->bytes:
    if release:check(sha(data)=='eef22f45966fcc4f86cf89a9df7bf606bdd17f63e7007dd63af7a52d3d9266a2','unexpected finishmobile CSS')
    return data+b'\n'+sheet().encode()
def apply_js(data:bytes)->bytes:
    if release:check(sha(data)=='dbdbacbd2e18e10c8d893e9fdcfe82804b9530593c7f67860144a30595140ef9','unexpected finishmobile JS')
    s=data.decode()
    def sub(a,b):
        nonlocal s
        check(s.count(a)==1,a)
        s=s.replace(a,b)
    sub('f.value:null;if((0,Sn.useEffect)','f.value:null;maRegister(i,e,p,s,u);if((0,Sn.useEffect)')
    sub('p=(0,Ka.useMemo)(()=>f?JF(f).w/YF:null,[f]);return s?', 'p=(0,Ka.useMemo)(()=>f?JF(f).w/YF:null,[f]),maRef=Ka.useRef(null);maRegister(maRef,"mermaid",d!==null?"error":f,true,n);return s?')
    sub('d!==null?(0,ia.jsxs)("div",{className:"group/md relative","data-testid":"md-code"', 'd!==null?(0,ia.jsxs)("div",{ref:maRef,"data-ma-chart":"",className:"group/md relative","data-testid":"md-code"')
    sub('"data-testid":"md-mermaid","data-streamdown":"mermaid"', 'ref:maRef,"data-ma-chart":"","data-testid":"md-mermaid","data-streamdown":"mermaid"')
    sub("const fallback=Yt.useMemo(()=>!getComputedStyle(document.documentElement).getPropertyValue('--mg-sheet')","const maFallback=Yt.useMemo(()=>!getComputedStyle(document.documentElement).getPropertyValue('--ma-art').trim(),[]),fallback=Yt.useMemo(()=>!getComputedStyle(document.documentElement).getPropertyValue('--mg-sheet')")
    sub("panel:h(Yt.Fragment,null,fallback&&", "panel:h(Yt.Fragment,null,maFallback&&h('style',null,"+json.dumps(sheet())+"),fallback&&")
    sub(' const data=useMemo(()=>open?mgIndex(rec):null,[open,rec.messages,rec.sideChats])',""" const [space,fit]=useState(false),[version,refresh]=useState(0),[back,remember]=useState(null)
 useLayoutEffect(()=>{
  if(!open)return
  const root=main.current
  const roomy=matchMedia('(min-width:980px) and (min-height:640px)')
  const adapt=()=>fit(roomy.matches)
  adapt();roomy.addEventListener('change',adapt)
  let frame
  const update=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>refresh(v=>v+1))}
  root.addEventListener('ma-blocks',update)
  update()
  return ()=>{roomy.removeEventListener('change',adapt);cancelAnimationFrame(frame);root.removeEventListener('ma-blocks',update)}
 },[open,rec.messages,rec.sideChats])
 const data=useMemo(()=>{
  if(!open)return null
  const next=mgIndex(rec)
  next.pics=next.pics.concat(maCollect(main.current)).sort((a,b)=>b.row-a.row)
  return next
 },[open,rec.messages,rec.sideChats,version])""")
    sub("box.current.querySelector('[aria-pressed=true]').focus({preventScroll:true})","box.current.focus({preventScroll:true})")
    sub(" function key(e){\n  if(e.key==='Escape'",""" function key(e){
  if(e.key==='Tab'&&e.target===box.current){
   const items=box.current.querySelectorAll('button:not(:disabled),input')
   e.preventDefault();items[e.shiftKey?items.length-1:0]?.focus();return
  }
  if(e.key==='Escape'""")
    sub("h('aside',{ref:box,className:'mg-panel'","h('aside',{ref:box,tabIndex:-1,className:'mg-panel'")
    sub(" if(!open)return null\n function jump(entry){",""" const backButton=back&&(!open||!small)&&h('button',{type:'button',className:'ma-back',onClick:()=>{
  mark.current?.();remember(null);requestAnimationFrame(()=>{if(main.current?.isConnected)maRestore(main.current,back,follow)})
 }},mgIcon('M9 4 3 10l6 6M3 10h11a6 6 0 0 1 6 6v3'),'返回刚才')
 if(!open)return backButton
 function jump(entry){""")
    sub("let target=root.querySelector('[data-session-find-root]')?.children[entry.row]","const previous=maRemember(root)\n  let target=root.querySelector('[data-session-find-root]')?.children[entry.row]")
    sub("  if(!target)return\n  if(small)close()", """  if(entry.el){
   if(!target?.contains(entry.el)||maBlocks.get(entry.el)!==entry.token)return
   target=entry.el
  }
  if(!target)return
  remember(previous)
  if(small)close()""")
    sub("v.item?h(t_,{item:v.item,chatId:id})","v.token?h(maView,{entry:v}):v.item?h(t_,{item:v.item,chatId:id})")
    sub("return h(Yt.Fragment,null,small&&h('div',{className:'mg-shade'", """const refPic=tab===1&&space&&!small&&pins.map(k=>data.pics.find(v=>v.key===k)).find(Boolean)
 return h(Yt.Fragment,null,backButton,small&&h('div',{className:'mg-shade'""")
    sub("h(Ede,{chatId:id},h('div',{className:'mg-list'", "h(Ede,{chatId:id},refPic&&h('div',{className:'ma-reference'},picture(refPic)),h('div',{className:'mg-list'")
    return (s+'\n'+(here/'art.js').read_text('utf8')).encode()

