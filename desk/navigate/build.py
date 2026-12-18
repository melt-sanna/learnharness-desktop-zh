from pathlib import Path
from hashlib import sha256
root=Path(__file__).resolve().parent
def sub(s,x,y):
    if s.count(x)!=1:raise ValueError('anchor count '+str(s.count(x))+' '+x[:90])
    return s.replace(x,y)
def transform(s):
    if 'LHPlanTarget' in s:raise ValueError('already applied')
    def source(name):return (root/name).read_text('utf-8-sig')
    original,reader=reading_index()
    s=sub(s,original,reader)
    s=sub(s,'LHReadingIndex,{scopeRef:ej,scrollContextRef:eq},e)','LHReadingIndex,{chatId:e,scopeRef:ej,scrollContextRef:eq},e)')
    for x in ['"data-testid":"user-message",','(A.QB,{from:"assistant",className:"max-w-full",']:
        s=sub(s,x+'"data-older-transcript-row":n<eF',x+'"data-lh-place":t.id||void 0,"data-older-transcript-row":n<eF')
    x='function nn({messages:e,onClose:t})'
    s=sub(s,x,source('target.js')+x)
    x='return(0,r.jsx)(ed.fM.Provider,{value:l.id,children:(0,r.jsxs)("div",{ref:o,"data-testid":"plan-popup"'
    s=sub(s,x,'const lhTarget=LHPlanTarget(n,s,f,c,m,g.zoom);'+x)
    x='(0,r.jsx)(N.C,{label:"缩小",side:"bottom",children:(0,r.jsx)("button",{type:"button","aria-label":"缩小",onClick:()=>I(.8)'
    s=sub(s,x,'lhTarget&&(0,r.jsx)("button",{type:"button","data-testid":"plan-popup-current",title:"居中并放大当前步骤",onClick:()=>{b.current=!0,x(lhTarget)},className:"pointer-events-auto rounded-md border border-border/70 bg-card/80 px-2 text-xs text-muted-foreground backdrop-blur hover:bg-accent hover:text-foreground",children:"当前步骤"}),'+x)
    x='"aria-label":"适应屏幕",onClick:()=>{b.current=!1,c.w&&c.h&&x((0,t$.pM)(h,c,m))}'
    s=sub(s,x,'"title":"复位 · 适应屏幕",'+x)
    return s
def apply(data):return transform(data.decode()).encode()
PIN='6c7617b290bac5494a393e59edd3c93414fa5ec97b6b19ad584cbc28f533d677'


def reading_index():
    def source(name):return (root/name).read_text('utf-8-sig')
    original=source('../read/reader.js')
    if sha256(original.encode()).hexdigest()!=PIN:raise ValueError('reader changed')
    reader=sub(original,'LHReadingIndex({scopeRef','LHReadingIndex({chatId,scopeRef')
    reader=sub(reader,' function open(event){',source('controls.js')+' function open(event){')
    reader=sub(reader,'setItems(rows);','prepare();setItems(rows);')
    reader=sub(reader,'.trim().slice(0,120);','.trim();')
    reader=sub(reader,'children:items.length?"本课目录 · "+items.length:', 'children:items.length?(matches.length?"本课目录 · "+matches.length:"没有匹配项"):')
    reader=sub(reader,'   (0,r.jsx)("div",{className:"px-2 py-1','   controls,\n   (0,r.jsx)("div",{className:"px-2 py-1')
    reader=sub(reader,'items.map(({el,tag,text},k)=>','(0,r.jsx)("div",{ref:list,style:{maxHeight:"38vh",overflowY:"auto",overscrollBehavior:"contain"},children:matches.map(({el,tag,text},k)=>')
    reader=sub(reader,'title:text,className:"flex','title:text.slice(0,500),"aria-current":active===k?"true":void 0,className:(active===k?"bg-accent ":"")+"flex')
    reader=sub(reader,'children:text})]},k))','children:preview(text)})]},k))})')
    return original,reader
