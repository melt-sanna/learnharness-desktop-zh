import {useEffect, useRef, useState} from 'react'
import {Cpu, Monitor, Puzzle, RefreshCw} from 'lucide-react'

const slots = [
  {id: 'strong', label: '主模型', scope: '新会话与默认教学流程'},
  {id: 'cheap', label: '辅助模型', scope: '研究、批改等后台学习任务'},
  {id: 'vision', label: '视觉模型', scope: '识图与 PDF 等视觉任务'},
] as const

type Slot = typeof slots[number]['id']
type Choice = {choice: string, label: string, vision: boolean}
type Plugin = {plugin: string, label: string, enabled: boolean, blocked: string | null}
type Status = {
  busy: boolean
  restricted: boolean
  modelLocked: boolean
  version: string
  slots: Record<Slot, Pick<Choice, 'choice' | 'label'> | null>
  choices: Choice[]
  plugins: Plugin[]
}
type Intent = {
  title: string
  scope: string
  change: string
  version: string
} & ({op: 'manageSetPlugin', plugin: string, enabled: boolean}
  | {op: 'manageSetModel', slot: Slot, choice: string})

const blockedReasons: Record<string, string> = {
  unverified: '电脑插件版本待核实',
  restricted: '电脑已开启受限模式',
  restart: '请在电脑上重启应用',
  pluginError: '请在电脑上检查插件',
  transition: '电脑正在切换插件',
  desktopOnly: '在本机运行代码，请在电脑上管理',
}
const errors: Record<string, string> = {
  busy: '电脑正在处理学习任务或管理操作。完成后刷新。',
  stale: '电脑设置已有变化，或本次确认已过期。请刷新后重新确认。',
  conflict: '电脑拒绝了本次变更。请刷新状态后重新确认。',
  unsupported: '电脑的当前设置或保护状态不允许此操作。请刷新查看。',
  not_found: '在电脑上找不到此插件。请刷新查看。',
  invalid: '本次请求无效。请刷新后重新选择。',
  failed: '电脑返回的状态与预期不一致。请刷新并核对当前设置。',
  unavailable: '无法核对电脑状态。请确认电脑端应用正在运行后刷新。',
  OFFLINE: '无法连接到电脑。请确认电脑端应用正在运行后刷新。',
  closed: '连接已关闭。请在重新连接后刷新。',
  PAIR_REQUIRED: '请使用已配对的手机连接电脑后再试。',
}
function errorText(error: unknown) {
  const code = (error as {code?: unknown} | null)?.code
  return typeof code === 'string' && Object.hasOwn(errors, code)
    ? errors[code]
    : '无法核对电脑状态。请刷新后再试。'
}

type ManageProps = {
  call: (op: string, args: Record<string, unknown>) => Promise<Status>
  go?: (route: string) => void
  back?: () => void
  page?: 'manage'
}

