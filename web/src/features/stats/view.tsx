import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeftIcon, ChevronRightIcon, RefreshCwIcon } from 'lucide-react'

type Call = (op: string, args: Record<string, string | number>) => Promise<unknown>
type Page = 'heatmap' | 'timer' | 'usage'
type Props = { call: Call; go: unknown; back: unknown; page?: Page }
type Filter = 'all' | 'teach' | 'practice'
type Activity = { events: number; messages: number; answers: number; submissions: number; words: number; correct: number; incorrect: number; unknown: number }
type Heat = { today: string; streaks: Record<Filter, {current: number; longest: number}>;
  days: {date: string; teach: Activity; practice: Activity}[] }
type TimerDay = { date: string; studyMs: number; goalMinutes: number; taken: number; skipped: number }
type Phase = 'break' | 'paused' | 'due' | 'studying' | 'idle'
type Timer = { today: TimerDay; firstDate: string; hasHistory: boolean; totalMs: number; streak: number; selected: TimerDay;
  chart: TimerDay[]; phase: Phase; active: boolean; remainingMs: number | null }
type Usage = { bucket: 'hour' | 'day' | 'week'; points: {date: string; hour?: number; tokens: number}[]; partial: boolean;
  totals: {tokens: number; sessions: number; turns: number; calls: number} }
type Load<T> = { data?: T; failed?: boolean; key: string; at: number }

const number = (n: number) => n.toLocaleString('zh-CN')
const pad = (n: number) => String(n).padStart(2, '0')
const duration = (ms: number) => {
  const min = Math.floor(ms / 60000)
  if (ms > 0 && min === 0) return '不到 1 分钟'
  return min < 60 ? min + ' 分钟' : Math.floor(min / 60) + ' 小时 ' + min % 60 + ' 分钟'
}
const dateShift = (key: string, delta: number) => {
  const date = new Date(key + 'T00:00:00Z')
  date.setUTCDate(date.getUTCDate() + delta)
  return date.toISOString().slice(0, 10)
}
const activityKeys = ['events', 'messages', 'answers', 'submissions', 'words', 'correct', 'incorrect', 'unknown'] as const
const emptyActivity: Activity = { events: 0, messages: 0, answers: 0, submissions: 0, words: 0, correct: 0, incorrect: 0, unknown: 0 }

function useData<T>(call: Call, op: string, args: Record<string, string | number>, poll = 0) {
  const callRef = useRef(call)
  callRef.current = call
  const key = JSON.stringify(args)
  const [state, setState] = useState<Load<T>>({ key, at: 0 })
  const [version, setVersion] = useState(0)
  const reload = useCallback(() => {
    setState(prev => prev.failed ? { key: prev.key, at: 0 } : prev)
    setVersion(prev => prev + 1)
  }, [])
  useEffect(() => {
    let disposed = false
    let timer: ReturnType<typeof setTimeout>
    async function load() {
      try {
        const data = await callRef.current(op, JSON.parse(key)) as T
        if (!disposed) setState({ data, key, at: Date.now() })
      } catch {
        if (!disposed) setState({ failed: true, key, at: 0 })
      }
      if (poll && !disposed) timer = setTimeout(refreshWhenVisible, poll)
    }
    function refreshWhenVisible() {
      if (document.visibilityState === 'visible') void load()
      else if (!disposed) timer = setTimeout(refreshWhenVisible, poll)
    }
    void load()
    return () => { disposed = true; clearTimeout(timer) }
  }, [op, key, poll, version])
  return { ...(state.key === key ? state : { key, at: 0 }), reload }
}

