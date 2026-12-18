"""Adapters for the x64 v0.8.0 Turbopack installer."""
import json, runpy
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
CHAT='.next/static/chunks/0ewo7m1odvfsj.js'
HOME='.next/static/chunks/2p3phzkd2f5gn.js'

def text(name):
    return (ROOT/name).read_text('utf8')

def edit(s,old,new):
    if s.count(old)!=1:
        raise ValueError('missing or ambiguous anchor '+old[:60])
    return s.replace(old,new)

def home(s):
    camera=text('desktopmap/camera.inc').replace('en.A','es.f').replace('ei.GS','ei.K')
    tools=text('desktopmap/graph.inc').replace('x.use','m.use').replace('f.jsx','u.jsx')
    a='fit(){if(!this.data||0===this.data.nodes.length||!this.worldBBox)return;'
    s=edit(s,a,camera+a)
    a='function eA({isEmpty:e,query:t,onQuery:s,noMatch:n,importing:i,searchInputRef:r,onImportFiles:l,settings:a,changeSettings:o,onOpenChains:d}){'
    tools+='\nconst [lhReady,lhMount]=m.useState(false);m.useEffect(()=>lhMount(true),[]);\n'
    s=edit(s,a,a.replace('isEmpty:e','lhMap,lhVisible,isEmpty:e')+tools)
    s=edit(s,'(eA,{isEmpty:eB,query:v','(eA,{lhMap:D,lhVisible:et,isEmpty:eB,query:v')
    s=edit(s,'ref:r,value:t,onChange:e=>s(e.target.value),placeholder:"Search nodes…"',
           'ref:r,value:t,onKeyDown:lhKey,onChange:e=>{lhSet(null);s(e.target.value)},placeholder:lhReady?"搜索节点…":"Search nodes…"')
    a='n&&(0,u.jsx)("div",{className:"px-1.5 pt-1 text-[11px] text-muted-foreground",children:"No matching nodes."})'
    return edit(s,a,'...lhReady?[lhTools]:[],'+a)

def classroom(s):
    from official.protect import protect
    s=protect(s)
    # Keep the native action available to the unified panel. Reroute only
    # its visible buttons, for a known, currently active timer.
    a='function el({item:X,context:Q,captureContext:J,className:ee,iconOnly:er=!1,menuItem:en=!1,onRun:ei})'
    start=s.index(a)
    end=s.index('let ec={placement:"sidebar"',start)
    part=s[start:end]
    observe="""const lhUseTitle=Q.useSyncExternalStore;
    const lhListen=fn=>{window.addEventListener("lh:study-change",fn);return()=>window.removeEventListener("lh:study-change",fn)};
    const lhNoWatch=()=>()=>{};
    """
    hook="""const lhTimer=X.pluginId==="study-timer"&&X.action.id==="open-panel";
    const lhName=lhUseTitle(lhTimer?lhListen:lhNoWatch,()=>lhTimer&&es?.lhStudy?.title||X.action.name,()=>X.action.name);
    """
    if part.count('X.action.name')!=4:
        raise ValueError('unexpected native action labels')
    part=part.replace('X.action.name','lhName')
    part=edit(part,'(0,et.usePlugins)();return','(0,et.usePlugins)();'+hook+'return')
    part=edit(part,'onClick:()=>{es?.runAction','onClick:()=>{if(lhTimer&&es?.lhStudy?.open()){ei?.();return}es?.runAction')
    s=s[:start]+observe+part+s[end:]
    a='return ee.result},documents:{toMarkdown:'
    s=edit(s,a,'if(X.id==="study-timer")this.lhStudy?.changed();'+a)
    scroll,calendar=text('official/calendar.js').split('// Course activity',1)
    s=sidebar(s,text('official/timer.js')+'\n'+text('official/study.js')+'\n'+'// Course activity'+calendar)
    _,reader=runpy.run_path(str(ROOT/'navigate/build.py'))['reading_index']()
    gallery=text('integrate/gallery.js').replace('__INSPECTOR_CSS__',json.dumps(text('integrate/gallery.css'),ensure_ascii=False))
    names='{LHInspector,LHInspectorButton,LHUseInspector,LHReadingIndex}'
    bundle='\nconst '+names+'=((i,r)=>{\n'+'\n'.join([scroll,reader,gallery])+'\nreturn '+names+'})(Q,Z);\n'
    head='function tP({chatId:X,title:eg,initialMessages:eT,'
    s=edit(s,head,bundle+head)
    a='return(0,tg.d)('
    s=edit(s,a,'const lhShelf=LHUseInspector(X,t9,rp,nB.state),[lhReady,lhMount]=Q.useState(false);Q.useEffect(()=>lhMount(true),[]);'+a)
    a='(0,Z.jsx)(tm.W,{readContext:iW,captureContext:iV,refreshRef:rc})'
    s=edit(s,a,'...lhReady?[(0,Z.jsx)("button",{type:"button","data-testid":"today-chat",className:"lh-no-drag shrink-0 text-xs",onClick:()=>window.dispatchEvent(new CustomEvent("lh:open-day")),children:"今日"}),(0,Z.jsx)(LHInspectorButton,{shelf:lhShelf}),(0,Z.jsx)(LHReadingIndex,{chatId:X,scopeRef:t9,scrollContextRef:rp},X)]:[],'+a)
    a='nB.state?.mode==="panel"&&(0,Z.jsx)(ts.P,'
    s=edit(s,a,'...lhReady?[lhShelf.open&&(0,Z.jsx)(LHInspector,{shelf:lhShelf,scopeRef:t9,scrollContextRef:rp,side:nB.state,threads:nB.threads,onSide:nH,mic:n_.active},X)]:[],'+a)
    s=edit(s,'ref:t9,className:"relative flex min-h-0 flex-1"', 'ref:t9,className:lhReady?"relative flex min-h-0 min-w-0 flex-1":"relative flex min-h-0 flex-1"')
    s=edit(s,'image:{...Q,path:X.path,caption:X.caption}', 'image:{...Q,path:X.path,caption:X.caption,snapshotId:X.snapshotId}')
    for key,attrs in {
        'image-card':'"data-lh-snapshot-id":X.snapshotId',
        'visual-card':'"data-lh-visual-id":es',
        'plugin-problem-submitted':'"data-lh-submission-id":X.problemId',
        'user-message':'"data-lh-user-id":J.id,"data-lh-place":J.id,tabIndex:-1,style:{borderInlineStart:"2px solid var(--primary)",paddingInlineStart:"0.9rem",overflowWrap:"anywhere",minWidth:0}',
        'answered-card':'"data-lh-answer-id":eh,tabIndex:-1',
        'answered-other':'"data-lh-answer-text":""'
    }.items():
        a='"data-testid":"'+key+'",'
        if key=='user-message':
            attrs='...lhReady?{'+attrs+'}:{}'
        else:
            # DOM refs add indexing metadata after hydration without changing
            # server HTML or calling hooks from conditional render branches.
            attr,expr=attrs.split(':',1)
            expr=expr.split(',')[0]
            attrs='ref:el=>{if(el){if('+expr+')el.setAttribute('+attr+','+expr+');else el.removeAttribute('+attr+')}}'
        s=edit(s,a,a+attrs+',')
    a='(ey.Y,{from:"assistant",className:"max-w-full",'
    s=edit(s,a,a+'"data-lh-place":lhReady?J.id:void 0,')
    a='"data-testid":"user"===X.role?"side-learner-message":"side-helper-message",'
    s=edit(s,a,a+'ref:el=>{if(el)el.dataset.lhSideId=X.id},')
    a='?(0,Z.jsx)(Q.Fragment,{children:J.parts.map((Q,J)=>{switch(Q.type){case"data-graph-context"'
    s=edit(s,a,a.replace('Q.Fragment,{','lhReady&&J.parts.some(p=>p.type==="data-practice-thinking")?"div":Q.Fragment,{...lhReady&&J.parts.some(p=>p.type==="data-practice-thinking")?{"data-lh-thinking-id":J.id}:{},'))
    a='className:"my-2 w-full border-l-[calc(3ch-14px)] border-muted-foreground/30 bg-card py-1 pl-[14px] pr-4 font-ui text-xs"'
    s=edit(s,a,'className:lhReady?"my-2 w-full font-ui text-sm":'+a.split(':',1)[1])
    a='ef.text&&(0,Z.jsxs)("div",{className:"lh-prose mt-2 whitespace-pre-wrap"'
    s=edit(s,a,a.replace('className:', 'ref:el=>{if(el)el.dataset.lhAnswerText=""},className:'))
    a='"data-answered-option-label":"",className:(0,es.f)(!Q'
    return edit(s,a,'ref:el=>{if(el)el.toggleAttribute("data-lh-picked",!!Q)},'+a)

