from pathlib import Path
from hashlib import sha256
import json
HERE=Path(__file__).resolve().parent
PIN="760561c9bcfe22c994a74ac75b09eca598194eaedb687fbeef0d544dbce6a326"
def transform(s):
    if "LHFlowSettings" in s:raise ValueError("flow duplicate")
    if sha256(s.encode()).hexdigest()!=PIN:raise ValueError("expected compose answer read navigate actions today")
    def sub(old,new):
        nonlocal s
        if s.count(old)!=1:raise ValueError(old)
        s=s.replace(old,new)
    def src(name):return (HERE/name).read_text(encoding='utf8')
    css=src('flow.css')
    hook=' const end=i.useRef(0), heading=i.useRef(null);'
    sub(hook,hook+'\n'+src('today-flow.js'))
    sub('()=>{if(day!==today())reset();show(true)}','flowOpen')
    sub('{"aria-haspopup":"dialog","aria-expanded":open,"aria-label":"今日学习"','{ref:flowTrigger,"aria-haspopup":"dialog","aria-expanded":open,"aria-label":"今日学习"')
    sub('h("style",null,skin),entry','h("style",null,skin+'+json.dumps(css.split('.lhf-search{')[0]+css[css.index('.lhf-clear{'):css.index('@media')],ensure_ascii=False)+'),entry')
    sub('!review&&waiting&&btn','!review&&links.length>0&&h("div",{className:"lhf-tools"},...links.map(link=>btn(link.name,()=>flowGo(link),"",{key:link.url,"aria-label":link.name,title:path===link.url?"返回当前页面":"打开"+link.name}))),\n !review&&waiting&&btn')
    sub('recent=current||rows[0]','recent=current||(path.startsWith("/chat/")?null:rows[0])')
    sub('review?"留一分钟，想一想。"','review?(recent?.title||"留一分钟，想一想。")')
    sub('review?"合上笔记"','review?"合上笔记，想想刚学的内容"')
    sub('"学习热力图","活动 日历 heatmap"','"学习热力图","每日回顾 活动 日历 heatmap"')
    sub('children:c.trim()?"No sessions match.":"No sessions yet."','children:c.trim()?"没找到会话，试试清除搜索。":"当前分类暂无会话。"')
    sub('"data-testid":"session-search",value:c,onChange:e=>{u(e.target.value),eC(null)},onKeyDown:e=>{','"data-testid":"session-search",value:c,onChange:e=>{u(e.target.value),eC(null)},onKeyDown:e=>{if(e.nativeEvent.isComposing||229===e.keyCode){e.stopPropagation();return}')
    sub('(0,r.jsx)(LHQuickActions,{chats:eg,visible:n})','c&&(0,r.jsx)("button",{type:"button",className:"lhf-clear","aria-label":"清除会话搜索",title:"清除会话搜索",onClick:()=>{u(""),eC(null),eE.current?.focus()},children:"×"}),(0,r.jsx)(LHQuickActions,{chats:eg,visible:n})')
    sub('className:"flex flex-col",...e_.containerProps,children:[(eU?.parentId','className:"flex flex-col",...e_.containerProps,children:[c.trim()&&eg&&(0,r.jsx)("p",{role:"status",className:"px-3 py-1 text-xs text-muted-foreground",children:"当前筛选 · "+eg.length+" 条会话"}),(eU?.parentId')
    head='function eT({onClose:e,initialSection:t="keys",initialRow:n=null,navigationRequest:s=0,renderFrame:a})'
    sub(head,src('settings.js').replace('/*STYLE*/',json.dumps(css[css.index('.lhf-search{'):],ensure_ascii=False))+'\n'+head)
    anchor='children:"设置"}),(0,r.jsx)(j.C,{label:"关闭",binding:"escape",side:"left"'
    sub(anchor,'children:"设置"}),(0,r.jsx)(LHFlowSettings,{sections:F,plugins:f,go:M,content:T,current:D,loaded:h}),(0,r.jsx)(j.C,{label:"关闭",binding:"escape",side:"left"')
    sub('testid:s?"section-core-plugins":"section-plugins",children:[i.error','testid:s?"section-core-plugins":"section-plugins",children:[(0,r.jsx)("p",{className:"lhf-perm",children:s?"内置插件随桌面应用提供。查找只定位到插件，启停请使用右侧开关。":a?"社区插件可读写本地文件并访问网络。只启用可信来源，查找不会更改权限。":"受限模式下不运行社区插件。原启用选择仍保留，退出后会恢复。"}),i.error')
    sub('hint:e.busy?"正在保存…":e.error?"Error":l??(n.enabled?"已启用":"已停用")','hint:LHFlowState(e)')
    sub('c&&(0,r.jsx)("p",{className:"mt-0.5 break-words text-sm text-muted-foreground",children:c}),l&&(0,r.jsx)("p",{role:"status",className:"text-sm text-muted-foreground",children:l})','c&&(0,r.jsx)("p",{className:"mt-0.5 break-words text-sm text-muted-foreground",children:c}),(0,r.jsx)("p",{role:"status",className:"lhf-state",children:LHFlowState(e)})')
    return s
def apply(data):return transform(data.decode()).encode()
