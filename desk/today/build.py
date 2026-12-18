import argparse, hashlib, json, pathlib
P = pathlib.Path
HERE = P(__file__).resolve().parent
START = 'function eM(){let{appearance:{compactSessionList:e}}=(0,ec.KP)()'
ENTRY = '(0,r.jsx)(V.C,{label:"收起侧栏",action:"toggle-sidebar",children:(0,r.jsx)(H.$,{variant:"ghost",size:"icon","aria-label":"收起侧栏","data-testid":"mobile-sidebar-close"'
def sha(raw):
    return hashlib.sha256(raw).hexdigest()
def transform(src):
    anchors = ['83010:(e,t,n)=>{n.d(t,{AppShell:()=>eP', 'b=n(95268)', START, '[a,l]=(0,i.useState)(null),[c,u]=(0,i.useState)(""),[p,f]=(0,i.useState)("all")','b=(0,g.usePathname)(),v=(0,g.useRouter)(),{open:y}', ENTRY]
    for a in anchors:
        if src.count(a)!=1: raise ValueError("unexpected anchor "+a)
    if 'LHStudyToday' in src or not (src.index(START)<src.index(ENTRY)<src.index('function eP({children:e})',src.index(START))):
        raise ValueError("duplicate patch or wrong sidebar")
    js=(HERE/'today.js').read_text(encoding='utf8')
    css=(HERE/'today.css').read_text(encoding='utf8')
    return src.replace(START,js.replace('/*SKIN*/',json.dumps(css,ensure_ascii=False))+'\n'+START).replace(ENTRY,'(0,r.jsx)(LHStudyToday,{chats:a,path:b,router:v,visible:n}),'+ENTRY)
def apply(data):
    return transform(data.decode()).encode()
