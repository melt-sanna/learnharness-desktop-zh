'use strict'

const activityRoute = '/api/activity'
const sourcesRoute = '/api/graph/sources'
const ops = Object.freeze({
  activityAgents: '',
  activityFolders: '',
  activityCreateFolder: 'name parentId',
  activityMoveChat: 'chatId parentId',
})
const writes = Object.freeze(['activityCreateFolder', 'activityMoveChat'])

const jobKinds = new Set(['research', 'demo', 'visual', 'pdf', 'plugin'])
const extractionPhases = new Set(['queued', 'extracting', 'waiting', 'auditing', 'merging'])
const errorCodes = new Set(['invalid', 'not_found', 'busy', 'stale', 'conflict', 'unsupported', 'unavailable', 'failed', 'closed'])
const unsafeId = new Set(['__proto__', 'constructor', 'prototype'])
const controls = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u
const id = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value) && !unsafeId.has(value)
const parent = value => value === null || id(value)
const record = value => !!value && Object.getPrototypeOf(value) === Object.prototype
function exact(value, fields) {
  return record(value) && Reflect.ownKeys(value).length === fields.length && fields.every(field => Object.hasOwn(value, field))
}
function check(condition, code = 'invalid') {
  if (!condition) throw Object.assign(new Error(code), { code })
}
function redactLabel(text) {
  return text
    .replace(/(?:\b(?:https?|file):\/\/|(?:^|\s)(?:[a-z]:[\\/]|\\\\|\/(?!\d)|~\/))[^\s<>"]+/gi, ' [地址已隐藏]')
    .replace(/\b(?:sk-[A-Za-z0-9_-]{15,}|Bearer\s+[A-Za-z0-9._~-]{10,}|gh[pousr]_[A-Za-z0-9_]{15,})\b/gi, '[凭据已隐藏]')
    .trim()
}
function label(value, fallback) {
  check(typeof value === 'string', 'unavailable')
  return redactLabel(value.split(controls).join(' ')).slice(0, 200).trim() || fallback
}
function folderName(value) {
  return typeof value === 'string' && value.length >= 1 && value.length <= 120 &&
    value === value.trim() && !controls.test(value) && !/[\\/:]/.test(value) &&
    value !== '.' && value !== '..' && value === redactLabel(value)
}

function permit(route, method, obj) {
  if (method === 'GET') return (route === activityRoute || route === sourcesRoute) && obj === undefined
  if (method !== 'POST' || route !== sourcesRoute || !record(obj)) return false
  if (obj.action === 'create-folder') {
    return exact(obj, ['action', 'name', 'parentId']) && folderName(obj.name) && parent(obj.parentId)
  }
  return exact(obj, ['action', 'kind', 'id', 'parentId']) && obj.action === 'move' &&
    obj.kind === 'source' && id(obj.id) && parent(obj.parentId)
}

async function visibleChats(listing) {
  const list = await listing()
  check(Array.isArray(list), 'unavailable')
  const chats = new Map()
  for (const item of list) {
    check(record(item) && id(item.chatId) && !chats.has(item.chatId), 'unavailable')
    chats.set(item.chatId, { chatId: item.chatId, title: label(item.title, '未命名会话') })
  }
  return chats
}

function stamp(value) {
  const time = typeof value === 'string' && /^\d{4}-\d\d-\d\dT/.test(value) ? Date.parse(value) : value
  check(Number.isSafeInteger(time) && time > 0 && time <= 8640000000000000, 'unavailable')
  return time
}

function agents(feed, chats) {
  check(record(feed) && Array.isArray(feed.jobs) && Array.isArray(feed.extractions), 'unavailable')
  const tasks = []
  for (const job of feed.jobs) {
    check(record(job) && id(job.chatId), 'unavailable')
    if (!chats.has(job.chatId)) continue
    check(jobKinds.has(job.kind) && job.status === 'running', 'unavailable')
    tasks.push({ kind: job.kind, status: job.status, startedAt: stamp(job.createdAt), ...chats.get(job.chatId) })
  }
  // Older native builds omit the global worker list.
  const { pluginWorkers = [] } = feed
  check(Array.isArray(pluginWorkers), 'unavailable')
  for (const worker of pluginWorkers) {
    check(record(worker) && ['queued', 'running'].includes(worker.status), 'unavailable')
    tasks.push({ kind: 'plugin', status: worker.status, startedAt: stamp(worker.createdAt) })
  }
  for (const entry of feed.extractions) {
    check(record(entry), 'unavailable')
    if (entry.sessionId !== undefined) {
      check(id(entry.sessionId), 'unavailable')
      if (!chats.has(entry.sessionId)) continue
    }
    check(extractionPhases.has(entry.phase) && typeof entry.startedAt === 'number', 'unavailable')
    tasks.push({ kind: 'extraction', status: entry.phase, startedAt: stamp(entry.startedAt), ...chats.get(entry.sessionId) })
  }
  return { tasks: tasks.sort((a, b) => a.startedAt - b.startedAt) }
}

function directory(data) {
  const organization = data?.organization
  check(record(data) && Array.isArray(data.sources) && record(organization) &&
    organization.version === 1 && Array.isArray(organization.folders) && record(organization.placements), 'unavailable')
  const folders = new Map()
  for (const item of organization.folders) {
    check(record(item) && id(item.id) && parent(item.parentId) && !folders.has(item.id), 'unavailable')
    const name = label(item.name, '未命名文件夹')
    folders.set(item.id, { id: item.id, parentId: item.parentId, name: /[\\/]/.test(name) ? '文件夹' : name })
  }
  const resolved = new Set([null])
  for (const id of folders.keys()) {
    const path = new Set()
    let next = id
    while (!resolved.has(next)) {
      check(folders.has(next) && !path.has(next), 'unavailable')
      path.add(next)
      next = folders.get(next).parentId
    }
    for (const folderId of path) resolved.add(folderId)
  }
  return { folders, placements: organization.placements, sources: data.sources }
}

function placedIn(dir, chatId) {
  if (!Object.hasOwn(dir.placements, chatId)) return null
  const entry = dir.placements[chatId]
  check(record(entry) && (entry.folderId === null || dir.folders.has(entry.folderId)), 'unavailable')
  return entry.folderId
}

async function run(op, args, { json, listing, signal } = {}) {
  try {
    check(typeof op === 'string' && Object.hasOwn(ops, op), 'unsupported')
    check(exact(args, ops[op] ? ops[op].split(' ') : []))
    check(!signal?.aborted, 'closed')
    if (op === 'activityAgents') {
      const [feed, chats] = await Promise.all([json(activityRoute), visibleChats(listing)])
      return agents(feed, chats)
    }
    if (op === 'activityFolders') {
      const [data, chats] = await Promise.all([json(sourcesRoute), visibleChats(listing)])
      const dir = directory(data)
      return {
        folders: [...dir.folders.values()],
        chats: [...chats.values()].map(chat => ({ ...chat, folderId: placedIn(dir, chat.chatId) })),
      }
    }
    const creating = op === 'activityCreateFolder'
    const body = creating
      ? { action: 'create-folder', name: args.name, parentId: args.parentId }
      : { action: 'move', kind: 'source', id: args.chatId, parentId: args.parentId }
    check(permit(sourcesRoute, 'POST', body))
    if (!creating) {
      check((await visibleChats(listing)).has(args.chatId), 'not_found')
    }
    const before = directory(await json(sourcesRoute))
    check(args.parentId === null || before.folders.has(args.parentId), 'not_found')
    if (!creating) {
      check(before.sources.some(source => record(source) && source.kind === 'chat' && source.id === args.chatId), 'not_found')
      if (placedIn(before, args.chatId) === args.parentId) return { ok: true }
    }
    check(!signal?.aborted, 'closed')
    const result = await json(sourcesRoute, body)
    const after = directory(result)
    if (creating) {
      const folderId = result.createdFolderId
      const folder = after.folders.get(folderId)
      check(id(folderId) && !before.folders.has(folderId) && folder?.parentId === args.parentId &&
        folder.name === args.name, 'unavailable')
      return { folderId }
    }
    check(Object.hasOwn(after.placements, args.chatId) && placedIn(after, args.chatId) === args.parentId, 'unavailable')
    return { ok: true }
  } catch (error) {
    check(false, signal?.aborted ? 'closed' : errorCodes.has(error?.code) ? error.code : 'unavailable')
  }
}

module.exports = { ops, writes, run, permit }
