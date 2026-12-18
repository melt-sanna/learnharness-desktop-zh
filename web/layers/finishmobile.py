from pathlib import Path
import hashlib,json,re
here=ROOT=Path(__file__).resolve().parent
def check(ok,msg):
 if not ok:raise ValueError(msg)
def sheet():
 text=(ROOT/'reader.css').read_text('utf8')
 stamp='r'+sha(text.encode())[:16]
 return stamp,text.replace('@app',':where(#root[data-reader="'+stamp+'"])')
def apply_css(data:bytes)->bytes:
 check(data.count(b'--lh-sheet:veb2664d0debec5ce')==1 and data.count(b'[data-testid="home-mode-switch"] button{min-height:42px;min-width:64px;font-size:14px}')==1 and b'--lh-reader:' not in data,'expected unique mobilefinal style anchors')
 stamp,css=sheet()
 return data+('\n:root{--lh-reader:'+stamp+'}\n'+css).encode()
def apply_js(data:bytes)->bytes:
 check(data.count(b'container.dataset.lhStyle="eb2664d0debec5ce"')==1 and b'dataset.readerFallback' not in data,'expected unique mobilefinal JS anchors')
 s=data.decode()
 def edit(a,b):
  nonlocal s
  check(s.count(a)==1,a[:100])
  s=s.replace(a,b)
 # Keep the previous style guard intact. Scope both directions of an interrupted swap.
 stamp,css=sheet()
 guard="""{
 const root=document.getElementById('root');
 root.dataset.reader="%s";
 if(getComputedStyle(document.documentElement).getPropertyValue('--lh-reader').trim()!=="%s"){
   const extra=document.createElement('style');
   extra.dataset.readerFallback="%s";
   extra.textContent=%s;
   document.head.appendChild(extra);
 }
}
"""%(stamp,stamp,stamp,json.dumps(css,ensure_ascii=False))
 def icon(path):
  return 'Xo.jsx("svg",{width:19,height:19,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:1.65,strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":true,children:Xo.jsx("path",{d:'+json.dumps(path)+'})})'
 sun=icon('M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5')
 moon=icon('M20.5 14.5A9 9 0 0 1 9.5 3.5a9 9 0 1 0 11 11Z')
 edit(r'children:s?"\u2600":"\u25D0"','children:s?'+sun+':'+moon)
 edit(r'children:"\u8BBE\u7F6E"}),(0,Xo.jsx)("button",{onClick:()=>r(', 'title:"设置和通知",children:'+icon('M3 7h5m4 0h9M3 17h9m4 0h5M12 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M16 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0')+'}),(0,Xo.jsx)("button",{onClick:()=>r(')
 edit('i(window.lessonPhotos.summary()),n.current?.showModal()', 'i(window.lessonPhotos?.summary?.()||[]),n.current?.showModal()')
 edit(r'children:"\u5DE5\u5177"}),(0,Xo.jsx)("span",{className:"line-slot"}','"aria-haspopup":"dialog","aria-label":"工具",children:Xo.jsxs(Xo.Fragment,{children:['+icon('M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z')+',"工具"]})}),(0,Xo.jsx)("span",{className:"line-slot"}')
 edit('onClick:()=>{n.current?.close(),e(u)},children:c','"aria-current":a===u?"page":void 0,onClick:()=>{n.current?.close(),e(u)},children:c')
 edit('className:"single-bar",children:[','className:"single-bar","data-route":a.split("/")[0],children:[')
 edit('c.setSettings(sae),i.current=c','c.setSettings({...sae,nodeSize:s.length>35?3.5:sae.nodeSize}),i.current=c')
 edit('className:"absolute top-0 right-0 z-20 bg-card p-2",onClick:()=>f(""),children:c','''className:"reader-alert",onClick:()=>f(""),children:Te.jsxs(Te.Fragment,{children:[Te.jsx("span",{role:"alert",children:c}),Te.jsx("span",{children:"关闭"})]})''')
 edit(r'placeholder:t&&!t.nodes.length?"\u6682\u65E0\u56FE\u8C31\u8282\u70B9"',r'disabled:!!t&&!t.nodes.length,placeholder:t&&!t.nodes.length?"\u6682\u65E0\u56FE\u8C31\u8282\u70B9"')
 # Keep the theme palette available without forcing scrolling through every swatch.
 a='(0,sr.jsx)("div",{className:"lh-theme-grid"'
 edit(a,'sr.jsxs("details",{className:"reader-themes",children:[sr.jsxs("summary",{children:["主题",sr.jsx("span",{children:e.theme==="default"?"默认":rp(e.theme).name})]}),'+a)
 edit(r'i.id==="default"?"\u9ED8\u8BA4":i.name]})]},i.id))})',r'i.id==="default"?"\u9ED8\u8BA4":i.name]})]},i.id))})]})')
 # Wide tables get a keyboard stop and an overflow hint only when they overflow.
 a='i=(0,Ka.useRef)(null);return(0,ia.jsxs)("div",{className:"group/md relative my-4","data-testid":"md-table"'
 edit(a,'''i=(0,Ka.useRef)(null);
 Ka.useLayoutEffect(()=>{
  const table=i.current,box=table?.parentElement;
  if(!box)return;
  const update=()=>{
   const wide=box.scrollWidth>box.clientWidth+1;
   box.toggleAttribute("data-wide",wide);
   if(wide){box.tabIndex=0;box.setAttribute("role","region");box.setAttribute("aria-label","表格，可横向滚动")}
   else for(const key of ["tabindex","role","aria-label"])box.removeAttribute(key)
  };
  update();
  if(typeof ResizeObserver==="undefined")return;
  const resize=new ResizeObserver(update);resize.observe(table);resize.observe(box);
  return ()=>resize.disconnect()
 },[]);
 return(0,ia.jsxs)("div",{className:"group/md relative my-4","data-testid":"md-table"''')
 # Only react to local filter changes. Preserve the existing list and pagination.
 edit('P.append(K,j,V,Z),D.after(P)', '''P.append(K,j,V,Z),D.after(P);
 const clearFilter=$r(i,"button","lib-action","清除筛选");
 clearFilter.type="button";clearFilter.hidden=true;
 clearFilter.onclick=()=>{K.value="";j.value="";K.oninput();K.focus({preventScroll:true})};
 P.append(clearFilter)''')
 edit('V.hidden=!ce,V.textContent=', 'clearFilter.hidden=!!Q.length||!(K.value||j.value),V.hidden=!ce,V.textContent=')
 check(s.count('(0,Te.jsx)(ld,{place:"top"})')==1,'missing lesson toolbar slot')
 return (guard+s).encode()
def sha(data):return hashlib.sha256(data).hexdigest()
