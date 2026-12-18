import * as React from 'react'
import {createContext,useContext,useEffect,useMemo,useState,useSyncExternalStore} from 'react'
import * as device from '/device.js?desk=1'
import {BellIcon,LogOutIcon} from 'lucide-react'
import {currentRoute} from './routes'
import {ScanPair} from './scan'

// Only in-memory UI state. Each authenticated mount has a different store.
// Old asynchronous callbacks retain their original key and cannot mutate
// a different conversation or a newly paired browser's drafts.
function memory(){
  const values=new Map(), listeners=new Set<()=>void>()
  return {
    values,
    provisional:false,
    listen(fn:()=>void){listeners.add(fn);return ()=>{listeners.delete(fn)}},
    update(){for(const fn of listeners)fn()},
    reset(){values.clear();listeners.clear()}
  }
}
const Drafts=createContext<ReturnType<typeof memory>|null>(null)
let current:ReturnType<typeof memory>|null=null
export function clearDraft(key:string,...expected:any[]){
  if(!current || (expected.length && current.values.get(key)!==expected[0]))return
  if(current.values.delete(key))current.update()
}
export function useDraft(key:string,initial:any){
  const store=useContext(Drafts)!
  const fallback=useMemo(()=>typeof initial==='function'?initial():initial,[store,key])
  const get=()=>store.values.has(key)?store.values.get(key):fallback
  const value=useSyncExternalStore(store.listen,get)
  const [set,clear]=useMemo(()=>[
    (next:any)=>{
      if(current!==store&&!store.provisional)return
      const previous=get()
      const updated=typeof next==='function'?next(previous):next
      if(!Object.is(previous,updated)){store.values.set(key,updated);store.update()}
    },
    (...expected:any[])=>{if(current===store)clearDraft(key,...expected)}
  ],[key,store])
  return [value,set,clear] as const
}

const messages={
  PAIR_REQUIRED:'请扫描电脑上的邀请二维码。',
  PAIR_REJECTED:'电脑拒绝了本次邀请。请核对设备后重新连接。',
  PAIR_EXPIRED:'邀请已过期。请在电脑上重新生成二维码。',
  REVOKED:'电脑已撤销此浏览器的访问权限。',
  FORBIDDEN:'请使用电脑提供的手机网页地址。',
  STORAGE_UNAVAILABLE:'请允许浏览器使用站点存储。',
  PUSH_DENIED:'浏览器未允许通知，仍可继续学习。',
  PUSH_UNAVAILABLE:'当前浏览器暂时无法启用通知。',
  OFFLINE:'连接暂时中断，正在重连…',
  RATE_LIMIT:'请求较多，稍后自动重连。'
}
const unpaired=(code:string)=>code==='REVOKED'||code==='PAIR_REQUIRED'
const transient=(code:string)=>['OFFLINE','CLOSED','closed','STREAM_ENDED','SESSION_EXPIRED','RATE_LIMIT','unavailable'].includes(code)
const demo=location.protocol==='http:'&&['127.0.0.1','localhost'].includes(location.hostname)&&typeof device.logout!=='function'
const validId=(s:any)=>typeof s==='string'&&/^[\w-]{1,128}$/.test(s)
const special=()=>/^#(?:invite|notice)=/.test(location.hash)
const route=()=> '#'+currentRoute()
const pushKey='lh:phone-push-configured'
let pushConfigured:string|null=null
try { pushConfigured=localStorage.getItem(pushKey) } catch {}
function rememberPush(value:boolean){
  pushConfigured=value?'yes':'no'
  try { localStorage.setItem(pushKey,pushConfigured) } catch {}
}
let issue:(e:any)=>void=()=>{}
const streams=new Set<()=>void>()
export async function call(op:string,args:any={}){
  const owner=current
  if(!owner)throw Object.assign(Error('PAIR_REQUIRED'),{code:'PAIR_REQUIRED'})
  try{
    const result=await device.call(op,args)
    if(owner!==current)throw Object.assign(Error('closed'),{code:'closed'})
    return result
  }catch(e){
    // A missing optional plugin is an error for its own view. The relay
    // connection and watch stream can still be healthy.
    const featureUnavailable=e?.code==='unavailable'&&/^(?:stats|flash|activity|manage)[A-Z]/.test(op)
    if(owner===current&&!featureUnavailable)issue(e)
    throw e
  }
}
export function subscribe(args:any,handlers:any){
  const owner=current
  if(!owner)return ()=>{}
  let stopped=false
  const close=()=>{if(!stopped){stopped=true;streams.delete(close);cancel()}}
  const cancel=device.subscribe(args,{
    onHeartbeat:t=>{if(owner===current&&!stopped)handlers.onHeartbeat?.(t)},
    onEvent:e=>{
      if(owner!==current||stopped)return
      handlers.onEvent(e)
      if(e.type==='end')close()
    },
    onError:e=>{
      if(owner!==current||stopped)return
      close()
      if(unpaired(e.code))issue(e)
      else handlers.onError?.(e)
    }
  })
  streams.add(close)
  return close
}

