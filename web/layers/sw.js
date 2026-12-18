importScripts('/push-sw.js')
// Only build-time, same-origin program bytes. No request from a device or
// response from a course, auth, notification or event endpoint enters storage.
const files=@FILES@
const prefix='lh-web-program-'
const version=prefix+'@VERSION@'
const absolute=route=>new URL(route,self.location.origin).href
async function checked(route,response){
  if(!response||response.status!==200||response.redirected||response.url!==absolute(route))return false
  const digest=await crypto.subtle.digest('SHA-256',await response.clone().arrayBuffer())
  return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')===files[route]
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const store=await caches.open(version)
  await Promise.all(Object.keys(files).map(async route=>{
    const url=absolute(route)
    if(await checked(route,await store.match(url)))return
    const response=await fetch(url,{redirect:'error',credentials:'omit',cache:'no-store'})
    if(!await checked(route,response))throw Error('Program changed during installation')
    await store.put(url,response)
  }))
  await self.skipWaiting()
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  await self.clients.claim()
  for(const name of await caches.keys())if(name.startsWith(prefix)&&name!==version)await caches.delete(name)
})()))
self.addEventListener('fetch',event=>{
  const req=event.request
  if(req.mode==='navigate'||req.method!=='GET'||req.headers.has('authorization')||req.headers.has('range'))return
  const url=new URL(req.url)
  const key=url.pathname+url.search; if(url.origin!==self.location.origin||!Object.hasOwn(files,key))return
  event.respondWith((async()=>{
    try{
      try{return await fetch(req)}catch{}
      const saved=await (await caches.open(version)).match(absolute(key))
      if(await checked(key,saved))return saved
    }catch{}
    return fetch(req)
  })())
})
self.addEventListener('message',event=>{
  if(event.data==='activate-update')event.waitUntil(self.skipWaiting())
})
