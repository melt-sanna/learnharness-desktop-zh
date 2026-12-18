'use strict'
// AGPL-3.0-only · 2026-12-18 · Windows v0.8.0 course totals when no heatmap is installed.

const routes = {
  flash: '/api/plugins/flashcards/call',
  heatmap: '/api/plugins/activity-heatmap/call',
  timer: '/api/plugins/study-timer/call',
  usage: '/api/plugins/usage-tracker/call'
}
const ops = Object.freeze({
  statsHeatmap: 'year',
  statsTimer: '',
  statsTimerHistory: 'date',
  statsTimerGoal: 'minutes',
  statsTimerAction: 'action',
  statsUsage: 'range'
})
const ranges = ['24h', '7d', '30d', '90d', 'all']
const actions = ['resume', 'pause', 'stop', 'break-start', 'break-end', 'break-snooze', 'break-skip', 'activity']
const rangeLimits = { '24h': 24, '7d': 7, '30d': 30, '90d': 90, all: 20000 }
const minute = 60000

function fail(code = 'unavailable') {
  throw Object.assign(new Error(code), { code })
}
const guard = (valid, code) => { if (!valid) fail(code) }
const record = value => value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype
const count = value => Number.isSafeInteger(value) && value >= 0
const bounded = (value, min, max) => count(value) && value >= min && value <= max
const goal = value => bounded(value, 0, 1440)
const yearOK = value => bounded(value, 1970, 9998)
const epoch = value => bounded(value, 0, Date.UTC(9999, 0, 1))
const keys = (value, ...names) => record(value) && Reflect.ownKeys(value).length === names.length &&
  names.every(name => Object.hasOwn(value, name))
const rows = (value, max = 200000) => Array.isArray(value) && value.length <= max
const boolean = value => typeof value === 'boolean'

function instant(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)) return false
  const ms = Date.parse(value)
  return epoch(ms) && new Date(ms).toISOString() === value
}
const pad = value => String(value).padStart(2, '0')
function dateKey(ms) {
  const date = new Date(ms)
  return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate())
}
function dayStart(ms, offset = 0) {
  const date = new Date(ms)
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset).getTime()
}
function dateInput(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value)) return NaN
  const [year, month, day] = value.split('-').map(Number)
  if (!yearOK(year)) return NaN
  const ms = new Date(year, month - 1, day).getTime()
  return dateKey(ms) === value ? ms : NaN
}
function usageRequest(range) {
  return { range, metric: 'tokens', groupBy: 'source', sources: ['conversation'], kind: 'all', breakdown: 'session', limit: 1000 }
}
function isUsageRequest(input) {
  return keys(input, 'range', 'metric', 'groupBy', 'sources', 'kind', 'breakdown', 'limit') &&
    ranges.includes(input.range) && input.metric === 'tokens' && input.groupBy === 'source' &&
    Array.isArray(input.sources) && input.sources.length === 1 && Reflect.ownKeys(input.sources).length === 2 &&
    input.sources[0] === 'conversation' &&
    input.kind === 'all' && input.breakdown === 'session' && input.limit === 1000
}

function permit(route, method, body) {
  if (method === 'GET') return (route === '/api/plugins' || route === '/api/graph') && body === undefined
  if (method !== 'POST' || !keys(body, 'operation', 'input')) return false
  const { operation, input } = body
  switch (route) {
    case routes.flash:
      return operation === 'daily-recaps' && keys(input, 'year') && yearOK(input.year)
    case routes.heatmap:
      return operation === 'activity' && keys(input)
    case routes.usage:
      return operation === 'report' && isUsageRequest(input)
    case routes.timer:
      if (operation === 'history') return keys(input)
      if (operation === 'settings-set') {
        return keys(input, 'patch') && keys(input.patch, 'dailyGoalMinutes') && goal(input.patch.dailyGoalMinutes)
      }
      if (operation === 'activity') {
        return keys(input, 'last') && instant(input.last) && Math.abs(Date.now() - Date.parse(input.last)) <= minute
      }
      return actions.includes(operation) && keys(input)
    default:
      return false
  }
}

function visibleSessions(list) {
  guard(rows(list))
  const sessions = new Map()
  for (const row of list) {
    guard(record(row) && typeof row.chatId === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(row.chatId) &&
      ['teach', 'practice'].includes(row.kind))
    sessions.set(row.chatId, row.kind)
  }
  return sessions
}

