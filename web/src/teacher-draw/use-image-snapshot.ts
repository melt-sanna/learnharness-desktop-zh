import {createContext,useContext,useEffect,useState} from 'react'
export const FigureScope=createContext<any>(null)

// As in the native hook, never display a stale snapshot while a new lookup is in flight.
export function useImageSnapshot(mediaId?:string) {
  const {chatId,call,photo}=useContext(FigureScope)
  const {width,height}=photo??{}
  const key=mediaId && JSON.stringify([chatId,mediaId,width,height])
  const [loaded,put]=useState<any>(null)
  useEffect(()=>{
    if(!key)return
    let stale=false
    async function load(){
      const v=await call('media',{chatId,mediaId})
      if(stale)return
      if(!['image/png','image/jpeg'].includes(v?.mimeType)||typeof v.data!=='string'||v.data.length>7*1024*1024)throw Error()
      const bytes=Uint8Array.from(atob(v.data),c=>c.charCodeAt(0))
      const bitmap=await createImageBitmap(new Blob([bytes],{type:v.mimeType}))
      const matches=bitmap.width===width&&bitmap.height===height
      bitmap.close()
      if(!matches)throw Error()
      if(!stale)put({key,image:v,failed:false})
    }
    load().catch(()=>{if(!stale)put({key,failed:true})})
    return ()=>{stale=true}
  },[key,chatId,mediaId,width,height,call])
  return key && loaded?.key===key ? loaded : {failed:false}
}