def sidebar(s,calendar):
    head='function eJ(){let{appearance:{compactSessionList:X}}'
    mount='const [lhReady,lhMount]=Q.useState(false);Q.useEffect(()=>lhMount(true),[]);'
    code='const LHCalendar=(i=>{\n'+calendar+'\nreturn LHCalendar})(Q);\n'
    s=edit(s,head,code+head.replace('let{appearance',mount+'let{appearance'))
    a='function e0({children:X}){let[J,et]=(0,Q.useState)(null)'
    s=edit(s,a,a.replace('let[J,et]',mount+'let[J,et]'))
    a='(0,Z.jsx)(eq,{})'
    s=edit(s,a,a+',...lhReady?[(0,Z.jsx)(LHCalendar,{})]:[]')
    a='(0,Z.jsxs)("div",{className:"mx-3 mb-2 flex items-center gap-2"'
    nav="""...lhReady?[(0,Z.jsx)("div",{className:"mx-3 mb-2 flex gap-2 lh-no-drag",children:["day","find"].map(detail=>(0,Z.jsx)("button",{
     type:"button","data-testid":"open-"+detail,className:"flex-1 rounded-md border px-2 py-1 text-xs hover:bg-accent",
     onClick:()=>window.dispatchEvent(new CustomEvent("lh:open-day",{detail})),children:detail==="day"?"今日看板":"快找课程"},detail))})]:[],"""
    s=edit(s,a,nav+a)
    start=s.index('function eJ(){const [lhReady')
    end=s.index('function e0({children:X})',start)
    section=s[start:end]
    for original,zh in [('Teaching','教学'),('Practice','练习'),('Sessions','课程'),('Search…','搜索课程…'),('Search sessions','搜索课程'),('Add folder','新建文件夹'),('Home','首页'),('Close sidebar','收起侧栏')]:
        for prop in ('children','title','placeholder','label','"aria-label"'):
            target=prop+':"'+original+'"'
            section=section.replace(target,prop+':lhReady?"'+zh+'":"'+original+'"')
    a='children:"teach"===X?"Teaching":"all"===X?"All":"Practice"'
    section=edit(section,a,'children:lhReady?({teach:"教学",practice:"练习",all:"全部"})[X]:'+a[9:])
    return s[:start]+section+s[end:]
