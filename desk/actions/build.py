from pathlib import Path
from hashlib import sha256
from json import dumps
HERE=Path(__file__).resolve().parent
HEADER='let e$="lh:session-kind-filter";'
BUTTON='K&&(0,r.jsx)(V.C,{label:"添加文件夹",side:"bottom",children:(0,r.jsx)("button",{type:"button","aria-label":"添加文件夹","data-testid":"sidebar-add-folder"'
KEYBOARD='if(!t)return void(0,K.QR)(e,o,a);'
PLUGIN='"data-plugin-action":e.key,title:e.action.name'
def transform(src):
    for anchor in [HEADER,BUTTON,KEYBOARD,PLUGIN,'83010:(e,t,n)=>{n.d(t,{AppShell:()=>eP','b=n(95268)','let t=(0,O.bMQ)((0,O.EJ)(e));']:
        if src.count(anchor)!=1: raise ValueError('anchor drift '+anchor)
    if 'LHQuickActions' in src or not src.index(KEYBOARD)<src.index(HEADER)<src.index(BUTTON)<src.index(PLUGIN):
        raise ValueError('duplicate or misplaced')
    code=(HERE/'actions.js').read_text(encoding='utf8')
    css=(HERE/'actions.css').read_text(encoding='utf8')
    return src.replace(HEADER,code.replace('/*CSS*/',dumps(css,ensure_ascii=False))+'\n'+HEADER).replace(BUTTON,'(0,r.jsx)(LHQuickActions,{chats:eg,visible:n}),'+BUTTON).replace(KEYBOARD,'if(!t){if(!(0,K.QR)(e,o,a))LHQuickKey(e,a,o);return}').replace(PLUGIN,'"data-lha-command":e.action.id,'+PLUGIN)
def apply(data):
    return transform(data.decode()).encode()
