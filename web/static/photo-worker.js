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

;(function(){
 const original=self.onmessage
 self.onmessage=async event=>{
  const {kind,payload}=event.data||{}
  if(kind!=='hash'&&kind!=='body')return original.call(self,event)
  try{
   const bytes=new TextEncoder().encode(JSON.stringify(payload))
   const output=kind==='hash'?await crypto.subtle.digest('SHA-256',bytes):bytes.buffer
   self.postMessage(output,[output])
  }catch{self.postMessage({error:true})}
 }
})()
