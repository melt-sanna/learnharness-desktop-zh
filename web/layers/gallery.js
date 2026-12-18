function mgIndex(rec){
 const pics=[],mine=[],branches=new Map()
 for(const b of rec.sideChats||[]){
  if(!branches.has(b.anchorMessageId))branches.set(b.anchorMessageId,[])
  branches.get(b.anchorMessageId).push(b)
 }
 function collect(x,row,branch=-1,child=-1){
  if(!['user','assistant','card'].includes(x.role))return
  const card=x.role==='card'?x.card:null,a=card?.answer,own=x.role==='user',loc={row,branch,child}
  const key=JSON.stringify([x.id||row,branch,child])
  const label=(branch<0?'':'侧聊 · ')+(row+1)
  function images(ids,kind){
   if(Array.isArray(ids))ids.forEach((id,n)=>{
    if(typeof id==='string'&&id)pics.push({...loc,id,key:JSON.stringify([key,kind,id,n]),label:kind+' · '+label})
   })
  }
  images(x.media,own?'我上传的图片':'课堂图片')
  if(card?.media!==x.media)images(card?.media,'题图')
  images(a?.readingMedia,'阅读思路')
  images(a?.media,'作答图片')
  images(a?.thinkingMedia,'答题思路')
  if(x.figure?.kind==='visual')pics.push({...loc,item:x,key,label:'图示 · '+label})
  if(own||a){
   const choices=card?.options?.filter(o=>a?.selected?.includes(o.index)).map(o=>o.label)
   const text=[own&&x.text,a?.readingThinking,a?.text,...choices||[],a?.thinking].filter(Boolean).join('\n')
   mine.push({...loc,key,label:(a?'作答':'发言')+' · '+label,text:text||((x.media?.length||a?.media?.length||a?.readingMedia?.length||a?.thinkingMedia?.length)?'图片':'已作答')})
  }
 }
 rec.messages.forEach((x,row)=>{
  collect(x,row)
  branches.get(x.id)?.forEach((b,j)=>b.messages.forEach((y,k)=>collect(y,row,j,k)))
 })
 return {pics:pics.reverse(),mine:mine.reverse()}
}
function mgIcon(path){
 const h=Yt.createElement
 return h('svg',{width:18,height:18,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.65,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:path}))
}
function mgUse(rec,id,main,follow,sync){
 const h=Yt.createElement,[open,set]=Yt.useState(false),trigger=Yt.useRef(null)
 const returning=Yt.useRef(false)
 const fallback=Yt.useMemo(()=>!getComputedStyle(document.documentElement).getPropertyValue('--mg-sheet').trim(),[])

 Yt.useLayoutEffect(()=>{
  if(!open&&returning.current){returning.current=false;trigger.current?.focus({preventScroll:true})}
 },[open])
 const [offline,block]=Yt.useState(!navigator.onLine),prior=Yt.useRef(null)
 Yt.useEffect(()=>{
  function hide(){set(false);block(true)}
  function online(){sync.current?.()}
  window.addEventListener('offline',hide)
  window.addEventListener('online',online)
  return ()=>{window.removeEventListener('offline',hide);window.removeEventListener('online',online)}
 },[])
 Yt.useEffect(()=>{if(offline&&navigator.onLine&&rec&&prior.current!==rec)block(false);prior.current=rec},[offline,rec])
 Yt.useEffect(()=>{if(!rec)set(false)},[id,!!rec])
 if(!rec||!id||offline||(rec.chatId&&rec.chatId!==id))return {}
 return {
 trigger:h('button',{type:'button',ref:trigger,className:'mg-trigger lh-no-drag',title:'图片与我的发言','aria-label':'图片与我的发言','aria-expanded':open,onClick:()=>set(!open)},mgIcon('M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM14 4v16M17 9h1M17 13h1')),
 panel:h(Yt.Fragment,null,fallback&&h('style',null,/*MG_SHEET*/),h(mgPanel,{key:id,rec,id,main,follow,open,close:()=>{returning.current=true;set(false)}}))
 }
}
function mgPanel({rec,id,main,follow,open,close}){
 const {createElement:h,useState,useRef,useMemo,useLayoutEffect}=Yt
 const [tab,change]=useState(0),[query,search]=useState(''),[pins,pin]=useState([]),[page,turn]=useState(0)
 const [small,resize]=useState(false),box=useRef(),list=useRef(),mark=useRef()
 const data=useMemo(()=>open?mgIndex(rec):null,[open,rec.messages,rec.sideChats])
 useLayoutEffect(()=>{
  if(!open)return
  const mq=matchMedia('(max-width: 979px)'),sync=()=>resize(mq.matches)
  sync();mq.addEventListener('change',sync)
  box.current.querySelector('[aria-pressed=true]').focus({preventScroll:true})
  return ()=>mq.removeEventListener('change',sync)
 },[open])
 useLayoutEffect(()=>{
  if(!open||!small)return
  const nodes=Array.from(box.current.parentElement.children).filter(x=>x!==box.current&&!x.inert&&!x.classList.contains('mg-shade'))
  nodes.forEach(x=>x.inert=true)
  return ()=>nodes.forEach(x=>x.inert=false)
 },[open,small])
 useLayoutEffect(()=>()=>mark.current?.(),[])
 useLayoutEffect(()=>{if(list.current)list.current.scrollTop=0},[page,query,tab])
 if(!open)return null
 function jump(entry){
  const root=main.current
  let target=root.querySelector('[data-session-find-root]')?.children[entry.row]
  if(entry.branch>=0){
   const details=target?.querySelectorAll(':scope > details')[entry.branch]
   if(details)details.open=true
   target=details?.querySelectorAll(':scope > [data-mg-side]')[entry.child]
  }
  if(!target)return
  if(small)close()
  root.dispatchEvent(new Event('lesson-tail'));follow.current=false
  mark.current?.()
  target.classList.add('mg-hit')
  const timer=setTimeout(()=>target.classList.remove('mg-hit'),1800)
  mark.current=()=>{clearTimeout(timer);target.classList.remove('mg-hit')}
  requestAnimationFrame(()=>{
   if(!target.isConnected)return
   root.scrollTop+=target.getBoundingClientRect().top-root.getBoundingClientRect().top-Math.min(70,root.clientHeight/5)
   if(small){target.tabIndex=-1;target.focus({preventScroll:true});target.removeAttribute('tabindex')}
  })
 }
 const q=query.trim().toLowerCase(),pinned=new Set(pins)
 const rows=tab?data.mine.filter(v=>v.text.toLowerCase().includes(q)):[...data.pics.filter(v=>pinned.has(v.key)),...data.pics.filter(v=>!pinned.has(v.key))]
 const size=tab?50:8,last=Math.max(0,Math.ceil(rows.length/size)-1),at=Math.min(page,last)
 function btn(text,click,props){return h('button',{type:'button',onClick:click,...props},text)}
 function picture(v){
  const saved=pinned.has(v.key)
  return h('section',{className:'mg-photo',key:v.key},
    v.item?h(t_,{item:v.item,chatId:id}):h(U1,{ids:[v.id],chatId:id}),
    h('div',{className:'mg-caption'},h('span',null,v.label),
      btn('原消息',()=>jump(v)),btn(mgIcon('M8 3h8m-7 0v6l-4 5h14l-4-5V3m-3 11v7'),()=>{
       pin(saved?pins.filter(k=>k!==v.key):[v.key,...pins]);turn(0);list.current.scrollTop=0
      },{'aria-pressed':saved,'aria-label':saved?'取消固定':'固定在上方',title:saved?'取消固定':'固定在上方'})))
 }
 function speech(v){
  return btn(h(Yt.Fragment,null,h('small',null,v.label),h('span',null,v.text)),()=>jump(v),{className:'mg-speech',key:v.key})
 }
 function key(e){
  if(e.key==='Escape'&&!document.querySelector('[data-testid=mermaid-overlay]')){e.stopPropagation();close()}
  if(small&&e.key==='Tab'){
   const nodes=box.current.querySelectorAll('button:not(:disabled),input')
   const a=nodes[0],b=nodes[nodes.length-1]
   if(e.shiftKey&&e.target===a||!e.shiftKey&&e.target===b){e.preventDefault();(e.shiftKey?b:a).focus()}
  }
 }
 return h(Yt.Fragment,null,small&&h('div',{className:'mg-shade',onClick:close}),
 h('aside',{ref:box,className:'mg-panel',onKeyDown:key,role:small?'dialog':'complementary','aria-modal':small||undefined,'aria-label':'本课记录'},
 h('div',{className:'mg-head'},...['图片','我的发言'].map((title,i)=>btn(title,()=>{change(i);turn(0)},{key:i,'aria-pressed':tab===i})),
 btn(mgIcon('M6 6l12 12M18 6L6 18'),close,{'aria-label':'关闭本课记录'})),
 tab===1&&h('input',{type:'search',placeholder:'搜索我的发言','aria-label':'搜索我的发言',value:query,onChange:e=>{search(e.target.value);turn(0)}}),
 h(Ede,{chatId:id},h('div',{className:'mg-list',ref:list},rows.length?rows.slice(at*size,(at+1)*size).map(tab?speech:picture):h('p',{role:'status'},tab?q?'没有匹配的发言':'本课还没有你的发言':'本课暂无图片'))),
 last>0&&h('div',{className:'mg-pages'},btn('上一页',()=>turn(at-1),{disabled:!at}),h('span',null,(at+1)+' / '+(last+1)),btn('下一页',()=>turn(at+1),{disabled:at===last}))))
}
