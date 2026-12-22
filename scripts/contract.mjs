// 契约测试：脱敏 fixtures 驱动真实适配器 read()（不触网）
// 每个适配器至少覆盖：正常响应形状 + 一种失败/改版形态。
// 运行：node scripts/contract.mjs（CI 与 release 门禁都会跑）

const { adapterFor } = await import('../lib/adapters.js')

const calls = []
let routes = {}
const fixtureError = (url) => { const e = new Error('未录制的请求：' + url); e.code = 'model-usage/test-missing-fixture'; return e }
globalThis.fetch = async (url) => {
  const u = String(url)
  calls.push(u)
  const handler = routes[u]
  if (!handler) throw fixtureError(u)
  return handler()
}
const jsonResponse = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
const cred = { resolve: async () => ({ value: 'fixture-key' }) }
function envFor (ad, route, cfg = {}) {
  const config = { credentials: {}, glm: {}, customQuota: {}, sub2api: {}, newApi: {}, ...cfg }
  return { route, config, refs: ad.refs(config, route), credentials: cred, ctx: null, getAccount: undefined }
}
const assert = (cond, msg) => { if (!cond) throw new Error(msg) }
const eq = (a, b, msg = '') => { if (a !== b) throw new Error(`${msg} 期望 ${JSON.stringify(b)}，实际 ${JSON.stringify(a)}`) }
let passed = 0
const failed = []
async function test (name, fn) {
  calls.length = 0
  try {
    await fn()
    passed += 1
    console.log('ok  ' + name)
  } catch (error) {
    failed.push(name)
    console.error('FAIL ' + name + '\n     ' + (error && error.stack ? String(error.message) : String(error)))
  }
}
async function thrownCode (fn) {
  try { await fn() } catch (e) { return e.code }
  return ''
}

// ---------------------------------------------------------------- 官方 / 订阅

await test('deepseek-balance：余额（CNY 优先）', async () => {
  const ad = adapterFor('deepseek-official', {})
  routes = {
    'https://api.deepseek.com/user/balance': () => jsonResponse({
      is_available: true,
      balance_infos: [
        { currency: 'USD', total_balance: '3.00', granted_balance: '0', topped_up_balance: '3.00' },
        { currency: 'CNY', total_balance: '100.00', granted_balance: '10.00', topped_up_balance: '90.00' },
      ],
    }),
  }
  const r = await ad.read(envFor(ad, 'deepseek-official'))
  eq(r.status, 'ok')
  eq(r.balance.currency, 'CNY')
  eq(r.balance.total, '100.00')
  eq(r.balance.granted, '10.00')
  eq(r.balance.toppedUp, '90.00')
  eq(r.balance.available, true)
})

await test('deepseek-balance：401 → unauthorized；缺 balance_infos → unsupported', async () => {
  const ad = adapterFor('deepseek-official', {})
  routes = { 'https://api.deepseek.com/user/balance': () => jsonResponse({}, 401) }
  eq(await thrownCode(() => ad.read(envFor(ad, 'deepseek-official'))), 'model-usage/unauthorized')
  routes = { 'https://api.deepseek.com/user/balance': () => jsonResponse({ is_available: true }) }
  const r = await ad.read(envFor(ad, 'deepseek-official'))
  eq(r.status, 'unsupported')
  eq(r.error.code, 'model-usage/empty')
})

await test('deepseek-account：钱包合计（CNY 优先）', async () => {
  const ad = adapterFor('deepseek-account', {})
  const env = envFor(ad, 'deepseek-account')
  env.getAccount = () => ({
    getBalance: async () => ({
      status: 'ready',
      value: [{ currency: 'CNY', balance: '12.5' }, { currency: 'CNY', balance: '2.5' }, { currency: 'USD', balance: '5' }],
      bonusWallets: [{ currency: 'CNY', balance: '1' }],
    }),
  })
  const r = await ad.read(env)
  eq(r.status, 'ok')
  eq(r.balance.currency, 'CNY')
  eq(r.balance.total, '16.00')
  eq(r.balance.granted, '1.00')
  eq(r.balance.toppedUp, '15.00')
})

