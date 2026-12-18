from pathlib import Path
from hashlib import sha256
import json
HERE=Path(__file__).resolve().parent
PIN="c6885959ecfb1f512028b52d10a597174a6f6bd55247fdd976cf96fdf8ad10f4"
def src(name):return (HERE/name).read_text(encoding="utf8").strip()
def css(name):return json.dumps(src(name+'.css'),ensure_ascii=False)
def transform(s):
    if sha256(s.encode()).hexdigest()!=PIN:raise ValueError('expected finishdesk upstream '+PIN)
    def sub(old,new):
        nonlocal s
        if s.count(old)!=1:raise ValueError(old+' found '+str(s.count(old)))
        s=s.replace(old,new)
    def between(a,b,new):
        if s.count(a)!=1:raise ValueError(a)
        start=s.index(a)+len(a)
        sub(s[start:s.index(b,start)],new)
    sub('function LHQuickActions({chats,visible})','function LHDeskGlyph(key){return eh.FinishIcon(key)}\nfunction LHQuickActions({chats,visible})')
    # The original provider renders the sidebar closed during hydration.
    sub('function eM(){let{appearance:{compactSessionList:e}}','function eM(){const [fdReady,fdMount]=i.useState(false);i.useEffect(()=>fdMount(true),[]);let{appearance:{compactSessionList:e}}')
    sub('className:"mx-3 mb-2 flex items-center gap-2",children:[(0,r.jsx)("span",{className:"text-xs uppercase tracking-widest text-muted-foreground/70",children:"会话"}),','className:fdReady?"lfd-search":"mx-3 mb-2 flex items-center gap-2",children:[!fdReady&&(0,r.jsx)("span",{className:"text-xs uppercase tracking-widest text-muted-foreground/70",children:"会话"}),')
    sub('placeholder:"搜索…","aria-label":"搜索会话"','placeholder:fdReady?"搜索会话":"搜索…","aria-label":"搜索会话"')
    sub('"sidebar-motion shrink-0 overflow-hidden duration-200"','fdReady&&"lfd-sidebar","sidebar-motion shrink-0 overflow-hidden duration-200"')
    sub('"data-testid":`kind-filter-${e}`,onClick','"data-testid":`kind-filter-${e}`,"aria-pressed":fdReady?p===e:void 0,onClick')
    sub('"data-session-id":e.id,className:(0,G.cn)','"data-session-id":e.id,title:e.title,"aria-current":t?"page":void 0,className:(0,G.cn)')
    sub('children:[(0,r.jsx)(f,{action:e.action}),!s&&','children:[("sidebar"===t.placement&&LHDeskGlyph(e.key))||(0,r.jsx)(f,{action:e.action}),!s&&')
    sub('95407:(e,t,n)=>{n.d(t,{Pd:()=>w','95407:(e,t,n)=>{n.d(t,{FinishIcon:()=>LHDeskSideGlyph,Pd:()=>w')
    sub('function h({item:e,context:t,captureContext:n,className:i,iconOnly:s=!1,menuItem:a=!1,onRun:l})',src('icons.js').replace('LHDeskGlyph','LHDeskSideGlyph')+'\nfunction h({item:e,context:t,captureContext:n,className:i,iconOnly:s=!1,menuItem:a=!1,onRun:l})')
    sub('&&LHDeskGlyph(e.key)','&&LHDeskSideGlyph(e.key)')
    sub('children:[(0,r.jsx)(I.A,{className:"size-3 shrink-0"}),(0,r.jsx)("span",{className:"min-w-0 truncate",children:"教学"})','children:[fdReady?LHDeskGlyph("新建教学"):(0,r.jsx)(I.A,{className:"size-3 shrink-0"}),(0,r.jsx)("span",{className:"min-w-0 truncate",children:"教学"})')
    sub('children:[(0,r.jsx)(E.A,{className:"size-3 shrink-0"}),(0,r.jsx)("span",{className:"min-w-0 truncate",children:"练习"})','children:[fdReady?LHDeskGlyph("练习"):(0,r.jsx)(E.A,{className:"size-3 shrink-0"}),(0,r.jsx)("span",{className:"min-w-0 truncate",children:"练习"})')
    # Quick find
    between('if(!mounted)return null;\n const span=(className,value)=>h("span",{className},value);\n return h(i.Fragment,null,h("style",null,','),\n h("button",{ref:anchor',css('quick'))
    sub('span("lha-group",x.group),span("lha-name",x.name),k===pos&&span("lha-return","↵")','LHDeskGlyph(x.target.dataset.pluginAction||x.target.dataset.testid||"今日学习"),span("lha-name",x.name),span("lha-group",x.group),span("lha-return",k===pos?"↵":"")')
    sub('"没有匹配项，换个关键词或检查侧栏筛选。"','"当前侧栏没有匹配项"')
    sub('"当前侧栏 · "+matches.length+" 项"','matches.length+" 项"')
    sub('"找会话、学习工具或设置"','"搜索会话、工具和设置"')
    # Today
    between('const h=i.createElement, state=i.useState, skin=', ';\n const [ready,mount]', css('today'))
    between('return h(i.Fragment,null,h("style",null,skin+', '),entry,open&&h(b.N',css('sidebar'))
    sub(' text("h2","",recent?(recent.pendingQuestion?"接着回答上次的问题":recent.pendingProblem?"接着做上次的练习":"从上次停下的地方继续"):"从一个问题开始"),','')
    sub(' text("p","lht-kicker","主动回忆  ·  不必输入答案"),','')
    sub('text("h2","", "不用看笔记，你能讲出来吗？"),','')
    sub('合上笔记，想想刚学的内容','主动回忆')
    sub('留一分钟，想一想。','回忆刚才学到的内容')
    sub('用自己的话说出一个要点，再举个例子。','试着说出一个要点，再举个例子。')
    sub('可以这样开头：「我原来以为……，现在知道……，因为……」','提示：它解决了什么问题？换一个例子还适用吗？')
    sub('讲过一遍了，放松一下吧。','已记下这次回忆。')
    sub('这一段完成了。想休息的话，就停在这里。','专注结束。')
    sub('继续学习  →','继续学习')
    sub('review?undefined:recent?.title','recent?.title')
    sub('chats?"新的一课":"正在读取会话"','chats?"":"正在读取会话"')
    sub('recent?.title||"今天想弄懂什么？"','recent?.title||(chats?"暂无最近会话":"加载中…")')
    sub('text("p","lht-count",done||reviews?"本窗口今天完成 "+done+" 段专注 · "+reviews+" 次回忆":"可以随时停下，按自己的节奏来。")','(done||reviews)?text("p","lht-count","今日完成 "+done+" 段专注 · "+reviews+" 次回忆"):null')
    sub('text("span","","今日学习  ·  "+(stamp.getMonth()+1)+" 月 "+stamp.getDate()+" 日  周"+weekend)','text("span","lfd-date","今日学习",text("span","",(stamp.getMonth()+1)+" 月 "+stamp.getDate()+" 日　周"+weekend))')
    sub('btn(link.name,()=>flowGo(link)','btn([LHDeskGlyph(link.name),link.name],()=>flowGo(link)')
    sub('专注一小段','专注计时')
    sub('页面已隐藏过，计时已暂停。','切到后台时已暂停')
    sub('切课继续，隐藏页面自动暂停。','切课继续，后台暂停')
    sub('开始后回到原处，隐藏页面自动暂停。','切到后台自动暂停')
    sub('进度仅在本窗口保留，跨日或刷新清零。','本窗口记录，刷新或跨日清零')
    sub('text("strong","",waiting.title)','h("strong",{title:waiting.title},waiting.title)')
    # Settings
    sub('return h("div",{className:"lhf-search"},','return h("div",{className:"lhf-search"},h("style",null,'+css('settings')+'),')
    sub('内置插件随桌面应用提供。查找只定位到插件，启停请使用右侧开关。','随桌面应用提供，可单独启停。')
    sub('社区插件可读写本地文件并访问网络。只启用可信来源，查找不会更改权限。','社区插件可读写本地文件并访问网络，请仅启用可信插件。')
    sub('受限模式下不运行社区插件。原启用选择仍保留，退出后会恢复。','受限模式下不运行社区插件，退出后恢复原选择。')
    sub('norm(text)&&h("div",{role:"listbox",id}', 'text&&h("button",{type:"button",className:"lfd-reset","aria-label":"清除设置搜索",onBlur:e=>{if(e.relatedTarget!==input.current){query("");index(0)}},onMouseDown:e=>e.preventDefault(),onClick:()=>{query("");index(0);input.current?.focus()}},"×"),norm(text)&&h("div",{role:"listbox",id}')
    sub('onBlur:()=>{query("");index(0);ime.current=false}', 'onBlur:e=>{if(!e.relatedTarget?.classList?.contains("lfd-reset")){query("");index(0)}ime.current=false}')
    sub('h("span",null,label),h("small",null,row?', 'h("span",{title:label},label),h("small",null,row?')
    sub('没有匹配项，试试「字号」或「插件」。','未找到对应设置')
    return s
def apply(data):return transform(data.decode()).encode()
