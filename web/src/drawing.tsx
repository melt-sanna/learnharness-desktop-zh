import katex from 'katex'
import React,{createContext,useContext,useEffect,useRef,useState} from 'react'
import {PencilIcon,XIcon} from 'lucide-react'
import {call,useDraft} from './session'
import {createRoot} from 'react-dom/client'
import {flushSync} from 'react-dom'
import {MarkdownDisplayOnlyContext} from './components/md-blocks'
import {Rich} from './rich'
import {mountSheet} from './pad/sheet'
import {Sheets} from './pad/state'
import {appPalette} from './pad/theme'
import {exportSheet} from './pad/capture'
import {DEFAULT_LIGHT_INK_COLOR,DEFAULT_DARK_INK_COLOR} from './pad/settings'

export const Drawing=createContext(null)
const labels={Pen:'画笔',Eraser:'橡皮擦',Hand:'移动',Undo:'撤销',Clear:'清空'}
const reasons={unverified:'电脑插件版本待核实',restricted:'电脑已开启受限模式',restart:'请在电脑上重启应用',
 pluginError:'请在电脑上检查插件',transition:'电脑正在切换插件',desktopOnly:'请在电脑上管理'}
const drawings=new WeakSet()
export const isDrawing=p=>drawings.has(p)
export function withinLimit(images){
 return images.length<=4&&images.reduce((n,p)=>n+p.data.length*3/4-(p.data.endsWith('==')?2:p.data.endsWith('=')?1:0),0)<=5242880
}
function imageURL({data,mimeType}){
 if(!/^image\/(jpeg|png|webp)$/.test(mimeType))throw Error('image')
 return URL.createObjectURL(new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],{type:mimeType}))
}
export function DrawingPreview({photos}){
 const image=photos.images.find(p=>drawings.has(p))
 const [url,show]=useState('')
 useEffect(()=>{
   if(!image)return
   const src=imageURL(image)
   show(src)
   return()=>URL.revokeObjectURL(src)
 },[image])
 return image&&<div className="lh-draw-preview">
   {url&&<img data-testid="draw-preview" alt="绘制附件" src={url}/>}
   <span>已附绘图</span>
   <button type="button" disabled={photos.loading} onClick={()=>photos.setImages(old=>old.filter(p=>p!==image))}>移除绘图</button>
 </div>
}