const emptyHeat = () => ({ events: 0, messages: 0, answers: 0, submissions: 0, words: 0, correct: 0, incorrect: 0, unknown: 0 })
function streaks(active, now) {
  let current = 0
  let longest = 0
  let run = 0
  let previous = null
  for (const day of [...active].sort((a, b) => a - b)) {
    run = previous !== null && dayStart(previous, 1) === day ? run + 1 : 1
    longest = Math.max(longest, run)
    previous = day
  }
  let day = dayStart(now)
  if (!active.has(day)) day = dayStart(day, -1)
  for (; active.has(day); day = dayStart(day, -1)) current++
  return { current, longest }
}

function shortName(value, limit) {
  if (typeof value !== 'string' || value.length > 512 ||
      /[\\/@<>\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]|(?:token|secret|password|bearer|api[_-]?key|sk-|[a-z0-9_-]{24,}|\d{7,})/i.test(value)) return ''
  return Array.from(value.trim()).slice(0, limit).join('')
}
// The v0.8.0 catalog lists installed packages even when disabled. Never
// infer absence from a failed request, a missing operation or a 404.
function heatSource(info) {
  guard(record(info) && rows(info.plugins,1000) && rows(info.conflicts,1000) &&
    boolean(info.communityEnabled) && info.communityModeError == null &&
    rows(info.catalogUninstallableIds,1000) && !info.conflicts.length)
  const packages = new Map()
  for (const p of info.plugins) {
    guard(record(p) && typeof p.id === 'string' && p.id && !packages.has(p.id) &&
      ['core','community'].includes(p.origin) && p.manifest?.id === p.id &&
      boolean(p.enabled) && ['disabled','active'].includes(p.status) &&
      p.enabled === (p.status === 'active') && !p.restartRequired &&
      typeof p.revision === 'string' && /^[a-f0-9]{64}$/.test(p.revision))
    packages.set(p.id,p)
  }
  const plugin = packages.get('activity-heatmap')
  if (plugin) {
    guard(plugin.enabled && plugin.origin === 'community' && info.communityEnabled)
    return plugin.revision
  }
  guard(!info.catalogUninstallableIds.includes('activity-heatmap'))
  for (const id of ['flashcards','drawing-pad','rich-code-blocks','coding-questions']) {
    guard(packages.get(id)?.origin === 'core')
  }
  return null
}
function activeFlash(info) {
  guard(rows(info?.plugins, 1000) && rows(info.conflicts, 1000) && !info.conflicts.some(x => x?.id === 'flashcards'))
  const matches = info.plugins.filter(x => x?.id === 'flashcards')
  const p = matches[0]
  guard(matches.length === 1 && p.origin === 'core' && p.manifest?.id === 'flashcards' &&
    p.enabled === true && p.status === 'active' && p.restartRequired !== true &&
    typeof p.revision === 'string' && /^[a-f0-9]{64}$/.test(p.revision))
  return p.revision
}
function readRecaps(result, year) {
  guard(result.year === year && rows(result.days, 366))
  const byDate = new Map()
  let total = 0
  for (const day of result.days) {
    const {date, reviews, unique, introduced, ratingCounts, topics, more} = day
    guard(Number.isFinite(dateInput(date)) && date.startsWith(year + '-') && !byDate.has(date) &&
      date <= dateKey(Date.now()) && bounded(reviews, 1, 1000000) && bounded(unique, 1, reviews) &&
      bounded(introduced, 0, unique) && rows(ratingCounts, 4) && ratingCounts.length === 4 &&
      ratingCounts.every(count) && ratingCounts.reduce((n,v) => n+v,0) === reviews &&
      rows(topics, 8) && bounded(more, 0, unique - topics.length))
    total += reviews
    guard(total <= 1000000)
    let remaining = reviews
    const safe = []
    for (const item of topics) {
      guard(bounded(item.count, 1, remaining))
      remaining -= item.count
      const name = shortName(item.name, 32)
      if (name) safe.push({name, count:item.count})
    }
    byDate.set(date, {date, reviews, unique, introduced, ratingCounts:[...ratingCounts], topics:safe, more})
  }
  return byDate
}
function daily(date) {
  return { date, teach: emptyHeat(), practice: emptyHeat(), courses: new Map(), courseMore: 0, flash: null }
}
async function restrictTopics(flash, graph, list) {
  if (!flash || ![...flash.values()].some(day => day.topics.length)) return
  // The flash library is deck-scoped. Also withhold a graph label if any
  // matching graph node is outside the paired phone's session projection.
  let blocked = null
  try {
    guard(rows(graph?.propositions))
    const {library} = require('../../adapter/library.cjs')
    const visible = await library('graph', async () => graph, list)
    const ids = new Set(visible.nodes.map(n => n.id))
    blocked = new Set(graph.propositions.filter(n => !ids.has(n.id)).map(n => shortName(n.name, 32)))
  } catch {
    // Keep only independent review totals if labels can't be checked.
  }
  for (const day of flash.values()) {
    day.topics = day.topics.filter(t => blocked && !blocked.has(t.name))
  }
}

