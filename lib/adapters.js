// Host 侧额度适配器：deepseek-official / deepseek-account / zai-coding-cn(zai)
// 设计约束：只请求写死的白名单域名；凭据只在 Host 内存中出现；错误 message 脱敏。

export function err(code, message) {
  const e = new Error(message)
  e.code = code
  return e
}

export function safeMsg(e) {
  return String((e && e.message) || e)
    .replace(/(sk-|Bearer\s+)[A-Za-z0-9._-]+/gi, '$1***')
    .slice(0, 200)
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export function clampPct(v) {
  const n = Number(v)
  if (!Number.isFinite(n)) return 0
  return Math.max(0, Math.min(100, n))
}

/** 业务层错误提炼：有些接口（智谱）key 不对也返回 HTTP 200，真问题在 body 的 code/msg */
export function bizError(d) {
  if (!d || typeof d !== 'object') return ''
  if (d.success === false || d.ok === false) {
    return String(d.msg || d.message || d.error || 'success=false').slice(0, 160)
  }
  const c = Number(d.code)
  if (Number.isFinite(c) && c !== 0 && c !== 200 && d.msg) return String(d.msg).slice(0, 160)
  if (typeof d.error === 'string' && d.error) return d.error.slice(0, 160)
  return ''
}

const MAX_RESPONSE_BYTES = 512 * 1024

/**
 * 带超时的 fetch；网络层失败重试一次（undici 偶发 IPv6 优先导致 open.bigmodel.cn 连不上）。
 * 加固：不跟随重定向（redirect: 'error'）、响应体上限 512 KiB（超过即取消并抛 shape 错误）、
 * 非法 JSON 在 .json() 时抛 model-usage/shape。返回 { ok, status, json }（调用方只用到这三样）。
 */
export async function fetchT(url, init, ms) {
  const doFetch = async () => {
    const ctl = new AbortController()
    const t = setTimeout(() => ctl.abort(), ms || 10000)
    try {
      let res
      try {
        res = await fetch(url, { redirect: 'error', ...init, signal: ctl.signal })
      } catch (error) {
        if (/redirect/i.test(String(error && error.message))) throw err('model-usage/redirect', 'HTTP 重定向被拒绝（不跟随重定向）')
        throw error
      }
      if (!res.ok || !res.body) {
        try { await res.body?.cancel?.() } catch {}
        return { ok: res.ok, status: res.status, json: async () => null }
      }
      const reader = res.body.getReader()
      const chunks = []
      let total = 0
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        total += value.byteLength
        if (total > MAX_RESPONSE_BYTES) {
          try { await reader.cancel() } catch {}
          throw err('model-usage/shape', '响应超过 512 KiB 上限')
        }
        chunks.push(Buffer.from(value))
      }
      const text = Buffer.concat(chunks, total).toString('utf8')
      let body = null
      let parseFailed = false
      try { body = JSON.parse(text) } catch { parseFailed = true }
      return {
        ok: res.ok,
        status: res.status,
        json: async () => {
          if (parseFailed) throw err('model-usage/shape', '响应不是合法 JSON')
          return body
        },
      }
    } finally {
      clearTimeout(t)
    }
  }
  try {
    return await doFetch()
  } catch (e) {
    // 本地判定的协议/形状错误不重试（重试只会再打一次同一响应）
    if (e && typeof e.code === 'string' && e.code.startsWith('model-usage/') && e.code !== 'model-usage/timeout') throw e
    await sleep(400)
    return await doFetch()
  }
}

/** 按顺序解析凭据 ref：优先注入作用域的 credentials 服务，再回退环境变量 */
function routeKeyRef(route) {
  const base = String(route || '').toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '')
  return base ? base + '_API_KEY' : null
}

export async function resolveKey(env) {
  const cred = env.credentials
  // 适配器声明的 ref（customQuota.keyRef / credentials[route] / 内置适配器）优先；
  // 路由派生的引用（opencode-go → OPENCODE_GO_API_KEY）只作兜底，不能覆盖显式配置。
  const refs = [...(env.refs || [])]
  const derived = routeKeyRef(env.route)
  if (derived && !refs.includes(derived)) refs.push(derived)
  for (const ref of refs) {
    if (!ref) continue
    if (cred && typeof cred.resolve === 'function') {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const hit = await cred.resolve(ref)
          if (hit && hit.value) return hit.value
          break
        } catch (e) {
          if (attempt === 0) {
            await sleep(700)
            continue
          }
        }
      }
    }
    if (process.env[ref]) return process.env[ref]
  }
  return null
}

export function safeGet(ctx, name) {
  try {
    return typeof ctx.get === 'function' ? ctx.get(name) : null
  } catch {
    return null
  }
}

/** GLM data.limits[] 按 type+unit 选窗口条目（数组顺序不保证，不能按下标） */
export function pickWindow(limits, unit) {
  if (!Array.isArray(limits)) return null
  for (const it of limits) {
    if (!it || typeof it !== 'object') continue
    const type = String(it.type || '')
    if (type !== 'TOKENS_LIMIT' && type !== 'CREDIT_LIMIT') continue
    if (Number(it.unit) !== unit) continue
    return it
  }
  return null
}

// ---------------------------------------------------------------- adapters