// mountReference runs after a frame, outside React's commit. Snapshot only
// the classroom's display-only inline projection, never interactive blocks.
function renderReference(target:HTMLElement,text:string){
 const body=document.createElement('div')
 body.className='lesson-reference'
 for(const part of text.split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+\$|\\\[[\s\S]+?\\\]|\\\(.+?\\\))/g)){
   if(!/^(?:\$|\\\[|\\\()/.test(part)){body.append(document.createTextNode(part));continue}
   const displayMode=part.startsWith('$$')||part.startsWith('\\[')
   const n=displayMode||part.startsWith('\\')?2:1
   const span=document.createElement('span')
   katex.render(part.slice(n,-n),span,{displayMode,trust:false,throwOnError:false,output:'html',maxExpand:500,maxSize:20})
   body.append(span)
 }
 target.append(body)
}

function host(chatId,card){
 return {ui:{
   mountButton(target,props){
     const button=document.createElement('button')
     button.type='button'
     button.title=labels[props.label]
     button.setAttribute('aria-label',button.title)
     // These icons are static literals in the pinned Drawing Pad distribution.
     if(props.icon)button.innerHTML=props.icon
     else button.textContent=button.title
     button.onclick=props.onClick
     target.append(button)
     return {dispose:()=>button.remove(),update({variant,disabled}){
       button.disabled=disabled
       if(['Pen','Eraser','Hand'].includes(props.label))button.setAttribute('aria-pressed',String(variant==='secondary'))
     }}
   },
   mountMarkdown(target,{text},{signal}){
     renderReference(target,text)
     const urls=[]
     if(target.classList.contains('drawing-pad-reference-question')&&card?.media?.length){
       target.ready=Promise.all(card.media.map(async mediaId=>{
         const image=document.createElement('img')
         target.append(image)
         const result=await call('media',{chatId,mediaId})
         signal.throwIfAborted()
         image.src=imageURL(result)
         urls.push(image.src)
         await image.decode()
       }))
     }
     return {dispose:()=>urls.forEach(url=>URL.revokeObjectURL(url))}
   }
 }}
}

function useSheet(key,photos){
 const [saved,remember,clear]=useDraft('drawing:'+key,null)
 function open(){
   if(saved)return saved
   const sheets=new Sheets(()=>{},()=>{})
   sheets.setColor(appPalette().mode==='light'?DEFAULT_LIGHT_INK_COLOR:DEFAULT_DARK_INK_COLOR)
   sheets.setImageScale(100)
   const pad={sheets,state:sheets.session(key,'teaching')}
   remember(pad)
   return pad
 }
 return {photos,open,clear:()=>clear(saved)}
}
export function useDrawing({chatId,card,photos,readingPhotos,enabled,busy,go,expand}){
 const key=JSON.stringify([chatId,card?.occurrence??null])
 const [revealed]=useDraft('reveal:'+key,false)
 const waiting=card?.requiresReveal&&!revealed
 const answer=useSheet(key,photos),reading=useSheet('reading:'+key,readingPhotos)
 const [active,setActive]=useState(null)
 const close=()=>setActive(null)
 const locked=busy||photos.loading||readingPhotos.loading
 useEffect(()=>{setActive(null)},[key,enabled,busy])
 const controls=enabled?{locked,open(place){
   if(locked)return
   const before=place==='reading'||waiting
   const pad=(before?reading:answer).open()
   setActive({key,pad,before,card:before?null:card})
 }}:null
 const dialog=active&&active.key===key&&enabled&&!busy&&<PadDialog {...{chatId,go,close,expand}} pad={active.pad} card={active.card} before={active.before}
   target={active.before?reading.photos:answer.photos} other={active.before?answer.photos:reading.photos}/>
 return {controls,dialog,waiting,clear(){answer.clear();reading.clear()}}
}
export function DrawButton({place='open'}){
 const pad=useContext(Drawing)
 if(!pad)return null
 return <button className="lh-draw-button" data-testid={'draw-'+place} type="button" disabled={pad.locked}
   aria-label={place==='reading'?'绘制阅读思路':'绘制'} onClick={()=>pad.open(place)}>
   <PencilIcon aria-hidden="true" className="size-4"/>绘制
 </button>
}

async function checkPlugin(){
 const data=await call('manageRead',{})
 const plugin=data?.plugins?.find(p=>p.plugin==='drawing-pad')
 if(!plugin||typeof plugin.enabled!=='boolean')throw Error('unknown')
 if(plugin.blocked!=null)return Object.hasOwn(reasons,plugin.blocked)?reasons[plugin.blocked]:'请在电脑上检查插件'
 return plugin.enabled?'':'手写画板已停用'
}
function PadDialog({pad,card,before,chatId,target,other,go,close,expand}){
 const {sheets,state}=pad
 const dialog=useRef(null),container=useRef(null),mounted=useRef(null)
 const [problem,report]=useState(null),[attempt,retry]=useState(0)
 const [ink,mark]=useState(false),[saving,lock]=useState(false),[error,warn]=useState('')
 React.useLayoutEffect(()=>{
   const el=dialog.current
   el.showModal()
   return()=>el.close()
 },[])
 useEffect(()=>{
   let live=true
   function refresh(){report(null);retry(i=>i+1)}
   function foreground(){if(!document.hidden)refresh()}
   document.addEventListener('visibilitychange',foreground)
   checkPlugin().then(message=>{if(live)report(message)}).catch(()=>{if(live)report('未能读取手写画板状态')})
   return()=>{live=false;document.removeEventListener('visibilitychange',foreground)}
 },[attempt])
 useEffect(()=>{
   if(problem!=='')return
   const ac=new AbortController()
   // On pen-equipped tablets, reject palms during and briefly after pen contact.
   let penAt=-Infinity
   const guard=(e:PointerEvent)=>{
     if(e.pointerType==='pen')penAt=performance.now()
     else if(e.pointerType==='touch'&&e.type==='pointerdown'&&performance.now()-penAt<700)e.stopPropagation()
   }
   for(const event of ['pointerdown','pointermove','pointerup'])
     container.current.addEventListener(event,guard,{capture:true,signal:ac.signal})
   const input=card?{type:'answer',available:true,revealed:true,question:{...card,question:card.text,
     occurrence:{toolName:card.kind},options:card.options||[]}}:{type:'text'}
   const update=()=>mark(!!state.draft?.hasInk)
   const off=sheets.onChange(update)
   update()
   const sheet=mountSheet(container.current,host(chatId,card),sheets,state,input,ac.signal)
   mounted.current={sheet,signal:ac.signal}
   return()=>{off();mounted.current=null;ac.abort();sheets.dropUntouched(state)}
 },[problem])
 async function save(){
   const current=mounted.current
   if(!current||saving||target.loading||other.loading)return
   current.sheet.flush()
   const snap=sheets.capture(state)
   if(!snap?.sendImage)return
   lock(true);warn('')
   try{
     const {mimeType,data}=await exportSheet(snap,current.signal)
     if(current.signal.aborted)return
     const image={mimeType,data}
     const next=[...target.images.filter(p=>!drawings.has(p)),image]
     if(!withinLimit([...next,...other.images]))return warn('最多 4 张图片，共 5 MiB。请先移除部分附件，笔迹已保留。')
     drawings.add(image)
     target.setImages(next)
     expand()
     close()
   }catch{if(!current.signal.aborted)warn('保存失败，笔迹已保留，请重试。')}
   finally{lock(false)}
 }
 return <dialog className="lh-draw-dialog" ref={dialog} aria-label="手写画板" onCancel={e=>{e.preventDefault();close()}}
   onKeyDown={e=>{
     e.stopPropagation()
     if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&!saving){e.preventDefault();mounted.current?.sheet.undo()}
   }}>
   <div className="lh-draw-bar">
     <button type="button" aria-label="关闭画板" onClick={close}><XIcon className="size-5"/></button>
     <strong>{before?'阅读思路':card?'答题画板':'追问画板'}</strong>
     <button type="button" className="lh-draw-save" disabled={!ink||saving||problem!==''} onClick={save}>保存为附件</button>
   </div>
   {problem===''?<div className="lh-draw-stage" inert={saving} ref={container}/>:
     <div className="lh-draw-info" role="status">
       {problem===null?'正在读取手写画板状态…':<><p>{problem}</p>
         <p>设置 → 电脑插件与模型 → 手写画板</p>
         <button type="button" onClick={()=>{report(null);retry(i=>i+1)}}>重试</button>
         <button type="button" onClick={()=>go('manage')}>打开设置</button></>}
     </div>}
   {problem===''&&<div className="lh-draw-note" role={error?"alert":"status"}>{error||'关闭保留草稿，保存后需手动发送'}</div>}
 </dialog>
}