await test('deepseek-account：服务缺失 → unsupported；未就绪 → error/account', async () => {
  const ad = adapterFor('deepseek-account', {})
  let r = await ad.read(envFor(ad, 'deepseek-account'))
  eq(r.status, 'unsupported')
  eq(r.error.code, 'model-usage/no-service')
  const env = envFor(ad, 'deepseek-account')
  env.getAccount = () => ({ getBalance: async () => ({ status: 'signed-out' }) })
  r = await ad.read(env)
  eq(r.status, 'error')
  eq(r.error.code, 'model-usage/account')
  env.getAccount = () => ({ getBalance: async () => null })
  r = await ad.read(env)
  eq(r.status, 'needs-signin')
})

await test('glm-coding：5h / 周 / 每月 MCP 三窗口', async () => {
  const ad = adapterFor('zai-coding-cn', {})
  routes = {
    'https://open.bigmodel.cn/api/monitor/usage/quota/limit': () => jsonResponse({
      success: true,
      data: {
        level: 'pro',
        limits: [
          { type: 'TOKENS_LIMIT', unit: 3, percentage: 12.5, nextResetTime: 1790000000000 },
          { type: 'TOKENS_LIMIT', unit: 6, percentage: 30, nextResetTime: 1790000001000 },
          { type: 'TIME_LIMIT', unit: 5, usage: 100, remaining: 80, percentage: 20, nextResetTime: 1790000002000, usageDetails: [{ modelCode: 'glm-5', usage: 20 }] },
        ],
      },
    }),
  }
  const r = await ad.read(envFor(ad, 'zai-coding-cn'))
  eq(r.status, 'ok')
  eq(r.plan, 'pro')
  eq(r.windows.map((w) => w.key).join(','), 'rolling,weekly,mcp')
  eq(r.windows[0].usedPct, 12.5)
  eq(r.windows[1].usedPct, 30)
  eq(r.windows[2].countBased, true)
  eq(r.windows[2].limit, 100)
  eq(r.windows[2].remaining, 80)
})

await test('glm-coding：业务错误 → error/biz；缺 data.limits → unsupported/shape', async () => {
  const ad = adapterFor('zai-coding-cn', {})
  const url = 'https://open.bigmodel.cn/api/monitor/usage/quota/limit'
  routes = { [url]: () => jsonResponse({ success: false, code: 1001, msg: 'invalid api key' }) }
  let r = await ad.read(envFor(ad, 'zai-coding-cn'))
  eq(r.status, 'error')
  eq(r.error.code, 'model-usage/biz')
  routes = { [url]: () => jsonResponse({ success: true, data: {} }) }
  r = await ad.read(envFor(ad, 'zai-coding-cn'))
  eq(r.status, 'unsupported')
  eq(r.error.code, 'model-usage/shape')
})

await test('kimi-coding：周窗口 + 滚动窗口 + 套餐', async () => {
  const ad = adapterFor('kimi-coding', {})
  routes = {
    'https://api.kimi.com/coding/v1/usages': () => jsonResponse({
      usage: { limit: 1000, used: 250, resetTime: '2026-12-23T00:00:00Z' },
      limits: [{ detail: { limit: 50, used: 10, resetTime: '2026-12-22T15:00:00Z' }, window: { duration: 300, timeUnit: 'TIME_UNIT_MINUTE' } }],
      user: { membership: { level: 'LEVEL_PRO' } },
    }),
  }
  const r = await ad.read(envFor(ad, 'kimi-coding'))
  eq(r.status, 'ok')
  eq(r.plan, 'pro')
  eq(r.windows[0].key, 'weekly')
  eq(r.windows[0].usedPct, 25)
  eq(r.windows[1].key, 'rolling')
  eq(r.windows[1].label, '5h')
  eq(r.windows[1].usedPct, 20)
})

await test('kimi-coding：响应无额度窗口 → unsupported/shape', async () => {
  const ad = adapterFor('kimi-coding', {})
  routes = { 'https://api.kimi.com/coding/v1/usages': () => jsonResponse({}) }
  const r = await ad.read(envFor(ad, 'opencode-go', {}) && envFor(ad, 'kimi-coding'))
  eq(r.status, 'unsupported')
  eq(r.error.code, 'model-usage/shape')
})

