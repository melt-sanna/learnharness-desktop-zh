from pathlib import Path
import hashlib,json,re
here=ROOT=Path(__file__).resolve().parent
def apply_js(data:bytes)->bytes:
    s=data.decode()
    if 'function mgUse(' in s: raise ValueError('already applied')
    def sub(a,b):
        nonlocal s
        if s.count(a)!=1: raise ValueError(a)
        s=s.replace(a,b)
    for token in ['function t_({item:e,chatId:t})','function U1(','className:"lesson-row"']:
        if s.count(token)!=1: raise ValueError(token)
    anchor='let z=i?l?.title:'
    sub(anchor,'const mg=mgUse(l,i,s,S,E);'+anchor)
    anchor='(0,Te.jsx)(PG,{rec:l,plan:h,go:r,find:M,tail:U}),'
    sub(anchor,anchor+'mg.trigger,')
    anchor='className:"lh-classroom flex h-dvh flex-col",children:['
    sub(anchor,anchor+'mg.panel,')
    sub('F.messages.map(b=>(0,Te.jsx)(t_,{item:b,chatId:i},b.id))','F.messages.map(b=>(0,Te.jsx)("div",{"data-mg-side":"",children:(0,Te.jsx)(t_,{item:b,chatId:i})},b.id))')
    panel=(here/'gallery.js').read_text('utf8')
    style=(here/'gallery.css').read_text('utf8')
    if panel.count('/*MG_SHEET*/')!=1: raise ValueError('missing style slot')
    return (s+'\n'+panel.replace('/*MG_SHEET*/',json.dumps(style))).encode()
def apply_css(data:bytes)->bytes:
    if data.count(b'.lh-classroom .lh-find-toggle{')!=1 or b'.mg-trigger' in data: raise ValueError('already applied')
    return data+b'\n'+(here/'gallery.css').read_bytes()
