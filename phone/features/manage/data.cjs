'use strict'

const {createHmac, randomBytes, timingSafeEqual} = require('node:crypto')

const ops = Object.freeze({
  manageRead: '',
  manageFigures: '',
  manageSetPlugin: 'plugin enabled version confirmed',
  manageSetModel: 'slot choice version confirmed',
})
const writes = Object.freeze(['manageSetPlugin', 'manageSetModel'])

const PLUGINS = '/api/plugins'
const MODELS = '/api/models'
const SETTINGS = '/api/settings'
const MODEL_SETTINGS = '/api/settings/models'
const CHATS = '/api/chats'
const ACTIVITY = '/api/activity'
const GETS = new Set([PLUGINS, MODELS, SETTINGS, CHATS, ACTIVITY])
const SLOTS = ['strong', 'cheap', 'vision']
const THINKING = ['off', 'minimal', 'low', 'medium', 'high', 'xhigh']
const RETENTION = ['none', 'short', 'long']
const VERSION_LIFETIME = 5 * 60_000
const scope = '已配对电脑'
const desktopOnlyPlugin = 'coding-questions'

// Community packages can reuse a plugin ID. Match known release builds as
// well as the ID and native origin before granting control.
const knownPlugins = new Map([
  ['/api/plugins/drawing-pad', ['手写画板', 'core']],
  ['/api/plugins/flashcards', ['闪卡', 'core']],
  ['/api/plugins/rich-code-blocks', ['富文本代码块', 'core']],
  ['/api/plugins/learning-path', ['学习路径', 'core',
    '83d2c59239dac7cf845f54e97f3bdf3e094ea6168ad3ed38db34cffefca44131',
    '0d19fd2c688c2e4fa5c089f4257a34620efd699f217c56427e93f62079d3615e']],
  ['/api/plugins/learnharness-mastery', ['熟练掌握', 'community',
    '22374fb0400b74145715f0e1363bde3d677f1633697f7f98bd81cfd0bb83c33c',
    '05734a7a248a29bb77599ff5e287db160e9fe03cf79299aea1a24749dee069ea']],
  ['/api/plugins/activity-heatmap', ['学习热力图', 'community',
    '6910c2f5ec143fa71d045bbb5177a83312b7addbf1f0fe3f7dba627d02cb43dd']],
  ['/api/plugins/study-timer', ['学习计时器', 'community',
    'fc646ac11034a87f055f83ce94a3fd773801662024d70ff47b0fa1cae055e625']],
  ['/api/plugins/backdrop', ['背景', 'community',
    'e070a453cf880fb3951414b56c91be4ecadcb10de1e44e06b3064586c9a5e99d']],
  ['/api/plugins/usage-tracker', ['用量统计', 'community',
    '8643cf6c891146785d77a22bb7a105f73cdb5b9965abbca72d56e5b8d81b013c']],
  ['/api/plugins/zh-cn-language-pack', ['简体中文语言包', 'community',
    'dc5542bcf4edd3d3336085820aaa50c6bbb7c7cebf0674f78cc4a1b45214900a']],
])

const publicProviders = new Set(('ant-ling anthropic baseten cerebras chatgpt claude-code deepseek fireworks ' +
  'github-copilot-subscription google groq huggingface kimi-coding meta minimax minimax-cn mistral moonshotai ' +
  'moonshotai-cn nvidia openai opencode opencode-go openrouter qwen-token-plan qwen-token-plan-cn ' +
  'qwen-token-plan-individual qwen-token-plan-individual-cn radius together typesafe vercel-ai-gateway xai ' +
  'xai-subscription xiaomi xiaomi-token-plan-ams xiaomi-token-plan-cn xiaomi-token-plan-sgp zai zai-coding-cn').split(' '))

const key = randomBytes(32)
let generation = 0
let writing = false
let authorizedModelBody

const fail = code => { throw Object.assign(new Error(code), {code}) }
const plain = value => value !== null && typeof value === 'object' &&
  [Object.prototype, null].includes(Object.getPrototypeOf(value))
const fields = (value, allowed, required = allowed) => plain(value) &&
  Reflect.ownKeys(value).every(k => allowed.includes(k)) && required.every(k => Object.hasOwn(value, k))
const bool = value => typeof value === 'boolean'
const id = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value)
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
const providerId = value => typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(value)
const modelId = value => typeof value === 'string' && value.length > 0 &&
  value.length <= 256 && !/[\x00-\x1f\x7f]/.test(value)
