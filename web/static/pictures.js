if(!document.querySelector('meta[name=lh-workbench]')&&location.pathname==='/'){
 location.replace('/tools'+location.hash)
}else{
// A bookmark and the in-app router must agree before authentication consumes a notice.
;(()=>{
 const {pathname,hash,search}=location
 const m=pathname.match(/^\/chat\/([\w-]{1,128})$/)
 const special=/^#(?:notice|invite)=/.test(hash)
 let dest=hash
 if(!special){
   const plugin=pathname.match(/^\/plugins\/([\w-]+)\/[\w-]+$/)
   if(plugin){
     const targets=new Map([['flashcards','flash'],['learning-path','paths'],['learnharness-mastery','mastery'],['study-timer','timer'],['learning-heatmap','heatmap'],['usage','usage']])
     dest='#'+(targets.get(plugin[1])||'manage')
   }
   if(m)dest=m[1]==='new'?(new URLSearchParams(search).get('mode')==='practice'?'#practice':'#teach'):'#chat/'+m[1]
   if(pathname==='/settings'||pathname==='/settings.html')dest='#settings'
   if(pathname==='/tools'&&!hash)dest='#home'
 }
 if(pathname!=='/'||search)history.replaceState(null,'','/'+dest)
})()


// Same-origin dedicated worker. No persistence, fetch, or diagnostic payloads.
async function processPicture(file,report){
 if(file.size>24*1024*1024||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('format')
 const view=new DataView(await file.slice(0,524288).arrayBuffer())
 const byte=i=>view.getUint8(i),short=i=>view.getUint16(i)
 let w=0,h=0
 if(short(0)===0xffd8){
  for(let i=2;i+9<view.byteLength;){
   if(byte(i)!==255)break
   if(byte(i+1)===255){i++;continue}
   if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(byte(i+1))){h=short(i+5);w=short(i+7);break}
   const n=short(i+2);if(n<2)break;i+=2+n
  }
 }else if(view.getUint32(0)===0x89504e47){w=view.getUint32(16);h=view.getUint32(20)}
 else if(view.getUint32(0)===0x52494646&&view.getUint32(8)===0x57454250){
  const tag=byte(15)
  if(tag===88){if(byte(20)&2)throw Error('format');w=1+(view.getUint32(24,true)&16777215);h=1+(view.getUint32(27,true)&16777215)}
  if(tag===76){const n=view.getUint32(21,true);w=1+(n&16383);h=1+((n>>>14)&16383)}
  if(tag===32){w=view.getUint16(26,true)&16383;h=view.getUint16(28,true)&16383}
 }
 if(!w||!h)throw Error('decode')
 if(w*h>32000000||Math.max(w,h)>16384)throw Error('pixels')
 const start=performance.now(),max=Math.max(w,h)
 let img,cleanup=()=>{}
 try{
  const worker=typeof document==='undefined'
  if(worker){
   img=await createImageBitmap(file,max>1920?(w>=h?{resizeWidth:1920,resizeQuality:'high'}:{resizeHeight:1920,resizeQuality:'high'}):{})
   cleanup=()=>img.close()
  }else{
   const url=URL.createObjectURL(file);img=new Image()
   cleanup=()=>{img.src='';URL.revokeObjectURL(url)}
   img.src=url;await img.decode()
  }
  report('decode',performance.now()-start)
  const ratio=Math.min(1,1920/Math.max(img.width,img.height))
  const width=Math.max(1,Math.round(img.width*ratio)),height=Math.max(1,Math.round(img.height*ratio))
  const canvas=worker?new OffscreenCanvas(width,height):document.createElement('canvas')
  canvas.width=width;canvas.height=height
  const ctx=canvas.getContext('2d',{alpha:false})
  ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height);ctx.drawImage(img,0,0,width,height)
  cleanup();cleanup=()=>{}
  const encodeStart=performance.now()
  let blob
  for(const quality of [.9,.76,.6,.45]){
   blob=worker?await canvas.convertToBlob({type:'image/jpeg',quality}):await new Promise(res=>canvas.toBlob(res,'image/jpeg',quality))
   if(blob&&blob.size<=1270000)break
  }
  canvas.width=1
  if(!blob||blob.size>1270000)throw Error('pixels')
  const data=await new Promise((res,rej)=>{const reader=new FileReader();reader.onload=()=>res(reader.result.split(',')[1]);reader.onerror=reader.onabort=rej;reader.readAsDataURL(blob)})
  report('encode',performance.now()-encodeStart,blob.size)
  return {mimeType:'image/jpeg',data,blob}
 }finally{cleanup()}
}
if(typeof document==='undefined')self.onmessage=async({data})=>{
 try{
  if(!self.createImageBitmap||!self.OffscreenCanvas)return postMessage({fallback:true})
  const value=await processPicture(data,(stage,ms,size)=>postMessage({stage,ms,size}))
  postMessage({value})
 }catch(e){postMessage({error:['format','pixels'].includes(e.message)?e.message:'decode'})}
}
;
(()=>{
 window.addEventListener('storage',e=>{if(e.key==='remote.theme')window.dispatchEvent(new Event('lh-theme'))})
 let cancel,active
 const diagnostics=[]
 function mark(stage,ms=0,bytes=0){
  diagnostics.push({stage,ms:Math.round(ms),bytes:bytes||0})
  if(diagnostics.length>64)diagnostics.shift()
 }
 function begin(text,stop){
  if(active)throw Error('busy')
  const bar=document.createElement('div'),label=document.createElement('span'),button=document.createElement('button')
  bar.className='picture-progress';bar.setAttribute('role','status');label.textContent=text;button.textContent='取消';button.type='button'
  bar.append(label,button);document.body.append(bar);active=bar
  button.onclick=cancel=()=>{mark('cancel');stop()}
  return {update:t=>label.textContent=t,done:()=>{bar.remove();if(active===bar){active=null;cancel=null}}}
 }
 async function convert(files){
  if(!files.length||files.length>4)throw Error('format')
  const ctrl=new AbortController(),signal=ctrl.signal
  const bar=begin('准备图片',()=>ctrl.abort())
  const result=[]
  try{
   for(const file of files){
    if(signal.aborted)throw Error('cancel')
    bar.update('处理图片 '+(result.length+1)+' / '+files.length)
    mark('select',0,file.size)
    const value=await new Promise((resolve,reject)=>{
     let worker,done=false
     const end=(value,err)=>{if(done)return;done=true;clearTimeout(timer);worker?.terminate();signal.removeEventListener('abort',abort);err?reject(Error(err)):resolve(value)}
     const abort=()=>end(null,'cancel'),timer=setTimeout(()=>end(null,'timeout'),16000)
     signal.addEventListener('abort',abort,{once:true})
     const fallback=()=>{
      worker?.terminate()
      if(done)return
      mark('fallback')
      processPicture(file,mark).then(v=>end(v),()=>end(null,'decode'))
     }
     try{
      worker=new Worker('/photo-worker.js')
      worker.onerror=e=>{e.preventDefault();fallback()}
      worker.onmessage=({data:d})=>{
       if(d.fallback)return fallback()
       if(d.stage)return mark(d.stage,d.ms,d.size)
       end(d.value,d.error)
      }
      worker.postMessage(file)
     }catch{fallback()}
    })
    result.push(window.photoIO.capture(value))
   }
   mark('ready');return result
  }catch(e){mark('selection_failed');throw e}finally{bar.done()}
 }
 window.lessonPhotos={convert,mark,begin,summary:()=>diagnostics.map(v=>({...v})),cancel:()=>cancel?.()}
})()