await test('openrouter：credits 余额；/credits 失败回落 /key', async () => {
  const ad = adapterFor('openrouter', {})
  routes = { 'https://openrouter.ai/api/v1/credits': () => jsonResponse({ data: { total_credits: 100, total_usage: 40 } }) }
  let r = await ad.read(envFor(ad, 'openrouter'))
  eq(r.status, 'ok')
  eq(r.balance.total, '60.00')
  eq(r.balance.toppedUp, '100.00')
  eq(r.balance.available, true)
  routes = {
    'https://openrouter.ai/api/v1/credits': () => jsonResponse({}, 404),
    'https://openrouter.ai/api/v1/key': () => jsonResponse({ data: { limit: 10, usage: 3, limit_remaining: 7 } }),
  }
  r = await ad.read(envFor(ad, 'openrouter'))
  eq(r.status, 'ok')
  eq(r.balance.total, '7.00')
  eq(r.balance.toppedUp, '10.00')
})

await test('openrouter：两接口都无额度字段 → unsupported/shape', async () => {
  const ad = adapterFor('openrouter', {})
  routes = {
    'https://openrouter.ai/api/v1/credits': () => jsonResponse({ data: { total_credits: 'x' } }),
    'https://openrouter.ai/api/v1/key': () => jsonResponse({ data: {} }),
  }
  const r = await ad.read(envFor(ad, 'openrouter'))
  eq(r.status, 'unsupported')
  eq(r.error.code, 'model-usage/shape')
})

await test('opencode-go：rolling / weekly / monthly 三窗口', async () => {
  const ad = adapterFor('opencode-go', {})
  routes = {
    'https://opencode.ai/zen/go/v1/usage': () => jsonResponse({
      usage: {
        rolling: { percent: 40, resetsAt: '2026-12-22T15:00:00Z' },
        weekly: { percent: 20, resetsAt: 1790000000000 },
        monthly: { percent: 5, resetsAt: '2026-12-31T00:00:00Z' },
      },
    }),
  }
  const r = await ad.read(envFor(ad, 'opencode-go'))
  eq(r.status, 'ok')
  eq(r.windows.map((w) => `${w.key}:${w.usedPct}`).join(','), 'rolling:40,weekly:20,monthly:5')
})

await test('opencode-go：usage 为空 → unsupported/shape', async () => {
  const ad = adapterFor('opencode-go', {})
  routes = { 'https://opencode.ai/zen/go/v1/usage': () => jsonResponse({ usage: {} }) }
  const r = await ad.read(envFor(ad, 'opencode-go'))
  eq(r.status, 'unsupported')
  eq(r.error.code, 'model-usage/shape')
})

await test('moonshot-balance：.cn 余额 CNY（cash / voucher 拆分）', async () => {
  const ad = adapterFor('moonshotai-cn', {})
  routes = {
    'https://api.moonshot.cn/v1/users/me/balance': () => jsonResponse({ data: { available_balance: 12.34, voucher_balance: 2, cash_balance: 10.34 } }),
  }
  const r = await ad.read(envFor(ad, 'moonshotai-cn'))
  eq(r.status, 'ok')
  eq(r.balance.currency, 'CNY')
  eq(r.balance.total, '12.34')
  eq(r.balance.toppedUp, '10.34')
  eq(r.balance.granted, '2.00')
})

await test('moonshot-balance：缺 available_balance → unsupported/shape', async () => {
  const ad = adapterFor('moonshotai', {})
  routes = { 'https://api.moonshot.ai/v1/users/me/balance': () => jsonResponse({ data: {} }) }
  const r = await ad.read(envFor(ad, 'moonshotai'))
  eq(r.status, 'unsupported')
  eq(r.error.code, 'model-usage/shape')
})

await test('minimax-plan：5h + 周窗口（剩余百分比换算已用）', async () => {
  const ad = adapterFor('minimax', {})
  routes = {
    'https://api.minimax.io/v1/token_plan/remains': () => jsonResponse({
      base_resp: { status_code: 0 },
      model_remains: [{ subscribe_title: 'Plus', current_interval_remaining_percent: 70, current_weekly_remaining_percent: 80, remains_time: 3600000, weekly_remains_time: 7200000 }],
    }),
  }
  const r = await ad.read(envFor(ad, 'minimax'))
  eq(r.status, 'ok')
  eq(r.plan, 'Plus')
  eq(r.windows.map((w) => `${w.key}:${w.usedPct}`).join(','), 'rolling:30,weekly:20')
  assert(r.windows[0].resetAt > Date.now(), 'resetAt 应换算为未来时间')
})