const coordinates = value => fields(value, ['provider', 'id']) && providerId(value.provider) && modelId(value.id)
const slotShape = value => fields(value, ['model', 'thinkingLevel', 'cacheRetention'], ['model']) &&
  coordinates(value.model) && (!Object.hasOwn(value, 'thinkingLevel') || THINKING.includes(value.thinkingLevel)) &&
  (!Object.hasOwn(value, 'cacheRetention') || RETENTION.includes(value.cacheRetention))
const sectionShape = value => fields(value, SLOTS, []) && Object.values(value).every(slotShape)
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const coordinateKey = ({provider, id}) => JSON.stringify([provider, id])
const copySlot = ({model, thinkingLevel, cacheRetention}) => ({
  model: {provider: model.provider, id: model.id},
  ...(thinkingLevel === undefined ? {} : {thinkingLevel}),
  ...(cacheRetention === undefined ? {} : {cacheRetention}),
})
const copySection = value => Object.fromEntries(SLOTS.filter(slot => Object.hasOwn(value, slot))
  .map(slot => [slot, copySlot(value[slot])]))

const RICH = '/api/plugins/rich-code-blocks/call'
function permit(route, method, obj) {
  if (method === 'POST') return route===RICH && fields(obj,['operation','input']) &&
    obj.operation==='get-settings' && fields(obj.input,[])
  if (method === 'GET') return GETS.has(route) && obj === undefined
  if (method !== 'PUT') return false
  if (knownPlugins.has(route)) return fields(obj, ['enabled']) && bool(obj.enabled)
  // The native route replaces the whole section. Allow only the exact copy
  // assembled from this process's fresh native read and selected catalog item.
  return route === MODEL_SETTINGS && authorizedModelBody !== undefined &&
    sectionShape(obj) && same(copySection(obj), authorizedModelBody)
}

function mac(...parts) {
  return createHmac('sha256', key).update(JSON.stringify(parts)).digest('hex')
}

function versionOf(device, state, issuedAt) {
  return `${issuedAt}.${mac('version', device, issuedAt, generation, state.plugins, state.restricted,
    state.section, state.models, state.modelLocked, state.busy)}`
}

function validateVersion(version, device, state) {
  const issuedAt = Number(version.split('.')[0])
  if (Date.now() - issuedAt > VERSION_LIFETIME || issuedAt > Date.now() ||
    !timingSafeEqual(Buffer.from(version), Buffer.from(versionOf(device, state, issuedAt)))) fail('stale')
}

async function native(json, route, body) {
  try {
    const result = body === undefined ? await json(route) : await json(route, body, 'PUT')
    if (!plain(result) || Object.hasOwn(result, 'error')) fail('unavailable')
    return result
  } catch (error) {
    if (error?.code === 'closed' || error?.name === 'AbortError') fail('closed')
    if (body !== undefined && ['busy', 'stale', 'conflict', 'unsupported', 'not_found'].includes(error?.code)) fail(error.code)
    fail('unavailable')
  }
}

function pluginState(raw) {
  if (!Array.isArray(raw.plugins) || !Array.isArray(raw.conflicts) || !bool(raw.communityEnabled)) fail('unavailable')
  const restricted = !raw.communityEnabled || raw.communityModeError != null
  const conflicts = new Set(raw.conflicts.map(item => item?.id))
  const plugins = []
  for (const [route, [label, origin, ...revisions]] of knownPlugins) {
    const plugin = route.slice(PLUGINS.length + 1)
    const matches = raw.plugins.filter(item => item?.id === plugin)
    if (matches.length === 0) continue
    const entry = matches[0]
    if (matches.length !== 1 || !plain(entry) || !bool(entry.enabled) ||
      !['disabled', 'active', 'error'].includes(entry.status)) fail('unavailable')
    const trustedOrigin = entry.origin === origin || plugin === 'learning-path' && entry.origin === 'community'
    const trustedBuild = plain(entry.manifest) && entry.manifest.id === plugin && digest(entry.revision) &&
      (entry.origin === 'core' || revisions.includes(entry.revision))
    const blocked = !trustedOrigin || !trustedBuild || conflicts.has(plugin) ? 'unverified'
      : entry.origin === 'community' && restricted ? 'restricted'
      : entry.restartRequired === true ? 'restart'
      : entry.status === 'error' ? 'pluginError'
      : entry.enabled !== (entry.status === 'active') ? 'transition' : null
    plugins.push({plugin, label, enabled: entry.enabled, status: entry.status, blocked,
      revision: digest(entry.revision) ? entry.revision : null})
  }
  const coding = raw.plugins.find(item => item?.id === desktopOnlyPlugin && item.origin === 'core')
  if (coding && bool(coding.enabled)) {
    plugins.push({plugin: desktopOnlyPlugin, label: '编程题', enabled: coding.enabled, blocked: 'desktopOnly'})
  }
  return {plugins, restricted}
}

