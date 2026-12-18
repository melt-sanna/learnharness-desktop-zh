import {SessionActions,Glance,CourseMap,usePlan,PlanRow} from './session-plan'
import {reading} from './reading'
import {ActionsBar} from './bar'
import * as React from 'react'
import {useState,useEffect,useRef,useContext} from 'react'
import {createRoot} from 'react-dom/client'
import {SessionRoot,useDraft,call,subscribe,useOpening} from './session'
import {GraphCanvasRenderer,CLUSTER_LIGHTNESS} from './components/graph-canvas'
import {incrementalLayout,DEFAULT_RENDER_SETTINGS} from './core'
import {ActivityIcon,DumbbellIcon,CornerDownLeftIcon,FolderPlusIcon,PanelLeftOpenIcon,PanelLeftCloseIcon,PlusIcon,SearchIcon,PaperclipIcon,PuzzleIcon,SettingsIcon,XIcon} from 'lucide-react'
import {cn} from './lib/utils'
import {Button} from './components/ui/button'
import {Input} from './components/ui/input'
import {LhMark} from './components/lh-mark'
import {BrailleSpinner} from './components/braille-spinner'
import {FeaturePage} from './features'
import {currentRoute,featureTitles} from './routes'
import {Drawing,DrawButton,DrawingPreview,useDrawing,withinLimit,isDrawing} from './drawing'
import {pluginLabels,Settings,usePreferences} from './settings'
import {FlashIcon,HeatmapIcon,TimerIcon,UsageIcon} from './sidebar-icons'
const Hint=({children})=>children,noop=()=>{},Ctx=React.createContext(null),useSidebar=()=>useContext(Ctx)
// Adapted from the 0.4.1 Android port's SidebarProvider and AppShell.
// Keep desktop preference and transient phone drawer state independent.
function lhPhoneMedia() {
  return window.matchMedia('(max-width: 639px)');
}
function lhSubscribePhone(notify) {
  const media = lhPhoneMedia();
  media.addEventListener('change', notify);
  return () => media.removeEventListener('change', notify);
}
function lhUsePhoneDrawer(React, pathname, wideOpen, toggleWide) {
  const phone = React.useSyncExternalStore(lhSubscribePhone, () => lhPhoneMedia().matches, () => false);
  const [shown, setShown] = React.useState(false);
  React.useLayoutEffect(() => { setShown(false); }, [phone, pathname]);
  const close = React.useCallback(() => setShown(false), []);
  const toggle = React.useCallback(() => {
    if (phone) setShown(value => !value);
    else toggleWide();
  }, [phone, toggleWide]);
  React.useEffect(() => {
    if (!phone || !shown) return;
    const side = document.querySelector('aside.lh-sidebar');
    const main = document.querySelector('.lh-android-main');
    const opener = document.activeElement;
    if (main) main.inert = true;
    side?.querySelector('[data-testid="mobile-sidebar-close"]')?.focus({preventScroll:true});
    function leaveOnSelection(event) {
      if (event.target.closest('a[href], [data-plugin-action], [data-testid="new-session"], [data-testid="new-session-practice"], [data-testid="settings-entry"], [data-chat-id]')) close();
    }
    function escape(event) {
      if (event.key === 'Escape' && !document.querySelector('[aria-modal="true"]')) {
        event.preventDefault(); close();
      }
    }
    side?.addEventListener('click', leaveOnSelection);
    window.addEventListener('keydown', escape);
    return () => {
      if (main) main.inert = false;
      side?.removeEventListener('click', leaveOnSelection);
      window.removeEventListener('keydown', escape);
      if (side?.contains(document.activeElement) || document.activeElement === document.body) {
        if (opener instanceof HTMLElement && opener.isConnected) opener.focus({preventScroll:true});
      }
    };
  }, [phone, shown, close]);
  return {
    open:phone ? shown : wideOpen, toggle,
    backdrop:phone && shown ? React.createElement('button', {
      type:'button', className:'lh-navigation-scrim', 'aria-label':'收起导航', onClick:close
    }) : null
  };
}

export const SIDEBAR_TREE_INDENT = 18;
export const sidebarRowPadding = (depth: number) => 12 + depth * SIDEBAR_TREE_INDENT;
/** The chevron glyph sits ~4.7px inside its 14px box; folder rows start that
 * much earlier so the visible arrow lines up with session titles. */
const CHEVRON_INSET = 4;
/** The rail's x: the centre of a folder row's chevron at `depth`. */
export const sidebarRail = (depth: number) => sidebarRowPadding(depth) - CHEVRON_INSET + 7;
/** Where a folder's rules start: full width at the top level, from the
 * parent folder's rail for nested folders. */
export const sidebarRuleInset = (depth: number) => depth === 0 ? 0 : sidebarRail(depth - 1);
/** Rows inside folders START at the parent's rail (Chains' source rows), so
 * their rules, hover and active highlights never cover a rail. */
export const sidebarRowBox = (depth: number) => ({ marginLeft: sidebarRuleInset(depth), paddingLeft: sidebarRowPadding(depth) - sidebarRuleInset(depth) });
/** Folder rows (and the new-folder row): the same box, the chevron pulled in. */
export const sidebarFolderBox = (depth: number) => ({ marginLeft: sidebarRuleInset(depth), paddingLeft: sidebarRowPadding(depth) - CHEVRON_INSET - sidebarRuleInset(depth) });

export const SIDEBAR_COMPACT_ROW = "h-8";
export const sidebarNameFont = (compact: boolean) => compact ? "font-ui font-normal text-sm leading-5" : "font-prose font-normal text-(length:--lh-prose-size)";
export function SidebarToggle() {
	const { open, toggle } = useSidebar();
	return (
		<span
			className={cn(
				"sidebar-motion lh-no-drag relative flex h-9 shrink-0 overflow-hidden duration-200",
				open ? "w-0 -mr-3" : "w-9 mr-0 lh-closed-toggle",
			)}
		>
			<Hint label="打开侧栏" action="toggle-sidebar">
			<Button
				variant="ghost"
				size="icon"
				aria-label="打开侧栏"
				aria-hidden={open}
				tabIndex={open ? -1 : 0}
				onClick={toggle}
				className={cn("sidebar-motion duration-200", open ? "pointer-events-none opacity-0" : "opacity-100")}
			>
				{/* Owner, round 6: size-4, SAME as the close glyph — the toggle
				    must not grow when the sidebar is closed (it did: size-5 here).
				    The small look is the standard, both directions. */}
				<PanelLeftOpenIcon className="size-4" />
			</Button>
			</Hint>
		</span>
	);
}
function SessionStatus({ busy }: { busy: boolean }) {
	if (!busy) return null;
	return <BrailleSpinner />;
}

/** Compact "how long ago": "just now", "5m ago", "3h ago", "2d ago",
 *  then a plain date. How long a session has been WAITING matters more
 *  than an absolute timestamp. Beyond a week the date renders ISO
 *  (YYYY-MM-DD, zero-padded) — the international standard: unambiguous
 *  in any locale and it sorts (owner, typography round 5; the old
 *  M/D/YYYY was the US convention. A user-locale setting can come later
 *  — trivial, a format function swap). Pure — exported for tests. */
export function timeAgo(iso: string, now = new Date()): string {
	const ms = now.getTime() - new Date(iso).getTime();
	if (!Number.isFinite(ms)) return "";
 if (ms < 60_000) return "刚刚";
	const min = Math.floor(ms / 60_000);
	if (min < 60) return `${min} 分钟前`;
	const h = Math.floor(min / 60);
	if (h < 24) return `${h} 小时前`;
	const d = Math.floor(h / 24);
	if (d < 7) return `${d} 天前`;
	const date = new Date(iso);
	const mm = String(date.getMonth() + 1).padStart(2, "0");
	const dd = String(date.getDate()).padStart(2, "0");
	return `${date.getFullYear()}-${mm}-${dd}`;
}

/** The row's second line: the state when a state exists (waiting/working),
 *  otherwise just how long ago. The message count is DROPPED (owner,
 *  typography round 5): it informed no decision — clutter. messageCount
 *  still rides the API payload, so this is a one-line flip back if it's
 *  ever wanted. */
function sessionMeta(chat: ChatListItem): string {
	if (chat.compacting) return `正在压缩上下文 · ${timeAgo(chat.updatedAt)}`;
	if (chat.pendingQuestion) return `等待作答 · ${timeAgo(chat.updatedAt)}`;
	if ((chat.kind ?? "teach") === "practice" && chat.pendingProblem) {
		return `等待解题 · ${timeAgo(chat.updatedAt)}`;
	}
	if (chat.busy) return "处理中…";
	return timeAgo(chat.updatedAt);
}

/**
 * One session row: the status spinner (only while working), then title +
 * state-aware meta. Exported for render tests — pure function of the
 * list item.
 */
