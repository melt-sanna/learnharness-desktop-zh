import {useLayoutEffect,useRef,useState,type ReactNode} from 'react'
import {ScanLineIcon,ImageIcon} from 'lucide-react'
import jsQR from 'jsqr'

// Compare the literal payload. URL parsing would normalize paths and whitespace.
function invite(data:string){
  const prefix=location.origin+'/#invite='
  if(!data.startsWith(prefix)||data.length!==prefix.length+43)return
  const token=data.slice(prefix.length)
  if(/^[A-Za-z0-9_-]{43}$/.test(token))return token
}

function readQR(source:CanvasImageSource,width:number,height:number,limit:number){
  const scale=Math.min(1,limit/Math.max(width,height))
  const canvas=document.createElement('canvas')
  canvas.width=Math.max(1,Math.round(width*scale))
  canvas.height=Math.max(1,Math.round(height*scale))
  const ctx=canvas.getContext('2d',{willReadFrequently:true})!
  ctx.drawImage(source,0,0,canvas.width,canvas.height)
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height)
  return jsQR(pixels.data,pixels.width,pixels.height)
}

type Props={message?:string,retry:ReactNode,onInvite:(token:string)=>void}
export function ScanPair({message,retry,onInvite}:Props){
  const [open,setOpen]=useState(false)
  if(open)return <Scanner cancel={()=>setOpen(false)} onInvite={onInvite}/>
  return <>
    <img width="48" height="48" alt="" src="/assets/icon-192.png"/>
    <h1 className="text-lg font-semibold">连接学习电脑</h1>
    <p role="status" className="text-sm text-muted-foreground">{message}</p>
    <div className="lh-connect-actions">
      <button type="button" data-testid="scan-open" onClick={()=>setOpen(true)}
        className="bg-primary text-primary-foreground"><ScanLineIcon size={19}/>扫码连接</button>
      {retry}
    </div>
  </>
}

const unavailable='相机不可用，请检查相机权限，或从图片识别。'
const paused='相机已关闭。可重新开启相机，或从图片识别。'
function Scanner({cancel,onInvite}:{cancel:()=>void,onInvite:Props['onInvite']}){
  const video=useRef<HTMLVideoElement>(null)
  const stream=useRef<MediaStream|null>(null)
  const generation=useRef(0)
  const timer=useRef(0)
  const [preview,show]=useState(false)
  const [hint,say]=useState('正在开启相机…')

  // A late camera grant or image decode belongs only to its original attempt.
  function stop(){
    generation.current++
    clearTimeout(timer.current)
    stream.current?.getTracks().forEach(track=>track.stop())
    stream.current=null
    if(video.current)video.current.srcObject=null
  }
  function pause(message:string){
    stop()
    show(false)
    say(message)
  }
  function accept(code:NonNullable<ReturnType<typeof jsQR>>){
    const token=invite(code.data)
    if(!token||code.binaryData.length!==code.data.length||
      !code.binaryData.every((byte,i)=>byte===code.data.charCodeAt(i))){
      pause('这不是本站的邀请二维码。请使用学习电脑上显示的新邀请。')
      return
    }
    stop()
    onInvite(token)
  }
  async function start(){
    if(document.hidden)return pause(paused)
    stop()
    const id=generation.current
    const player=video.current!
    show(true)
    say('正在开启相机…')
    try{
      const input=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false})
      if(id!==generation.current||document.hidden){
        input.getTracks().forEach(track=>track.stop())
        return
      }
      stream.current=input
      for(const track of input.getTracks())track.addEventListener('ended',()=>{
        if(id===generation.current)pause(unavailable)
      },{once:true})
      player.srcObject=input
      await player.play()
      if(id!==generation.current)return
      say('将电脑上的邀请二维码完整放入画面。')
      function frame(){
        if(id!==generation.current)return
        if(document.hidden)return pause(paused)
        try{
          if(player.readyState>=2&&player.videoWidth&&player.videoHeight){
            const code=readQR(player,player.videoWidth,player.videoHeight,960)
            if(code)return accept(code)
          }
          timer.current=window.setTimeout(frame,220)
        }catch{pause(unavailable)}
      }
      frame()
    }catch{
      if(id===generation.current)pause(unavailable)
    }
  }
  async function fromFile(file:File){
    pause('正在识别图片…')
    const id=generation.current
    try{
      const bitmap=await createImageBitmap(file)
      try{
        if(id!==generation.current)return
        const code=readQR(bitmap,bitmap.width,bitmap.height,1920)
        if(code)return accept(code)
        say('未识别到二维码。请选用清晰、完整的邀请二维码图片。')
      }finally{bitmap.close()}
    }catch{
      if(id===generation.current)say('无法读取图片，请重新选择。')
    }
  }
  useLayoutEffect(()=>{
    const hide=()=>pause(paused)
    const visibility=()=>{if(document.hidden)hide()}
    window.addEventListener('pagehide',hide)
    document.addEventListener('visibilitychange',visibility)
    void start()
    return ()=>{
      window.removeEventListener('pagehide',hide)
      document.removeEventListener('visibilitychange',visibility)
      stop()
    }
  },[])
  return <section className="lh-scan">
    <video hidden={!preview} ref={video} muted playsInline autoPlay aria-label="扫码预览"/>
    <div className="lh-scan-panel">
      <h1 className="text-lg font-semibold">扫码连接</h1>
      <p role="status" className="text-sm">{hint}</p>
      <p className="text-xs text-muted-foreground">画面和图片仅在本机识别，不会上传。</p>
      <div className="lh-connect-actions">
        {!preview&&<button type="button" onClick={start}>重新开启相机</button>}
        <label className="bg-primary text-primary-foreground"><ImageIcon size={18}/>从图片识别
          <input type="file" data-testid="scan-file" accept="image/*" onChange={e=>{
            const file=e.currentTarget.files?.[0]
            e.currentTarget.value=''
            if(file)void fromFile(file)
          }}/>
        </label>
        <button type="button" data-testid="scan-cancel" onClick={()=>{stop();cancel()}}>取消</button>
      </div>
    </div>
  </section>
}