function modelState(settingsResult, catalog) {
  const settings = settingsResult.settings
  if ((settings !== null && !plain(settings)) || !Array.isArray(catalog.models) ||
    catalog.models.length > 12_000) fail('unavailable')
  const stored = settings?.models === undefined ? {} : settings.models
  const modelLocked = settingsResult.fileAccessError != null || !sectionShape(stored)
  const section = sectionShape(stored) ? copySection(stored) : {}
  const models = []
  const seen = new Set()
  for (const entry of catalog.models) {
    if (!plain(entry) || !providerId(entry.provider) || !modelId(entry.id) || !Array.isArray(entry.input) ||
      !entry.input.length || !entry.input.every(modality => ['text', 'image'].includes(modality))) continue
    const model = {provider: entry.provider, id: entry.id, vision: entry.input.includes('image')}
    const k = coordinateKey(model)
    if (seen.has(k)) fail('unavailable')
    seen.add(k)
    models.push(model)
  }
  models.sort((a, b) => {
    const left = coordinateKey(a)
    const right = coordinateKey(b)
    return left < right ? -1 : left > right ? 1 : 0
  })
  return {section, models, modelLocked}
}

function busyState(chats, activity) {
  if (!Array.isArray(chats.chats) ||
    !chats.chats.every(chat => plain(chat) && bool(chat.busy) && bool(chat.compacting)) ||
    !['jobs', 'pluginWorkers', 'extractions'].every(kind => Array.isArray(activity[kind]))) fail('unavailable')
  return chats.chats.some(chat => chat.busy || chat.compacting) ||
    ['jobs', 'pluginWorkers', 'extractions'].some(kind => activity[kind].length > 0)
}

async function readState(json) {
  // Native catalog GET may first synchronize subscription metadata. Check
  // activity and configuration after that wait and closer to the write.
  const catalog = await native(json, MODELS)
  const [plugins, settings, chats, activity] = await Promise.all([
    native(json, PLUGINS), native(json, SETTINGS), native(json, CHATS), native(json, ACTIVITY),
  ])
  return {...pluginState(plugins), ...modelState(settings, catalog), busy: busyState(chats, activity)}
}

function project(state, device) {
  let privateIndex = 0
  const labels = new Map()
  const choices = state.models.map(model => {
    const publicId = publicProviders.has(model.provider) &&
      /^[a-z0-9][a-z0-9._+-]{0,79}(?:\/[a-z0-9][a-z0-9._+:-]{0,79})?$/i.test(model.id) &&
      !/(?:https?|localhost|(?:^|[/-])(?:sk|api[_-]?key)[_-]|\d+\.\d+\.\d+\.\d+)/i.test(model.id)
    const label = publicId ? `${model.id} · ${model.provider}` : `电脑模型 ${++privateIndex}`
    labels.set(coordinateKey(model), label)
    return {choice: mac('choice', device, coordinateKey(model)), label, vision: model.vision}
  })
  const slots = Object.fromEntries(SLOTS.map(slot => {
    const model = state.section[slot]?.model
    return [slot, model ? {
      choice: mac('choice', device, coordinateKey(model)),
      label: labels.get(coordinateKey(model)) ?? '已配置（当前不可选）',
    } : null]
  }))
  return {
    scope, busy: state.busy, restricted: state.restricted, modelLocked: state.modelLocked,
    version: versionOf(device, state, Date.now()), slots, choices,
    plugins: state.plugins.map(({plugin, label, enabled, blocked}) => ({plugin, label, enabled, blocked})),
  }
}