const deepseekBalance = {
  id: 'deepseek-balance',
  refs: (cfg, route) => [cfg.credentials[route] || 'DEEPSEEK_API_KEY'],
  async read(env) {
    const key = await resolveKey(env)
    if (!key) {
      return { status: 'needs-credential', credential: { refs: env.refs, configured: false } }
    }
    const custom = process.env.DEEPSEEK_BASE_URL
    if (custom) {
      try {
        if (new URL(custom).host !== 'api.deepseek.com') {
          return {
            status: 'unsupported',
            credential: { refs: env.refs, configured: true },
            error: { code: 'model-usage/custom-endpoint', message: 'DEEPSEEK_BASE_URL 指向自定义网关，该端点没有余额接口' },
          }
        }
      } catch {}
    }
    const res = await fetchT('https://api.deepseek.com/user/balance', {
      headers: { authorization: 'Bearer ' + key },
    }, 10000)
    if (res.status === 401 || res.status === 403) throw err('model-usage/unauthorized', 'HTTP ' + res.status + '（API key 无效或过期）')
    if (!res.ok) throw err('model-usage/http', 'HTTP ' + res.status)
    const data = await res.json()
    const biz = bizError(data)
    if (biz) return { status: 'error', error: { code: 'model-usage/biz', message: biz } }
    const infos = Array.isArray(data && data.balance_infos) ? data.balance_infos : []
    const pick = infos.find((i) => i && i.currency === 'CNY') || infos[0]
    if (!pick) {
      return { status: 'unsupported', error: { code: 'model-usage/empty', message: '余额响应缺少 balance_infos 字段' } }
    }
    return {
      status: 'ok',
      fetchedAt: Date.now(),
      credential: { refs: env.refs, configured: true },
      balance: {
        currency: String(pick.currency || 'CNY').toUpperCase(),
        total: String(pick.total_balance ?? ''),
        granted: String(pick.granted_balance ?? '0'),
        toppedUp: String(pick.topped_up_balance ?? '0'),
        available: data.is_available !== false,
      },
    }
  },
}

const deepseekAccount = {
  id: 'deepseek-account',
  refs: () => [],
  async read(env) {
    const acct = env.getAccount ? env.getAccount() : null
    if (!acct || typeof acct.getBalance !== 'function') {
      return { status: 'unsupported', error: { code: 'model-usage/no-service', message: '当前 DSH 没有账号余额服务' } }
    }
    const meta = {
      version: String(process.env.DSH_CLIENT_VERSION || process.env.DSH_VERSION || 'unknown'),
      locale: 'zh_CN',
      timezoneOffsetSeconds: -new Date().getTimezoneOffset() * 60,
    }
    const res = await Promise.race([
      acct.getBalance(meta).catch(() => null),
      new Promise((r) => setTimeout(() => r('timeout'), 15000)),
    ])
    if (res === 'timeout') throw err('model-usage/timeout', '账号余额请求超时（15s）')
    if (!res) return { status: 'needs-signin' }
    if (res.status !== 'ready') {
      return { status: 'error', error: { code: 'model-usage/account', message: '账号余额接口未就绪（' + String(res.status || 'unknown') + '）' } }
    }
    const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null }
    const usable = (list) => (Array.isArray(list) ? list : [])
      .map((w) => ({ cur: String((w && w.currency) || 'CNY').toUpperCase(), v: num(w && w.balance) }))
      .filter((w) => w.v !== null)
    const recharge = usable(res.value)
    const bonus = usable(res.bonusWallets)
    const all = recharge.concat(bonus)
    if (!all.length) {
      return { status: 'unsupported', error: { code: 'model-usage/empty', message: '账号没有可用的余额钱包' } }
    }
    const nonzero = all.filter((w) => w.v > 0)
    const cur = ((nonzero.find((w) => w.cur === 'CNY') || nonzero[0] || all.find((w) => w.cur === 'CNY') || all[0])).cur
    const sum = (l) => l.filter((w) => w.cur === cur).reduce((s, w) => s + w.v, 0)
    const fmt = (n) => n.toFixed(2)
    return {
      status: 'ok',
      fetchedAt: Date.now(),
      credential: { refs: [], configured: true },
      balance: {
        currency: cur,
        total: fmt(sum(recharge) + sum(bonus)),
        granted: fmt(sum(bonus)),
        toppedUp: fmt(sum(recharge)),
        available: true,
      },
    }
  },
}

const glmCoding = {
  id: 'glm-coding',
  refs: (cfg, route) => [cfg.credentials[route] || (route === 'zai' ? 'ZAI_API_KEY' : 'ZAI_CODING_CN_API_KEY')],
  async read(env) {
    const key = await resolveKey(env)
    if (!key) {
      return { status: 'needs-credential', credential: { refs: env.refs, configured: false } }
    }
    const host = env.route === 'zai' ? 'https://api.z.ai' : 'https://open.bigmodel.cn'
    const g = (env.config && env.config.glm) || {}
    const qs = []
    if (g.planType) qs.push('type=' + encodeURIComponent(String(g.planType)))
    const url = host + '/api/monitor/usage/quota/limit' + (qs.length ? '?' + qs.join('&') : '')
    const headers = {
      authorization: key,
      accept: 'application/json',
    }
    if (g.organization) headers['bigmodel-organization'] = String(g.organization)
    if (g.project) headers['bigmodel-project'] = String(g.project)
    let res = await fetchT(url, { headers }, 10000)
    if (res.status === 401) {
      const retry = { ...headers, authorization: 'Bearer ' + key }
      res = await fetchT(url, { headers: retry }, 10000)
    }
    if (res.status === 401 || res.status === 403) {
      throw err('model-usage/unauthorized', 'HTTP ' + res.status + '（key 无效或过期）')
    }
    if (!res.ok) throw err('model-usage/http', 'HTTP ' + res.status)
    const data = await res.json()
    const biz = bizError(data)
    if (biz) {
      const unsupported = /coding plan/i.test(biz)
      return {
        status: unsupported ? 'unsupported' : 'error',
        error: { code: 'model-usage/biz', message: unsupported ? biz + '（该 key 可能不是 Coding Plan 订阅账号）' : biz },
      }
    }
    const d = data && data.data
    const limits = d && Array.isArray(d.limits) ? d.limits : null
    if (!limits) {
      return { status: 'unsupported', error: { code: 'model-usage/shape', message: '响应缺少 data.limits 字段（接口可能改版）' } }
    }
    const windows = []
    for (const [k, label, unit] of [['rolling', '5h', 3], ['weekly', '周', 6]]) {
      const it = pickWindow(limits, unit)
      if (!it) continue
      windows.push({
        key: k,
        label,
        usedPct: clampPct(it.percentage),
        resetAt: Number(it.nextResetTime) || null,
      })
    }
    // 每月 MCP/工具调用次数限额：type=TIME_LIMIT, unit=5（月），usage=总量，remaining=剩余次数
    const timeLimit = limits.find((it) => it && String(it.type) === 'TIME_LIMIT' && Number(it.unit) === 5)
    if (timeLimit) {
      const limit = Number(timeLimit.usage)
      const remaining = Number(timeLimit.remaining)
      const pctRaw = Number(timeLimit.percentage)
      const usedPct = Number.isFinite(pctRaw) && timeLimit.percentage != null
        ? pctRaw
        : (Number.isFinite(limit) && limit > 0 && Number.isFinite(remaining) ? (1 - remaining / limit) * 100 : 0)
      windows.push({
        key: 'mcp',
        label: 'MCP',
        usedPct: clampPct(usedPct),
        resetAt: Number(timeLimit.nextResetTime) || null,
        countBased: true,
        limit: Number.isFinite(limit) ? limit : null,
        remaining: Number.isFinite(remaining) ? remaining : null,
        details: Array.isArray(timeLimit.usageDetails)
          ? timeLimit.usageDetails.map((it) => ({ code: String(it && it.modelCode || ''), usage: Number(it && it.usage) || 0 }))
          : null,
      })
    }
    if (!windows.length) {
      const types = limits.map((l) => (l && l.type) + '/' + (l && l.unit)).join(', ')
      return {
        status: 'unsupported',
        error: { code: 'model-usage/shape', message: 'data.limits 中未找到 5h/周窗口条目（got: ' + types + '）' },
      }
    }
    return {
      status: 'ok',
      fetchedAt: Date.now(),
      credential: { refs: env.refs, configured: true },
      plan: typeof d.level === 'string' ? d.level : '',
      windows,
    }
  },
}