function Status({ failed, reload }: { failed?: boolean; reload: () => void }) {
  return failed ? <div className="lh-stats-card" role="alert">
    <p>统计暂不可用。请检查电脑端连接和对应插件是否启用。</p>
    <button type="button" onClick={reload}><RefreshCwIcon aria-hidden="true" /> 重试</button>
  </div> : <p className="lh-stats-muted" role="status">正在读取电脑端统计…</p>
}
function Tiles({ items }: { items: [string, React.ReactNode][] }) {
  return <dl className="lh-stats-tiles">{items.map(([label, value]) =>
    <div className="lh-stats-card" key={label}><dt>{label}</dt><dd>{value}</dd></div>
  )}</dl>
}
function Arrow({ direction, label, disabled, click }: { direction: 'left' | 'right'; label: string; disabled?: boolean; click: () => void }) {
  const Icon = direction === 'left' ? ChevronLeftIcon : ChevronRightIcon
  return <button type="button" className="lh-stats-icon" aria-label={label} disabled={disabled} onClick={click}>
    <Icon aria-hidden="true" />
  </button>
}
type Bar = { label: string; value: number; key: string; disabled?: boolean }
function reveal(scroller: HTMLDivElement | null, selected: HTMLButtonElement | null) {
  if (!scroller || !selected) return
  const rect = selected.getBoundingClientRect()
  const area = scroller.getBoundingClientRect()
  if (rect.left < area.left || rect.right > area.right) {
    scroller.scrollLeft += rect.left - area.left - (area.width - rect.width) / 2
  }
}

function Bars({ points, selected, onSelect, format }: { points: Bar[]; selected: string; onSelect: (key: string) => void; format: (value: number) => string }) {
  const scroller = useRef<HTMLDivElement>(null)
  const target = useRef<HTMLButtonElement>(null)
  useEffect(() => { reveal(scroller.current, target.current) }, [selected, points[0]?.key])
  const max = Math.max(1, ...points.map(p => p.value))
  return <div className="lh-stats-scroller" ref={scroller}>
    <div className="lh-stats-bars">
      {points.map(({ key, label, value, disabled }) => <button type="button" key={key} aria-pressed={key === selected}
        ref={key === selected ? target : undefined} disabled={disabled}
        aria-label={label + '，' + format(value)} title={label + ' · ' + format(value)}
        onClick={() => onSelect(key)}>
        <span className="lh-stats-track"><span style={{ height: Math.max(3, value / max * 100) + '%' }} /></span>
        <span className="lh-stats-bar-label">{label}</span>
      </button>)}
    </div>
  </div>
}

