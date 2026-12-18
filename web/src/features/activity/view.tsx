import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  BotIcon, ChevronRightIcon, FileTextIcon, FolderIcon, FolderInputIcon,
  FolderOpenIcon, FolderPlusIcon, MessageSquareIcon, PenToolIcon, PlayIcon,
  RefreshCwIcon, SearchIcon, WaypointsIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

type Folder = { id: string; parentId: string | null; name: string }
type Chat = { chatId: string; folderId: string | null; title: string }
type Directory = { folders: Folder[]; chats: Chat[] }
const taskKinds = {
  research: ['研究', SearchIcon],
  demo: ['演示', PlayIcon],
  visual: ['绘图', PenToolIcon],
  pdf: ['PDF 处理', FileTextIcon],
  plugin: ['插件任务', BotIcon],
  extraction: ['知识提取', WaypointsIcon],
} as const
const taskStatuses = {
  queued: '排队中', running: '运行中', extracting: '提取中',
  waiting: '等待中', auditing: '核查中', merging: '合并中',
}
type Task = {
  kind: keyof typeof taskKinds
  status: keyof typeof taskStatuses
  startedAt: number
  chatId?: string
  title?: string
}
type Operations = {
  activityAgents: { args: Record<string, never>; result: { tasks: Task[] } }
  activityFolders: { args: Record<string, never>; result: Directory }
  activityCreateFolder: { args: { name: string; parentId: string | null }; result: { folderId: string } }
  activityMoveChat: { args: { chatId: string; parentId: string | null }; result: { ok: true } }
}
type Call = <K extends keyof Operations>(op: K, args: Operations[K]['args']) => Promise<Operations[K]['result']>
type Props = { call: Call; go: (page: string) => void; back: () => void; page: 'agents' | 'folders' }

function useRead<T>(load: () => Promise<T>, interval?: number) {
  const [data, setData] = useState<T>()
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const version = useRef(0)
  const refresh = useCallback(async () => {
    const current = ++version.current
    setLoading(true)
    try {
      const next = await load()
      if (current !== version.current) return
      setData(next)
      setFailed(false)
    } catch {
      if (current === version.current) setFailed(true)
    } finally {
      if (current === version.current) setLoading(false)
    }
  }, [load])

  useEffect(() => {
    void refresh()
    const onChange = () => { if (!document.hidden) void refresh() }
    window.addEventListener('lh-change', onChange)
    document.addEventListener('visibilitychange', onChange)
    const timer = interval ? window.setInterval(onChange, interval) : undefined
    return () => {
      version.current++
      window.removeEventListener('lh-change', onChange)
      document.removeEventListener('visibilitychange', onChange)
      window.clearInterval(timer)
    }
  }, [refresh, interval])
  return { data, loading, failed, refresh }
}

function Refresh({ loading, onClick }: { loading: boolean; onClick: () => void }) {
  return <Button type="button" variant="ghost" size="icon" aria-label="刷新" disabled={loading} onClick={onClick}>
    <RefreshCwIcon aria-hidden="true" />
  </Button>
}

function elapsed(startedAt: number, now: number) {
  const seconds = Math.max(0, Math.floor((now - startedAt) / 1000))
  return seconds < 60 ? `${seconds} 秒` : `${Math.floor(seconds / 60)} 分钟`
}

