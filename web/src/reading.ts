// Preserve the first visible message, not the percentage of a growing transcript.
const places=new Map<string,{id:string,dy:number,y:number}>()
export function reading(main:HTMLElement,id:string,follow:{current:boolean}){
 if(!main||!id)return
 let saved=places.get(id),anchor:HTMLElement|undefined
 const body=main.querySelector('[data-session-find-root]')
 if(!body)return
 let restoring=!!saved,alive=true,programmed=-1
 const edge=()=>main.getBoundingClientRect().top
 function remember(){
   if(!alive||restoring||!main.clientHeight)return
   const distance=main.scrollHeight-main.clientHeight-main.scrollTop
   places.delete(id)
   if(distance<=24){saved=undefined;follow.current=true;return}
   follow.current=false
   const items=body.children
   let low=0,high=items.length
   const top=edge()
   while(low<high){const mid=(low+high)>>1;if(items[mid].getBoundingClientRect().bottom<=top)low=mid+1;else high=mid}
   const row=items[low] as HTMLElement|undefined
   anchor=row
   saved={id:row?.dataset.message||'',dy:row?row.getBoundingClientRect().top-top:0,y:main.scrollTop}
   places.set(id,saved)
   if(places.size>80)places.delete(places.keys().next().value)
 }
 function adjust(){
   if(!alive||!main.isConnected||!main.clientHeight)return
   // When late media resizes a row above us, keep the last settled message
   // in place. Never undo a scroll that has yet to deliver its scroll event.
   if(saved&&(restoring||(!follow.current&&Math.abs(main.scrollTop-saved.y)<1))){
     follow.current=false
     if(!anchor?.isConnected||anchor.dataset.message!==saved.id)anchor=saved.id&&Array.from(body.querySelectorAll<HTMLElement>('[data-message]')).find(x=>x.dataset.message===saved.id)
     main.scrollTop=anchor?main.scrollTop+anchor.getBoundingClientRect().top-edge()-saved.dy:saved.y
     saved.y=main.scrollTop
   }else if(follow.current)main.scrollTop=main.scrollHeight
   else return
   programmed=main.scrollTop
 }
 function take(){restoring=false;programmed=-1;follow.current=false}
 function scroll(){if(Math.abs(main.scrollTop-programmed)<1)return;take();remember()}
 const events=['wheel','touchmove','keydown','lesson-tail']
 function pointer(e:PointerEvent){if(e.target===main)take()}
 main.addEventListener('pointerdown',pointer)
 events.forEach(k=>main.addEventListener(k,take,{passive:true}))
 main.addEventListener('scroll',scroll,{passive:true})
 const observer=new ResizeObserver(adjust)
 observer.observe(body);observer.observe(main)
 const mutation=new MutationObserver(adjust)
 mutation.observe(body,{childList:true,subtree:true})
 // Remain anchored through late media until the reader takes control.
 adjust()
 return ()=>{
   remember();alive=false;observer.disconnect();mutation.disconnect()
   events.forEach(k=>main.removeEventListener(k,take))
   main.removeEventListener('scroll',scroll);main.removeEventListener('pointerdown',pointer)
 }
}