type View={state:string,code?:string,message?:string,store?:ReturnType<typeof memory>|null}
const Actions=createContext<any>(null)
export function useOpening(){return useContext(Actions).opening}
function lifecycle(render:(view:View)=>void,initial:ReturnType<typeof memory>){
  let staging:ReturnType<typeof memory>|null=initial
  let live=true, generation=0, busy=false, again=false, blocked=false, state='connecting'
  let watchStop:(()=>void)|undefined, lastBeat=0, backoff=1000, previous=route()
  let retry:number, refresh:number, wake:number, changed:string|undefined, dirty=false
  const events=new AbortController()
  const update=(next:string,message='',code='')=>{
    state=next
    if(live)render({state,code,message,store:current})
  }
  const stopWatch=()=>{watchStop?.();watchStop=undefined;lastBeat=0}
  const clear=()=>{
    if(staging){staging.provisional=false;staging.reset();staging=null}
    stopWatch()
    for(const stop of streams)stop()
    current?.reset()
    current=null
    clearTimeout(refresh);clearTimeout(retry);clearTimeout(wake)
    dirty=false;changed=undefined
  }
  function lock(code:string){
    ++generation;blocked=true;busy=again=false
    clear()
    rememberPush(false)
    previous='#home'
    history.replaceState(null,'',location.pathname)
    update('locked',messages[code]||messages.PAIR_REQUIRED)
  }
  function notify(chatId?:string){
    const id=validId(chatId)?chatId:undefined
    changed=dirty&&id!==changed?undefined:id
    if(dirty)return
    dirty=true
    refresh=window.setTimeout(()=>{
      const detail=changed?{chatId:changed}:{}
      changed=undefined;dirty=false
      if(live&&current)window.dispatchEvent(new CustomEvent('lh-change',{detail}))
    },160)
  }
  function offline(code='OFFLINE'){
    if(!live||blocked)return
    const already=state==='offline'
    update('offline',code==='RATE_LIMIT'?messages.RATE_LIMIT:messages.OFFLINE)
    if(already&&retry)return
    const wait=code==='RATE_LIMIT'?30000:backoff
    backoff=Math.min(30000,backoff*2)
    retry=window.setTimeout(()=>{retry=0;recover()},wait)
  }
  issue=e=>{
    if(!live)return
    if(unpaired(e?.code))lock(e.code)
    else if(transient(e?.code))offline(e.code)
  }
  function watch(){
    if(watchStop||!live||!current)return
    lastBeat=Date.now()
    const owner=current,opened=lastBeat
    watchStop=device.subscribe({watch:true},{
      onHeartbeat:t=>{
        if(current!==owner)return
        lastBeat=t
        // A server can send the initial comment and fail immediately.
        // Reset the retry delay only on a sustained subscription.
        if(t-opened>=20000)backoff=1000
      },
      onEvent:e=>{if(current===owner&&e.type==='changed')notify(e.data?.chatId)},
      onError:e=>{
        if(owner!==current||!live)return
        stopWatch()
        if(unpaired(e?.code))lock(e.code)
        else offline(e?.code)
      }
    })
  }
  const stale=()=>!watchStop||(!demo&&(Date.now()-lastBeat>65000||Date.now()<lastBeat))
  function navigate(id:string){
    const target='#chat/'+id
    if(location.hash!==target){
      history.replaceState(null,'',location.pathname+target)
      if(current)window.dispatchEvent(new HashChangeEvent('hashchange'))
    }
    previous=target
  }
  async function recover(scannedInvite?:string){
    if(!live||blocked)return
    if(busy){again=true;return}
    busy=true
    clearTimeout(retry);retry=0
    const version=generation
    const valid=()=>live&&version===generation
    const mounted=!!current
    let switching=false
    try{
      const target=await device.connect({scannedInvite,onPair:({code})=>{
        if(!valid())return
        switching=true
        stopWatch()
        update('pairing','',code)
      }})
      if(!valid())return
      if(mounted&&!switching&&!validId(target?.chatId)){
        // Revalidate even if the short bearer is still locally fresh. Only
        // reads and subscriptions are repeated during recovery.
        await device.call('home',{})
        if(!valid())return
      }
      if(switching){
        if(mounted)clear()
        rememberPush(false)
      }
      if(validId(target?.chatId))navigate(target.chatId)
      else if(!location.hash&&mounted)history.replaceState(null,'',location.pathname+previous)
      current??=staging??memory()
      current.provisional=false
      staging=null
      if(stale())stopWatch()
      if(!mounted||switching)backoff=1000
      watch()
      update('online')
      if(mounted)notify()
    }catch(e:any){
      if(!valid())return
      if(unpaired(e?.code))return lock(e.code)
      if(['PAIR_EXPIRED','PAIR_REJECTED','FORBIDDEN','STORAGE_UNAVAILABLE'].includes(e?.code)){
        blocked=true
        stopWatch()
        update('locked',messages[e.code])
      }else offline(e?.code)
    }finally{
      if(valid()){
        busy=false
        if(again){again=false;void recover()}
      }
    }
  }
  function retryNow(){blocked=false;void recover()}
  function onHash(event:Event){
    if(!special()){previous=route();return}
    event.stopImmediatePropagation()
    if(!/^#(?:invite|notice)=[\w-]{43}$/.test(location.hash)){
      history.replaceState(null,'',location.pathname+previous)
      return
    }
    retryNow()
  }
  function onWake(){
    if(document.hidden||blocked||!live)return
    clearTimeout(wake)
    wake=window.setTimeout(()=>void recover(),250)
  }
  const opts={signal:events.signal}
  window.addEventListener('hashchange',onHash,{...opts,capture:true})
  window.addEventListener('offline',()=>offline(),opts)
  window.addEventListener('online',onWake,opts)
  window.addEventListener('pageshow',e=>{if(e.persisted)onWake()},opts)
  document.addEventListener('visibilitychange',onWake,opts)
  document.addEventListener('resume',onWake,opts)
  const timer=setInterval(()=>{
    if(current&&state==='online'&&!busy&&!document.hidden&&stale()){stopWatch();offline()}
  },15000)
  if(!demo&&'serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).catch(()=>{})
  if(special()&&!/^#(?:invite|notice)=[\w-]{43}$/.test(location.hash))
    history.replaceState(null,'',location.pathname)
  void recover()
  return {
    retryNow,
    scan(token:string){
      if(!live||busy||state!=='locked')return
      blocked=false
      update('connecting','正在核对邀请…')
      void recover(token)
    },
    async pushEnabled(){
      if(pushConfigured==='no'||globalThis.Notification?.permission!=='granted')return false
      try {
        const reg=await navigator.serviceWorker.getRegistration('/')
        return !!(await reg?.pushManager.getSubscription())
      } catch {return false}
    },
    async enablePush(){
      if(typeof device.enablePush!=='function')throw Object.assign(Error('PUSH_UNAVAILABLE'),{code:'PUSH_UNAVAILABLE'})
      const owner=current
      try {
        await device.enablePush()
      } catch(e){
        if(owner&&owner===current)rememberPush(false)
        throw e
      }
      if(owner&&owner===current)rememberPush(true)
    },
    async logout(){
      try{await device.logout();if(live)lock('PAIR_REQUIRED')}
      catch(e){issue(e);throw e}
    },
    dispose(){
      live=false
      events.abort();clearInterval(timer);clear()
      issue=()=>{}
    }
  }
}

const button='flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-xs text-muted-foreground hover:bg-accent'
export function SessionActions(){
  const {runtime,state}=useContext(Actions)
  const [confirm,ask]=useState(false),[pending,wait]=useState(false),[status,set]=useState(''),[enabled,markEnabled]=useState(false)
  useEffect(()=>{
    if(demo)return
    let live=true
    const refresh=()=>{if(!document.hidden)void runtime.pushEnabled().then(value=>{if(live)markEnabled(value)})}
    refresh()
    document.addEventListener('visibilitychange',refresh)
    return ()=>{live=false;document.removeEventListener('visibilitychange',refresh)}
  },[runtime])
  async function push(){
    wait(true)
    try{
      await runtime.enablePush()
      markEnabled(true)
      set('')
    }catch(e:any){if(unpaired(e?.code))issue(e);else set(messages[e?.code]||messages.PUSH_UNAVAILABLE)}
    finally{wait(false)}
  }
  async function leave(){
    wait(true)
    try{await runtime.logout()}
    catch{set('暂时无法断开，请恢复连接后重试。')}
    finally{wait(false)}
  }
  return <div className="px-2 py-1">
    <p className="text-xs px-2 py-1 text-muted-foreground" role="status" data-testid="session-connection">
      {demo?'本机演示 · 合成课程':state==='online'?'已连接学习电脑':'连接中断，正在重连…'}
    </p>
    {!demo&&<>
    <button type="button" className={button} data-testid="session-push" disabled={pending||enabled} onClick={push}>
      <BellIcon className="size-3"/>{enabled?'已开启回答完成通知':'开启回答完成通知'}
    </button>
    {enabled&&<p className="text-xs px-2 py-1 text-muted-foreground">锁屏不显示学习内容。</p>}
    {confirm?<div className="text-xs px-2 py-1">
      <p>断开会清除未发送的草稿，再次连接需电脑确认。</p>
      <button type="button" disabled={pending} onClick={()=>ask(false)} className="p-2">取消</button>
      <button type="button" data-testid="session-confirm" disabled={pending} onClick={leave} className="p-2">确认断开</button>
    </div>:<button type="button" data-testid="session-logout" disabled={pending} onClick={()=>ask(true)} className={button}>
      <LogOutIcon className="size-3"/>断开此设备
    </button>}
    {status&&<p role="status" className="text-xs px-2 py-1">{status}</p>}
    </>}
  </div>
}
export function SessionRoot({children}){
  const [view,render]=useState<View>({state:'connecting'})
  const [initial]=useState(()=>Object.assign(memory(),{provisional:true}))
  const api=React.useRef<ReturnType<typeof lifecycle>|null>(null)
  useEffect(()=>{
    const runtime=lifecycle(render,initial)
    api.current=runtime
    return ()=>runtime.dispose()
  },[])
  const retry=<button type="button" data-testid="session-retry" className="rounded-md bg-primary text-primary-foreground px-3 py-2" onClick={()=>api.current?.retryNow()}>重新连接</button>
  // Only the blank composer can open before authentication. Reuse its DOM
  // and memory on success so keyboard focus and IME composition survive.
  const opening=!view.store&&initial.provisional&&device.ordinaryLaunch&&!special()&&
    ['connecting','offline'].includes(view.state)&&['home','graph','teach','practice'].includes(currentRoute())
  const gate=(!view.store&&!opening)||view.state==='locked'||view.state==='pairing'
  return <>
    <span hidden data-session-state={view.state}/>
    {gate?<main className="lh-connect flex flex-col items-center gap-4 p-4 text-center h-dvh">
      {view.state==='locked'?<ScanPair message={view.message} retry={retry} onInvite={token=>api.current?.scan(token)}/>:<>
      <img width="48" height="48" alt="" src="/assets/icon-192.png"/>
      {view.state==='pairing'?<>
        <h1 className="text-lg font-semibold">请在电脑上确认</h1>
        <strong className="text-3xl tracking-widest" data-testid="session-code">{view.code}</strong>
        <p className="text-sm text-muted-foreground">核对两端的六位数字，一致后在电脑上允许连接。</p>
      </>:<>
        <h1 className="text-lg font-semibold">连接学习电脑</h1>
        <p role="status" className="text-sm text-muted-foreground">{view.message||'正在验证此浏览器…'}</p>
        {view.state!=='connecting'&&retry}
      </>}
      </>}
    </main>:<>
      <Actions.Provider value={{runtime:api.current,state:view.state,opening}}><Drafts.Provider value={view.store||initial}>{children}</Drafts.Provider></Actions.Provider>
      {opening&&<aside role="status" data-testid="opening-editor" className="lh-opening">{view.state==='offline'?'电脑暂时离线，可先输入，联网后再发送':'正在连接电脑，可先输入'}</aside>}
      {!opening&&view.state==='offline'&&<aside role="status" data-testid="session-offline" className="fixed top-0 inset-x-0 z-50 bg-card text-sm flex items-center justify-center gap-2 p-2 shadow-lg">
        <span>{view.message}</span>{retry}
      </aside>}
    </>}
  </>
}