function heatmap(data, sessions, year, flash) {
  guard(rows(data.sessions) && rows(data.events, 1000000))
  const scope = data.sessions.map(session => {
    guard(record(session) && typeof session.id === 'string' && ['teach', 'practice'].includes(session.kind))
    const current = sessions.get(session.id)
    return current?.kind === session.kind ? current : null
  })
  const now = Date.now()
  const active = { all: new Set(), teach: new Set(), practice: new Set() }
  const days = new Map()
  for (const event of data.events) {
    guard(Array.isArray(event) && event.length === 5)
    const [at, index, type, words, outcome] = event
    guard(epoch(at) && bounded(index, 0, scope.length - 1) && bounded(type, 0, 2) &&
      count(words) && bounded(outcome, 0, 3))
    const course = scope[index]
    if (!course || at > now) continue
    const {id, title, kind} = course
    const day = dayStart(at)
    active.all.add(day)
    active[kind].add(day)
    if (new Date(day).getFullYear() !== year) continue
    const date = dateKey(at)
    if (!days.has(date)) days.set(date, daily(date))
    const {courses} = days.get(date)
    if (!courses.has(id)) courses.set(id, {id, title, kind, messages:0, answers:0, submissions:0, correct:0, incorrect:0, unknown:0})
    const detail = courses.get(id)
    detail[['messages','answers','submissions'][type]]++
    if (type === 1 && outcome) detail[['','correct','incorrect','unknown'][outcome]]++
    const item = days.get(date)[kind]
    item.events++
    item[['messages', 'answers', 'submissions'][type]]++
    item.words += words
    guard(count(item.words))
    if (type === 1 && outcome) item[['', 'correct', 'incorrect', 'unknown'][outcome]]++
  }
  for (const [date, recap] of flash || []) {
    if (!days.has(date)) days.set(date, daily(date))
    days.get(date).flash = recap
  }
  return {
    today: dateKey(now),
    flashAvailable: flash !== null,
    streaks: { all: streaks(active.all, now), teach: streaks(active.teach, now), practice: streaks(active.practice, now) },
    days: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)).map(day => {
      const volume = c => c.messages + c.answers + c.submissions
      day.courseMore = Math.max(0, day.courses.size - 8)
      day.courses = [...day.courses.values()].sort((a,b) => volume(b)-volume(a)).slice(0,8)
      return day
    })
  }
}

function timerState(data) {
  const { now, state, settings } = data
  guard(instant(now) && record(state) && record(settings))
  guard(boolean(state.paused) && count(state.carriedMs) && (state.snoozeUntilMs === null || count(state.snoozeUntilMs)) &&
    goal(settings.dailyGoalMinutes) && boolean(settings.remindersEnabled) &&
    bounded(settings.studyMinutes, 1, 180))
  if (state.stretch !== null) guard(record(state.stretch) && instant(state.stretch.start) && instant(state.stretch.last) &&
    state.stretch.start <= state.stretch.last && state.stretch.last <= now)
  if (state.break !== null) guard(record(state.break) && instant(state.break.start) && state.break.start <= now &&
    bounded(state.break.plannedMs, minute, 120 * minute) && ['short', 'long'].includes(state.break.kind))
  const at = Date.parse(now)
  const active = Boolean(state.stretch)
  const sinceBreak = state.carriedMs + (active ? at - Date.parse(state.stretch.start) : 0)
  const breakDue = settings.remindersEnabled && sinceBreak >= (state.snoozeUntilMs ?? settings.studyMinutes * minute)
  const remainingMs = state.break ? Math.max(0, Date.parse(state.break.start) + state.break.plannedMs - at) : null
  const phase = state.break ? 'break' : state.paused ? 'paused' : breakDue ? 'due' : active ? 'studying' : 'idle'
  return { at, active, phase, remainingMs, goalMinutes: settings.dailyGoalMinutes }
}

