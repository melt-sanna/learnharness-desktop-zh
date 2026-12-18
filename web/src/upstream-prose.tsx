import {useMemo,useState,type ReactNode} from 'react'
import {createPortal} from 'react-dom'
import {InteractionLayersProvider} from './components/interaction-layers'
import {MermaidOverlay, SessionMermaidContext, type SessionImage} from './components/session-overlay'
export {useSessionMermaid, type SessionImage} from './components/session-overlay'

type Focus = {image:SessionImage} | {chart:string} | {svg:string,inverted:boolean}
function Figures({children}:{children:ReactNode}){
 const [focus,setFocus]=useState<Focus|null>(null)
 const api=useMemo(()=>({
  openLayer(preview:ReactNode,width:number,height:number){
   if(!preview||![width,height].every(v=>Number.isFinite(v)&&v>0&&v<=20000))return
   setFocus({image:{preview,width,height} as SessionImage})
  },
  openMermaid(chart:string){setFocus({chart})},
  openFigure(svg:string,inverted:boolean){setFocus({svg,inverted})},
  openImage({src,width,height}:SessionImage){
   // Media owns these object URLs. No URL resolution against the document.
   if(!src.startsWith('blob:'+location.origin+'/') ||
      ![width,height].every(v=>Number.isFinite(v)&&v>0))return
   setFocus({image:{src,width,height}})
  }
 }),[])
 return <InteractionLayersProvider>
  <SessionMermaidContext.Provider value={api}>
   {children}
   {focus && createPortal(<MermaidOverlay {...focus} onClose={()=>setFocus(null)}/>,document.body)}
  </SessionMermaidContext.Provider>
 </InteractionLayersProvider>
}
export function SessionFigures({chatId,children}:{chatId:string,children:ReactNode}){
 return <Figures key={chatId}>{children}</Figures>
}
