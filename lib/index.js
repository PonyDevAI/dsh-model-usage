// dsh-model-usage · Host 半区
// - session/event 跟踪每个会话当前 provider；模型调用后尽快刷新对应额度
// - 自挂 /model-usage 前缀路由（webServer.register + connection.admit 认证围栏），
//   纯 JSON 协议：POST { endpoint, payload } → { ok, value } | { ok, error }
//   （不走 connection.rpc.handle：其内部对 connection fiber 的 webServer 访问
//    在 web 组合下会抛 without inject —— 参见 dsh-api-gateway 的同类做法）
// - 凭据只在 Host 进程内存中出现；TTL 缓存 + 单飞 + 指数退避
import { adapterFor, fetchT, safeMsg, newApi, sub2api } from './adapters.js'
import { matchAutoHost, autoBaseUrl, looksLikeNewApiStatus, looksLikeSub2apiUsage } from './auto-detect.js'
import { classifyUsageError } from './health.js'
import { loadLastGood, saveLastGood } from './last-good.js'
import { createLedger, ledgerFilePath } from './ledger.js'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readFile } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'

const PKG_DIR = join(dirname(fileURLToPath(import.meta.url)), '..')
const ASSETS_DIR = join(PKG_DIR, 'assets', 'logos')
const REGISTRY = 'https://registry.npmjs.org/'
const PKG_NAME = '@ponydev/dsh-model-usage'

/**
 * 0.3.0 起鉴权由路由的 `auth: 'required'` 在分发前完成；该版本 `connection.admit()`
 * 会因注入作用域缺少 `connection.authentication` 子服务而抛错，此时返回 null 交给
 * 声明式鉴权。其它错误照旧抛出，由调用方按内部错误处理。
 */
function admitFallback (error) {
  if (error && /without inject/.test(String(error.message || ''))) return null
  throw error
}

/** 自身版本（读 package.json；失败返回 '0.0.0'） */
let SELF_VERSION = '0.0.0'
try {
  SELF_VERSION = JSON.parse(readFileSync(join(PKG_DIR, 'package.json'), 'utf8')).version || '0.0.0'
} catch {}

/** 检查 npm 最新版本（10 分钟缓存；force 跳过缓存） */
let updateCache = { at: 0, data: null }
async function checkUpdate(force) {
  const now = Date.now()
  if (!force && updateCache.data && now - updateCache.at < 10 * 60 * 1000) return updateCache.data
  const url = REGISTRY + PKG_NAME.replace('/', '%2F') + '/latest'
  let latest = null
  let error = null
  try {
    const res = await fetchT(url, { headers: { accept: 'application/json' } }, 8000)
    if (res.ok) {
      const body = await res.json()
      latest = typeof body.version === 'string' ? body.version : null
      if (!latest) error = 'registry 未返回 version'
    } else {
      error = 'HTTP ' + res.status
    }
  } catch (e) {
    error = safeMsg(e)
  }
  const data = {
    current: SELF_VERSION,
    latest,
    updateAvailable: !!(latest && latest !== SELF_VERSION && cmpVersion(latest, SELF_VERSION) > 0),
    registry: REGISTRY,
    name: PKG_NAME,
    command: 'dsh plugin --profile web add ' + PKG_NAME + (latest ? '@' + latest : '') + ' --registry=' + REGISTRY,
    error,
    checkedAt: now,
  }
  if (latest) updateCache = { at: now, data }
  return data
}
function cmpVersion(a, b) {
  const pa = String(a).split(/[.-]/).map((x) => parseInt(x, 10) || 0)
  const pb = String(b).split(/[.-]/).map((x) => parseInt(x, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] || 0, y = pb[i] || 0
    if (x !== y) return x > y ? 1 : -1
  }
  return 0
}

/** 用户自定义 logo 目录（$DSH_HOME/model-usage/logos） */
function userLogosDir() {
  const home = process.env.DSH_HOME && process.env.DSH_HOME.trim() ? process.env.DSH_HOME.trim() : join(homedir(), '.dsh')
  return join(home, 'model-usage', 'logos')
}
function validLogoSlug(v) {
  return typeof v === 'string' && /^[a-z0-9][a-z0-9_-]{0,39}$/.test(v) ? v : null
}

const DEFAULTS = {
  refreshSeconds: 60,
  footer: true,
  headerIcon: false,
  bottomBar: false,
  credentials: {},
  glm: {},
  customQuota: {},
  sub2api: {},
  newApi: {},
}

