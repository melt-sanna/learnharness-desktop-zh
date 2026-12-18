import React,{createContext,useContext,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react'
import {Maximize2Icon} from 'lucide-react'
import {call} from './session'
import {useSessionMermaid} from './upstream-prose'

const families={tikz:'technicalDiagrams',smiles:'chemicalStructures',abc:'musicalNotation'}
const labels={tikz:'技术示意图',smiles:'分子结构',abc:'乐谱'}
type Language=keyof typeof families
type Diagram={node:SVGSVGElement,width:number,height:number}
const noop=()=>{}
let fontSheet:Promise<void>|undefined

// Settings and import happen before the worker has a chance to start its
// own timers. Bound these waits without passing any lesson text to the host.
async function startup<T>(request:Promise<T>){
  let timer:number|undefined
  try{
    return await Promise.race([request,new Promise<never>((_,reject)=>{
      timer=window.setTimeout(()=>reject(Error('startup')),20000)
    })])
  }finally{clearTimeout(timer)}
}

function loadFonts(){
  if(fontSheet)return fontSheet
  fontSheet=new Promise<void>((resolve,reject)=>{
    const link=document.createElement('link')
    link.rel='stylesheet'
    link.href='/assets/lesson-blocks/assets/fonts/fonts.css'
    const finish=(ok:boolean)=>{
      clearTimeout(timer)
      link.onload=link.onerror=null
      if(ok){resolve();return}
      fontSheet=undefined
      link.remove()
      reject(Error('fonts'))
    }
    const timer=window.setTimeout(()=>finish(false),20000)
    link.onload=()=>finish(true)
    link.onerror=()=>finish(false)
    document.head.append(link)
  })
  return fontSheet
}

// The only accepted nodes are produced by the pinned plugin's sanitizeSvg
// function in a detached container. Never insert or parse model-authored HTML.
// Keep its rewritten ids, references and palette inside one isolated subtree.
const tags=new Set('svg g defs path rect circle ellipse line polyline polygon text tspan title desc clipPath mask linearGradient radialGradient stop marker pattern use'.split(' '))
function checked(root:HTMLDivElement,language:Language):Diagram{
  const svg=root.querySelector<SVGSVGElement>('.rich-code-blocks--rendered > svg')
  if(!svg||root.querySelectorAll('svg').length!==1)throw Error('diagram')
  const box=svg.viewBox.baseVal
  if(![box.width,box.height].every(v=>v>0&&Number.isFinite(v)))throw Error('dimensions')
  const nodes=[svg,...Array.from(svg.querySelectorAll('*'))]
  for(const el of nodes){
    if(el.namespaceURI!=='http://www.w3.org/2000/svg'||!tags.has(el.localName))throw Error('element')
    for(const attr of Array.from(el.attributes)){
      const key=attr.localName.toLowerCase(),v=attr.value
      if(key==='href'&&el.localName==='use'&&/^#[\w.-]+$/.test(v))continue
      if(/^on/.test(key)||['href','src','base','cursor'].includes(key))throw Error('reference')
      if(/url\s*\(|\\|@import|\/\*|image-set/i.test(v)&&!/^url\(#[\w.-]+\)$/.test(v))throw Error('resource')
      if(key==='style'&&v.split(';').some(rule=>rule.trim()&&!/^--rich-code-blocks-(?:black|carbon|hydrogen):\s*#[0-9a-f]{6}$/i.test(rule.trim())))throw Error('styles')
    }
  }
  const width=Math.min(4000,Math.max(150,box.width*(language==='tikz'?2:1)))
  const height=width*box.height/box.width
  if(!(height>0&&height<=12000))throw Error('size')
  svg.setAttribute('aria-label',labels[language])
  svg.setAttribute('width','100%')
  svg.setAttribute('height','auto')
  svg.style.display='block'
  svg.style.pointerEvents='none'
  return {node:svg,width,height}
}

// A normal lesson with no supported fences makes no extra requests. Each
// lesson has one queue and one disposable native TeX worker. Its get-settings
// call is the only plugin operation offered by this browser host.
function host(){
  const ac=new AbortController()
  const retries=new EventTarget()
  const renderers=new Map<string,any>()
  let cleanup=noop, loading:Promise<void>|undefined, flags:string|undefined
  const start=async()=>{
    const config=await startup(call('manageFigures',{}))
    ac.signal.throwIfAborted()
    flags=JSON.stringify(config)
    if(!config.enabled)return
    const {activate}=await startup(import('/assets/lesson-blocks/main.js'))
    ac.signal.throwIfAborted()
    await activate({
      signal:ac.signal,
      call:async(op:string)=>{
        if(op!=='get-settings')throw Error('read only')
        return {version:1,revision:0,technicalDiagrams:config.technicalDiagrams,
          chemicalStructures:config.chemicalStructures,musicalNotation:config.musicalNotation}
      },
      registerCodeBlock(renderer){
        if(!Object.hasOwn(families,renderer.language))throw Error('language')
        renderers.set(renderer.language,renderer)
        return ()=>renderers.delete(renderer.language)
      },
      cleanup(fn){cleanup=fn},
      registerSettings(){return {dispose:noop,update:noop}},
      onNotification(){return noop},onResync(){return noop}
    })
    if(ac.signal.aborted)cleanup()
  }
  return {
    retries,
    async render(language:Language,source:string,signal:AbortSignal){
      await (loading??=start().catch(()=>{loading=undefined;throw Error('startup')}))
      signal.throwIfAborted()
      ac.signal.throwIfAborted()
      const renderer=renderers.get(language)
      if(!renderer)return null
      if(language==='tikz')await loadFonts()
      signal.throwIfAborted()
      ac.signal.throwIfAborted()
      const target=document.createElement('div')
      const unmount=await renderer.mount(target,{source,language,signal,incomplete:false})
      try {
        signal.throwIfAborted()
        ac.signal.throwIfAborted()
        return checked(target,language)
      } finally {unmount?.()}
    },
    async changed(){
      if(flags===undefined||ac.signal.aborted)return false
      const config=await startup(call('manageFigures',{}))
      return !ac.signal.aborted&&flags!==JSON.stringify(config)
    },
    dispose(){ac.abort();cleanup();renderers.clear()}
  }
}
const RendererContext=createContext<{engine:ReturnType<typeof host>,renew:()=>void}|null>(null)
export function LessonRenderers({children}){
  const [generation,refresh]=useState(0)
  const engine=useMemo(host,[generation])
  useEffect(()=>()=>{
    engine.dispose()
  },[engine])
  useEffect(()=>{
    let active=true
    function foreground(){
      if(document.visibilityState==='visible')engine.changed().then(changed=>{
        if(active&&changed)refresh(n=>n+1)
      }).catch(noop)
    }
    document.addEventListener('visibilitychange',foreground)
    return ()=>{active=false;document.removeEventListener('visibilitychange',foreground)}
  },[engine])
  const ctx=useMemo(()=>({engine,renew:()=>refresh(n=>n+1)}),[engine])
  return <RendererContext.Provider value={ctx}>{children}</RendererContext.Provider>
}

function Surface({diagram}:{diagram:Diagram}){
  const ref=useRef<HTMLSpanElement>(null)
  useLayoutEffect(()=>{
    const el=ref.current!
    const shadow=el.shadowRoot||el.attachShadow({mode:'open'})
    shadow.replaceChildren(diagram.node.cloneNode(true))
    return ()=>shadow.replaceChildren()
  },[diagram])
  return <span className="lh-block-surface" ref={ref} style={{aspectRatio:diagram.width+'/'+diagram.height}}/>
}

export function LessonBlock({language,source,children}:{language:Language,source:string,children:React.ReactNode}){
  const ctx=useContext(RendererContext),engine=ctx?.engine,viewer=useSessionMermaid()
  const ref=useRef<HTMLElement>(null)
  const [ready,show]=useState(false),[attempt,retry]=useState(0)
  const [output,put]=useState<any>(null)
  useEffect(()=>{
    if(!engine||ready)return
    if(typeof IntersectionObserver==='undefined'){show(true);return}
    const observer=new IntersectionObserver(entries=>{
      if(entries.some(e=>e.isIntersecting)){show(true);observer.disconnect()}
    },{root:ref.current?.closest('main')||null,rootMargin:'500px'})
    observer.observe(ref.current!)
    return ()=>observer.disconnect()
  },[engine,ready])
  useEffect(()=>{
    if(!ready||!engine)return
    const ac=new AbortController()
    const publish=value=>{if(!ac.signal.aborted)put({value,source,language,engine,attempt})}
    engine.render(language,source,ac.signal).then(d=>publish(d??'disabled'),err=>{
      // Never display TeX logs or raw input for an unsuccessful render.
      const shared=['startup','fonts','TeX assets unavailable'].includes(err?.message)
      publish(language==='tikz'&&shared?'unavailable':'error')
    })
    return ()=>ac.abort()
  },[ready,language,source,attempt,engine])
  const value=output?.source===source&&output.language===language&&output.engine===engine&&output.attempt===attempt?output.value:null
  // Retry only blocks that failed to load shared resources. Keep successful
  // previews mounted, and never auto-retry a failed TeX compilation.
  useEffect(()=>{
    if(!engine||value!=='unavailable')return
    const resume=()=>retry(n=>n+1)
    engine.retries.addEventListener('retry',resume)
    window.addEventListener('online',resume)
    return ()=>{
      engine.retries.removeEventListener('retry',resume)
      window.removeEventListener('online',resume)
    }
  },[value,engine])
  if(!engine)return children
  const label=labels[language]
  const again=()=>{
    if(value==='unavailable'){engine.retries.dispatchEvent(new Event('retry'));return}
    if(value==='disabled')ctx?.renew()
    retry(n=>n+1)
    show(true)
  }
  if(!value||typeof value==='string')return <section ref={ref} className="lh-block lh-block-notice" data-testid={'block-'+language}>
    <span role="status">{!value?(ready?'正在绘制'+label+'…':'等待绘制'+label)
      :value==='disabled'?'电脑端未启用'+label
      :value==='unavailable'?'技术示意图资源加载失败，请检查连接后重试。'
      :'暂时无法绘制'+label}</span>
    {value&&<button type="button" onClick={again}>重试</button>}
    {value&&(language!=='tikz'||value==='disabled')?children:<details><summary>查看源码</summary>{children}</details>}
  </section>
  const expand=()=>viewer?.openLayer?.(<Surface diagram={value}/>,value.width,value.height)
  return <section ref={ref} className="lh-block" data-testid={'block-'+language} data-rendered="">
    <button type="button" className="lh-block-preview" aria-label={'全屏查看'+label} onClick={expand} style={{maxWidth:value.width}}>
      <Surface diagram={value}/>
    </button>
    <div className="lh-block-caption"><span>{label}</span>
      <button type="button" onClick={expand}><Maximize2Icon className="size-4" aria-hidden="true"/>放大</button></div>
    <details><summary>查看源码</summary>{children}</details>
  </section>
}
