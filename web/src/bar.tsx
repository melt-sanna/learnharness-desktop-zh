import React,{useRef,useEffect,useState} from 'react'
import {BUILTIN_THEMES,resolveTheme} from './src/core/themes'
export function ActionsBar({go,prefs,setPrefs,route}){
 const modal=useRef<HTMLDialogElement>(null)
 const [stats,update]=useState([])
 useEffect(()=>{window.dispatchEvent(new Event('lesson-nav'))},[route])
 const dark=resolveTheme(prefs.theme).mode==='dark'
 const toggle=()=>setPrefs(old=>({...old,theme:BUILTIN_THEMES.find(x=>x.mode===(dark?'light':'dark'))?.id||old.theme}))
 return <header className="single-bar">
  <button className="brand" onClick={()=>go('home')} title="首页">学习</button>
  <button onClick={()=>go('settings')} aria-label="设置和通知">设置</button>
  <button onClick={toggle} aria-label="切换主题" title="切换主题">{dark?'☀':'◐'}</button>
  <button onClick={()=>{update(window.lessonPhotos.summary());modal.current?.showModal()}}>工具</button>
  <span className="line-slot"/>
  <dialog ref={modal} aria-label="学习工具" className="quick-tools">
    <div><strong>学习工具</strong><button onClick={()=>modal.current?.close()}>关闭</button></div>
    <section>{Object.entries({teach:'教学',practice:'练习',paths:'学习路径',graph:'知识图谱',mastery:'掌握度',flash:'闪卡与错题',heatmap:'热力图',timer:'计时',usage:'用量',agents:'后台任务',folders:'文件夹',manage:'插件与模型',settings:'设置和通知'}).map(([key,title])=><button key={key} onClick={()=>{modal.current?.close();go(key)}}>{title}</button>)}</section>
    <details><summary>图片诊断</summary>{stats.length?stats.map((s,i)=><div key={i}>{s.stage} · {s.ms} 毫秒 · {s.bytes} 字节</div>):'本页尚无图片记录'}</details>
  </dialog>
 </header>
}