export default function Manage({call}: ManageProps) {
  const [data, setData] = useState<Status | null>(null)
  const [phase, setPhase] = useState<'loading' | 'idle' | 'saving'>('loading')
  const [intent, setIntent] = useState<Intent | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const request = useRef(0)
  const saving = useRef(false)
  const confirmRef = useRef<HTMLButtonElement>(null)

  async function read() {
    const sequence = ++request.current
    setError('')
    setNotice('')
    setPhase('loading')
    try {
      const fresh = await call('manageRead', {})
      if (request.current === sequence) setData(fresh)
    } catch (reason) {
      if (request.current !== sequence) return
      setData(null)
      setError(errorText(reason))
    } finally {
      if (request.current === sequence) setPhase('idle')
    }
  }

  useEffect(() => {
    void read()
    return () => { request.current++ }
  }, [call])
  useEffect(() => {
    if (intent) confirmRef.current?.focus()
  }, [intent])

  async function confirm() {
    if (!intent || phase !== 'idle' || saving.current) return
    saving.current = true
    const sequence = ++request.current
    setIntent(null)
    setError('')
    setNotice('')
    setPhase('saving')
    const common = {version: intent.version, confirmed: true}
    const args = intent.op === 'manageSetPlugin'
      ? {...common, plugin: intent.plugin, enabled: intent.enabled}
      : {...common, slot: intent.slot, choice: intent.choice}
    try {
      const fresh = await call(intent.op, args)
      if (request.current !== sequence) return
      setData(fresh)
      setNotice('已在电脑上生效。')
    } catch (reason) {
      if (request.current !== sequence) return
      setData(null)
      setError(errorText(reason))
    } finally {
      saving.current = false
      if (request.current === sequence) setPhase('idle')
    }
  }

  const controlsLocked = phase !== 'idle' || !!intent || !!data?.busy
  return <main className="lh-manage">
    <div className="lh-manage-scope rounded-lg border border-border bg-muted/30">
      <Monitor aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      <div>
        <h2 className="text-sm font-medium">已配对电脑</h2>
        <p className="text-xs text-muted-foreground">管理这台电脑的学习插件和默认模型。</p>
      </div>
      <button type="button" className="lh-manage-button" onClick={() => void read()}
        disabled={phase !== 'idle' || !!intent} aria-label="刷新电脑状态" title="刷新电脑状态">
        <RefreshCw aria-hidden="true" className="size-4" />
      </button>
    </div>
    {phase !== 'idle' && <p className="lh-manage-status text-muted-foreground" role="status">
      {phase === 'saving' ? '正在更新并核对电脑状态…' : '正在读取电脑状态…'}
    </p>}
    {error && <p className="lh-manage-status text-destructive" role="alert">{error}</p>}
    {notice && <p className="lh-manage-status" role="status">{notice}</p>}
    {data?.busy && <p className="lh-manage-status text-muted-foreground" role="status">
      电脑正在处理学习任务。完成后可刷新并修改。
    </p>}
    {intent && <section className="lh-manage-confirm rounded-lg border border-border bg-card"
      aria-labelledby="lh-manage-confirm-title" onKeyDown={event => {
        if (event.key === 'Escape') setIntent(null)
      }}>
      <h2 id="lh-manage-confirm-title" className="text-sm font-medium">{intent.title}</h2>
      <p className="text-sm">{intent.change}</p>
      <p className="text-xs text-muted-foreground">{intent.scope}</p>
      <div className="lh-manage-actions">
        <button ref={confirmRef} type="button" className="lh-manage-button" onClick={() => setIntent(null)}>取消</button>
        <button type="button" className="lh-manage-button lh-manage-primary" onClick={() => void confirm()}>确认修改</button>
      </div>
    </section>}
    {data && <>
      <section className="lh-manage-section" aria-labelledby="lh-manage-plugin-heading">
        <h2 className="lh-manage-heading text-sm" id="lh-manage-plugin-heading">
          <Puzzle aria-hidden="true" className="size-4 text-muted-foreground" /> 学习插件
        </h2>
        {data.restricted && <p className="text-xs text-muted-foreground">电脑处于受限模式，社区插件锁定。</p>}
        {!data.plugins.length && <p className="text-xs text-muted-foreground">电脑上没有可管理的学习插件。</p>}
        {data.plugins.map(plugin => <div className="lh-manage-row" key={plugin.plugin}>
          <div>
            <span className="block text-sm">{plugin.label}</span>
            <span className="block text-xs text-muted-foreground">
              {plugin.enabled ? '已启用' : '已停用'}
              {plugin.blocked && ` · ${blockedReasons[plugin.blocked]}`}
            </span>
          </div>
          <button type="button" className="lh-manage-button"
            aria-label={`${plugin.enabled ? '停用' : '启用'}${plugin.label}`}
            disabled={controlsLocked || !!plugin.blocked}
            onClick={() => {
              const title = plugin.enabled ? '停用插件' : '启用插件'
              setIntent({op: 'manageSetPlugin', plugin: plugin.plugin, enabled: !plugin.enabled,
                version: data.version, title, change: plugin.label,
                scope: '作用范围为已配对电脑上的此插件，影响该电脑上的学习流程。'})
            }}>{plugin.enabled ? '停用' : '启用'}</button>
        </div>)}
      </section>
      <section className="lh-manage-section" aria-labelledby="lh-manage-model-heading">
        <h2 className="lh-manage-heading text-sm" id="lh-manage-model-heading">
          <Cpu aria-hidden="true" className="size-4 text-muted-foreground" /> 默认模型
        </h2>
        {data.modelLocked && <p className="text-xs text-muted-foreground">电脑模型设置目前无法修改，请在电脑上检查。</p>}
        {!data.choices.length && <p className="text-xs text-muted-foreground">电脑上暂无可选模型。</p>}
        {slots.map(slot => {
          const current = data.slots[slot.id]
          const choices = data.choices.filter(model => (slot.id !== 'vision' || model.vision) && model.choice !== current?.choice)
          return <div className="lh-manage-row lh-manage-model" key={slot.id}>
            <div>
              <span className="block text-sm" id={`lh-manage-slot-${slot.id}`}>{slot.label}</span>
              <span className="block text-xs text-muted-foreground">{slot.scope}</span>
              <span className="block text-xs">{current?.label ?? '未设置'}</span>
            </div>
            <select className="lh-manage-button" aria-label={`更换${slot.label}`} value=""
              disabled={controlsLocked || data.modelLocked || !choices.length}
              onChange={event => {
                const target = choices.find(model => model.choice === event.currentTarget.value)
                if (!target) return
                setIntent({op: 'manageSetModel', slot: slot.id, choice: target.choice,
                  version: data.version, title: `更换${slot.label}`,
                  change: `${current?.label ?? '未设置'} → ${target.label}`,
                  scope: `作用范围为已配对电脑的${slot.scope}。`})
              }}>
              <option value="">{choices.length ? '选择模型' : '无可切换模型'}</option>
              {choices.map(model => <option key={model.choice} value={model.choice}>{model.label}</option>)}
            </select>
          </div>
        })}
      </section>
    </>}
  </main>
}
