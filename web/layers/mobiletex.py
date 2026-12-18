from pathlib import Path
import hashlib,json,re
here=ROOT=Path(__file__).resolve().parent
def sha(b):return hashlib.sha256(b).hexdigest()
def check(ok,name):
    if not ok:raise ValueError(name)
def helpers():return (here/'compat.js').read_text('utf8')
def apply_js(data:bytes)->bytes:
    if release:check(sha(data)=='d7fbef3be3db47f74ea2866c415556aa1fa8dd325f5d5a3fe6978c87206c39e7','expected mobileart')
    s=data.decode()
    anchor='let f=document.createElement("div"),d=await c.mount(f,{source:l,language:s,signal:u,incomplete:!1});try{return u.throwIfAborted(),e.signal.throwIfAborted(),aXe(f,s)}finally{d?.()}'
    check(s.count(anchor)==1,'host mount drift')
    run='const mtRun=async(l,u)=>{'+anchor+'};return s==="tikz"?mtMount(mtRun,l,u,e.signal):mtRun(l,u)'
    return (s.replace(anchor,run)+'\n'+helpers()).encode()