function dotPath(obj, path) {
  let cur = obj
  for (const part of String(path || '').split('.')) {
    if (cur == null) return undefined
    cur = cur[part]
  }
  return cur
}
/**
 * 从响应里取余额。两种写法：
 *  1. 点路径直达数值（旧）：`{ path: 'data.balance', currencyPath?: 'data.currency', currency?: 'CNY' }`
 *  2. 数组按币种挑（新）：`{ path: 'balance_infos', itemValuePath: 'total_balance',
 *     itemCurrencyPath: 'currency', currency: 'CNY' }` —— 元素顺序变化时仍取到同一币种。
 * @returns {{ total: number, currency: string } | null}
 */
/** 数值缩放：`scale` 缺省 1；非法值忽略。 */
function scaled(value, scale) {
  if (value == null) return null
  const k = num(scale)
  return k == null ? value : value * k
}

/** 展示标签：`label` 可选，缺省由客户端显示「余额」。 */
function labelOf(cfg) {
  return typeof cfg.label === 'string' && cfg.label.trim() ? cfg.label.trim() : undefined
}

export function pickCustomBalance(body, cfg) {
  if (!cfg) return null
  const itemValuePath = cfg.itemValuePath
  if (itemValuePath) {
    const list = dotPath(body, cfg.path)
    const rows = Array.isArray(list) ? list : []
    const currencyPath = cfg.itemCurrencyPath || 'currency'
    const want = cfg.currency ? String(cfg.currency).toUpperCase() : ''
    const row = want
      ? rows.find((it) => String(dotPath(it, currencyPath) || '').toUpperCase() === want)
      : rows[0]
    if (!row) return null
    const total = scaled(num(dotPath(row, itemValuePath)), cfg.scale)
    if (total == null) return null
    return { total, currency: String(dotPath(row, currencyPath) || cfg.currency || 'USD'), label: labelOf(cfg) }
  }
  if (!cfg.path) return null
  const total = scaled(num(dotPath(body, cfg.path)), cfg.scale)
  if (total == null) return null
  const currency = cfg.currencyPath
    ? String(dotPath(body, cfg.currencyPath) || cfg.currency || 'USD')
    : (cfg.currency || 'USD')
  return { total, currency, label: labelOf(cfg) }
}