function timerHistory(data, date, menuOnly = false) {
  const timer = timerState(data)
  const today = dayStart(timer.at)
  const todayKey = dateKey(today)
  guard(date === undefined || date <= today, 'invalid')
  guard(rows(data.entries))
  const days = new Map()
  const goals = []
  const studies = new Map()

  function day(ms) {
    if (!days.has(ms)) days.set(ms, { studyMs: 0, taken: 0, skipped: 0 })
    return days.get(ms)
  }

  for (const entry of data.entries) {
    guard(record(entry))
    switch (entry.t) {
      case 'study':
        guard(instant(entry.start) && instant(entry.end) && entry.start < entry.end)
        if ((studies.get(entry.start) ?? '') < entry.end) studies.set(entry.start, entry.end)
        break
      case 'break':
        guard(instant(entry.start) && instant(entry.end) && entry.start <= entry.end)
        if (!menuOnly && Date.parse(entry.start) <= timer.at) day(dayStart(Date.parse(entry.start))).taken++
        break
      case 'skip':
        guard(instant(entry.at))
        if (!menuOnly && Date.parse(entry.at) <= timer.at) day(dayStart(Date.parse(entry.at))).skipped++
        break
      case 'goal':
        guard(instant(entry.at) && goal(entry.minutes))
        if (!menuOnly && Date.parse(entry.at) <= timer.at) goals.push({ at: Date.parse(entry.at), minutes: entry.minutes })
        break
      default:
        fail()
    }
  }
  if (data.state.stretch && data.state.stretch.start < data.now) studies.set(data.state.stretch.start, data.now)

  let expandedDays = 0
  for (const [startValue, endValue] of studies) {
    const start = Date.parse(startValue)
    const end = Math.min(timer.at, Date.parse(endValue))
    let cursor = menuOnly ? today : dayStart(start)
    for (; cursor < end; cursor = dayStart(cursor, 1)) {
      guard(++expandedDays <= 500000)
      const elapsed = Math.min(end, dayStart(cursor, 1)) - Math.max(start, cursor)
      if (elapsed <= 0) continue
      day(cursor).studyMs += elapsed
      guard(count(day(cursor).studyMs))
    }
  }
  if (menuOnly) return { minutes: Math.floor(day(today).studyMs / minute) }

  goals.sort((a, b) => a.at - b.at)
  function daily(ms) {
    const { studyMs, taken, skipped } = day(ms)
    let lo = 0
    let hi = goals.length
    const next = dayStart(ms, 1)
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2)
      if (goals[mid].at < next) lo = mid + 1
      else hi = mid
    }
    const goalMinutes = ms === today || !goals.length ? timer.goalMinutes : goals[Math.max(0, lo - 1)].minutes
    return { date: dateKey(ms), studyMs, goalMinutes, taken, skipped }
  }
  const hasHistory = days.size > 0
  let first = today
  let totalMs = 0
  for (const [ms, value] of days) {
    first = Math.min(first, ms)
    totalMs += value.studyMs
  }
  guard(count(totalMs))
  let streak = 0
  if (timer.goalMinutes) {
    let cursor = daily(today).studyMs >= timer.goalMinutes * minute ? today : dayStart(today, -1)
    while (cursor >= first) {
      const row = daily(cursor)
      if (!row.goalMinutes || row.studyMs < row.goalMinutes * minute) break
      streak++
      cursor = dayStart(cursor, -1)
    }
  }
  const selected = date ?? today
  return {
    today: daily(today), firstDate: dateKey(first), hasHistory, totalMs, streak,
    selected: daily(selected),
    chart: Array.from({ length: 14 }, (_, index) => daily(dayStart(selected, index - 13))),
    active: timer.active, phase: timer.phase, remainingMs: timer.remainingMs
  }
}

function usage(data, sessions, range) {
  guard(record(data.query) && isUsageRequest(data.query) && data.query.range === range)
  guard(data.bucket === (range === '24h' ? 'hour' : 'day') || range === 'all' && data.bucket === 'week')
  guard(rows(data.buckets, rangeLimits[range]) && data.buckets.length > 0 &&
    (range === 'all' || data.buckets.length === rangeLimits[range]) &&
    rows(data.breakdown, 1000) && data.breakdownTotal === data.breakdown.length &&
    rows(data.sources, 4))
  const total = data.total
  guard(record(total) && count(total.tokens) && count(total.sessions) && count(total.turns) && count(total.calls) &&
    total.sessions === data.breakdown.length)
  const seen = new Set()
  for (const item of data.breakdown) {
    guard(record(item) && typeof item.sessionId === 'string' &&
      sessions.get(item.sessionId) === item.sessionKind && ['teach', 'practice'].includes(item.sessionKind) &&
      !seen.has(item.sessionId))
    seen.add(item.sessionId)
  }

  const source = data.sources.find(item => record(item) && item.id === 'conversation')
  guard(source && ['ok', 'partial', 'unavailable'].includes(source.status))
  if (source.status === 'unavailable' && !total.turns) fail()
  let previous = -1
  let tokens = 0
  const points = data.buckets.map(item => {
    guard(record(item) && epoch(item.start) && item.start > previous && count(item.total))
    previous = item.start
    tokens += item.total
    const date = dateKey(item.start)
    const time = new Date(item.start)
    return { date, ...(data.bucket === 'hour' ? { hour: time.getHours() } : {}), tokens: item.total }
  })
  guard(tokens === total.tokens)
  return {
    bucket: data.bucket, points, partial: source.status !== 'ok',
    totals: { tokens: total.tokens, sessions: total.sessions, turns: total.turns, calls: total.calls }
  }
}