function Heatmap({ call }: { call: Call }) {
  const [year, setYear] = useState(() => new Date().getFullYear())
  const [filter, setFilter] = useState<Filter>('all')
  const [selected, select] = useState('')
  const { data, failed, reload } = useData<Heat>(call, 'statsHeatmap', { year })
  const scroller = useRef<HTMLDivElement>(null)
  const target = useRef<HTMLButtonElement>(null)
  const today = data?.today ?? ''
  const lastYear = today ? Number(today.slice(0, 4)) : year
  const date = selected || (year === lastYear && today ? today : year + '-12-31')
  const points = useMemo(() => {
    const result = new Map<string, Activity>()
    for (const row of data?.days ?? []) {
      if (filter !== 'all') result.set(row.date, row[filter])
      else result.set(row.date, Object.fromEntries(activityKeys.map(key => [key, row.teach[key] + row.practice[key]])) as Activity)
    }
    return result
  }, [data, filter])
  useEffect(() => { reveal(scroller.current, target.current) }, [date, today])

  const jan1 = year + '-01-01'
  const dec31 = year + '-12-31'
  const weekOffset = (new Date(jan1 + 'T00:00:00Z').getUTCDay() + 6) % 7
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const calendar = Array.from({ length: leap ? 366 : 365 }, (_, i) => dateShift(jan1, i))
  const detail = points.get(date) ?? emptyActivity
  let activeDays = 0
  let total = 0
  for (const day of calendar) {
    const events = points.get(day)?.events ?? 0
    total += events
    if (events) activeDays++
  }
  const monthly = Array.from({ length: 12 }, (_, i) => {
    const key = year + '-' + pad(i + 1)
    let value = 0
    for (const [date, activity] of points) if (date.startsWith(key)) value += activity.events
    return { key, label: i + 1 + '月', value, disabled: key + '-01' > today }
  })
  function changeYear(value: number) {
    setYear(value)
    select('')
  }
  return <>
    <div className="lh-stats-row">
      <Arrow direction="left" label="上一年" disabled={year <= 1970} click={() => changeYear(year - 1)} />
      <strong className="lh-stats-year">{year} 年</strong>
      <Arrow direction="right" label="下一年" disabled={!data || year >= lastYear} click={() => changeYear(year + 1)} />
      <div className="lh-stats-segments" aria-label="学习类型">
        {([['all', '全部'], ['teach', '教学'], ['practice', '练习']] as const).map(([key, label]) =>
          <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>{label}</button>)}
      </div>
    </div>
    {!data ? <Status failed={failed} reload={reload} /> : <>
      <Tiles items={[[ '当年学习活动', number(total) ], [ '当年活跃天数', number(activeDays) ],
        [ '当前连续', data.streaks[filter].current + ' 天' ], [ '最长连续', data.streaks[filter].longest + ' 天' ]]} />
      {!total && <p className="lh-stats-muted" role="status">这一年在所选学习类型下没有记录。</p>}
      <section className="lh-stats-card">
        <div ref={scroller} className="lh-stats-scroller">
          <div className="lh-stats-calendar">
            {['一', '', '三', '', '五', '', '日'].map((label, i) =>
              <span key={i} style={{ gridRow: i + 2, gridColumn: 1 }} className="lh-stats-muted">{label}</span>)}
            {calendar.map((key, i) => {
              const col = 2 + Math.floor((i + weekOffset) / 7)
              const row = 2 + (i + weekOffset) % 7
              const count = points.get(key)?.events ?? 0
              const layer = count > 0 ? Math.min(4, Math.floor(Math.log2(count)) + 1) : 0
              return <React.Fragment key={key}>
                {key.endsWith('-01') && <span className="lh-stats-muted" style={{ gridRow: 1, gridColumn: col }}>
                  {Number(key.slice(5, 7))}月
                </span>}
                <button type="button" ref={key === date ? target : undefined} className="lh-stats-cell"
                  style={{ gridRow: row, gridColumn: col }} data-level={layer} aria-pressed={key === date}
                  disabled={key > today} tabIndex={key === date ? 0 : -1}
                  aria-label={key + '，' + count + ' 项活动'} title={key + ' · ' + count + ' 项活动'}
                  onClick={() => select(key)}
                  onKeyDown={e => {
                    const steps: Record<string, number> = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 }
                    const step = steps[e.key]
                    if (!step) return
                    e.preventDefault()
                    const next = calendar[i + step]
                    if (!next || next > today) return
                    select(next)
                    requestAnimationFrame(() => target.current?.focus())
                  }}
                />
              </React.Fragment>
            })}
          </div>
        </div>
        <div className="lh-stats-legend lh-stats-muted" aria-label="颜色表示活动强度">
          少 {[0, 1, 2, 3, 4].map(level => <span key={level} className="lh-stats-cell" data-level={level} />)} 多
        </div>
        <label className="lh-stats-field">查看日期
          <input type="date" min={jan1} max={today < dec31 ? today : dec31} value={date}
            onChange={e => { if (e.target.value >= jan1 && e.target.value <= dec31 && e.target.value <= today) select(e.target.value) }} />
        </label>
        <p>{detail.events ? '消息 ' + detail.messages + ' · 答题 ' + detail.answers + ' · 练习提交 ' + detail.submissions + ' · 书写 ' + detail.words + ' 词' : '当天没有学习活动。'}</p>
        {(detail.correct + detail.incorrect + detail.unknown > 0) && <p className="lh-stats-muted">
          正确 {detail.correct} · 错误 {detail.incorrect} · 不知道 {detail.unknown}
        </p>}
      </section>
      <section className="lh-stats-card">
        <h2>每月活动趋势</h2>
        <Bars points={monthly} selected={date.slice(0, 7)} format={v => number(v) + ' 项活动'}
          onSelect={key => select(key + '-01')} />
      </section>
    </>}
  </>
}

