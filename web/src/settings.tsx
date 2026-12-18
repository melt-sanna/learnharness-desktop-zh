import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {ArrowLeftIcon,CheckIcon,ChevronRightIcon,MonitorIcon} from 'lucide-react'
import {BUILTIN_THEMES,resolveTheme,themeVars} from './src/core/themes'
import {SessionActions} from './session'

export const pluginLabels = {
  heatmap: '学习热力图',
  flash: '闪卡',
  mastery: '熟练掌握',
  paths: '学习路径',
  timer: '学习计时',
  usage: '用量统计'
}

const storageKey = 'lh:phone-display'
const fonts = {
  system: ['系统默认', 'system-ui, sans-serif'],
  sans: ['无衬线', 'sans-serif'],
  serif: ['衬线', 'serif'],
  mono: ['等宽', 'monospace']
}
const defaults = {theme:'default',font:'system',size:16,hidden:[],compact:false,drawing:true}

function readPreferences() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey))
    return {
      theme: resolveTheme(saved.theme).id,
      font: Object.hasOwn(fonts,saved.font) ? saved.font : defaults.font,
      size: Number.isInteger(saved.size) && saved.size >= 12 && saved.size <= 24 ? saved.size : defaults.size,
      hidden: Array.isArray(saved.hidden) ? saved.hidden.filter(id => Object.hasOwn(pluginLabels,id)) : [],
      drawing: saved.drawing !== false,
      compact: saved.compact === true
    }
  } catch { return defaults }
}

export function usePreferences() {
  const [prefs,setPrefs] = useState(()=>{
    const prefs=readPreferences()
    try{const mode=localStorage.getItem('remote.theme');if(mode&&resolveTheme(prefs.theme).mode!==mode)return {...prefs,theme:BUILTIN_THEMES.find(t=>t.mode===mode)?.id||prefs.theme}}catch{}
    return prefs
  })
  useLayoutEffect(() => {
    const theme = resolveTheme(prefs.theme), root = document.documentElement
    root.classList.toggle('dark',theme.mode === 'dark')
    root.classList.toggle('light',theme.mode === 'light')
    root.style.colorScheme = theme.mode
    for (const [name,value] of Object.entries(themeVars(theme.colors,theme.mode))) root.style.setProperty(name,value)
    root.style.setProperty('--font-prose',fonts[prefs.font][1])
    root.style.setProperty('--lh-prose-size',prefs.size+'px')
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content',theme.colors.background)
    try { localStorage.setItem(storageKey,JSON.stringify(prefs));localStorage.setItem('remote.theme',theme.mode) } catch {}
  },[prefs])
  useEffect(()=>{
    const sync=e=>{if(e.key==='remote.theme')setPrefs(p=>resolveTheme(p.theme).mode===e.newValue?p:{...p,theme:BUILTIN_THEMES.find(t=>t.mode===e.newValue)?.id||p.theme})}
    addEventListener('storage',sync);return()=>removeEventListener('storage',sync)
  },[])
  return [prefs,setPrefs]
}

export function MobilePage({title,back,children}) {
  const heading=useRef(null)
  useEffect(()=>heading.current?.focus({preventScroll:true}),[])
  return <div className="lh-mobile-page">
    <header className="lh-mobile-page-header">
      <button type="button" aria-label="返回" onClick={back}><ArrowLeftIcon className="size-4"/></button>
      <h1 ref={heading} tabIndex={-1}>{title}</h1>
    </header>
    <main className="lh-mobile-page-body">{children}</main>
  </div>
}

function Dot({ color, edge }: { color: string; edge?: string }) {
	return (
		<span
			aria-hidden
			className="size-3 rounded-full"
			style={{ background: color, ...(edge ? { border: `1px solid ${edge}` } : {}) }}
		/>
	);
}