async function run(op, args, context) {
  const { json, listing, signal } = context ?? {}
  guard(typeof op === 'string' && Object.hasOwn(ops, op), 'unsupported')
  guard(record(args) && Reflect.ownKeys(args).every(key => typeof key === 'string' && ops[op].split(' ').filter(Boolean).includes(key)), 'invalid')
  async function plugin(route, operation, input = {}) {
    if (signal?.aborted) fail('closed')
    const request = { operation, input }
    guard(permit(route, 'POST', request), 'invalid')
    let response
    try {
      response = await json(route, request)
    } catch {
      fail(signal?.aborted ? 'closed' : 'unavailable')
    }
    if (signal?.aborted) fail('closed')
    guard(record(response) && record(response.result))
    return response.result
  }
  async function scope() {
    try {
      return visibleSessions(await listing())
    } catch {
      fail(signal?.aborted ? 'closed' : 'unavailable')
    }
  }
  if (signal?.aborted) fail('closed')

  switch (op) {
    case 'statsHeatmap': {
      guard(yearOK(args.year), 'invalid')
      const catalog = await json('/api/plugins', undefined, 'GET')
      const source = heatSource(catalog)
      if (signal?.aborted) fail('closed')
      const activity = source === null ? await context.courseActivity() : await plugin(routes.heatmap, 'activity')
      let flash = null, graph = null
      try {
        activeFlash(catalog)
        const recaps = readRecaps(await plugin(routes.flash, 'daily-recaps', {year:args.year}), args.year)
        if ([...recaps.values()].some(day => day.topics.length)) {
          try { graph = await json('/api/graph', undefined, 'GET') } catch {
            if (signal?.aborted) fail('closed')
          }
        }
        flash = recaps
      } catch {
        if (signal?.aborted) fail('closed')
      }
      const list = await listing()
      if (signal?.aborted) fail('closed')
      visibleSessions(list)
      const after = await json('/api/plugins', undefined, 'GET')
      guard(heatSource(after) === source)
      if (flash) {
        try { guard(activeFlash(after) === activeFlash(catalog)) }
        catch { flash = null }
      }
      if (signal?.aborted) fail('closed')
      await restrictTopics(flash, graph, list)
      const sessions = new Map(list.map(row => [row.chatId, {
        id:row.chatId, title:shortName(row.title, 48) || '课程', kind:row.kind
      }]))
      return heatmap(activity, sessions, args.year, flash)
    }
    case 'statsUsage': {
      guard(ranges.includes(args.range), 'invalid')
      const sessions = await scope()
      return usage(await plugin(routes.usage, 'report', usageRequest(args.range)), sessions, args.range)
    }
    case 'statsTimer':
      return timerHistory(await plugin(routes.timer, 'history'), undefined, true)
    case 'statsTimerHistory': {
      const date = Object.hasOwn(args, 'date') ? dateInput(args.date) : undefined
      guard(date === undefined || Number.isFinite(date) && date <= dayStart(Date.now()), 'invalid')
      return timerHistory(await plugin(routes.timer, 'history'), date)
    }
    case 'statsTimerGoal': {
      guard(goal(args.minutes), 'invalid')
      const response = await plugin(routes.timer, 'settings-set', { patch: { dailyGoalMinutes: args.minutes } })
      const timer = timerState(response)
      guard(timer.goalMinutes === args.minutes)
      return { minutes: timer.goalMinutes }
    }
    case 'statsTimerAction': {
      guard(actions.includes(args.action), 'invalid')
      const input = args.action === 'activity' ? { last: new Date().toISOString() } : {}
      const { phase, active } = timerState(await plugin(routes.timer, args.action, input))
      return { phase, active }
    }
  }
}

const writes = Object.freeze(['statsTimerAction', 'statsTimerGoal'])
module.exports = { ops, writes, run, permit }