const phases: Record<Phase, string> = { idle: '等待学习活动', studying: '正在计时', paused: '已暂停', due: '该休息了', break: '休息中' }
function TimerPage({ call }: { call: Call }) {
  const [selected, setSelected] = useState('')
  const [goalValue, setGoalValue] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [opError, setOpError] = useState(false)
  const [clock, setClock] = useState(Date.now)
  const { data, failed, reload, at } = useData<Timer>(call, 'statsTimerHistory', selected ? { date: selected } : {}, 15000)
  useEffect(() => {
    if (data?.phase !== 'break') return
    const id = setInterval(() => setClock(Date.now()), 1000)
    return () => clearInterval(id)
  }, [data?.phase])
  async function act(op: string, args: Record<string, string | number>) {
    setBusy(true)
    setOpError(false)
    try {
      await call(op, args)
      if (op === 'statsTimerGoal') setGoalValue(null)
      reload()
    } catch {
      setOpError(true)
    } finally {
      setBusy(false)
    }
  }
  const action = (key: string, label: string) => <button type="button" disabled={busy}
    onClick={() => void act('statsTimerAction', { action: key })}>{label}</button>
  if (!data) return <Status failed={failed} reload={reload} />
  const { today, phase, active, selected: chosen } = data
  const remaining = Math.max(0, Math.ceil(((data.remainingMs ?? 0) - Math.max(0, clock - at)) / 1000))
  const historical = chosen.date !== today.date
  const goal = goalValue ?? String(today.goalMinutes)

  return <>
    <section className="lh-stats-card">
      <h2>今日学习</h2>
      <p className="lh-stats-clock">{duration(today.studyMs)}</p>
      <p className="lh-stats-muted">{phase === 'break' ? remaining > 0 ? '休息剩余 ' + Math.floor(remaining / 60) + ':' + pad(remaining % 60) : '休息结束' : phases[phase]}</p>
      <div className="lh-stats-row">
        {phase === 'break' ? action('break-end', '结束休息') : <>
          {active ? action('pause', '暂停计时') : action('resume', phase === 'paused' ? '继续计时' : '开始计时')}
          {(active || phase === 'due') && action('break-start', '开始休息')}
          {phase === 'due' && <>{action('break-snooze', '稍后提醒')}{action('break-skip', '跳过休息')}</>}
        </>}
      </div>
      {today.goalMinutes > 0 && <div className="lh-stats-progress">
        <label>每日目标 {today.goalMinutes} 分钟
          <progress max={today.goalMinutes * 60000} value={Math.min(today.studyMs, today.goalMinutes * 60000)} />
        </label>
      </div>}
      <form className="lh-stats-row" onSubmit={e => {
        e.preventDefault()
        if (/^\d+$/.test(goal) && Number(goal) <= 1440) void act('statsTimerGoal', { minutes: Number(goal) })
      }}>
        <label className="lh-stats-field">每日目标（分钟）
          <input type="number" min="0" max="1440" step="1" required value={goal} onChange={e => setGoalValue(e.target.value)} />
        </label>
        <button type="submit" disabled={busy || !/^\d+$/.test(goal) || Number(goal) > 1440 || Number(goal) === today.goalMinutes}>保存</button>
      </form>
      <p className="lh-stats-muted">设为 0 可关闭每日目标。</p>
      {opError && <p role="alert">电脑端未确认计时操作，请重试。</p>}
    </section>
    <Tiles items={[[ '累计学习', duration(data.totalMs) ], [ '连续达标', today.goalMinutes ? data.streak + ' 天' : '已关闭' ]]} />
    {!data.hasHistory && <p className="lh-stats-muted" role="status">暂无学习计时记录。</p>}
    <section className="lh-stats-card">
      <h2>14 天学习趋势</h2>
      <Bars points={data.chart.map(day => ({ key: day.date, label: day.date.slice(5), value: day.studyMs }))}
        selected={chosen.date} onSelect={setSelected} format={duration} />
      <div className="lh-stats-row">
        <Arrow direction="left" label="前一天" disabled={chosen.date <= data.firstDate} click={() => setSelected(dateShift(chosen.date, -1))} />
        <label className="lh-stats-field">查看日期
          <input type="date" min={data.firstDate < chosen.date ? data.firstDate : chosen.date} max={today.date} value={chosen.date}
            onChange={e => { if (e.target.value >= data.firstDate && e.target.value <= today.date) setSelected(e.target.value) }} />
        </label>
        <Arrow direction="right" label="后一天" disabled={!historical} click={() => setSelected(dateShift(chosen.date, 1))} />
        {historical && <button type="button" onClick={() => setSelected('')}>今天</button>}
      </div>
      <p>{duration(chosen.studyMs)} · 休息 {chosen.taken} 次 · 跳过 {chosen.skipped} 次</p>
      {historical && chosen.goalMinutes > 0 && <p className="lh-stats-muted">当日目标 {chosen.goalMinutes} 分钟</p>}
    </section>
  </>
}