async function updatePlugin(args, state, write, json) {
  const before = state.plugins.find(item => item.plugin === args.plugin)
  if (!before) fail('not_found')
  if (before.blocked) fail(before.blocked === 'transition' ? 'busy' : 'unsupported')
  if (before.enabled === args.enabled) fail('stale')
  const route = `${PLUGINS}/${args.plugin}`
  await write(route, {enabled: args.enabled})
  const after = await readState(json)
  const item = after.plugins.find(plugin => plugin.plugin === args.plugin)
  if (!item || item.revision !== before.revision || item.enabled !== args.enabled ||
    item.status !== (args.enabled ? 'active' : 'disabled') ||
    (item.blocked && item.blocked !== 'restart')) fail('failed')
  return after
}

async function updateModel(args, state, write, json, device) {
  if (state.modelLocked) fail('unsupported')
  const target = state.models.find(model => mac('choice', device, coordinateKey(model)) === args.choice)
  if (!target || args.slot === 'vision' && !target.vision) fail('unsupported')
  const previous = state.section[args.slot]
  if (same(previous?.model, {provider: target.provider, id: target.id})) fail('stale')
  const desired = {
    ...state.section, [args.slot]: copySlot({...previous, model: {provider: target.provider, id: target.id}}),
  }
  authorizedModelBody = copySection(desired)
  try {
    await write(MODEL_SETTINGS, desired)
  } finally {
    authorizedModelBody = undefined
  }
  const after = await readState(json)
  if (after.modelLocked || !same(after.section[args.slot]?.model, desired[args.slot].model) ||
    after.section[args.slot]?.cacheRetention !== desired[args.slot].cacheRetention ||
    SLOTS.some(slot => slot !== args.slot && !same(after.section[slot], desired[slot]))) fail('failed')
  return after
}

async function run(op, args, {json, signal, deviceId} = {}) {
  if (typeof op !== 'string' || !Object.hasOwn(ops, op)) fail('unsupported')
  const required = ops[op] ? ops[op].split(' ') : []
  if (!fields(args, required) || !id(deviceId) || typeof json !== 'function') fail('invalid')
  if (signal?.aborted) fail('closed')
  if(op==='manageFigures'){
    // Only the three boolean switches. No model listing, key, path or mutable
    // plugin operation is needed to display an existing diagram.
    const snapshot=generation
    if(writing)fail('busy')
    const {plugins}=pluginState(await native(json,PLUGINS))
    const plugin=plugins.find(p=>p.plugin==='rich-code-blocks')
    if(!plugin||plugin.blocked||!plugin.enabled)return {enabled:false}
    const {result}=await json(RICH,{operation:'get-settings',input:{}},'POST')
    if(writing||snapshot!==generation)fail('busy')
    if(!plain(result)||result.version!==1||
      ![result.technicalDiagrams,result.chemicalStructures,result.musicalNotation].every(bool))fail('unavailable')
    return {enabled:true,technicalDiagrams:result.technicalDiagrams,
      chemicalStructures:result.chemicalStructures,musicalNotation:result.musicalNotation}
  }

  if (op === 'manageRead') {
    if (writing) fail('busy')
    const observedGeneration = generation
    const state = await readState(json)
    if (writing || observedGeneration !== generation) fail('busy')
    if (signal?.aborted) fail('closed')
    return project(state, deviceId)
  }
  if (args.confirmed !== true || typeof args.version !== 'string' ||
    !/^[1-9][0-9]{12}\.[a-f0-9]{64}$/.test(args.version)) fail('invalid')
  if (op === 'manageSetPlugin' && (!id(args.plugin) || !knownPlugins.has(`${PLUGINS}/${args.plugin}`) ||
    !bool(args.enabled))) fail('invalid')
  if (op === 'manageSetModel' && (!SLOTS.includes(args.slot) || !digest(args.choice))) fail('invalid')
  if (writing) fail('busy')
  writing = true
  try {
    const state = await readState(json)
    if (signal?.aborted) fail('closed')
    if (state.busy) fail('busy')
    validateVersion(args.version, deviceId, state)
    const write = (route, body) => {
      if (signal?.aborted) fail('closed')
      // Invalidate snapshots even if the response is interrupted after
      // the native server accepts the change.
      generation++
      return native(json, route, body)
    }
    const after = op === 'manageSetPlugin'
      ? await updatePlugin(args, state, write, json)
      : await updateModel(args, state, write, json, deviceId)
    return project(after, deviceId)
  } finally {
    writing = false
  }
}

module.exports = {ops, writes, run, permit}