export function SessionRow({
	chat,
	active,
	onOpen,
	kbdSelected = false,
	onContextMenu,
	depth = 0,
	compact = false,
}: {
	chat: ChatListItem;
	compact?: boolean;
	active: boolean;
	onOpen: () => void;
	/** Folder depth in the sidebar tree (0 = unfiled). */
	depth?: number;
	/** Keyboard-cycle highlight (shortcut wave A: Alt+↑/↓ + Alt+Enter) —
	 *  visually distinct from the active session, which stays filled. */
	kbdSelected?: boolean;
	/** Right-click opens the context menu (wave 6: Rename / Delete). */
	onContextMenu?: (e: React.MouseEvent<HTMLButtonElement>) => void;
}) {
	return (
		<button
			type="button"
			onClick={onOpen}
			onContextMenu={onContextMenu}
			data-testid={kbdSelected ? "session-row-kbd" : "session-row"}
			data-chat-id={chat.id}
			className={cn(
				"relative flex w-full items-center gap-2 pr-3 text-left hover:bg-accent",
				compact ? SIDEBAR_COMPACT_ROW : "py-2",
				active && "bg-accent",
				kbdSelected && !active && "bg-accent/60 ring-1 ring-inset ring-border",
			)}
			style={{ paddingLeft: sidebarRowBox(depth).paddingLeft }}
		>
			<SessionStatus busy={chat.busy || chat.compacting} />
			<span className="min-w-0 flex-1">
				<span className={cn("block truncate", sidebarNameFont(compact))}>{chat.title}</span>
				{!compact && <span className="block text-xs text-muted-foreground">{sessionMeta(chat)}</span>}
			</span>
			{/* The dumbbell rides the FAR RIGHT (owner round 6, 2026-10-05) —
			    was left of the name; right-aligned keeps the titles flush with
			    the teaching rows and reads cleaner. */}
			{(chat.kind ?? "teach") === "practice" && (
				<DumbbellIcon className="size-3.5 shrink-0 text-muted-foreground/70" aria-label="练习会话" />
			)}
		</button>
	);
}
const menuIcons={heatmap:HeatmapIcon,flash:FlashIcon,mastery:PuzzleIcon,paths:PuzzleIcon,timer:TimerIcon,usage:UsageIcon}
function PluginSidebarActions({children,go,hidden,minutes}){
 const count=2+Object.keys(menuIcons).length-hidden.length
 	return <div data-testid="sidebar-actions" className={`lh-sidebar-actions lh-plugin-scroll mx-3 mb-2 grid max-h-[10.25rem] shrink-0 gap-1.5 overflow-y-auto ${count >= 6 ? "grid-cols-2" : "grid-cols-1"}`}>
		{children}
 {Object.entries(menuIcons).filter(([id])=>!hidden.includes(id)).map(([id,Icon])=><a key={id} data-plugin-action={id} className="lh-sidebar-action" href={'#'+id} onClick={followLink(go,id)}>
   <Icon aria-hidden="true" className="size-3.5 shrink-0"/>{id==='timer'&&minutes!==null?'学习 '+minutes+' 分钟':pluginLabels[id]}
 </a>)}</div>
}
function followLink(go,route) {
 return e=>{
   if(e.button!==0||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey)return
   e.preventDefault()
   go(route)
 }
}
function Sidebar({chats,go,route,prefs}){
 const {open,toggle}=useSidebar(),[query,setQuery]=useState(''),[kindFilter,setFilter]=useState('all'),searchRef=useRef(null),Link='a'
 const matching=chats.filter(c=>(kindFilter==='all'||kindFilter===c.kind)&&c.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
 const [minutes,setMinutes]=useState(null),timerVisible=!prefs.hidden.includes('timer')
 useEffect(()=>{
   if(!open||!timerVisible)return
   let live=true,seq=0
   async function update(){
     const request=++seq
     try {
       const result=await call('statsTimer',{})
       if(live&&seq===request)setMinutes(Number.isFinite(result?.minutes)&&result.minutes>=0?result.minutes:null)
     } catch {if(live&&seq===request)setMinutes(null)}
   }
   update()
   window.addEventListener('lh-change',update)
   return ()=>{live=false;window.removeEventListener('lh-change',update)}
 },[open,timerVisible])
 const newSession=(mode='teach')=>go(mode)
 	return (
		<aside
			className={cn("lh-sidebar sidebar-motion shrink-0 overflow-hidden duration-200", open ? "w-72" : "w-0")}
			aria-hidden={!open} inert={!open}
		>
			<div className="flex h-full w-72 flex-col border-r bg-background">
				{/* LH wordmark — the owner's header; close toggle sits at the edge.
				    Merged chrome (2026-09-17): in Electron this band is the
				    window's drag surface and starts after the traffic lights
				    (.lh-lights-gutter); in the browser those classes are inert. */}
				<div className="lh-drag lh-lights-gutter flex items-center justify-between px-4 py-3">
					{/* The owner's mark (2026-09-17) replaces the "LH" text — still the
					    home link, still vertically centered by the band's items-center.
					    The 92px .lh-lights-gutter keeps it clear of the traffic lights
					    with the lights' own edge-inset as the gap. */}
					{/* Hover mirrors the ghost toggle buttons (owner ask, 2026-09-17):
					    same size-9 chip geometry, same hover:bg-accent treatment. */}
					<Hint
						// Kept (owner, subtlety round 2026-09-25) but to the RIGHT
						// of the logo, carrying its real shortcut: ⌘G jumps to
						// the graph view (keyboard-shortcuts routes it to "/",
						// the same destination as this logo).
						label="首页"
						action="jump-graph"
						side="right"
					>
						<Link
							href="#home" onClick={followLink(go,"home")}
							aria-label="首页"
							className="lh-no-drag flex size-9 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-accent hover:text-accent-foreground dark:hover:bg-accent/50"
						>
							<LhMark className="size-6" />
						</Link>
					</Hint>
					<Hint label="收起侧栏" action="toggle-sidebar">
						<Button
							variant="ghost"
							size="icon"
							aria-label="收起侧栏" data-testid="mobile-sidebar-close"
							onClick={toggle}
							className="lh-no-drag"
						>
							<PanelLeftCloseIcon className="size-4" />
						</Button>
					</Hint>
				</div>

				{/* Core doors always lead explicit plugin sidebar placements. */}
				<PluginSidebarActions go={go} hidden={prefs.hidden} minutes={minutes}>
					<button
						type="button"
						data-testid="new-session"
						title="教学"
						onClick={() => void newSession()}
						className="flex min-w-0 w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-xs uppercase tracking-wider text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
					>
						<PlusIcon className="size-3 shrink-0" />
						<span className="min-w-0 truncate">教学</span>
						<span className="sr-only">新建教学会话</span>
					</button>
					<button
						type="button"
						data-testid="new-session-practice"
						title="练习"
						onClick={() => newSession("practice")}
						className="flex min-w-0 w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-xs uppercase tracking-wider text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
					>
						<DumbbellIcon className="size-3 shrink-0" />
						<span className="min-w-0 truncate">练习</span>
						<span className="sr-only">新建练习会话</span>
					</button>
				</PluginSidebarActions>

				<div className="mx-3 mb-2 flex items-center gap-2">
					<span className="text-xs uppercase tracking-widest text-muted-foreground/70">会话</span>
					<Hint label="搜索会话" action="sessions-search" side="bottom">
					<span className="relative flex-1">
						<Input
							ref={searchRef}
							data-testid="session-search"
							value={query}
							onChange={(e) => {
								setQuery(e.target.value);
							}}
							placeholder="搜索…"
							aria-label="搜索会话"
							className="h-6 rounded-sm border-border bg-background pl-6 text-xs placeholder:text-muted-foreground/60"
						/>
						<SearchIcon className="pointer-events-none absolute left-1.5 top-1/2 size-3 -translate-y-1/2 text-muted-foreground/70" />
					</span>
					</Hint><a href="#folders" aria-label="添加文件夹" data-testid="sidebar-add-folder" onClick={followLink(go,"folders")} className="flex size-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"><FolderPlusIcon aria-hidden="true" className="size-3.5"/></a>				</div>
				<div data-testid="session-kind-filter-band" className="pb-2">
				<div className="mx-3 flex items-center gap-0.5 rounded-md border border-border/60 bg-background p-0.5" data-testid="session-kind-filter">
					{(["teach", "practice", "all"] as const).map((f) => (
						<button
							key={f}
							type="button"
							data-testid={`kind-filter-${f}`}
							onClick={() => setFilter(f)}
							className={cn(
								"flex-1 rounded-sm px-2 py-1 text-[11px] uppercase tracking-wider transition-colors",
								kindFilter === f
									? "bg-accent text-foreground"
									: "text-muted-foreground hover:text-foreground",
							)}
						>
							{f === "teach" ? "教学" : f === "all" ? "全部" : "练习"}
						</button>
					))}
				</div>
				</div>
 <div data-testid="session-list" className="min-h-0 flex-1 overflow-y-auto">{!matching.length&&(query.trim()||kindFilter!=='all')&&<div role="status" className="px-3 text-sm text-muted-foreground">没有匹配的会话<button type="button" className="lib-action" onClick={()=>{setQuery('');setFilter('all')}}>清除筛选</button></div>}{matching.map(c=><SessionRow key={c.chatId} chat={{...c,id:c.chatId,pendingQuestion:c.pending}} compact={prefs.compact} active={route==='chat/'+c.chatId} onOpen={()=>go('chat/'+c.chatId)}/>)}</div>
 <div className="lh-sidebar-footer">
   <a className="lh-sidebar-action" href="#agents" onClick={followLink(go,'agents')}><ActivityIcon aria-hidden="true" className="size-3.5 shrink-0"/>后台智能体</a>
   <a className="lh-sidebar-action" data-testid="settings-entry" href="#settings" onClick={followLink(go,'settings')}><SettingsIcon aria-hidden="true" className="size-3.5 shrink-0"/>设置</a>
 </div></div></aside>)
}
function Graph({memory,data,visible,selectNode,prefs}){
 const ref=useRef(null),renderer=useRef(null)
 useEffect(()=>{
 if(!data)return
 const {nodes,edges}=data,pos=incrementalLayout(nodes,edges,new Map())
 const r=new GraphCanvasRenderer(ref.current,{onSelect:selectNode,onContext:noop,onStageClick:()=>selectNode(null),onCameraMove:({x,y,k})=>{memory.camera={x,y,k}},onCommit:noop},memory.camera)
 const col=k=>getComputedStyle(document.body).getPropertyValue('--'+k).trim()
 r.setData({nodes:nodes.map(n=>({id:n.id,...pos.get(n.id),label:n.name})),edges,logicalEdges:edges,impLinks:[],clusters:[],colors:{node:col('primary'),edge:col('muted-foreground'),label:col('foreground'),hoverText:col('foreground'),clusterLightness:CLUSTER_LIGHTNESS[document.documentElement.classList.contains('dark')?'dark':'light']},fontFamily:col('font-prose')})
 r.setSettings(DEFAULT_RENDER_SETTINGS)
 renderer.current=r
 return ()=>{renderer.current=null;r.destroy()}
 },[data,prefs.theme,prefs.font,selectNode])
 useEffect(()=>renderer.current?.setVisible(visible),[visible,data,prefs.theme,prefs.font])
 return <canvas ref={ref} aria-label="知识图谱" className="block h-full w-full touch-none"/>
}
const PathInput=React.forwardRef(({onValueChange,defaultDropTarget,...p},ref)=><textarea {...p} ref={ref} onChange={e=>onValueChange(e.target.value)}/>)
const Photos=React.createContext(null)
function AttachFilesButton({label='拍照或选图'}){
 const {images,choose,setImages,loading}=useContext(Photos)
 const photoCount=images.filter(p=>!isDrawing(p)).length
 return <><label title={label} className="flex size-10 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent">{loading?<BrailleSpinner/>:<span className="album-action">选图</span>}{images.length||''}<input aria-label={label} type="file" className="sr-only" multiple accept="image/png,image/jpeg,image/webp" disabled={loading} onChange={choose}/></label><label className="camera-action" title="拍照">拍照<input aria-label={label==='拍照或选图'?'直接拍照':'为阅读思路直接拍照'} className="sr-only" type="file" accept="image/*" capture="environment" disabled={loading} onChange={choose}/></label>{photoCount>0&&<button type="button" disabled={loading} className="shrink-0 rounded-md px-2 py-2 text-xs text-muted-foreground hover:bg-accent" onClick={()=>setImages(old=>old.filter(isDrawing))}>移除 {photoCount} 张图片</button>}</>
}
function Home({library,data,chats,go,route,startWith,busy,prefs}){
 const [mode,setMode,clearMode]=useDraft('topic-mode:'+route,route==='practice'?'practice':'teach'),[topic,setTopic,clearTopic]=useDraft('topic:'+route,''),topicRef=useRef(''),topicInputRef=useRef(null),dictation={},bodyRef=useRef(null),chromeStyle={}
 const photos=useContext(Photos)
 React.useLayoutEffect(()=>{
   const el=topicInputRef.current
   if(el&&!performance.getEntriesByName('lh-input-ready').length){
     const frame=requestAnimationFrame(()=>{
       if(!el.disabled&&el.isConnected&&el.getBoundingClientRect().height>0)performance.mark('lh-input-ready')
     })
     return()=>cancelAnimationFrame(frame)
   }
 },[])
 const start=async()=>{if(topic.trim()&&!busy&&await startWith(mode,topic,photos.images)){clearTopic(topic);clearMode(mode);photos.clearImages(photos.images)}}
 const memory=useRef(route==='graph'?library.graph:{}).current
 const [query,onQuery]=useState(memory.query||''),[selected,selectNode]=useState(memory.selected||null)
 const [limit,setLimit]=useState(memory.limit||12),results=useRef(null)
 React.useLayoutEffect(()=>{
   if(data&&!data.nodes.length){onQuery('');selectNode(null);memory.camera=null;memory.top=0}
   else if(data&&selected&&!data.nodes.some(n=>n.id===selected))selectNode(null)
   Object.assign(memory,{query,selected,limit})
   if(results.current)results.current.scrollTop=memory.top||0
 },[data,selected,query,limit])
 const resetQuery=value=>{memory.top=0;setLimit(12);selectNode(null);onQuery(value)}
 const searchInputRef=useRef(null)
 const term=query.trim().toLocaleLowerCase()
 const matches=React.useMemo(()=>term&&data?data.nodes.filter(n=>n.name.toLocaleLowerCase().includes(term)):null,[term,data])
 const visible=React.useMemo(()=>matches&&new Set(matches.map(n=>n.id)),[matches]),noMatch=visible?.size===0
 const node=data?.nodes.find(n=>n.id===selected)
 function openResult(id){
   memory.top=results.current?.scrollTop||0
   selectNode(id)
   searchInputRef.current?.blur()
 }
 const resultList=!node&&matches?.length>0&&<ul ref={results} onScroll={e=>memory.top=e.currentTarget.scrollTop} className="lh-graph-results" aria-label="匹配的图谱节点">
   {matches.slice(0,limit).map(n=><li key={n.id}><button type="button" onClick={()=>openResult(n.id)}>{n.name}</button></li>)}
 {matches.length>limit&&<li><button type="button" onClick={()=>setLimit(limit+12)}>再显示 {Math.min(12,matches.length-limit)} 个 · 共 {matches.length} 个</button></li>}
 </ul>
 const nodeCard=node&&<section className="lh-graph-node-card" aria-label="节点详情" tabIndex={-1} onKeyDown={e=>{if(e.key==='Escape')selectNode(null)}}>
   <header><h2>{node.name}</h2><button type="button" aria-label="关闭节点详情" onClick={()=>selectNode(null)}><XIcon className="size-4"/></button></header>
    {term&&<button className="lib-action" onClick={()=>selectNode(null)}>返回搜索结果</button>}
   {!node.chatIds.length&&<p>暂无关联会话</p>}
   {node.statement&&<p>{node.statement}</p>}
   {node.chatIds.map(id=><a key={id} href={'#chat/'+id} onClick={followLink(go,'chat/'+id)}>{chats.find(c=>c.chatId===id)?.title||'打开关联会话'}</a>)}
 </section>
 	return (
		<div className="relative h-dvh">
			<div ref={bodyRef} className="lh-graph-layout absolute inset-0">
			<main className="lh-graph-stage absolute inset-0"><Graph memory={memory} {...{visible,data,selectNode,prefs}}/>{nodeCard}			</main>
			<div className="lh-graph-composer pointer-events-none absolute inset-x-0 bottom-0 pb-5">
				<div className="pointer-events-auto mx-auto w-full max-w-[46rem] px-4">
					<form
						data-attachment-composer=""
						className="flex items-end gap-1.5 rounded-2xl border bg-card p-1.5 shadow-lg"
					onSubmit={(e) => {
						e.preventDefault();
						void start();
					}}
				>
					<PathInput
						ref={topicInputRef}
						value={topic}
						onValueChange={(value) => {
							topicRef.current = value;
							setTopic(value);
						}}
						defaultDropTarget
						onKeyDown={(e) => {
							if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && e.nativeEvent.keyCode!==229) {
								e.preventDefault();
								void start();
							}
						}}
						placeholder={mode === "practice" ? "想练习什么？" : "你想学什么？"}
						autoFocus
						className="field-sizing-content lh-input max-h-48 min-h-10 flex-1 resize-none bg-transparent px-2.5 py-2 outline-none placeholder:text-muted-foreground"
					/>
					<AttachFilesButton editorRef={topicInputRef} />
					{/* No tooltip on the start square — the ↵ glyph is the
					    affordance (owner, subtlety round 2026-09-25). */}
					<button
						type="submit"
						aria-label="开始会话"
						disabled={(!topic.trim() && !dictation.active) || busy}
						className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-primary text-primary-foreground transition-colors hover:opacity-90 disabled:opacity-40"
					>
						<CornerDownLeftIcon className="size-5" />
					</button>
					</form><div className="lh-stats-bar flex items-center justify-between pt-2">							<div className="flex items-center gap-0.5 rounded-md border border-border/60 bg-background p-0.5" data-testid="home-mode-switch">
								{(["teach", "practice"] as const).map((m) => (
									<button
										key={m}
										type="button"
										data-testid={`home-mode-${m}`}
										aria-pressed={mode===m} disabled={busy} onClick={() => setMode(m)}
										className={
											"flex items-center gap-1 rounded-sm px-2 py-0.5 text-[11px] uppercase tracking-wider transition-colors " +
											(mode === m
												? "bg-accent text-foreground"
												: "text-muted-foreground hover:text-foreground")
										}
									>
										{m === "practice" ? <DumbbellIcon aria-hidden="true" className="size-3" /> : null}
										{m === "teach" ? "教学" : "练习"}
									</button>
								))}
							</div></div>				</div>
			</div>
			</div>
			<header style={chromeStyle} className="pointer-events-none absolute inset-x-0 top-0 flex items-center gap-2 px-3 py-2">
				{/* `contents`: the toggle's own collapse margin (w-0 -mr-3 while
				    the sidebar is open) must act in THIS row, so the next control
				    sits the header's top gap from the left edge. */}
				<div className="pointer-events-auto contents">
					<SidebarToggle />
				</div>				<div className="lh-graph-search relative pointer-events-auto graph-chrome-fade-in w-56 min-w-0 shrink rounded-xl border bg-card/85 px-1 py-[3px] shadow-lg backdrop-blur">
					<Hint
						// ⌘F focuses node search (surface-scoped registry action).
						label="搜索节点"
						action="find"
						side="bottom"
					>
					<div className="relative">
						<SearchIcon className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
						<input
							ref={searchInputRef}
							value={query}
							onChange={(e) => resetQuery(e.target.value)}
							placeholder={data&&!data.nodes.length?"暂无图谱节点":"搜索节点…"}
							aria-label="搜索节点"
							spellCheck={false}
							className="h-7 w-full rounded-lg border bg-background pl-8 text-xs outline-none placeholder:text-muted-foreground focus:border-ring"
						/>
					</div>
					</Hint>
					 {query&&<button className="lib-clear" aria-label="清空节点搜索" onClick={()=>resetQuery('')}>×</button>}
 {resultList}
{noMatch && (
						<div className="px-1.5 pt-1 text-[11px] text-muted-foreground">没有匹配的节点。</div>
					)}
				</div>			</header>
		</div>
	);
}
function usePhotos(key,error,append=false){
 const [images,setImages,clearImages]=useDraft('images:'+key,[])
 const [loading,mark,finish]=useDraft('loading-images:'+key,false)
 async function choose(e){
 const files=Array.from(e.target.files);e.target.value=''
 if(loading||!files.length)return
 mark(true)
 try{
   const selected=await window.lessonPhotos.convert(files)
   const next=append?[...images,...selected]:selected
   if(!withinLimit(next))return error('最多 4 张图片，共 5 MiB')
   setImages(next)
 }catch(e){if(e.message!=='cancel')error('图片读取失败，请重新选择')}finally{finish(true)}
 }

 return {images,setImages,clearImages,choose,loading}
}
function useLessonActivity(route,opening){
 const last=useRef(0)
 useEffect(()=>{
   if(opening||!route.startsWith('chat/')&&!['teach','practice','home','flash'].includes(route))return
   const report=e=>{
     if(!e.isTrusted||document.visibilityState!=='visible'||!document.hasFocus()||Date.now()-last.current<15000)return
     if(!(e.target instanceof Element)||e.target.closest('.lh-sidebar,[role="search"]'))return
     const typing=e.type==='input'&&e.target.matches('textarea,[contenteditable=true],input[type=file],input[type=radio],input[type=checkbox]')
     const answer=e.type==='click'&&e.target.closest('[data-testid="question-dock"] button,button[type=submit],.lh-flash button')
     if(!typing&&!answer)return
     last.current=Date.now()
     void call('statsTimerAction',{action:'activity'}).catch(()=>{})
   }
   document.addEventListener('input',report,true)
   document.addEventListener('click',report,true)
   return ()=>{document.removeEventListener('input',report,true);document.removeEventListener('click',report,true)}
 },[route,opening])
}
function App(){
 const library=useRef({graph:{},paths:{}}).current
 const [route,setRoute]=useState(currentRoute),[wide,toggle]=useState(true),drawer=lhUsePhoneDrawer(React,route,wide,()=>toggle(!wide))
 const [chats,list]=useState([]),[data,graph]=useState(null),[err,error]=useState(''),[busy,lock]=useState(false)
 const [prefs,setPrefs]=usePreferences()
 const opening=useOpening()
 useLessonActivity(route,opening)
 const go=(r,extra={})=>{
   if(r===currentRoute())return
   history.pushState({...extra,lhBack:true},'','#'+r)
   window.dispatchEvent(new HashChangeEvent('hashchange'))
 }
 const back=()=>{
   if(history.state?.lhBack)history.back()
   else{
     history.replaceState(null,'','#home')
     window.dispatchEvent(new HashChangeEvent('hashchange'))
   }
 }
 const latest=useRef(0)
 const refresh=()=>{const n=++latest.current;return call('home').then(x=>{if(n===latest.current)list(x.chats)}).catch(()=>{if(n===latest.current)error('会话读取失败')})}

 useEffect(()=>{
 if(opening)return
 const navigate=()=>{setRoute(currentRoute());error('')}
 const update=()=>{refresh();call('graph').then(graph).catch(()=>error('图谱读取失败'))}
 window.addEventListener('hashchange',navigate);window.addEventListener('lh-change',update);update()
 return()=>{window.removeEventListener('hashchange',navigate);window.removeEventListener('lh-change',update)}
 },[opening])
 const starts=useRef(new Map()),starting=useRef(false)
 async function startWith(kind,text,images){
   if(opening||busy||starting.current)return false
   const origin=currentRoute();starting.current=true;lock(true);error('')
   try{
     const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([origin,kind,text,images])))
     const key=Array.from(new Uint8Array(digest)).join('-')
     let attempt=starts.current.get(key)
     if(!attempt){
       attempt={create:crypto.randomUUID(),send:crypto.randomUUID()}
       starts.current.set(key,attempt)
     }
     if(!attempt.chatId){
       const created=await call('create',{kind,title:text.slice(0,48),requestId:attempt.create})
       attempt.chatId=created.chatId
     }
     const {chatId}=attempt
     if(attempt.revision===undefined)attempt.revision=(await call('chat',{chatId})).revision
     await call('send',{requestId:attempt.send,chatId,revision:attempt.revision,text,images})
     starts.current.delete(key)
     refresh();if(currentRoute()===origin)go('chat/'+chatId);return true
   }catch{
     if(currentRoute()===origin)error('请核对会话记录。原样重试会核对上次提交，修改后会新建课堂。')
     return false
   }finally{starting.current=false;lock(false)}
 }
 const photos=usePhotos(route,error,true)
 return <Ctx.Provider value={drawer}>{!opening&&<ActionsBar {...{route,go,prefs,setPrefs}}/>}<div className="lh-android-frame flex h-dvh overflow-hidden" data-opening={opening||undefined} data-lh-drawer-open={!opening&&drawer.open}>{!opening&&<Sidebar {...{chats,go,route,prefs}}/>}{!opening&&drawer.backdrop}<div className="lh-android-main relative isolate min-w-0 flex-1">
 {err&&<button className="absolute top-0 right-0 z-20 bg-card p-2" onClick={()=>error('')}>{err}</button>}
 {['home','graph','teach','practice'].includes(route)
   ?<Photos.Provider value={photos}><Home key={route} {...{library,route,chats,data,go,startWith,prefs}} busy={busy||opening}/></Photos.Provider>
   :route==='settings'?<Settings {...{prefs,setPrefs,back,go}}/>
   :Object.hasOwn(featureTitles,route)?<FeaturePage key={route} page={route} {...{go,back}}/>
   :<Detail key={route} {...{library,route,go,refresh,error,prefs}}/>}
 </div></div></Ctx.Provider>
}
import {flushSync} from 'react-dom'
import {ArrowRightIcon,PlayIcon,ChevronRightIcon} from 'lucide-react'
import {CONFIDENCE_STOPS,DEFAULT_CONFIDENCE_INDEX} from './core'
import {ConfidenceRail,CONFIDENCE_COLORS,confidenceRailStyle} from './components/confidence-rail'
import {CONFIDENCE_ROW_PAD} from './components/question-layout'
import {mountGraphView} from './master'
import {roadmap} from './paths'
export const Message = ({ className, from, ...props }: MessageProps) => (
  <div
    className={cn(
      "group flex w-full max-w-[95%] flex-col gap-2",
      from === "user" ? "is-user ml-auto justify-end" : "is-assistant",
      className
    )}
    {...props}
  />
);