const usageRanges = [['24h', '24 小时'], ['7d', '7 天'], ['30d', '30 天'], ['90d', '90 天'], ['all', '全部']] as const
function UsagePage({ call }: { call: Call }) {
  const [range, setRange] = useState('30d')
  const [part, setPart] = useState(0)
  const [choice, setChoice] = useState(-1)
  const { data, failed, reload } = useData<Usage>(call, 'statsUsage', { range })
  const length = data?.points.length ?? 0
  const end = Math.max(0, length - 30 * part)
  const start = Math.max(0, end - 30)
  const points = data?.points.slice(start, end) ?? []
  const index = choice >= start && choice < end ? choice : end - 1
  const selected = data?.points[index]
  const dateLabel = (point: Usage['points'][number]) => point.date + (point.hour === undefined ? '' : ' ' + pad(point.hour) + ':00')
  return <>
    <div className="lh-stats-segments" aria-label="统计范围">
      {usageRanges.map(([key, label]) => <button key={key} type="button" aria-pressed={range === key}
        onClick={() => { setPart(0); setChoice(-1); setRange(key) }}>{label}</button>)}
    </div>
    {!data ? <Status failed={failed} reload={reload} /> : <>
      {data.partial && <p className="lh-stats-muted" role="status">部分学习用量记录无法读取，汇总仅含可读取的记录。</p>}
      <Tiles items={[[ '处理的 Token', number(data.totals.tokens) ], [ '学习会话', number(data.totals.sessions) ],
        [ '学习轮次', number(data.totals.turns) ], [ '调用次数', number(data.totals.calls) ]]} />
      {data.totals.turns === 0 && <p className="lh-stats-muted" role="status">此时段暂无学习用量记录。</p>}
      <section className="lh-stats-card">
        <h2>{data.bucket === 'hour' ? '每小时' : data.bucket === 'week' ? '每周' : '每日'}用量趋势</h2>
        {length > 30 && <div className="lh-stats-row">
          <Arrow direction="left" label="更早的用量" disabled={start === 0} click={() => setPart(part + 1)} />
          <span>{points[0]?.date} 至 {points.at(-1)?.date}</span>
          <Arrow direction="right" label="更近的用量" disabled={part === 0} click={() => setPart(part - 1)} />
        </div>}
        <Bars points={points.map((point, i) => ({ key: String(i + start), label: point.hour === undefined ? point.date.slice(5) : pad(point.hour) + ':00', value: point.tokens }))}
          selected={String(index)} onSelect={key => setChoice(Number(key))} format={value => number(value) + ' Token'} />
        {selected && <p>{dateLabel(selected)} · {number(selected.tokens)} Token</p>}
      </section>
    </>}
  </>
}

export default function Stats({ call, page = 'heatmap' }: Props) {
  const View = page === 'timer' ? TimerPage : page === 'usage' ? UsagePage : Heatmap
  return <div className="lh-stats"><div className="lh-stats-content"><View call={call} /></div></div>
}