export const name = 'dsh-model-usage'

const prettyNames = {
  'deepseek-official': 'DeepSeek',
  'deepseek-account': 'DeepSeek 账号',
  'zai-coding-cn': 'GLM Coding Plan',
  zai: 'GLM Coding (国际)',
}

function prettyName(p) {
  return prettyNames[p.id] || p.name || p.id
}

export function apply(ctx, rawConfig) {
  const raw = rawConfig || {}
  const config = { ...DEFAULTS, ...raw }
  config.credentials = { ...DEFAULTS.credentials, ...(raw.credentials || {}) }
  config.glm = { ...DEFAULTS.glm, ...(raw.glm || {}) }
  config.customQuota = { ...(raw.customQuota || {}) }
  config.sub2api = { ...(raw.sub2api || {}) }
  config.newApi = { ...(raw.newApi || {}) }
  config.refreshSeconds = Math.max(15, Number(config.refreshSeconds) || 60)

  const ok = (value) => ({ ok: true, value })
  const fail = (code, message) => ({ ok: false, error: { code, message, details: {} } })

  const state = {
    pendingRequest: new Map(),   // sessionId -> { t, provider, model }  (request/context 时间)
    sessionProviders: new Map(), // sessionId -> provider route
    lastActive: null,            // { route, ts } 最近一次真实模型调用的 provider（侧边栏「当前供应商」用）
    cache: new Map(),            // route -> { inflight, lastAttempt, backoffUntil, lastBackoff, data }
  }
  let listRoutes = async () => []   // 在 llm/credentials 注入后替换
  let quotaScope = null             // llm/credentials 注入作用域，供适配器访问凭据
  const ledger = createLedger()

  // ---- 持久化 last-good：冷启动先展示上次成功的数据（stale），随后后台刷新；不落任何密钥
  const lastGoodFile = join(dirname(ledgerFilePath()), 'last-good.json')
  let lastGoodTimer = null
  /** 只落数据面（status ok/stale，去掉 error）；不存 error 以免重启后显示旧错误。 */
  function persistLastGoodNow () {
    if (lastGoodTimer) { clearTimeout(lastGoodTimer); lastGoodTimer = null }
    const providers = {}
    for (const [route, c] of state.cache) {
      const d = c && c.data
      if (!d || (d.status !== 'ok' && d.status !== 'stale')) continue
      const { error, ...rest } = d
      providers[route] = rest
    }
    if (Object.keys(providers).length > 0) saveLastGood(lastGoodFile, providers)
  }
  function schedulePersistLastGood () {
    if (lastGoodTimer) return
    lastGoodTimer = setTimeout(() => { lastGoodTimer = null; persistLastGoodNow() }, 400)
    if (typeof lastGoodTimer.unref === 'function') lastGoodTimer.unref()
  }
  function hydrateLastGood () {
    const saved = loadLastGood(lastGoodFile)
    if (!saved) return
    for (const [route, data] of Object.entries(saved.providers)) {
      if (state.cache.has(route)) continue
      state.cache.set(route, { inflight: null, lastAttempt: 0, backoffUntil: 0, lastBackoff: 0, data: { ...data, nextRetryAt: 0 }, hydrated: true })
    }
  }
  hydrateLastGood()

  // 可选宿主 logger：node 侧只有告警/诊断，不记凭据与正文
  function logModelUsage (level, message) {
    try {
      const logger = typeof ctx.logger === 'function' ? ctx.logger('model-usage') : null
      const fn = logger && (logger[level] || logger.info)
      if (typeof fn === 'function') fn('[model-usage] ' + String(message))
    } catch {}
  }
  const loggedAt = new Map()
  function logThrottled (key, level, message, everyMs = 300000) {
    const now = Date.now()
    if (now - (loggedAt.get(key) || 0) < everyMs) return
    loggedAt.set(key, now)
    logModelUsage(level, message)
  }

  function staleView(c) {
    return { ...c.data, status: 'stale', stale: true }
  }

  // 可选服务：用 ctx.get 宽松读取（服务缺失时返回 null，绝不能进 inject —— 否则老宿主上整个插件不启动）
  function getAccount() {
    try {
      return typeof ctx.get === 'function' ? ctx.get('deepseekAccount') : null
    } catch {
      return null
    }
  }

  // ---- 自动识别：官方域名（自定义路由也认）+ new-api / sub2api 网关指纹
  const autoState = { profilesAt: 0, profiles: new Map(), detected: new Map() }

  /** 读 DSH 设置里各 provider 的 baseURL / apiKeyEnv（settingsController.describe 的 resolved value）。 */
  function readProviderProfiles () {
    if (Date.now() - autoState.profilesAt < 60000) return autoState.profiles
    const map = new Map()
    try {
      const sc = typeof ctx.get === 'function' ? ctx.get('settingsController') : null
      if (!sc || typeof sc.describe !== 'function') {
        logThrottled('auto:no-service', 'warn', '自动识别不可用：宿主没有 settingsController.describe()，请用 config.newApi/sub2api/customQuota 手配')
        autoState.profilesAt = Date.now()
        autoState.profiles = map
        return map
      }
      const d = sc.describe()
      let hadProviders = false
      for (const ns of (d && d.namespaces) || []) {
        const provs = ns && ns.value && ns.value.providers
        if (!provs || typeof provs !== 'object') continue
        hadProviders = true
        for (const [id, p] of Object.entries(provs)) {
          if (!p || typeof p !== 'object') continue
          const baseUrl = typeof p.baseURL === 'string' ? p.baseURL : (typeof p.baseUrl === 'string' ? p.baseUrl : '')
          if (!baseUrl) continue
          map.set(id, {
            baseUrl,
            apiKeyEnv: typeof p.apiKeyEnv === 'string' ? p.apiKeyEnv : '',
            api: typeof p.api === 'string' ? p.api : '',
          })
        }
      }
      if (!hadProviders) {
        logThrottled('auto:shape', 'warn', '自动识别未读到 provider 配置（settings 结构可能变化）；手动 config.newApi/sub2api/customQuota 仍有效')
      }
    } catch (error) {
      logThrottled('auto:error', 'warn', '读取 provider 配置失败（自动识别停用）：' + safeMsg(error))
    }
    autoState.profilesAt = Date.now()
    autoState.profiles = map
    return map
  }

  async function resolveProbeKey (route, prof) {
    try {
      const cred = quotaScope && quotaScope.credentials
      if (!cred || typeof cred.resolve !== 'function') return ''
      const refs = []
      if (prof && prof.apiKeyEnv) refs.push(prof.apiKeyEnv)
      refs.push(route.toUpperCase().replace(/[^A-Z0-9]+/g, '_') + '_API_KEY')
      for (const ref of refs) {
        if (!ref) continue
        try { const hit = await cred.resolve(ref); if (hit && hit.value) return hit.value } catch {}
      }
    } catch {}
    return ''
  }

  /** 给自动命中的官方适配器补上该路由自己的 apiKeyEnv 凭据引用（优先于适配器默认 env 名）。 */
  function wrapAutoAdapter (ad, extra = {}) {
    return {
      id: ad.id + ':auto',
      refs: (cfg, route) => {
        const list = typeof ad.refs === 'function' ? [...ad.refs(cfg, route)] : []
        if (extra.apiKeyEnv && !list.includes(extra.apiKeyEnv)) list.unshift(extra.apiKeyEnv)
        return list
      },
      read: (env) => {
        if (!extra.kind) return ad.read(env)
        const cfg = env.config || {}
        const cur = (cfg[extra.kind] && cfg[extra.kind][env.route]) || {}
        const next = { ...cur, baseUrl: extra.baseUrl }
        if (extra.apiKeyEnv && !next.keyRef) next.keyRef = extra.apiKeyEnv
        return ad.read({ ...env, config: { ...cfg, [extra.kind]: { ...(cfg[extra.kind] || {}), [env.route]: next } } })
      },
    }
  }

  /** 没配 newApi/sub2api/customQuota 时，按 provider 的 baseURL 自动选适配器（结果缓存）。 */
  async function autoAdapterFor (route) {
    const hit = autoState.detected.get(route)
    if (hit && Date.now() - hit.at < (hit.adapter ? 600000 : 45000)) return hit.adapter
    let adapter = null
    try {
      const prof = readProviderProfiles().get(route)
      const norm = prof ? autoBaseUrl(prof.baseUrl) : null
      if (norm) {
        const pseudo = matchAutoHost(norm.host)
        if (pseudo) {
          const base = adapterFor(pseudo, config)
          if (base) adapter = wrapAutoAdapter(base, { apiKeyEnv: prof.apiKeyEnv })
        }
        if (!adapter) {
          // new-api / one-api：公开 /api/status 指纹（quota_per_unit / system_name + version）
          try {
            const r = await fetchT(norm.base + '/api/status', { headers: { accept: 'application/json' } }, 4000)
            if (r.ok) {
              const j = await r.json().catch(() => null)
              if (looksLikeNewApiStatus(j)) {
                adapter = wrapAutoAdapter(newApi, { kind: 'newApi', baseUrl: norm.base, apiKeyEnv: prof.apiKeyEnv })
              }
            }
          } catch {}
        }
        if (!adapter) {
          // sub2api：带 Key 探一次 /v1/usage，看响应形状
          const key = await resolveProbeKey(route, prof)
          if (key) {
            try {
              const r = await fetchT(norm.base + '/v1/usage', { headers: { authorization: 'Bearer ' + key, accept: 'application/json' } }, 4000)
              if (r.ok) {
                const j = await r.json().catch(() => null)
                if (looksLikeSub2apiUsage(j)) {
                  adapter = wrapAutoAdapter(sub2api, { kind: 'sub2api', baseUrl: norm.base, apiKeyEnv: prof.apiKeyEnv })
                }
              }
            } catch {}
          }
        }
      }
    } catch {}
    autoState.detected.set(route, { at: Date.now(), adapter })
    return adapter
  }

  function startFetch(ad, routeId, c) {
    c.hydrated = false
    const refs = ad.refs(config, routeId)
    const env = {
      ctx: quotaScope,
      credentials: quotaScope ? quotaScope.credentials : undefined,
      getAccount,
      config,
      route: routeId,
      refs,
    }
    const p = (async () => {
      try {
        const d = await ad.read(env)
        d.route = routeId
        d.adapter = ad.id
        if (!d.credential) d.credential = { refs, configured: true }
        d.lastSuccessAt = Date.now()
        d.nextRetryAt = 0
        try { ledger.observe(routeId, d) } catch {}
        c.data = d
        c.lastAttempt = Date.now()
        c.backoffUntil = 0
        c.lastBackoff = 0
        schedulePersistLastGood()
      } catch (e) {
        c.lastAttempt = Date.now()
        c.lastBackoff = c.lastBackoff ? Math.min(300000, c.lastBackoff * 2) : 60000
        c.backoffUntil = Date.now() + c.lastBackoff
        const kind = classifyUsageError(e)
        const error = { code: 'model-usage/fetch-failed', kind, message: safeMsg(e) }
        c.data = c.data
          ? { ...c.data, status: 'stale', stale: true, error, nextRetryAt: c.backoffUntil }
          : { route: routeId, adapter: ad.id, status: 'error', error, nextRetryAt: c.backoffUntil }
        logThrottled('fetch:' + routeId, 'warn', `额度刷新失败 ${routeId} [${kind}]：${error.message}（${Math.round(c.lastBackoff / 1000)}s 后重试）`)
        schedulePersistLastGood()
      } finally {
        c.inflight = null
      }
      return c.data
    })()
    c.inflight = p
    return p
  }

  async function getUsage(ad, routeId, force) {
    let c = state.cache.get(routeId)
    if (!c) {
      c = { inflight: null, lastAttempt: 0, backoffUntil: 0, lastBackoff: 0, data: null }
      state.cache.set(routeId, c)
    }
    if (c.inflight) return c.inflight
    const ttl = config.refreshSeconds * 1000
    const now = Date.now()
    if (!force && c.data && now - c.lastAttempt < ttl) return c.data
    if (!force && c.hydrated && c.data) {
      // 冷启动：先返回落盘的 stale 数据，同时后台刷新（inflight 会被下一次 polling 等到）
      void startFetch(ad, routeId, c).catch(() => {})
      return staleView(c)
    }
    if (!force && now < c.backoffUntil && c.data) return staleView(c)
    return startFetch(ad, routeId, c)
  }

  async function triggerFetch(routeId) {
    const ad = adapterFor(routeId, config) || await autoAdapterFor(routeId)
    if (!ad) return
    getUsage(ad, routeId, true).catch(() => {})
  }

  /** 设置页「测试连接」：对每个 route 强制跑一次适配器（绕过 TTL/退避），返回耗时与失败原因。 */
  async function diagnoseRoutes (payload) {
    const only = payload && typeof payload.route === 'string' ? payload.route : ''
    const routes = await listRoutes()
    const results = []
    for (const r of routes) {
      if (only && r.id !== only) continue
      const ad = adapterFor(r.id, config) || await autoAdapterFor(r.id)
      if (!ad) {
        results.push({ route: r.id, displayName: prettyName(r), adapter: 'none', status: 'idle', ok: false, elapsedMs: 0 })
        continue
      }
      const t0 = Date.now()
      let usage
      try {
        usage = await getUsage(ad, r.id, true)
      } catch (e) {
        usage = { status: 'error', error: { code: 'model-usage/fetch-failed', kind: classifyUsageError(e), message: safeMsg(e) } }
      }
      const err = usage.error || null
      results.push({
        route: r.id,
        displayName: prettyName(r),
        adapter: ad.id,
        status: usage.status,
        ok: usage.status === 'ok',
        kind: err ? (err.kind || classifyUsageError(err)) : '',
        message: err ? String(err.message || '').slice(0, 200) : '',
        elapsedMs: Date.now() - t0,
        fetchedAt: usage.fetchedAt || 0,
      })
    }
    return { checkedAt: Date.now(), results }
  }

  async function buildSnapshot(force) {
    const routes = await listRoutes()
    const providers = []
    for (const r of routes) {
      const base = { route: r.id, displayName: prettyName(r) }
      try {
        const cq = config.customQuota && config.customQuota[r.id]
        const slug = validLogoSlug(cq && cq.logo)
        if (slug) base.logoSlug = slug
      } catch {}
      const ad = adapterFor(r.id, config) || await autoAdapterFor(r.id)
      if (!ad) {
        providers.push({ ...base, adapter: 'none', status: 'idle' })
        continue
      }
      const usage = await getUsage(ad, r.id, force)
      providers.push({ ...base, ...usage })
    }
    return { generatedAt: Date.now(), refreshSeconds: config.refreshSeconds, providers }
  }

  function publicConfig() {
    return {
      refreshSeconds: config.refreshSeconds,
      entries: {
        footer: !!config.footer,
        headerIcon: !!config.headerIcon,
        bottomBar: !!config.bottomBar,
      },
    }
  }

  async function handleRpc(endpoint, payload) {
    switch (endpoint) {
      case 'snapshot':
        return ok(await buildSnapshot(!!(payload && payload.refresh)))
      case 'session-provider': {
        // 带 sessionId → 该会话当前 provider；不带 → 全局最近活跃的 provider（侧边栏「当前供应商」）
        const sid = payload && payload.sessionId
        if (sid) return ok({ route: state.sessionProviders.get(sid) || null })
        return ok({ route: (state.lastActive && state.lastActive.route) || null })
      }
      case 'diagnose':
        return ok(await diagnoseRoutes(payload || {}))
      case 'config':
        return ok(publicConfig())
      case 'stats':
        return ok(ledger.stats({ days: payload && payload.days }))
      case 'update-check':
        return ok(await checkUpdate(!!(payload && payload.force)))
      default:
        return fail('model-usage/unknown-endpoint', 'unknown endpoint: ' + String(endpoint))
    }
  }

  // ---- 账本：加载 + 退出前落盘
  ctx.effect(() => {
    Promise.resolve(ledger.ready())
      .then(() => ledger.backfill())
      .catch(() => {})
    return () => {
      try { persistLastGoodNow() } catch {}
      ledger.flush().catch(() => {})
    }
  }, 'dmu: ledger lifecycle')

  // ---- 会话事件：跟踪每个会话当前 provider + 模型调用后尽快刷新对应额度
  ctx.effect(() => ctx.on('session/event', (session, event) => {
    try {
      const sid = session && session.id
      const type = event && event.type
      const d = event && event.data
      if (!sid || !d) return
      if (type === 'step/start') {
        state.pendingRequest.set(sid, { t: (event && event.time) || Date.now() })
        return
      }
      if (type === 'request/context' && d.provider) {
        state.sessionProviders.set(sid, d.provider)
        state.lastActive = { route: d.provider, ts: Date.now() }
        return
      }
      if (type === 'assistant/message' && d.message && d.message.source && d.message.source.provider) {
        const prov = d.message.source.provider
        const model = d.message.source.model || ''
        state.sessionProviders.set(sid, prov)
        state.lastActive = { route: prov, ts: Date.now() }
        const u = d.usage
        if (u && typeof u === 'object') {
          try {
            const pending = state.pendingRequest.get(sid)
            state.pendingRequest.delete(sid)
            const tMsg = (event && event.time) || Date.now()
            const stream = Array.isArray(d.stream) ? d.stream : []
            const firstTime = stream.length && Number.isFinite(stream[0].time) ? stream[0].time : null
            const ttftMs = pending && firstTime && firstTime >= pending.t ? firstTime - pending.t : null
            const durationMs = pending ? Math.max(0, tMsg - pending.t) : null
            ledger.record(prov, model, {
              input: u.inputTokens,
              cacheRead: u.cacheReadTokens,
              cacheWrite: u.cacheWriteTokens,
              output: u.outputTokens,
            }, { time: tMsg, durationMs, ttftMs })
          } catch {}
        }
        if (state.cache.has(prov)) {
          const c = state.cache.get(prov)
          if (Date.now() - c.lastAttempt > 15000) triggerFetch(prov)
        }
      }
    } catch {}
  }), 'dmu: session events')

  // ---- 额度面（需要 llm + credentials）
  ctx.inject(['llm', 'credentials'], (scope) => {
    quotaScope = scope
    listRoutes = async () => {
      try {
        const llm = scope.llm
        return (llm && typeof llm.listProviders === 'function' ? llm.listProviders() : [])
          .map((p) => ({ id: p.id, name: p.name }))
      } catch {
        return []
      }
    }
    scope.effect(() => scope.on('llm/adapters-updated', () => {
      for (const c of state.cache.values()) c.lastAttempt = 0
      autoState.profilesAt = 0
      autoState.detected.clear()
    }), 'dmu: adapters-updated')
  })

  // ---- 前端路由（connection.admit 认证围栏 + webServer 注册）
  ctx.inject(['connection', 'webServer'], (scope) => {
    scope.effect(() => scope.webServer.register({
      kind: 'prefix',
      path: '/model-usage',
      auth: 'required',
      handler: async (req, res) => {
        // 0.3.0 起 register({ auth: 'required' }) 在分发前把关，connection.admit 在
        // 该版本会因注入作用域缺 connection.authentication 抛错；旧版仍靠它兜住。
        let admission = null
        try { admission = scope.connection.admit(req) } catch (error) { admission = admitFallback(error) }
        if (admission && 'rejection' in admission) {
          res.writeHead(admission.rejection)
          res.end(admission.rejection === 401 ? 'unauthorized' : 'forbidden')
          return
        }
        const json = (code, obj) => {
          res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
          res.end(JSON.stringify(obj))
        }
        try {
          // 官方品牌 Logo 静态资产：GET /model-usage/logo/<slug>.svg
          if (req.method === 'GET') {
            const pn = (req.url || '').split('?')[0]
            const m = /^\/model-usage\/logo\/([a-z0-9_-]+)\.svg$/.exec(pn)
            if (m) {
              const name = m[1]
              if (!/^[a-z0-9_-]+$/.test(name)) { res.writeHead(404); res.end(); return }
              try {
                const svg = await readFile(join(ASSETS_DIR, name + '.svg'), 'utf8')
                res.writeHead(200, { 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=86400' })
                res.end(svg)
              } catch {
                // 用户自定义供应商 logo：$DSH_HOME/model-usage/logos/<slug>.svg
                try {
                  const svg = await readFile(join(userLogosDir(), name + '.svg'), 'utf8')
                  res.writeHead(200, { 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=3600' })
                  res.end(svg)
                } catch {
                  res.writeHead(404); res.end()
                }
              }
              return
            }
          }
          if (req.method !== 'POST') {
            json(405, fail('model-usage/method', 'POST only'))
            return
          }
          const body = await readBody(req, 1 << 20)
          let parsed = {}
          try { parsed = JSON.parse(body || '{}') } catch { json(400, fail('model-usage/bad-request', 'body is not JSON')); return }
          const result = await handleRpc(String(parsed.endpoint || ''), parsed.payload)
          json(200, result)
        } catch (e) {
          json(200, fail('model-usage/internal', safeMsg(e)))
        }
      },
    }), 'dmu: route')
  })
}

function readBody(req, cap) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > cap) {
        reject(new Error('body too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}