await test('minimax-plan：业务错误 → unsupported/biz；缺配额行 → unsupported/shape', async () => {
  const ad = adapterFor('minimax', {})
  const url = 'https://api.minimax.io/v1/token_plan/remains'
  routes = { [url]: () => jsonResponse({ base_resp: { status_code: 1004, status_msg: 'bad key' } }) }
  let r = await ad.read(envFor(ad, 'minimax'))
  eq(r.status, 'unsupported')
  eq(r.error.code, 'model-usage/biz')
  routes = { [url]: () => jsonResponse({ base_resp: { status_code: 0 }, model_remains: [] }) }
  r = await ad.read(envFor(ad, 'minimax'))
  eq(r.status, 'unsupported')
  eq(r.error.code, 'model-usage/shape')
})

await test('xiaomi-balance：余额 CNY', async () => {
  const ad = adapterFor('xiaomi', {})
  routes = { 'https://platform.xiaomimimo.com/api/v1/balance': () => jsonResponse({ data: { balance: '9.50' } }) }
  const r = await ad.read(envFor(ad, 'xiaomi'))
  eq(r.status, 'ok')
  eq(r.balance.currency, 'CNY')
  eq(r.balance.total, '9.50')
  eq(r.balance.available, true)
})

await test('xiaomi-balance：缺余额字段 → unsupported/shape', async () => {
  const ad = adapterFor('xiaomi', {})
  routes = { 'https://platform.xiaomimimo.com/api/v1/balance': () => jsonResponse({}) }
  const r = await ad.read(envFor(ad, 'xiaomi'))
  eq(r.status, 'unsupported')
  eq(r.error.code, 'model-usage/shape')
})

await test('github-copilot：premium_interactions 窗口 + 套餐', async () => {
  const ad = adapterFor('github-copilot', {})
  routes = {
    'https://api.github.com/copilot_internal/user': () => jsonResponse({
      copilot_plan: 'individual',
      quota_snapshots: { premium_interactions: { entitlement: 300, remaining: 120, percent_remaining: 40 } },
      quota_reset_date: 1790000000,
    }),
  }
  const r = await ad.read(envFor(ad, 'github-copilot'))
  eq(r.status, 'ok')
  eq(r.plan, 'individual')
  eq(r.windows[0].key, 'premium_interactions')
  eq(r.windows[0].usedPct, 60)
  eq(r.windows[0].countBased, true)
  eq(r.windows[0].limit, 300)
  eq(r.windows[0].remaining, 120)
  eq(r.windows[0].resetAt, 1790000000000)
})

await test('github-copilot：缺 quota_snapshots → unsupported/shape', async () => {
  const ad = adapterFor('github-copilot', {})
  routes = { 'https://api.github.com/copilot_internal/user': () => jsonResponse({ copilot_plan: 'individual' }) }
  const r = await ad.read(envFor(ad, 'github-copilot'))
  eq(r.status, 'unsupported')
  eq(r.error.code, 'model-usage/shape')
})

// ---------------------------------------------------------------- 通用 / 中转

await test('sub2api：余额模式；限额模式', async () => {
  const cfg = { sub2api: { 'my-sub': { baseUrl: 'https://sub.example' } } }
  const ad = adapterFor('my-sub', cfg)
  routes = { 'https://sub.example/v1/usage': () => jsonResponse({ remaining: 88.5, quota: { used: 11.5, total: 100 }, unit: 'USD' }) }
  let r = await ad.read(envFor(ad, 'my-sub', cfg))
  eq(r.status, 'ok')
  eq(r.balance.total, '88.5')
  eq(r.balance.used, '11.5')
  eq(r.balance.currency, 'USD')
  routes = {
    'https://sub.example/v1/usage': () => jsonResponse({
      mode: 'quota_limited',
      rate_limits: [{ window: '5h', limit: 20, used: 6.5, reset_at: '2026-12-23T00:00:00Z' }, { window: '7d', limit: 200, used: 40 }],
    }),
  }
  r = await ad.read(envFor(ad, 'my-sub', cfg))
  eq(r.status, 'ok')
  eq(r.windows.map((w) => `${w.key}:${w.usedPct}`).join(','), 'rolling:32.5,weekly:20')
})