function num(v) {
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

// Kimi Coding Plan（会员套餐）：GET https://api.kimi.com/coding/v1/usages
// 实测 schema（社区代码对线上接口验证 2026-07）：
//   usage:{limit,used,remaining,resetTime}  → 周窗口
//   limits:[{window:{duration,timeUnit},detail:{limit,used,resetTime}}] → 滚动窗口（300 分钟=5h）
const kimiCoding = {
  id: 'kimi-coding',
  refs: (cfg, route) => [cfg.credentials[route] || 'KIMI_CODING_API_KEY', 'KIMI_API_KEY', 'MOONSHOT_API_KEY'],
  async read(env) {
    const key = await resolveKey(env)
    if (!key) return { status: 'needs-credential', credential: { refs: env.refs, configured: false } }
    const res = await fetchT('https://api.kimi.com/coding/v1/usages', {
      headers: { authorization: 'Bearer ' + key, accept: 'application/json' },
    }, 10000)
    if (res.status === 401 || res.status === 403) throw err('model-usage/unauthorized', 'HTTP ' + res.status + '（Kimi 凭据无效）')
    if (!res.ok) throw err('model-usage/http', 'HTTP ' + res.status)
    const data = await res.json()
    const windows = []
    const weekly = data && data.usage
    if (weekly) {
      const limit = num(weekly.limit)
      const used = num(weekly.used)
      if (limit && limit > 0 && used != null) {
        windows.push({
          key: 'weekly',
          label: '周',
          usedPct: clampPct((used / limit) * 100),
          resetAt: weekly.resetTime ? Date.parse(weekly.resetTime) || null : null,
        })
      }
    }
    const limits = data && Array.isArray(data.limits) ? data.limits : []
    for (const entry of limits) {
      const detail = (entry && entry.detail) || {}
      const limit = num(detail.limit)
      const used = num(detail.used)
      if (!limit || limit <= 0 || used == null) continue
      const w = (entry.window || {})
      const dur = num(w.duration) || 0
      const unit = String(w.timeUnit || '')
      let label = '滚动窗口'
      if (unit === 'TIME_UNIT_MINUTE' && dur > 0) label = dur % 60 === 0 ? (dur / 60) + 'h' : dur + 'm'
      else if (unit === 'TIME_UNIT_HOUR' && dur > 0) label = dur + 'h'
      else if (unit === 'TIME_UNIT_DAY' && dur > 0) label = dur + 'd'
      windows.push({
        key: dur >= 240 && dur <= 360 ? 'rolling' : 'w' + Math.round(dur) + unit,
        label,
        usedPct: clampPct((used / limit) * 100),
        resetAt: detail.resetTime ? Date.parse(detail.resetTime) || null : null,
      })
    }
    if (!windows.length) {
      return { status: 'unsupported', error: { code: 'model-usage/shape', message: 'Kimi 响应中未找到额度窗口' } }
    }
    const level = data && data.user && data.user.membership && data.user.membership.level
    return {
      status: 'ok',
      fetchedAt: Date.now(),
      credential: { refs: env.refs, configured: true },
      plan: level ? String(level).replace(/^LEVEL_/, '').toLowerCase() : '',
      windows,
    }
  },
}

// OpenRouter 额度：GET https://openrouter.ai/api/v1/credits → data:{total_credits,total_usage}
// 兜底：GET /api/v1/key → data:{limit,usage,limit_remaining}
const openrouter = {
  id: 'openrouter',
  refs: (cfg, route) => [cfg.credentials[route] || 'OPENROUTER_API_KEY'],
  async read(env) {
    const key = await resolveKey(env)
    if (!key) return { status: 'needs-credential', credential: { refs: env.refs, configured: false } }
    const headers = { authorization: 'Bearer ' + key, accept: 'application/json' }
    const res = await fetchT('https://openrouter.ai/api/v1/credits', { headers }, 10000)
    if (res.status === 401 || res.status === 403) throw err('model-usage/unauthorized', 'HTTP ' + res.status + '（OpenRouter 凭据无效）')
    if (res.ok) {
      const body = await res.json()
      const d = (body && body.data) || {}
      const total = num(d.total_credits)
      const used = num(d.total_usage)
      if (total != null && used != null) {
        const remain = Math.max(0, total - used)
        return {
          status: 'ok',
          fetchedAt: Date.now(),
          credential: { refs: env.refs, configured: true },
          balance: {
            currency: 'USD',
            total: (Math.round(remain * 100) / 100).toFixed(2),
            toppedUp: (Math.round(total * 100) / 100).toFixed(2),
            granted: '0.00',
            available: remain > 0,
          },
        }
      }
    }
    const res2 = await fetchT('https://openrouter.ai/api/v1/key', { headers }, 10000)
    if (!res2.ok) throw err('model-usage/http', 'HTTP ' + res2.status)
    const body2 = await res2.json()
    const d2 = (body2 && body2.data) || {}
    const remain2 = num(d2.limit_remaining)
    const limit = num(d2.limit)
    const usage = num(d2.usage) || 0
    if (remain2 == null && limit == null) {
      return { status: 'unsupported', error: { code: 'model-usage/shape', message: 'OpenRouter 未返回额度字段' } }
    }
    const total = remain2 != null ? remain2 : Math.max(0, (limit || 0) - usage)
    return {
      status: 'ok',
      fetchedAt: Date.now(),
      credential: { refs: env.refs, configured: true },
      balance: { currency: 'USD', total: (Math.round(total * 100) / 100).toFixed(2), toppedUp: limit != null ? (Math.round(limit * 100) / 100).toFixed(2) : '', granted: '0.00', available: total > 0 },
    }
  },
}

// OpenCode Go（订阅）：GET https://opencode.ai/zen/go/v1/usage  Bearer
// 响应 { usage: { rolling: { percent, resetsAt }, weekly: {...}, monthly: {...} } }
const opencodeGo = {
  id: 'opencode-go',
  refs: (cfg, route) => [cfg.credentials[route] || 'OPENCODE_API_KEY'],
  async read(env) {
    const key = await resolveKey(env)
    if (!key) return { status: 'needs-credential', credential: { refs: env.refs, configured: false } }
    const res = await fetchT('https://opencode.ai/zen/go/v1/usage', { headers: { authorization: 'Bearer ' + key, accept: 'application/json' } }, 10000)
    if (res.status === 401 || res.status === 403) throw err('model-usage/unauthorized', 'HTTP ' + res.status + '（OpenCode Key 无效）')
    if (!res.ok) throw err('model-usage/http', 'HTTP ' + res.status)
    const data = await res.json()
    const u = (data && data.usage) || {}
    const windows = []
    for (const [key2, label] of [['rolling', '5h'], ['weekly', '周'], ['monthly', '月']]) {
      const it = u[key2]
      if (!it || typeof it !== 'object') continue
      const pct = Number(it.percent)
      if (!Number.isFinite(pct)) continue
      const resetRaw = it.resetsAt
      const resetAt = typeof resetRaw === 'string' ? Date.parse(resetRaw) || null : (Number(resetRaw) || null)
      windows.push({ key: key2 === 'rolling' ? 'rolling' : key2 === 'weekly' ? 'weekly' : 'monthly', label, usedPct: clampPct(pct), resetAt })
    }
    if (!windows.length) return { status: 'unsupported', error: { code: 'model-usage/shape', message: 'OpenCode Go 未返回 usage 窗口' } }
    return { status: 'ok', fetchedAt: Date.now(), credential: { refs: env.refs, configured: true }, windows }
  },
}

// Moonshot / Kimi 平台余额：GET https://api.moonshot.{cn,ai}/v1/users/me/balance  Bearer
// 响应 { data: { available_balance, voucher_balance, cash_balance } }
const moonshotBalance = {
  id: 'moonshot-balance',
  refs: (cfg, route) => [cfg.credentials[route] || (/cn$/.test(route) ? 'MOONSHOT_CN_API_KEY' : 'MOONSHOT_API_KEY'), 'MOONSHOT_API_KEY', 'KIMI_API_KEY', 'MOONSHOT_CN_API_KEY'],
  async read(env) {
    const key = await resolveKey(env)
    if (!key) return { status: 'needs-credential', credential: { refs: env.refs, configured: false } }
    const cn = /cn$/.test(env.route || '')
    const host = cn ? 'https://api.moonshot.cn' : 'https://api.moonshot.ai'
    const res = await fetchT(host + '/v1/users/me/balance', { headers: { authorization: 'Bearer ' + key, accept: 'application/json' } }, 10000)
    if (res.status === 401 || res.status === 403) throw err('model-usage/unauthorized', 'HTTP ' + res.status + '（Moonshot Key 无效）')
    if (!res.ok) throw err('model-usage/http', 'HTTP ' + res.status)
    const body = await res.json()
    const d = (body && body.data) || body || {}
    const pick = (k) => { const v = Number(d[k]); return Number.isFinite(v) ? v : null }
    const available = pick('available_balance')
    if (available == null) return { status: 'unsupported', error: { code: 'model-usage/shape', message: 'Moonshot 未返回 available_balance' } }
    const cash = pick('cash_balance')
    const voucher = pick('voucher_balance')
    const cur = cn ? 'CNY' : 'USD'
    return {
      status: 'ok',
      fetchedAt: Date.now(),
      credential: { refs: env.refs, configured: true },
      balance: {
        currency: cur,
        total: available.toFixed(2),
        toppedUp: cash != null ? cash.toFixed(2) : '',
        granted: voucher != null ? voucher.toFixed(2) : '',
        available: available > 0,
      },
    }
  },
}

// MiniMax Token Plan：GET {api.minimax.io|api.minimaxi.com}/v1/token_plan/remains  Bearer
// 响应 model_remains[] / models[]：current_interval_remaining_percent、current_weekly_remaining_percent、
// remains_time（毫秒）、weekly_remains_time、end_time / weekly_end_time
const minimaxPlan = {
  id: 'minimax-plan',
  refs: (cfg, route) => [cfg.credentials[route] || (/cn$/.test(route) ? 'MINIMAX_CN_API_KEY' : 'MINIMAX_API_KEY')],
  async read(env) {
    const key = await resolveKey(env)
    if (!key) return { status: 'needs-credential', credential: { refs: env.refs, configured: false } }
    const cn = /cn$/.test(env.route || '')
    const url = cn ? 'https://api.minimaxi.com/v1/token_plan/remains' : 'https://api.minimax.io/v1/token_plan/remains'
    const res = await fetchT(url, { headers: { authorization: 'Bearer ' + key, accept: 'application/json' } }, 10000)
    if (res.status === 401 || res.status === 403) throw err('model-usage/unauthorized', 'HTTP ' + res.status + '（需要 MiniMax 订阅 Key，不是按量付费 Key）')
    if (!res.ok) throw err('model-usage/http', 'HTTP ' + res.status)
    const body = await res.json()
    const base = (body && body.base_resp) || {}
    if (Number(base.status_code) && Number(base.status_code) !== 0) {
      return { status: 'unsupported', error: { code: 'model-usage/biz', message: String(base.status_msg || base.status_code) } }
    }
    const rows = [body.model_remains, body.models, body.data, body.data && body.data.model_remains].find((x) => Array.isArray(x) && x.length)
    if (!rows) return { status: 'unsupported', error: { code: 'model-usage/shape', message: 'MiniMax 未返回 model_remains' } }
    const n = (row, keys) => {
      for (const k of keys) { const v = Number(row[k]); if (Number.isFinite(v)) return v }
      return null
    }
    // 取第一条有配额的行（多模型时展示主模型）
    let picked = null
    for (const row of rows) {
      if (!row || typeof row !== 'object') continue
      const intervalPct = n(row, ['current_interval_remaining_percent', 'interval_remaining_percent', 'current_interval_remain_percent'])
      const weeklyPct = n(row, ['current_weekly_remaining_percent', 'weekly_remaining_percent', 'current_weekly_remain_percent'])
      if (intervalPct == null && weeklyPct == null) continue
      picked = { row, intervalPct, weeklyPct }
      break
    }
    if (!picked) return { status: 'unsupported', error: { code: 'model-usage/shape', message: 'MiniMax 配额字段缺失' } }
    const now = Date.now()
    const remainsToReset = (row, keys) => {
      const ms = n(row, keys)
      return ms == null ? null : now + ms
    }
    const endAt = (row, keys) => {
      const v = n(row, keys)
      if (v == null) return null
      return v < 1e12 ? v * 1000 : v
    }
    const windows = []
    if (picked.intervalPct != null) {
      windows.push({
        key: 'rolling', label: '5h',
        usedPct: clampPct(100 - picked.intervalPct),
        resetAt: endAt(picked.row, ['end_time', 'current_interval_end_time', 'interval_end_time']) || remainsToReset(picked.row, ['remains_time', 'current_interval_remains_time', 'interval_remains_time']),
      })
    }
    if (picked.weeklyPct != null) {
      windows.push({
        key: 'weekly', label: '周',
        usedPct: clampPct(100 - picked.weeklyPct),
        resetAt: endAt(picked.row, ['weekly_end_time', 'current_weekly_end_time']) || remainsToReset(picked.row, ['weekly_remains_time', 'current_weekly_remains_time']),
      })
    }
    const plan = (typeof (picked.row.subscribe_title || picked.row.plan_name || body.plan_name) === 'string') ? String(picked.row.subscribe_title || picked.row.plan_name || body.plan_name) : ''
    return { status: 'ok', fetchedAt: Date.now(), credential: { refs: env.refs, configured: true }, plan, windows }
  },
}

// Xiaomi MiMo 余额：GET https://platform.xiaomimimo.com/api/v1/balance  Bearer
const xiaomiBalance = {
  id: 'xiaomi-balance',
  refs: (cfg, route) => [cfg.credentials[route] || 'XIAOMI_API_KEY'],
  async read(env) {
    const key = await resolveKey(env)
    if (!key) return { status: 'needs-credential', credential: { refs: env.refs, configured: false } }
    const res = await fetchT('https://platform.xiaomimimo.com/api/v1/balance', { headers: { authorization: 'Bearer ' + key, accept: 'application/json' } }, 10000)
    if (res.status === 401 || res.status === 403) throw err('model-usage/unauthorized', 'HTTP ' + res.status + '（Xiaomi Key 无效）')
    if (!res.ok) throw err('model-usage/http', 'HTTP ' + res.status)
    const body = await res.json()
    const d = (body && (body.data || body.result)) || body || {}
    const val = [d.balance, d.remaining, d.available_balance, d.total_balance].map(Number).find((v) => Number.isFinite(v))
    if (val == null) return { status: 'unsupported', error: { code: 'model-usage/shape', message: 'Xiaomi 未返回余额字段' } }
    return {
      status: 'ok',
      fetchedAt: Date.now(),
      credential: { refs: env.refs, configured: true },
      balance: { currency: 'CNY', total: val.toFixed(2), toppedUp: '', granted: '', available: val > 0 },
    }
  },
}

// GitHub Copilot：GET https://api.github.com/copilot_internal/user  Bearer(GitHub token)
// 响应 quota_snapshots: { premium_interactions|chat|completions: { entitlement, remaining, percent_remaining } }
const githubCopilot = {
  id: 'github-copilot',
  refs: (cfg, route) => [cfg.credentials[route] || 'GITHUB_TOKEN', 'GH_TOKEN', 'GITHUB_COPILOT_TOKEN'],
  async read(env) {
    const key = await resolveKey(env)
    if (!key) return { status: 'needs-credential', credential: { refs: env.refs, configured: false } }
    const res = await fetchT('https://api.github.com/copilot_internal/user', {
      headers: { authorization: 'Bearer ' + key, accept: 'application/json', 'user-agent': 'dsh-model-usage' },
    }, 10000)
    if (res.status === 401 || res.status === 403) throw err('model-usage/unauthorized', 'HTTP ' + res.status + '（需要 GitHub Copilot token）')
    if (!res.ok) throw err('model-usage/http', 'HTTP ' + res.status)
    const body = await res.json()
    const snap = body && body.quota_snapshots
    if (!snap || typeof snap !== 'object') return { status: 'unsupported', error: { code: 'model-usage/shape', message: 'Copilot 未返回 quota_snapshots（非 Copilot 账号或接口改版）' } }
    const windows = []
    let resetAt = null
    const qr = Number(body.quota_reset_date)
    if (Number.isFinite(qr)) resetAt = qr < 1e12 ? qr * 1000 : qr
    for (const [key2, label] of [['premium_interactions', 'Premium'], ['chat', 'Chat'], ['completions', '补全']]) {
      const it = snap[key2]
      if (!it || typeof it !== 'object') continue
      const pctRemain = Number(it.percent_remaining)
      const remain = Number(it.remaining)
      const ent = Number(it.entitlement)
      let usedPct = null
      let countBased = false
      let remaining = null
      let limit = null
      if (Number.isFinite(pctRemain)) usedPct = clampPct(100 - pctRemain)
      else if (Number.isFinite(remain) && Number.isFinite(ent) && ent > 0) usedPct = clampPct(((ent - remain) / ent) * 100)
      if (Number.isFinite(remain) && Number.isFinite(ent)) { countBased = true; remaining = remain; limit = ent }
      if (usedPct == null) continue
      windows.push({ key: key2, label, usedPct, resetAt, countBased, remaining, limit })
    }
    if (!windows.length) return { status: 'unsupported', error: { code: 'model-usage/shape', message: 'Copilot 配额为空' } }
    const plan = typeof body.copilot_plan === 'string' ? body.copilot_plan : ''
    return { status: 'ok', fetchedAt: Date.now(), credential: { refs: env.refs, configured: true }, plan, windows }
  },
}

// sub2api 中转站：GET {baseUrl}/v1/usage（Bearer 中转站 Key）
// 两种响应：
//  - 余额模式：{ remaining|balance|available, quota:{used,total}, unit|currency, expires_at }
//  - 限额模式：{ mode:'quota_limited', rate_limits:[{ window:'5h'|'1d'|'7d', limit, used, remaining, reset_at }] }
// 支持「同一中转站多个账号」：每个账号在 DSH 里是独立 provider 路由，各自配置 baseUrl + Key。
/** sub2api /v1/usage 解析（纯函数，单测覆盖） */
export function parseSub2apiUsage(body) {
  const d = (body && body.data && typeof body.data === 'object') ? body.data : (body || {})
  const n = (v) => { const x = Number(v); return Number.isFinite(x) ? x : null }
  const pick = (obj, keys) => { for (const k of keys) { const v = n(obj && obj[k]); if (v != null) return v } return null }
  const parseAt = (v) => { if (v == null) return null; if (typeof v === 'number') return v < 1e12 ? v * 1000 : v; const t = Date.parse(String(v)); return Number.isFinite(t) ? t : null }
  if (d.isValid === false || d.is_active === false || d.active === false) return { kind: 'invalid' }
  const windows = []
  for (const it of Array.isArray(d.rate_limits) ? d.rate_limits : []) {
    if (!it || typeof it !== 'object') continue
    const limit = n(it.limit)
    const used = n(it.used)
    const remaining = n(it.remaining)
    if (!limit || limit <= 0) continue
    let usedPct = used != null ? (used / limit) * 100 : (remaining != null ? (1 - remaining / limit) * 100 : null)
    if (usedPct == null) continue
    const win = String(it.window || '')
    const key = /^5h/i.test(win) ? 'rolling' : /^(1d|24h)/i.test(win) ? 'daily' : /^(7d|1w|week)/i.test(win) ? 'weekly' : 'w' + win
    windows.push({ key, label: win, usedPct: clampPct(usedPct), resetAt: parseAt(it.reset_at || it.resetAt) })
  }
  if (windows.length) return { kind: 'windows', windows }
  const quota = (d.quota && typeof d.quota === 'object') ? d.quota : {}
  const remaining = pick(d, ['remaining', 'balance', 'available']) != null
    ? pick(d, ['remaining', 'balance', 'available'])
    : pick(quota, ['remaining'])
  const total = pick(d, ['total', 'limit']) != null ? pick(d, ['total', 'limit']) : pick(quota, ['total'])
  const used = pick(d, ['used', 'usage', 'consumed', 'total_used']) != null
    ? pick(d, ['used', 'usage', 'consumed', 'total_used'])
    : pick(quota, ['used'])
  if (remaining == null && total == null) return { kind: 'shape' }
  const currency = String(d.unit || d.currency || 'USD').toUpperCase()
  const totalVal = total != null ? total : (remaining != null ? remaining + (used || 0) : 0)
  const balanceVal = remaining != null ? remaining : totalVal
  return {
    kind: 'balance',
    balance: {
      currency,
      total: String(Math.round(balanceVal * 100) / 100),
      toppedUp: '',
      granted: '',
      available: remaining != null ? remaining > 0 : totalVal > 0,
      used: used != null ? String(Math.round(used * 100) / 100) : '',
    },
  }
}

export const sub2api = {
  id: 'sub2api',
  refs: (cfg, route) => {
    const c = (cfg.sub2api && cfg.sub2api[route]) || {}
    return [c.keyRef, (cfg.credentials && cfg.credentials[route]), 'SUB2API_API_KEY', routeKeyRef(route)].filter(Boolean)
  },
  async read(env) {
    const c = (env.config.sub2api && env.config.sub2api[env.route]) || {}
    const rawBase = String(c.baseUrl || c.url || '').trim()
    let base = ''
    try {
      const u = new URL(rawBase)
      if (u.protocol !== 'https:') {
        return { status: 'unsupported', error: { code: 'model-usage/config', message: 'sub2api.baseUrl 必须是 https 地址' } }
      }
      base = u.origin + u.pathname.replace(/\/+$/, '')
    } catch {
      return { status: 'unsupported', error: { code: 'model-usage/config', message: '缺少 sub2api.baseUrl 配置（中转站地址）' } }
    }
    const url = /\/v1\/usage$/.test(base) ? base : base + '/v1/usage'
    const key = await resolveKey(env)
    if (!key) return { status: 'needs-credential', credential: { refs: env.refs, configured: false } }
    const res = await fetchT(url, { headers: { authorization: 'Bearer ' + key, accept: 'application/json' } }, 10000)
    if (res.status === 401 || res.status === 403) throw err('model-usage/unauthorized', 'HTTP ' + res.status + '（sub2api Key 无效）')
    if (!res.ok) throw err('model-usage/http', 'HTTP ' + res.status)
    const body = await res.json()
    const parsed = parseSub2apiUsage(body)
    if (parsed.kind === 'invalid') {
      return { status: 'unsupported', error: { code: 'model-usage/biz', message: '该 sub2api Key 已停用' } }
    }
    if (parsed.kind === 'windows') {
      return { status: 'ok', fetchedAt: Date.now(), credential: { refs: env.refs, configured: true }, windows: parsed.windows }
    }
    if (parsed.kind === 'shape') {
      return { status: 'unsupported', error: { code: 'model-usage/shape', message: 'sub2api 未返回余额或限额字段' } }
    }
    return { status: 'ok', fetchedAt: Date.now(), credential: { refs: env.refs, configured: true }, balance: parsed.balance }
  },
}


// 通用自定义额度：任何供应商都能通过 cordis.patch.yml 的 customQuota 配置接入
// customQuota: { [route]: { url, auth:'bearer'|'raw'|'x-api-key'|'none', keyRef, headers,
//                          balance:{path,currencyPath,currency}, windows:[{key,label,usedPath,limitPath,resetAtPath,resetAtUnit}] } }
const customQuota = {
  id: 'custom-quota',
  refs: (cfg, route) => {
    const c = (cfg.customQuota && cfg.customQuota[route]) || {}
    return [c.keyRef || (cfg.credentials && cfg.credentials[route]) || route.toUpperCase().replace(/[^A-Z0-9]+/g, '_') + '_API_KEY']
  },
  async read(env) {
    const c = (env.config.customQuota && env.config.customQuota[env.route]) || null
    if (!c || !c.url) return { status: 'unsupported', error: { code: 'model-usage/config', message: '缺少 customQuota 配置' } }
    const u = new URL(String(c.url))
    const key = await resolveKey(env)
    const headers = { accept: 'application/json', ...(c.headers || {}) }
    if (key) {
      if (c.auth === 'raw') headers.authorization = key
      else if (c.auth === 'x-api-key') headers['x-api-key'] = key
      else headers.authorization = 'Bearer ' + key
    }
    const res = await fetchT(u.toString(), { headers }, 10000)
    if (res.status === 401 || res.status === 403) throw err('model-usage/unauthorized', 'HTTP ' + res.status)
    if (!res.ok) throw err('model-usage/http', 'HTTP ' + res.status)
    const body = await res.json()
    if (c.balance && (c.balance.path || c.balance.itemValuePath)) {
      const picked = pickCustomBalance(body, c.balance)
      if (!picked) return { status: 'unsupported', error: { code: 'model-usage/shape', message: 'customQuota.balance 未取到数值（检查 path / currency / itemValuePath）' } }
      return {
        status: 'ok',
        fetchedAt: Date.now(),
        credential: { refs: env.refs, configured: true },
        balance: { currency: picked.currency, total: picked.total.toFixed(2), ...(picked.label ? { label: picked.label } : {}), toppedUp: '', granted: '', available: picked.total > 0 },
      }
    }
    if (Array.isArray(c.windows) && c.windows.length) {
      const windows = []
      for (const w of c.windows) {
        const limit = num(dotPath(body, w.limitPath))
        const used = num(dotPath(body, w.usedPath))
        if (!limit || limit <= 0 || used == null) continue
        let resetAt = null
        if (w.resetAtPath) {
          const raw = dotPath(body, w.resetAtPath)
          if (w.resetAtUnit === 'iso' || typeof raw === 'string') resetAt = Date.parse(raw) || null
          else if (w.resetAtUnit === 's') resetAt = Number(raw) * 1000 || null
          else resetAt = Number(raw) || null
        }
        windows.push({ key: w.key || 'w' + windows.length, label: w.label || w.key || '窗口', usedPct: clampPct((used / limit) * 100), resetAt })
      }
      if (!windows.length) return { status: 'unsupported', error: { code: 'model-usage/shape', message: 'customQuota.windows 未取到有效窗口' } }
      return { status: 'ok', fetchedAt: Date.now(), credential: { refs: env.refs, configured: true }, windows }
    }
    return { status: 'unsupported', error: { code: 'model-usage/config', message: 'customQuota 需要 balance 或 windows 配置' } }
  },
}

// new-api（new-api / one-api 衍生网关）：只暴露额度（quota 单位）而非「余额」。
//   GET {base}/api/usage/token/（Bearer Key）→ data.user_quota.{total_used,total_available} / total_used / unlimited_quota
//   GET {base}/api/status                    → data.quota_per_unit（每单位货币多少 quota）/ quota_display_type
// 展示：余额 = 剩余 quota ÷ quota_per_unit，已用 = total_used ÷ quota_per_unit。
/** 解析 new-api /api/status（quota 换算与显示币种） */
export function parseNewApiStatus(body) {
  const d = (body && body.data) || {}
  const n = Number(d.quota_per_unit)
  const perUnit = Number.isFinite(n) && n > 0 ? n : 500000
  const type = String(d.quota_display_type || 'USD').toUpperCase()
  return { perUnit, currency: type === 'TOKENS' ? '' : type }
}

/** 解析 new-api /api/usage/token/ → { used, available }（quota 单位） */
export function parseNewApiUsage(body) {
  const d = body && body.data
  if (!d || typeof d !== 'object') return { kind: 'shape' }
  const num = (v) => { const x = Number(v); return Number.isFinite(x) ? x : null }
  const uq = d.user_quota && typeof d.user_quota === 'object' ? d.user_quota : null
  const used = uq ? num(uq.total_used) : num(d.total_used)
  let available = uq ? num(uq.total_available) : num(d.total_available)
  if (available != null && available < 0) available = null // unlimited_quota 令牌返回负数占位
  if (available == null) {
    const granted = num(d.total_granted)
    if (granted != null && granted > 0) available = Math.max(0, granted - (used || 0))
  }
  if (used == null && available == null) return { kind: 'shape' }
  return { kind: 'ok', used, available, unlimited: d.unlimited_quota === true }
}

function newApiBase(raw) {
  try {
    const u = new URL(String(raw || '').trim())
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
    return (u.origin + u.pathname.replace(/\/+$/, '')).replace(/\/v1$/i, '')
  } catch {
    return null
  }
}

export const newApi = {
  id: 'new-api',
  refs: (cfg, route) => {
    const c = (cfg.newApi && cfg.newApi[route]) || {}
    return [c.keyRef, (cfg.credentials && cfg.credentials[route]), routeKeyRef(route)].filter(Boolean)
  },
  async read(env) {
    const c = (env.config.newApi && env.config.newApi[env.route]) || {}
    const base = newApiBase(c.baseUrl || c.url)
    if (!base) return { status: 'unsupported', error: { code: 'model-usage/config', message: '缺少 newApi.baseUrl（new-api 站点地址，如 http://host:3000）' } }
    const key = await resolveKey(env)
    if (!key) return { status: 'needs-credential', credential: { refs: env.refs, configured: false } }
    const headers = { authorization: 'Bearer ' + key, accept: 'application/json' }
    const res = await fetchT(base + '/api/usage/token/', { headers }, 10000)
    if (res.status === 401 || res.status === 403) throw err('model-usage/unauthorized', 'HTTP ' + res.status + '（new-api Key 无效）')
    if (!res.ok) throw err('model-usage/http', 'HTTP ' + res.status)
    const parsed = parseNewApiUsage(await res.json())
    if (parsed.kind !== 'ok') return { status: 'unsupported', error: { code: 'model-usage/shape', message: 'new-api 未返回额度字段（/api/usage/token/）' } }
    let fmt = { perUnit: 500000, currency: 'USD' }
    try {
      const res2 = await fetchT(base + '/api/status', { headers: { accept: 'application/json' } }, 6000)
      if (res2.ok) fmt = parseNewApiStatus(await res2.json())
    } catch {}
    const amt = (q) => (q == null ? null : Math.round((q / fmt.perUnit) * 100) / 100)
    const usedAmt = amt(parsed.used)
    const availAmt = amt(parsed.available)
    if (availAmt != null) {
      return {
        status: 'ok', fetchedAt: Date.now(), credential: { refs: env.refs, configured: true },
        balance: { currency: fmt.currency, total: availAmt.toFixed(2), used: usedAmt != null ? usedAmt.toFixed(2) : '', toppedUp: '', granted: '', available: availAmt > 0 },
      }
    }
    return {
      status: 'ok', fetchedAt: Date.now(), credential: { refs: env.refs, configured: true },
      balance: { currency: fmt.currency, total: (usedAmt || 0).toFixed(2), labelKey: 'usedBalance', toppedUp: '', granted: '', available: true },
    }
  },
}

export function adapterFor(route, cfg) {
  if (!route) return null
  if (route === 'deepseek-official' || route === 'deepseek') return deepseekBalance
  if (route === 'deepseek-account') return deepseekAccount
  if (route === 'zai-coding-cn' || route === 'zai') return glmCoding
  if (/^openrouter/i.test(route)) return openrouter
  if (/^kimi-coding/i.test(route)) return kimiCoding
  if (/^(moonshot|kimi)/i.test(route)) return moonshotBalance
  if (/^minimax/i.test(route)) return minimaxPlan
  if (/^opencode-go/i.test(route)) return opencodeGo
  if (/^(xiaomi|mimo)/i.test(route)) return xiaomiBalance
  if (/^github-copilot/i.test(route)) return githubCopilot
  if (cfg && cfg.newApi && cfg.newApi[route] && (cfg.newApi[route].baseUrl || cfg.newApi[route].url)) return newApi
  if (cfg && cfg.sub2api && cfg.sub2api[route] && (cfg.sub2api[route].baseUrl || cfg.sub2api[route].url)) return sub2api
  if (cfg && cfg.customQuota && cfg.customQuota[route] && cfg.customQuota[route].url) return customQuota
  return null
}