export type MessageContentProps = HTMLAttributes<HTMLDivElement>;

export const MessageContent = ({
  children,
  className,
  ...props
}: MessageContentProps) => (
  <div
    className={cn(
      "is-user:dark flex w-fit min-w-0 max-w-full flex-col gap-2 overflow-hidden text-sm",
      "group-[.is-user]:ml-auto group-[.is-user]:rounded-lg group-[.is-user]:bg-secondary group-[.is-user]:px-4 group-[.is-user]:py-3 group-[.is-user]:text-foreground",
      "group-[.is-assistant]:text-foreground",
      className
    )}
    {...props}
  >
    {children}
  </div>
);
const QC_LABEL = "mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground";
const QC_QUESTION = "mb-3 font-medium";
const QC_CONTEXT = "mb-3 text-sm text-muted-foreground";
const QC_OPTION_LIST = "flex flex-col gap-2 pb-2";
const QC_OPTION_ROW = "flex items-center gap-3 rounded-lg border px-3 py-2 text-left text-sm outline-none transition-colors";
const QC_OPTION_MARK = "flex size-4 shrink-0 items-center justify-center border";
const QC_OPTION_LETTER = "text-[0.625rem] font-medium leading-none";
const QC_CONFIDENCE_ROW = "flex items-center gap-3";
const QC_CONFIDENCE_LABEL = "shrink-0 text-xs font-medium uppercase tracking-wide";
const QC_CONFIDENCE_TRACK = "relative h-4 min-w-0 flex-1";
const QC_CONFIDENCE_VALUE = "w-[4ch] shrink-0 text-center font-mono text-sm tabular-nums";
import {Rich} from './rich'
import {LessonRenderers} from './lesson-blocks'
import {TopBar} from './components/top-bar'
import {SessionFind} from './components/session-find'
import {kbdEventForAction} from './src/core/keyboard'
import {SubmittedImages} from './components/submitted-images'
import {SessionFigures} from './upstream-prose'
import {TeacherFigure} from './teacher-draw/TeacherFigure'
import {AnswerHistory} from './upstream-answers'
import {withStructures} from './structure'
const ToolContentResponse=({children})=><Rich inline>{children}</Rich>
function questionCardLabel(_,kind){return ({quiz:'小测',ask:'提问',problem:'练习题',explain:'解释'})[kind]}
function Question({card,send,busy,chatId,error,folded,readingPhotos}){
 const [layout,setLayout]=useDraft('layout:'+chatId,'stacked')
 const qd={...card,question:card.text,options:(card.options||[]).map(x=>({...x,value:x.index}))},kind=qd.kind
 const key=JSON.stringify([chatId,card.occurrence])
 const [sel,setSel,clearSel]=useDraft('choice:'+key,{selected:new Set(),dontKnow:false}),[text,set,clearText]=useDraft('answer:'+key,'')
 const [confIdx,setConfIdx,clearConfidence]=useDraft('confidence:'+key,DEFAULT_CONFIDENCE_INDEX)
 const [reading,setReading,clearReading]=useDraft('reading:'+key,'')
 const [revealed,reveal,clearReveal]=useDraft('reveal:'+key,false)
 const waiting=card.requiresReveal&&!revealed,confidenceRef=useRef(null)
 const onExpand=()=>reveal(true)
 // A pinned tablet sidebar leaves the question interactive. Only the
 // modal phone drawer blocks keyboard input behind its backdrop.
 const drawerBlocking=!!useSidebar().backdrop
 useEffect(()=>{
   if(kind!=='quiz'||sel.dontKnow||busy||waiting||drawerBlocking||folded)return
   function move(e){
     if(e.defaultPrevented||e.isComposing||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||
        e.target.closest?.('.lh-draw-dialog,.lh-sidebar,textarea,input:not([type=range]),[contenteditable=true],select'))return
     const step={ArrowLeft:-1,ArrowRight:1,ArrowUp:1,ArrowDown:-1}[e.key]
     if(!step||(e.key==='ArrowUp'||e.key==='ArrowDown')&&e.target.type!=='range')return
     e.preventDefault()
     setConfIdx(i=>Math.max(0,Math.min(CONFIDENCE_STOPS.length-1,i+step)))
     confidenceRef.current?.scrollIntoView({block:'nearest'})
   }
   window.addEventListener('keydown',move)
   return()=>window.removeEventListener('keydown',move)
 },[kind,sel.dontKnow,busy,waiting,drawerBlocking,folded,setConfIdx])
 const optionCount=qd.options.length,questionPartRef=useRef(null),optionsRef=useRef(null),toolName='',kbdIdx=-1
 const toggle=i=>setSel(old=>{const selected=new Set(qd.mode==='multi-select'?old.selected:[]);if(selected.has(i))selected.delete(i);else selected.add(i);return {selected,dontKnow:false}})
 const photos=useContext(Photos),{images,loading}=photos
 const canSubmit=!busy&&!waiting&&!loading&&!readingPhotos.loading&&(sel.dontKnow||(optionCount?sel.selected.size:text.trim()||images.length)),compactionRunning=false,preparing=false
 async function submit(){
   if(!canSubmit)return
   const readingImages=card.requiresReveal?readingPhotos.images:[]
   const all=[...images,...readingImages]
   if(!withinLimit(all))return error('阅读思路和答案合计最多 4 张图片，共 5 MiB')
   const fields={occurrence:card.occurrence,text,
     ...(sel.dontKnow?{dontKnow:true}:optionCount?{selected:[...sel.selected].map(i=>qd.options[i].index)}:{}),
     ...(kind==='quiz'&&!sel.dontKnow?{confidence:CONFIDENCE_STOPS[confIdx]}:{}),
     ...(card.requiresReveal&&reading.trim()?{readingThinking:reading.trim()}:{}),
     ...(readingImages.length?{readingImages}:{})}
   if(await send(fields)){
     clearSel(sel);clearText(text);clearConfidence(confIdx);clearReading(reading)
     readingPhotos.clearImages(readingImages);clearReveal(revealed)
   }
 }
 const readingField=card.requiresReveal&&<div data-testid="reading-thinking-field" className="lh-reading-field">
   <div className="flex items-center justify-between gap-2">
     <label htmlFor="lh-reading" className="text-xs font-medium text-muted-foreground">阅读时的思路</label>
     <Photos.Provider value={readingPhotos}><div className="flex items-center"><AttachFilesButton label="为阅读思路拍照或选图"/><DrawButton place="reading"/></div></Photos.Provider>
   </div>
   <DrawingPreview photos={readingPhotos}/>
   <PathInput id="lh-reading" rows={1} maxLength={16000} className="field-sizing-content lh-input w-full resize-none bg-transparent outline-none"
     placeholder="记下阅读时想到的内容。" value={reading} onValueChange={setReading}
     onKeyDown={e=>{
       if(e.key!=='Enter'||e.nativeEvent.isComposing)return
       if(waiting&&(!e.shiftKey||e.metaKey||e.ctrlKey)){e.preventDefault();onExpand()}
       else if(e.ctrlKey||e.metaKey){e.preventDefault();e.target.blur()}
     }}/>
 </div>
 if(waiting)return <div data-testid="question-dock" inert={busy}>{readingField}			<button
				type="button"
				data-testid="teach-check-reveal"
				onClick={onExpand}
				className="dock-variant flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-accent/40"
			>
				<span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
					<PlayIcon className="size-3.5" />
				</span>
				<span className="min-w-0 flex-1">
					<span className="block text-sm font-medium">检验理解</span>
					<span className="block text-xs text-muted-foreground">
						<span className="lh-question-preview"><Rich inline>{card.text}</Rich></span>
					</span>
				</span>
				<span className="flex shrink-0 items-center gap-1 text-xs font-medium text-primary">
					打开 <ChevronRightIcon className="size-3.5" />
				</span>
			</button></div>
 	const confidenceRow = kind === "quiz" ? (
			<div ref={confidenceRef} data-question-confidence="" className={CONFIDENCE_ROW_PAD}>
				<div className={QC_CONFIDENCE_ROW}>
					<span
						className={cn(
							QC_CONFIDENCE_LABEL,
							sel.dontKnow ? "text-muted-foreground/50" : "text-muted-foreground",
						)}
					>
						确信度
					</span>
					<div
						className={cn(QC_CONFIDENCE_TRACK, sel.dontKnow && "opacity-40")}
						data-testid="confidence-track"
					>
						{/* The RAIL is painted here, not on the input: this overlay spans
							exactly the thumb-CENTER range (inset 8px = half the 16px disc,
							left and right), so at 0 and 100 the disc sits flush against the
							rail's very ends — no bare stub poking past it (owner round 4).
							STACKING LAW (owner round 5): the input is absolute too — a
							positioned overlay paints above an in-flow input no matter the
							DOM order, which put the rail OVER the disc. Both positioned,
							input later in DOM → the disc rides on top. The wrapper's height
							is pinned (h-4) so the rail's top-1/2 and the disc's track share
							one box — centered by construction, not by hope. */}
						<div
							aria-hidden
							data-testid="confidence-rail"
							className="pointer-events-none absolute top-1/2 left-2 right-2 h-1.5 -translate-y-1/2 rounded-full border border-border"
							style={confidenceRailStyle(CONFIDENCE_STOPS[confIdx]!)}
						/>
						<input
							type="range"
							min={0}
							max={100}
							step={1}
							value={CONFIDENCE_STOPS[confIdx]}
							disabled={sel.dontKnow}
							aria-label="确信度：你认为所选答案正确的概率"
							aria-valuetext={`${CONFIDENCE_STOPS[confIdx]}%`}
							title="你认为所选答案正确的概率。50% 表示五五开，按左右方向键可调整。"
							data-testid="confidence-slider"
							onChange={(e) => {
								// Snap to the nearest stop; the rendered VALUE is the stop's own
								//%, so the thumb always rests at its true fraction (50 =
								// halfway). Keyboard needs no handler here: the dock machine treats
								// a focused range as non-typing (see the guard above) and its ←/→
								// branch preventDefaults, which also cancels the native 1% step.
								const v = Number(e.target.value);
								let best = 0;
								for (let i = 1; i < CONFIDENCE_STOPS.length; i++) {
									if (Math.abs(CONFIDENCE_STOPS[i]! - v) < Math.abs(CONFIDENCE_STOPS[best]! - v)) best = i;
								}
								setConfIdx(best);
							}}
							style={{ color: CONFIDENCE_COLORS[confIdx] }}
							className={cn(
								"absolute inset-0 h-4 w-full cursor-pointer appearance-none bg-transparent outline-none",
								"[&::-webkit-slider-runnable-track]:h-4 [&::-webkit-slider-runnable-track]:bg-transparent",
								"[&::-webkit-slider-thumb]:size-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-current",
								"[&::-moz-range-track]:h-4 [&::-moz-range-track]:bg-transparent",
								"[&::-moz-range-thumb]:size-4 [&::-moz-range-thumb]:appearance-none [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-current",
							)}
						/>
					</div>
					<span
						data-testid="confidence-value"
						className={cn(
							// Balanced gaps (owner): the rail is inset 8px in its
							// track on both ends, so label→rail is the 12px flex gap
							// + 8px. The slot fits "100%" exactly, so rail→"100%" is
							// that same 12px + 8px; shorter values sit CENTERED in
							// it, splitting their spare width across both sides.
							QC_CONFIDENCE_VALUE,
							sel.dontKnow && "text-muted-foreground/50",
						)}
					>
						{sel.dontKnow ? "—" : `${CONFIDENCE_STOPS[confIdx]}%`}
					</span>
				</div>
			</div>
	) : null;
 	const questionPart = (
		<div ref={questionPartRef} data-question-part="">
			<div className={QC_LABEL}>
				{questionCardLabel(toolName, kind, qd.questionType)}
				{qd.mode === "multi-select" && " · 可多选"}
			</div>
			<div className={QC_QUESTION}>
				<ToolContentResponse>{qd.question}</ToolContentResponse>
			</div>
			{qd.context && (
				<div className={QC_CONTEXT}>
					<ToolContentResponse>{qd.context}</ToolContentResponse>
				</div>
			)}
		</div>
	);
	const optionList = qd.mode === "text" ? null : (
		<div ref={optionsRef} data-question-options="">
			<div className={QC_OPTION_LIST} role={qd.mode === "multi-select" ? "group" : "radiogroup"}>
				{qd.options.map((opt, i) => {
					const isSel = sel.selected.has(i);
					const letter = String.fromCharCode(65+i);
					return (
						<button
							key={opt.value}
							type="button"
							role={qd.mode === "multi-select" ? "checkbox" : "radio"}
							aria-checked={isSel}
							data-kbdrow={i}
							onClick={() => toggle(i)}
							className={cn(
								QC_OPTION_ROW,
								isSel ? "border-primary bg-accent" : "hover:bg-accent/50",
								i === kbdIdx && !isSel && "ring-1 ring-border bg-accent/40",
							)}
						>
							<span
								className={cn(
									QC_OPTION_MARK,
									qd.mode === "multi-select" ? "rounded-sm" : "rounded-full",
									isSel ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/40",
								)}
							>
								{letter ? (
									<span data-option-letter={letter} className={cn(QC_OPTION_LETTER, !isSel && "text-muted-foreground/70")}>
										{letter}
									</span>
								) : isSel && (
									<span className={cn(qd.mode === "multi-select" ? "text-base leading-none" : "size-1.5 rounded-full bg-current")}>
										{qd.mode === "multi-select" ? "✓" : ""}
									</span>
								)}
							</span>
							<span>
								<ToolContentResponse>{opt.label}</ToolContentResponse>
								{kind !== "quiz" && opt.description && (
									// Option subtext renders in Source Sans 3 (owner's mockup);
									// the "I don't know" copy stays JetBrains Mono. QUIZ options render
									// NO description (owner ruling 2026-09-26): the model used them to
									// telegraph correctness — the schema dropped the field and old
									// records must not leak either. Same MessageResponse path as the
									// label (owner, 2026-10-12): descriptions are full markdown —
									// LaTeX included — not plain text.
									<ToolContentResponse className="lh-prose block text-xs text-muted-foreground">
										{opt.description}
									</ToolContentResponse>
								)}
							</span>
						</button>
					);
				})}

				{kind === "quiz" && (
					<button
						type="button"
						onClick={() =>
							setSel((prev) => ({ ...prev, selected: new Set(), otherSelected: false, dontKnow: !prev.dontKnow }))
						}
						data-kbdrow={optionCount}
						aria-pressed={sel.dontKnow}
						className={cn(
							// Option-row layout + radio circle (owner); the dashed
							// outline stays — this is the deliberate non-answer.
							QC_OPTION_ROW, "border-dashed",
							sel.dontKnow ? "border-primary text-foreground" : "text-muted-foreground",
							kbdIdx === optionCount && !sel.dontKnow && "ring-1 ring-border bg-accent/40",
						)}
					>
						<span
							className={cn(
								QC_OPTION_MARK, "rounded-full",
								sel.dontKnow
									? "border-primary bg-primary text-primary-foreground"
									: "border-muted-foreground/40",
							)}
						>
							{sel.dontKnow && <span className="size-1.5 rounded-full bg-current" />}
						</span>
						<span>我不知道</span>
					</button>
				)}
 </div></div>)
 return (<div data-testid="question-dock" data-question-layout={layout} className="relative" inert={busy}>
 <div className="overflow-y-auto px-3 py-2 lh-question-scroll"><button type="button" aria-label="调整题卡布局" className="adjust-layout" onClick={()=>setLayout(v=>v==='stacked'?'expanded':'stacked')}>{layout==='stacked'?'展开题面':'紧凑题面'}</button>{readingField}{questionPart}<Media chatId={chatId} ids={card.media}/>{optionList}{confidenceRow}</div>
 			<form
				className="border-t border-border/60 p-1.5"
				onSubmit={(e) => {
					e.preventDefault();
					submit();
				}}
			>
				<div
					data-testid={qd.mode === "text" ? "answer-field" : "thinking-field"}
					className="rounded-[10px] border border-border/70 bg-background/60 transition-colors focus-within:border-primary/50"
				>
					<div className="px-2.5 pt-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
						{qd.mode === "text" ? "你的答案" : "你的思路"}
					</div>
 <PathInput className="field-sizing-content lh-input max-h-48 min-h-10 w-full resize-none bg-transparent px-2.5 py-2 outline-none" placeholder={optionCount?'为什么这样答？写下你想到的理由。':'输入答案…'} value={text} onValueChange={set} onKeyDown={e=>{if(!optionCount&&e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();submit()}}}/>
 <DrawingPreview photos={photos}/>
 <div className="flex flex-wrap items-center gap-2 p-1 lh-answer-actions"><AttachFilesButton/><DrawButton/>
 						<Button
							type="submit"
							disabled={!canSubmit || compactionRunning || preparing}
							className="ml-auto h-9 rounded-[6px] px-3.5 text-sm font-medium"
						>
							提交答案
						</Button>
					</div>
				</div>
			</form>
		</div>
	);
}
function Composer({chatId,send,busy,nextProblem}){
 const [value,onChange,clear]=useDraft('composer:'+chatId,''),{images}=useContext(Photos),editorRef=useRef(null)
 const canSend=!!(value.trim()||images.length),placeholder='输入消息…'
 const act=async()=>{if(!busy&&(canSend||nextProblem)&&await send(canSend?{text:value}:{next:true}))clear(value)}
 	return (
		<form
			data-testid="composer"
			className="flex items-end gap-1.5 p-1.5"
			onSubmit={(e) => {
				e.preventDefault();
				act();
			}}
		>
			<PathInput
				ref={editorRef}
				value={value}
				onValueChange={onChange}
 onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();act()}}}
 				placeholder={placeholder}
				className="field-sizing-content lh-input max-h-48 min-h-10 flex-1 resize-none bg-transparent px-2.5 py-2 outline-none placeholder:text-muted-foreground"
			/>
			<AttachFilesButton/><DrawButton/>
				{nextProblem && !busy && !canSend ? (
					<button
						type="submit"
						data-testid="next-problem-button"
						aria-label="下一题"
						className="flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-[10px] bg-success px-4 font-ui text-xs font-medium uppercase tracking-wide text-background transition-colors hover:bg-success/85"
					>
						下一题
						<ArrowRightIcon className="size-4" />
					</button>
				) : (
					<button
						type="submit"
						aria-label={busy ? "等待回复" : "发送"}
						disabled={busy || !canSend}
						className={cn(
							"flex size-10 shrink-0 items-center justify-center rounded-[10px] transition-colors",
							busy && !canSend
								? "bg-secondary text-foreground hover:bg-accent"
								: "bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-40",
						)}
					>
						{busy && !canSend ? <BrailleSpinner/> : <CornerDownLeftIcon className="size-5" />}
					</button>
				)}
		</form>
	);
}
function Photo({chatId,mediaId}){
 const [image,show]=useState(null),[attempt,retry]=useState(0)
 const placeholder=useRef(null)
 useEffect(()=>{
   let active=true,src
   const fetchPhoto=()=>call('media',{chatId,mediaId}).then(({mimeType,data})=>{
     if(!active)return
     if(!/^image\/(jpeg|webp|png)$/.test(mimeType))throw Error()
     const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0))
     src=URL.createObjectURL(new Blob([bytes],{type:mimeType}))
     show({src})
   }).catch(()=>{if(active)show(false)})
   const box=placeholder.current,main=box?.closest('.lh-classroom main')
   let observer
   if(!main||attempt||typeof IntersectionObserver==='undefined')fetchPhoto()
   else{
     observer=new IntersectionObserver(entries=>{
       if(!active||!entries.some(entry=>entry.isIntersecting))return
       observer.disconnect()
       fetchPhoto()
     },{root:main,rootMargin:'480px 0px'})
     observer.observe(box)
   }
   return()=>{active=false;observer?.disconnect();if(src)URL.revokeObjectURL(src)}
 },[chatId,mediaId,attempt])
 if(image===false)return <button type="button" className="lh-media-retry" onClick={()=>{show(null);retry(n=>n+1)}}>图片加载失败，点此重试</button>
 return image?<div className="lesson-photo-frame"><SubmittedImages images={[image]}/></div>:<div ref={placeholder} className="my-3 flex items-center justify-center text-muted-foreground" style={{height:'calc(var(--lh-prose-size) * var(--lh-prose-leading) * 5)'}}>图片加载中…</div>
}
function Media({chatId,ids=[]}){
 return ids.map((mediaId,i)=><Photo key={JSON.stringify([chatId,mediaId,i])} {...{chatId,mediaId}}/>)
}
// A malformed historical card must never take the lesson or current draft down.
class LessonFallback extends React.Component{
 state={failed:false}
 static getDerivedStateFromError(){return {failed:true}}
 render(){return this.state.failed?this.props.fallback:this.props.children}
}
function SavedThought({chatId,label,text,ids,testId}){
 if(!text&&!ids?.length)return null
 return <details open className="lh-saved-thought" data-testid={testId}>
   <summary>{label}</summary>
   {text&&<div className="whitespace-pre-wrap">{text}</div>}
   <Media chatId={chatId} ids={ids}/>
 </details>
}
function Row({item,chatId}){
 if(item.figure)return <LessonFallback fallback={<p>图示加载失败，请在电脑上查看。</p>}>
   <TeacherFigure chatId={chatId} item={item} call={call}/>
 </LessonFallback>
 if(item.card?.answer||item.card?.kind==='problem')return <LessonFallback fallback={<BasicRow item={item} chatId={chatId}/>}>
   <AnswerHistory card={item.card} {...{chatId,Media,Rich}}/>
 </LessonFallback>
 return <BasicRow item={item} chatId={chatId}/>
}
function BasicRow({item,chatId}){
 const {card,text,role,media}=item,a=card?.answer
 if(role==='user')return <div 										className="my-2 w-full border-l-[calc(3ch-14px)] border-muted-foreground/30 bg-card py-1 pl-[14px] pr-4 font-ui text-xs"
									>
												{/* The rail GROUPS (owner round 4, 2026-10-05): the YOU heading
												    sits INSIDE the rail, same mono-xs register and same 1ch
												    rail as the thinking rows — one quote geometry. */}
												<div className="font-medium uppercase tracking-wide text-muted-foreground">你</div>
												<div className="lh-prose whitespace-pre-wrap text-foreground">{text}</div><Media chatId={chatId} ids={media}/></div>
 return <Message from={role} className={card?'w-full max-w-full':'max-w-full'}><MessageContent className={cn("whitespace-pre-wrap break-words",card&&'w-full')}>
 {a&&<SavedThought chatId={chatId} label="阅读时的思路" testId="reading-thinking-block" text={a.readingThinking} ids={a.readingMedia}/>}
 <Rich>{card?.text||text||''}</Rich>
 <Media chatId={chatId} ids={card?.media||media}/>
 {a&&<div className="rounded-lg border p-2">{a.correct==null?'作答':a.correct?'答对了':'回答有误'}　{a.text} {card.options?.filter(o=>a.selected?.includes(o.index)).map((o,i)=><React.Fragment key={o.index}>{i?'、':''}{withStructures(o.label,t=>t)}</React.Fragment>)}<Media chatId={chatId} ids={a.media}/>
   {card.kind==='quiz'&&a.confidence!=null&&<div data-testid="answered-confidence" className="mt-3 flex items-center gap-3">
     <span className={QC_CONFIDENCE_LABEL}>确信度</span>
     <ConfidenceRail value={a.confidence} className="min-w-0 flex-1"/>
     <span className={QC_CONFIDENCE_VALUE}>{a.confidence}%</span>
   </div>}
   <SavedThought chatId={chatId} label="答题思路" testId="your-thinking" text={a.thinking} ids={a.thinkingMedia}/>
   <Rich>{a.explanation}</Rich></div>}
 </MessageContent></Message>
}
// Listen only on the transcript. The options, long questions and slider
// have independent scrolling and must never shrink beneath the finger.
function useQuestionFold(occurrence,main,follow){
 const [hidden,setHidden]=useState(null),touch=useRef(null),intent=useRef(0)
 const folded=!!occurrence&&hidden===occurrence
 function fold(){
   if(!occurrence||folded||window.getSelection()?.toString())return
   if(document.activeElement?.closest('[data-testid=question-dock]'))document.activeElement.blur()
   follow.current=false;intent.current=0;setHidden(occurrence)
 }
 function expand(){
   intent.current=0;follow.current=true
   setHidden(null)
 }
 React.useLayoutEffect(()=>{
   if(!folded&&follow.current&&main.current)main.current.scrollTop=main.current.scrollHeight
 },[folded,occurrence])
 const handlers={
   onTouchStart(e){
     const t=e.touches[0]
     touch.current=e.touches.length===1?{x:t.clientX,y:t.clientY,folded}:null
     intent.current=0
   },
   onTouchMove(e){
     const a=touch.current,b=e.touches[0]
     if(!a||a.folded!==folded||e.touches.length!==1)return
     const dy=b.clientY-a.y
     if(Math.abs(dy)<12||Math.abs(dy)<1.4*Math.abs(b.clientX-a.x))return
     intent.current=performance.now()+750
     if(!folded&&(dy< -48||dy>96)){touch.current=null;fold()}
   },
   onTouchEnd(){touch.current=null},
   onTouchCancel(){touch.current=null},
   onWheel(e){if(!e.ctrlKey&&Math.abs(e.deltaY)>Math.abs(e.deltaX))intent.current=performance.now()+750},
   onScroll(e){
     const el=e.currentTarget,d=el.scrollHeight-el.clientHeight-el.scrollTop
     if(occurrence)follow.current=!folded&&d<60
     if(!occurrence||performance.now()>intent.current)return
     if(!folded&&d>96)fold()
     else if(folded&&d<16&&el.scrollHeight>el.clientHeight)expand()
   }
 }
 return {folded,expand,handlers}
}
function Detail({library,route,go,refresh,error,prefs}){
 const chatId=route.startsWith('chat/')?route.slice(5):'',ref=useRef(null),[rec,show]=useState(null),[live,stream]=useState(''),[busy,lock]=useState(false)
 const plan=usePlan(rec)
 const targetKey=JSON.stringify([chatId,rec?.current?.occurrence??null])
 const photos=usePhotos(targetKey,error,true)
 const readingPhotos=usePhotos('reading:'+targetKey,error,true)
 const {images,clearImages}=photos,sync=useRef(noop),pending=useRef(null),follow=useRef(true)
 const {folded,expand,handlers}=useQuestionFold(rec?.current?.occurrence,ref,follow)
 const drawing=useDrawing({chatId,card:rec?.current,photos,readingPhotos,enabled:prefs.drawing,busy:busy||rec?.busy,go,expand})
 useEffect(()=>{
 const ac=new AbortController(),signal=ac.signal
 let cancel=noop,timer,seq=0
 function recover(){clearTimeout(timer);timer=setTimeout(()=>read(),1000)}
 async function read(){
 const n=++seq;cancel();clearTimeout(timer)
 try{
 const r=await call('chat',{chatId})
 if(signal.aborted||seq!==n)return
 show(r);if(!r.busy)stream('')
 let turnId
 if(pending.current){
 const status=await call('status',{requestId:pending.current})
 if(signal.aborted||seq!==n)return
 turnId=status.turnId
 if(status.state==='unknown'){error('提交结果未知，请核对记录');return}
 if(status.state!=='running'){pending.current=null;lock(false)}
 }
 if(r.busy||pending.current)cancel=subscribe(turnId?{chatId,turnId}:{chatId},{onEvent:({type,data})=>{
 if(signal.aborted||seq!==n)return
 if(type==='live')stream(data.text)
 if(type==='record'){show(data);stream('')}
 if(type==='end'){cancel();if(data.state==='running'){recover();return}pending.current=null;lock(false);refresh();read()}
 },onError:recover})
 }catch(e){if(!signal.aborted&&seq===n){if(['invalid','not_found','unsupported'].includes(e.code)){show(null);stream('');error('找不到这节课，请从侧栏选择。')}else recover()}}
 }
 sync.current=read
 const main=ref.current
 let pathView,lastData
 async function loadPaths(){
 const version=++seq
 try{
 const {paths}=await call('paths')
 if(signal.aborted||version!==seq)return
 const encoded=JSON.stringify(paths)
 if(lastData===encoded)return
 const select=main.querySelector('.lp-path-select'),selectedId=select?.value||history.state?.coursePath
 const top=main.scrollTop,inner=main.querySelector('.lp-hub')?.scrollTop||0
 pathView?.abort();pathView=new AbortController();main.replaceChildren()
 // Commit all badge roots before the browser clamps scrollTop to a shorter list.
 flushSync(()=>roadmap(main,paths,pathView.signal,id=>go('chat/'+id),selectedId,library.paths))
 lastData=encoded
 const hub=main.querySelector('.lp-hub')
 if(hub)hub.scrollTop=inner
 if(!select&&history.state?.courseNode){
  const node=Array.from(main.querySelectorAll('[data-node-id]')).find(n=>n.dataset.nodeId===history.state.courseNode)
  if(node){node.classList.add('lp-node-card-selected');node.scrollIntoView({block:'center'});node.focus({preventScroll:true})}
 }
 main.scrollTop=top
 }catch{if(!signal.aborted)error('路径读取失败')}
 }
 if(chatId)read()
 else if(route==='mastery')cancel=mountGraphView({call:async()=>{const {nodes}=await call('mastery');return {generatedAt:new Date().toISOString(),nodes:nodes.map(x=>({...x,facets:[],events:[]}))}},app:{openSession:id=>go('chat/'+id)}},ref.current,signal)
 else loadPaths()
 const changed=e=>{
 if(e.detail?.chatId&&e.detail.chatId!==chatId)return
 if(chatId)read()
 else if(route==='mastery')main.querySelector('button[aria-label="刷新掌握等级"]')?.click()
 else loadPaths()
 }
 window.addEventListener('lh-change',changed)
 return()=>{ac.abort();pathView?.abort();cancel?.();clearTimeout(timer);window.removeEventListener('lh-change',changed);sync.current=noop}
 },[])
 React.useLayoutEffect(()=>rec&&chatId?reading(ref.current,chatId,follow):undefined,[chatId,!!rec])
 React.useLayoutEffect(()=>{if(chatId&&follow.current&&ref.current)ref.current.scrollTop=ref.current.scrollHeight},[rec,live])
 useEffect(()=>{
  if(!rec?.coverage?.running||rec.busy||busy)return
  const timer=setTimeout(()=>{if(!document.hidden)sync.current()},2000)
  const resume=()=>{if(!document.hidden)sync.current()}
  document.addEventListener('visibilitychange',resume)
  return()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',resume)}
 },[rec,busy])
 const tail=()=>{if(ref.current){ref.current.dispatchEvent(new Event('lesson-tail'));follow.current=true;ref.current.scrollTop=ref.current.scrollHeight}}
 async function send(fields){
 if(busy||rec.busy||pending.current||photos.loading||readingPhotos.loading)return false
 const requestId=crypto.randomUUID();pending.current=requestId;tail();lock(true)
 try{
 const result=await call('send',{requestId,chatId,revision:rec.revision,...fields,...(images.length?{images}:{})})
 pending.current=result.toolRequestId||requestId
 window.dispatchEvent(new CustomEvent('lesson-send',{detail:{id:chatId,ok:true}}))
 clearImages(images);drawing.clear();sync.current();return true
 }catch(e){
 pending.current=null;lock(false)
 const uncertain=!['stale','busy','invalid','unsupported','conflict'].includes(e.code)
 if(uncertain)window.dispatchEvent(new CustomEvent('lesson-send',{detail:{id:chatId,ok:false}}))
 if(currentRoute()===route)error(uncertain?'发送待确认，草稿已保留。请先核对课堂，未收到再重试。':'无法提交，请核对当前课堂。草稿已保留。')
 sync.current();return false}
 }
 const titleText=chatId?rec?.title:route==='paths'?'学习路径':'熟练掌握'
 const scrollContextRef=useRef({scrollRef:ref,stopScroll(){follow.current=false}})
 const find=()=>window.dispatchEvent(new Event(kbdEventForAction('find')))
 const modalDrawer=!!useSidebar().backdrop
 useEffect(()=>{
   if(!rec||modalDrawer)return
   const shortcut=e=>{
     if(e.defaultPrevented||e.altKey||e.shiftKey||e.isComposing||!(e.ctrlKey||e.metaKey)||e.key.toLowerCase()!=='f')return
     if(document.querySelector('dialog[open],[data-testid="mermaid-overlay"]'))return
     e.preventDefault();find()
   }
   window.addEventListener('keydown',shortcut)
   return()=>window.removeEventListener('keydown',shortcut)
 },[!!rec,modalDrawer])
 return <SessionFigures chatId={chatId}><LessonRenderers><Drawing.Provider value={drawing.controls}><div className="lh-classroom flex h-dvh flex-col">
 <TopBar drag={false} SidebarToggle={SidebarToggle}>
   <span title={titleText} 							data-plugin-chrome-title
							className="lh-no-drag -mx-1.5 min-w-4 shrink  truncate rounded-md px-1.5 text-left font-title text-3xl tracking-tight transition-colors "
						>
							{titleText}</span>
   {rec&&<><SessionActions {...{rec,plan,go,find,tail}}/><button type="button" title="在会话内查找" aria-label="在会话内查找" className="lh-find-toggle" onClick={find}><SearchIcon aria-hidden="true" className="size-4"/></button><button type="button" onClick={tail} className="go-tail" aria-label="回到底部">到底</button><DrawButton place="top"/></>}
 </TopBar>
 {rec&&<SessionFind scopeRef={ref} scrollContextRef={scrollContextRef}/>}
 <main ref={ref} {...handlers} className={cn("min-h-0 flex-1 overflow-y-auto",route==='paths'&&'learning-path-view')}>{rec&&<div data-session-find-root="" className="mx-auto flex w-full max-w-[46rem] flex-col gap-4 px-4 py-3">{rec.messages.map((x,i)=><div data-message={x.id||""} className="lesson-row" key={x.id||i}>{x.snapshot?<PlanRow data={x.snapshot} {...{plan,rec}}/>:<Row item={x} chatId={chatId}/>}{rec.sideChats?.filter(s=>s.anchorMessageId===x.id).map(s=><details key={s.id}><summary>侧聊</summary>{s.messages.map(y=><Row key={y.id} item={y} chatId={chatId}/>)}</details>)}</div>)}{live&&<Row item={{role:'assistant',text:live}} chatId={chatId}/>}</div>}</main>
 {rec&&<Photos.Provider value={photos}><div className="mx-auto w-full max-w-[46rem] px-4 pb-5"><div className="overflow-hidden rounded-2xl border bg-card shadow-lg">{rec.current?<><div hidden={folded}>
   <Question readingPhotos={readingPhotos} key={rec.current.occurrence} card={rec.current} chatId={chatId} send={send} error={error} busy={busy||rec.busy} folded={folded}/>
 </div>{folded&&<div className="lh-fold-actions"><button data-testid="resume-question" type="button" aria-expanded="false" className="lh-resume-question" onClick={expand}>
   <span>{questionCardLabel('',rec.current.kind)}</span><span>{drawing.waiting?'检验理解':rec.current.text}</span><strong>继续答题</strong><ChevronRightIcon className="size-4"/>
 </button><DrawButton place="resume"/></div>}</>:<><DrawingPreview photos={photos}/><Composer chatId={chatId} nextProblem={rec.kind==='practice'} send={send} busy={busy||rec.busy}/></>}</div></div></Photos.Provider>}
 {rec?.plan&&rec.current&&!folded&&<Glance {...{plan,rec}}/>}
 {rec?.plan&&plan.open&&<CourseMap {...{plan,rec}}/>}
 </div>{drawing.dialog}</Drawing.Provider></LessonRenderers></SessionFigures>
}

const root=createRoot(document.getElementById('root'))
root.render(<SessionRoot><App/></SessionRoot>)