;(function(){
 async function compute(kind,payload){
  const work=()=>JSON.stringify(payload)
  let w,t
  try{
   if(typeof Worker==='function'){
    w=new Worker('/photo-worker.js')
    return await new Promise((ok,bad)=>{
     t=setTimeout(()=>bad(Error('timeout')),9000)
     w.onerror=()=>bad(Error('worker'))
     w.onmessage=e=>e.data.error?bad(Error('encode')):ok(e.data)
     w.postMessage({kind,payload})
    })
   }
  }catch(e){if(e.message==='timeout')throw e}finally{clearTimeout(t);w?.terminate()}
  const data=new TextEncoder().encode(work())
  return kind==='hash'?crypto.subtle.digest('SHA-256',data):data.buffer
 }
 window.photoIO={compute,async hash(op,args){
  return Array.from(new Uint8Array(await compute('hash',[op,{...args,revision:undefined}]))).join('-')
 },record(record){
  const res=new Response(null,{headers:{'Content-Type':'application/json'}})
  res.json=async()=>record
  return res
 }}
})()

;(function(){
 const cache=new Map()
 function collect(){
  const used=new Set([...document.images].map(img=>img.src))
  for(const [k,url] of cache)if(cache.size>4&&!used.has(url)){URL.revokeObjectURL(url);cache.delete(k)}
 }
 window.photoIO.capture=value=>{
  if(value.blob&&value.mimeType==='image/jpeg'){
   if(!cache.has(value.data)&&cache.size<12)cache.set(value.data,URL.createObjectURL(value.blob))
   delete value.blob
   setTimeout(collect,1200)
  }
  return value
 }
 window.photoIO.source=image=>cache.get(image.data)||('data:'+image.mimeType+';base64,'+image.data)
})()

}