/** The literal-color miniature: never reads the page tokens. */
function Preview({ theme }: { theme: Theme }) {
	const c = theme.colors;
	return (
		<span
			aria-hidden
			className="theme-sample flex h-11 items-center justify-between rounded-md border px-3"
			style={{ background: c.background, borderColor: c.border }}
		>
			<span className="font-prose text-xl font-semibold" style={{ color: c.text }}>
				Aa <i className="font-normal" style={{ color: c.accent }}>ai</i>
			</span>
			<span className="flex gap-1.5">
				<Dot color={c.surface} edge={c.border} />
				<Dot color={c.accent} />
				<Dot color={c.error} />
				<Dot color={c.success} />
			</span>
		</span>
	);
}

export function Settings({prefs,setPrefs,back,go}) {
  const change = (key,value) => setPrefs(old => ({...old,[key]:value}))
  function changePlugin(id,checked) {
    setPrefs(old => ({...old,hidden:checked ? old.hidden.filter(x => x !== id) : [...old.hidden,id]}))
  }
  return <MobilePage title="设置" back={back}>
    <div className="lh-settings" data-testid="settings-content">
      <section aria-label="已配对电脑">
        <button type="button" data-testid="computer-settings" onClick={()=>go('manage')}
          className="lh-settings-row w-full text-sm text-left">
          <span className="flex items-center gap-2"><MonitorIcon aria-hidden="true" className="size-4"/>电脑插件与模型</span>
          <ChevronRightIcon aria-hidden="true" className="size-4"/>
        </button>
      </section>
      <section aria-labelledby="appearance-title">
        <h2 id="appearance-title">手机外观</h2>
        <div className="lh-theme-grid" aria-label="主题" role="group">
          {BUILTIN_THEMES.map(theme => <button type="button" key={theme.id}
            data-testid={'theme-card-'+theme.id} aria-pressed={theme.id===prefs.theme} onClick={() => change('theme',theme.id)}>
            <Preview theme={theme}/>
            <span title={theme.name}>{theme.id===prefs.theme && <CheckIcon className="size-3.5 shrink-0"/>}{theme.id==='default'?'默认':theme.name}</span>
          </button>)}
        </div>
        <label className="lh-settings-row">阅读字体
          <select value={prefs.font} onChange={e => change('font',e.target.value)}>
            {Object.entries(fonts).map(([id,[label]]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label className="lh-settings-row">阅读字号
          <select value={prefs.size} onChange={e => change('size',Number(e.target.value))}>
            {Array.from({length:13},(_,i)=>i+12).map(size=><option key={size} value={size}>{size} px</option>)}
          </select>
        </label>
        <label className="lh-settings-row">紧凑会话列表
          <input role="switch" type="checkbox" checked={prefs.compact} onChange={e => change('compact',e.target.checked)}/>
        </label>
      </section>
      <section aria-label="网页画板">
        <label className="lh-settings-row">网页显示绘制入口
          <input role="switch" data-testid="draw-enabled" type="checkbox" checked={prefs.drawing} onChange={e=>change('drawing',e.target.checked)}/>
        </label>
        <p className="text-xs text-muted-foreground">仅影响此浏览器。手写画板由「电脑插件与模型」管理。</p>
      </section>
      <section aria-labelledby="plugin-title">
        <h2 id="plugin-title">侧栏插件显示</h2>
        {!!prefs.hidden.length&&<div className="lh-settings-row text-sm"><span>已隐藏 {prefs.hidden.length} 项</span><button className="lib-action" type="button" onClick={()=>change('hidden',[])}>全部显示</button></div>}
        {Object.entries(pluginLabels).map(([id,label]) => <label className="lh-settings-row" key={id}>{label}
          <input role="switch" type="checkbox" checked={!prefs.hidden.includes(id)} onChange={e => changePlugin(id,e.target.checked)}/>
        </label>)}
      </section>
      <section aria-labelledby="device-title">
        <h2 id="device-title">连接与通知</h2>
        <SessionActions/>
      </section>
    </div>
  </MobilePage>
}