function Agents({ call, go }: Pick<Props, 'call' | 'go'>) {
  const load = useCallback(() => call('activityAgents', {}), [call])
  const { data, loading, failed, refresh } = useRead(load, 5000)
  const [now, setNow] = useState(Date.now)
  const hasTasks = !!data?.tasks.length
  useEffect(() => {
    if (!hasTasks) return
    setNow(Date.now())
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [hasTasks])

  return <>
    <div className="lh-activity-toolbar">
      <div role="status" className="text-sm text-muted-foreground">
        {failureOrEmpty(failed, loading, data, data?.tasks.length === 0, '暂无后台任务', '后台任务')}
      </div>
      <Refresh loading={loading} onClick={refresh} />
    </div>
    <ul className="lh-activity-list">
      {data?.tasks.map((task, index) => {
        const [name, Icon] = taskKinds[task.kind]
        const content = <><Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="lh-activity-label">
            <span>{name}</span>
            {task.title && <span className="text-xs text-muted-foreground">{task.title}</span>}
          </span>
          <span className="lh-activity-meta text-xs text-muted-foreground">
            {taskStatuses[task.status]} · {elapsed(task.startedAt, now)}
          </span></>
        return <li key={`${task.kind}:${task.chatId ?? ''}:${task.startedAt}:${index}`}>
          {task.chatId
            ? <button type="button" className="lh-activity-row lh-activity-link" onClick={() => go('chat/' + task.chatId)}>
              {content}<ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </button>
            : <div className="lh-activity-row">{content}</div>}
        </li>
      })}
    </ul>
  </>
}

function failureOrEmpty(failed: boolean, loading: boolean, data: unknown, empty: boolean, emptyText: string, subject: string) {
  if (failed) return `${subject}读取失败，请刷新重试。`
  if (loading && !data) return '正在读取…'
  return empty ? emptyText : null
}

function folderTrail(folders: Map<string, Folder>, id: string | null) {
  const trail: Folder[] = []
  while (id !== null) {
    const folder = folders.get(id)
    if (!folder) break
    trail.push(folder)
    id = folder.parentId
  }
  return trail.reverse()
}

function Folders({ call, go }: Pick<Props, 'call' | 'go'>) {
  const load = useCallback(() => call('activityFolders', {}), [call])
  const { data, loading, failed, refresh } = useRead(load)
  const [folderId, setFolderId] = useState<string | null>(null)
  const [creating, setCreating] = useState<{ parentId: string | null } | null>(null)
  const [name, setName] = useState('')
  const [moving, setMoving] = useState<string | null>(null)
  const [destination, setDestination] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const pending = useRef(false)
  const folders = useMemo(() => new Map(data?.folders.map(folder => [folder.id, folder])), [data])
  const current = folderId !== null && folders.has(folderId) ? folderId : null
  const trail = folderTrail(folders, current)
  const entries = (data?.folders ?? []).filter(folder => folder.parentId === current)
    .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
  const chats = (data?.chats ?? []).filter(chat => chat.folderId === current)
  const validDestination = destination === null || folders.has(destination)

  function openFolder(id: string | null) {
    setFolderId(id)
    setCreating(null)
    setMoving(null)
    setNotice('')
  }
  async function save(operation: () => Promise<void>) {
    if (pending.current) return
    pending.current = true
    setSaving(true)
    setNotice('')
    try {
      await operation()
      await refresh()
    } catch {
      setNotice('保存未确认，请刷新核对。')
    } finally {
      pending.current = false
      setSaving(false)
    }
  }
  function create(event: FormEvent) {
    event.preventDefault()
    const nextName = name.trim()
    if (!creating || !nextName) return
    if (/[\\/:]/.test(nextName) || nextName === '.' || nextName === '..') {
      setNotice('请输入文件夹名称。')
      return
    }
    void save(async () => {
      await call('activityCreateFolder', { name: nextName, parentId: creating.parentId })
      setCreating(null)
      setNotice('已创建文件夹。')
    })
  }
  function move(event: FormEvent, chat: Chat) {
    event.preventDefault()
    if (!validDestination || destination === chat.folderId) return
    void save(async () => {
      await call('activityMoveChat', { chatId: chat.chatId, parentId: destination })
      setMoving(null)
      setNotice('已移动会话。')
    })
  }
  const empty = !!data && entries.length === 0 && chats.length === 0

  return <>
    <div className="lh-activity-toolbar">
      <nav aria-label="当前目录" className="lh-activity-trail text-sm">
        {[{ id: null, name: '根目录' }, ...trail].map(({ id, name }) => (
          id === current ? <span key={id ?? ''} aria-current="page">{name}</span>
            : <button key={id ?? ''} type="button" disabled={saving} className="lh-activity-crumb text-muted-foreground"
              onClick={() => openFolder(id)}>{name}<ChevronRightIcon className="size-4" aria-hidden="true" /></button>
        ))}
      </nav>
      <Refresh loading={loading || saving} onClick={refresh} />
      <Button type="button" variant="ghost" size="icon" aria-label="新建文件夹"
        disabled={!data || failed || saving || !!creating} onClick={() => {
          setCreating({ parentId: current })
          setMoving(null)
          setName('')
          setNotice('')
        }}>
        <FolderPlusIcon aria-hidden="true" />
      </Button>
    </div>
    {creating && <form className="lh-activity-form" onSubmit={create}>
      <Input aria-label="文件夹名称" placeholder="文件夹名称" maxLength={120} value={name}
        required autoFocus disabled={saving} onChange={event => setName(event.target.value)} />
      <Button type="submit" size="sm" disabled={saving || !name.trim()}>创建</Button>
      <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={() => {
        setCreating(null)
        setNotice('')
      }}>取消</Button>
    </form>}
    <div role="status" className="lh-activity-status text-sm text-muted-foreground">
      {notice}{(!notice || failed) && failureOrEmpty(failed, loading, data, empty, '此目录为空。', '文件夹')}
    </div>
    <ul className="lh-activity-list">
      {entries.map(folder => <li key={folder.id}>
        <button type="button" disabled={saving} className="lh-activity-row lh-activity-link" onClick={() => openFolder(folder.id)}>
          <FolderIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="lh-activity-label">{folder.name}</span>
          <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>
      </li>)}
      {chats.map(chat => <li key={chat.chatId}>
        <div className="lh-activity-chat">
          <button type="button" className="lh-activity-row lh-activity-link" onClick={() => go('chat/' + chat.chatId)}>
            <MessageSquareIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="lh-activity-label">{chat.title}</span>
          </button>
          <Button type="button" variant="ghost" size="icon" aria-label={`移动会话：${chat.title}`}
            disabled={failed || saving || moving === chat.chatId || (!folders.size && current === null)} onClick={() => {
              setMoving(chat.chatId)
              setDestination(chat.folderId)
              setCreating(null)
              setNotice('')
            }}>
            <FolderInputIcon aria-hidden="true" />
          </Button>
        </div>
        {moving === chat.chatId && <form className="lh-activity-form" onSubmit={event => move(event, chat)}>
          <FolderOpenIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <select aria-label="目标文件夹" autoFocus disabled={saving} value={destination ?? ''}
            onChange={event => setDestination(event.target.value || null)}>
            <option value="">根目录</option>
            {(data?.folders ?? []).map(folder => <option key={folder.id} value={folder.id}>
              {folderTrail(folders, folder.id).map(item => item.name).join(' / ')}
            </option>)}
          </select>
          <Button type="submit" size="sm" disabled={saving || !validDestination || destination === chat.folderId}>移动</Button>
          <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={() => {
            setMoving(null)
            setNotice('')
          }}>取消</Button>
        </form>}
      </li>)}
    </ul>
  </>
}

export default function Activity({ page, call, go }: Props) {
  return <section className="lh-activity">
    {page === 'agents' ? <Agents call={call} go={go} /> : <Folders call={call} go={go} />}
  </section>
}