await test('sub2api：401 → unauthorized；未知形状 → unsupported/shape', async () => {
  const cfg = { sub2api: { 'my-sub': { baseUrl: 'https://sub.example' } } }
  const ad = adapterFor('my-sub', cfg)
  routes = { 'https://sub.example/v1/usage': () => jsonResponse({}, 401) }
  eq(await thrownCode(() => ad.read(envFor(ad, 'my-sub', cfg))), 'model-usage/unauthorized')
  routes = { 'https://sub.example/v1/usage': () => jsonResponse({ hello: 'world' }) }
  const r = await ad.read(envFor(ad, 'my-sub', cfg))
  eq(r.status, 'unsupported')
  eq(r.error.code, 'model-usage/shape')
})

await test('custom-quota：balance 路径取值 + scale/label；缺字段 → unsupported/shape', async () => {
  const cfg = { customQuota: { myq: { url: 'https://q.example/bal', balance: { path: 'data.x', currency: 'USD' } } } }
  const ad = adapterFor('myq', cfg)
  routes = { 'https://q.example/bal': () => jsonResponse({ data: { x: 12.5 } }) }
  let r = await ad.read(envFor(ad, 'myq', cfg))
  eq(r.status, 'ok')
  eq(r.balance.total, '12.50')
  eq(r.balance.currency, 'USD')
  routes = { 'https://q.example/bal': () => jsonResponse({ data: {} }) }
  r = await ad.read(envFor(ad, 'myq', cfg))
  eq(r.status, 'unsupported')
  eq(r.error.code, 'model-usage/shape')
})

await test('custom-quota：windows 模式', async () => {
  const cfg = {
    customQuota: {
      myq: {
        url: 'https://q.example/win',
        windows: [{ key: 'weekly', label: '周', usedPath: 'data.used', limitPath: 'data.limit', resetAtPath: 'data.reset', resetAtUnit: 'iso' }],
      },
    },
  }
  const ad = adapterFor('myq', cfg)
  routes = { 'https://q.example/win': () => jsonResponse({ data: { used: 25, limit: 100, reset: '2026-12-30T00:00:00Z' } }) }
  const r = await ad.read(envFor(ad, 'myq', cfg))
  eq(r.status, 'ok')
  eq(r.windows[0].key, 'weekly')
  eq(r.windows[0].usedPct, 25)
  eq(r.windows[0].resetAt, Date.parse('2026-12-30T00:00:00Z'))
})

await test('new-api：/api/usage/token/ + /api/status 换算（剩余 / 已用）', async () => {
  const cfg = { newApi: { 'my-gw': { baseUrl: 'http://gw.example:3000/v1' } } }
  const ad = adapterFor('my-gw', cfg)
  routes = {
    'http://gw.example:3000/api/usage/token/': () => jsonResponse({ data: { user_quota: { total_used: 500000, total_available: 1500000 } } }),
    'http://gw.example:3000/api/status': () => jsonResponse({ data: { quota_per_unit: 500000, quota_display_type: 'USD' } }),
  }
  const r = await ad.read(envFor(ad, 'my-gw', cfg))
  eq(r.status, 'ok')
  eq(r.balance.currency, 'USD')
  eq(r.balance.total, '3.00')
  eq(r.balance.used, '1.00')
  eq(r.balance.available, true)
})

await test('new-api：401 → unauthorized；缺额度字段 → unsupported/shape', async () => {
  const cfg = { newApi: { 'my-gw': { baseUrl: 'http://gw.example:3000' } } }
  const ad = adapterFor('my-gw', cfg)
  routes = { 'http://gw.example:3000/api/usage/token/': () => jsonResponse({}, 401) }
  eq(await thrownCode(() => ad.read(envFor(ad, 'my-gw', cfg))), 'model-usage/unauthorized')
  routes = { 'http://gw.example:3000/api/usage/token/': () => jsonResponse({ data: {} }) }
  const r = await ad.read(envFor(ad, 'my-gw', cfg))
  eq(r.status, 'unsupported')
  eq(r.error.code, 'model-usage/shape')
})

console.log(`\n契约测试：${passed} 通过，${failed.length} 失败`)
if (failed.length) {
  console.error('失败项：\n - ' + failed.join('\n - '))
  process.exit(1)
}
