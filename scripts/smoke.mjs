// 冒烟测试：账本聚合 / 观测 / 适配器分发（不触网、不写真实 DSH_HOME）
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const home = mkdtempSync(join(tmpdir(), 'dmu-smoke-'))
process.env.DSH_HOME = home

const { createLedger } = await import('../lib/ledger.js')
const { adapterFor, parseSub2apiUsage, parseNewApiUsage, parseNewApiStatus, pickCustomBalance, fetchT, err } = await import('../lib/adapters.js')
const { matchAutoHost, autoBaseUrl, looksLikeNewApiStatus, looksLikeSub2apiUsage } = await import('../lib/auto-detect.js')
const { classifyUsageError } = await import('../lib/health.js')
const { loadLastGood, saveLastGood } = await import('../lib/last-good.js')

const assert = (cond, msg) => { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1 } else console.log('ok:', msg) }

// 浏览器按包名解析模块；能执行脚本还不足以证明注册成功。
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const modules = new Map()
runInNewContext(readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8'), {
  window: { __ModuleLoader__: { load(def) { modules.set(def.id, def) } } },
})
assert(typeof modules.get(pkg.name)?.factory === 'function', '前端模块按安装包名注册，可由 DSH 加载')

// 1) 账本聚合
const ledger = createLedger()
await ledger.ready()
ledger.record('deepseek-official', 'deepseek-flash', { input: 1000, cacheRead: 4000, cacheWrite: 0, output: 500 }, { durationMs: 1200, ttftMs: 300 })
ledger.record('zai-coding-cn', 'glm-5.3-flash', { input: 2000, cacheRead: 8000, cacheWrite: 0, output: 900 })
const st = ledger.stats({ days: 1 })
assert(st.today.requests === 2, '统计请求数 = 2')
assert(st.today.tokens === 1000 + 4000 + 500 + 2000 + 8000 + 900, '统计 tokens 汇总正确')
assert(st.today.cacheHitRate === Math.round((12000 / (12000 + 3000)) * 1000) / 10, '缓存命中率公式')
assert(st.models.length === 2 && st.models[0].tokens >= st.models[1].tokens, '模型聚合排序')
assert(st.recent.length === 2 && st.recent.some((r) => r.dur === 1200 && r.ttft === 300), '逐条日志耗时/首字')
assert(st.spendToday && typeof st.spendToday === 'object', '观测字段存在')

// 2) 余额/窗口观测
ledger.observe('deepseek-official', { balance: { currency: 'CNY', total: '30.00' } })
ledger.observe('deepseek-official', { balance: { currency: 'CNY', total: '28.5' } })
ledger.observe('deepseek-official', { balance: { currency: 'CNY', total: '33.5' } })
const w = (used, resetAt) => ({ windows: [{ key: 'rolling', usedPct: used, resetAt }] })
ledger.observe('zai-coding-cn', w(10, 1000))
ledger.observe('zai-coding-cn', w(13.5, 1000))
ledger.observe('zai-coding-cn', w(1, 2000))
const st2 = ledger.stats({ days: 1 })
assert(st2.spendToday['deepseek-official'].spent === 1.5, '余额差 = 支出 1.50')
assert(st2.spendToday['deepseek-official'].recharged === 5, '余额上升 = 充值 5（不冲抵）')
assert(st2.spendToday['zai-coding-cn'].windows.rolling === 3.5, '窗口消耗 = 3.5%')
assert(st2.days.length === 1 && st2.days[0].tokens > 0, '按天趋势桶')
// 速度口径：总耗时 − 首字等待；没有 ttft 时退回总耗时
{
  const s3 = ledger.stats({ days: 1 })
  const row = (s3.providers || []).find((x) => x.route === 'deepseek-official')
  // 500 output / ((1200-300)/1000 s) ≈ 555.6 tok/s
  assert(row && Math.abs(row.speed - 555.6) < 0.6, '速度按生成时间计算（排除首字等待）')
  const noTtft = (s3.providers || []).find((x) => x.route === 'zai-coding-cn')
  assert(noTtft && noTtft.speed === null, '无耗时记录时速度为 null，不伪造')
}


// 3) 适配器分发
const cfg = { credentials: {}, customQuota: { mycoder: { url: 'https://example.com/q', balance: { path: 'data.left' } } } }
// customQuota：数组顺序变化时按币种取值（回归：balance_infos 从 [USD,CNY] 变 [CNY,USD] 后曾显示 0.00）
{
  const qcfg = { path: 'balance_infos', itemValuePath: 'total_balance', itemCurrencyPath: 'currency', currency: 'CNY' }
  const usdFirst = { balance_infos: [{ currency: 'USD', total_balance: '1.23' }, { currency: 'CNY', total_balance: '449.71' }] }
  const cnyFirst = { balance_infos: [{ currency: 'CNY', total_balance: '449.71' }, { currency: 'USD', total_balance: '1.23' }] }
  const same = (v) => v && v.total === 449.71 && v.currency === 'CNY'
  assert(same(pickCustomBalance(usdFirst, qcfg)), 'customQuota 按币种取（USD 在前）')
  assert(same(pickCustomBalance(cnyFirst, qcfg)), 'customQuota 按币种取（CNY 在前）')
  assert(pickCustomBalance({ balance_infos: [] }, qcfg) === null, 'customQuota 无匹配币种返回 null')
  const legacyCur = pickCustomBalance({ data: { balance: 12.5 } }, { path: 'data.balance', currency: 'CNY' })
  assert(legacyCur && legacyCur.total === 12.5 && legacyCur.currency === 'CNY', 'customQuota 旧写法仍可用')
  // new-api / one-api 这类网关：billing/usage 的 total_usage 单位是「分」，并希望显示「已用」
  const billing = pickCustomBalance({ total_usage: 21224.4626 }, { path: 'total_usage', scale: 0.01, currency: 'USD', label: '已用' })
  assert(billing && Math.abs(billing.total - 212.244626) < 1e-6 && billing.currency === 'USD' && billing.label === '已用', 'customQuota scale + label')
  const noScale = pickCustomBalance({ total_usage: 100 }, { path: 'total_usage', currency: 'USD' })
  assert(noScale && noScale.total === 100 && noScale.label === undefined, 'customQuota 无 scale/label 时保持原值')
  const badScale = pickCustomBalance({ x: 5 }, { path: 'x', scale: 'bad' })
  assert(badScale && badScale.total === 5, 'customQuota 非法 scale 忽略')
  const legacyPath = pickCustomBalance({ d: { v: 3, c: 'USD' } }, { path: 'd.v', currencyPath: 'd.c' })
  assert(legacyPath && legacyPath.total === 3 && legacyPath.currency === 'USD', 'customQuota currencyPath 旧写法仍可用')
}

assert(adapterFor('deepseek-official', cfg)?.id === 'deepseek-balance', 'deepseek 适配器')
assert(adapterFor('zai-coding-cn', cfg)?.id === 'glm-coding', 'glm 适配器')
assert(adapterFor('openrouter', cfg)?.id === 'openrouter', 'openrouter 适配器')
assert(/^kimi/.test(adapterFor('kimi-coding-cn', cfg)?.id || ''), 'kimi 适配器')
assert(adapterFor('mycoder', cfg)?.id === 'custom-quota', 'customQuota 适配器')
assert(adapterFor('unknown-route', cfg) === null, '未知路由返回 null')

// 4) sub2api 解析（余额 / 限额 / 停用 / 未知）
const s2bal = parseSub2apiUsage({ remaining: 88.5, quota: { used: 11.5, total: 100 }, unit: 'USD' })
assert(s2bal.kind === 'balance' && s2bal.balance.total === '88.5' && s2bal.balance.used === '11.5' && s2bal.balance.currency === 'USD', 'sub2api 余额模式')
const s2lim = parseSub2apiUsage({ mode: 'quota_limited', rate_limits: [
  { window: '5h', limit: 20, used: 6.5, reset_at: '2028-06-01T00:00:00Z' },
  { window: '1d', limit: 50, used: 12 },
  { window: '7d', limit: 200, used: 40 },
] })
assert(s2lim.kind === 'windows' && s2lim.windows.map((w) => w.key).join(',') === 'rolling,daily,weekly', 'sub2api 限额窗口键')
assert(Math.abs(s2lim.windows[0].usedPct - 32.5) < 1e-6, 'sub2api 5h 使用百分比')
assert(s2lim.windows[0].resetAt > 0, 'sub2api 重置时间解析')
assert(parseSub2apiUsage({ isValid: false }).kind === 'invalid', 'sub2api 停用 Key')
assert(parseSub2apiUsage({}).kind === 'shape', 'sub2api 未知响应')
assert(adapterFor('my-sub2api', { sub2api: { 'my-sub2api': { baseUrl: 'https://s.example' } }, credentials: {}, customQuota: {} })?.id === 'sub2api', 'sub2api 适配器分派')

// 5) new-api 解析（/api/usage/token/ + /api/status）
const na = parseNewApiUsage({ data: { unlimited_quota: true, total_granted: 0, total_used: 99435953, total_available: -99435953, user_quota: { total_used: 99435953, total_available: 99900564047 } } })
assert(na.kind === 'ok' && na.used === 99435953 && na.available === 99900564047, 'new-api 读 user_quota（剩余为负时取 user_quota）')
const naNoUser = parseNewApiUsage({ data: { unlimited_quota: true, total_granted: 0, total_used: 500, total_available: -500 } })
assert(naNoUser.kind === 'ok' && naNoUser.available === null && naNoUser.used === 500, 'new-api 无限令牌不显示负余额')
const naToken = parseNewApiUsage({ data: { total_granted: 1000, total_used: 400, total_available: 600 } })
assert(naToken.kind === 'ok' && naToken.available === 600 && naToken.used === 400, 'new-api 令牌额度')
assert(parseNewApiUsage({ data: { total_granted: 1000, total_used: 400 } }).available === 600, 'new-api 缺 total_available 时反算')
assert(parseNewApiUsage({}).kind === 'shape', 'new-api 未知响应')
assert(parseNewApiUsage({ data: { foo: 1 } }).kind === 'shape', 'new-api 缺字段')
const nas = parseNewApiStatus({ data: { quota_per_unit: 500000, quota_display_type: 'USD' } })
assert(nas.perUnit === 500000 && nas.currency === 'USD', 'new-api status 换算与币种')
assert(parseNewApiStatus({}).perUnit === 500000, 'new-api status 缺省 500000')
assert(parseNewApiStatus({ data: { quota_display_type: 'TOKENS' } }).currency === '', 'new-api TOKENS 显示类型')
assert(adapterFor('wuying-gateway', { newApi: { 'wuying-gateway': { baseUrl: 'http://gw:3000' } }, credentials: {}, customQuota: {} })?.id === 'new-api', 'new-api 适配器分派')

// 6) 自动识别（官方域名 / new-api / sub2api 指纹）
assert(matchAutoHost('api.deepseek.com') === 'deepseek', '官方域名：DeepSeek')
assert(matchAutoHost('openrouter.ai') === 'openrouter', '官方域名：OpenRouter')
assert(matchAutoHost('open.bigmodel.cn') === 'zai-coding-cn', '官方域名：GLM')
assert(matchAutoHost('api.kimi.com') === 'kimi-coding', '官方域名：Kimi')
assert(matchAutoHost('gateway.example.com') === null, '未知域名不匹配')
assert(autoBaseUrl('http://100.64.0.1:3000/v1/')?.base === 'http://100.64.0.1:3000', 'autoBaseUrl 去 /v1 与尾斜杠')
assert(autoBaseUrl('ftp://x') === null && autoBaseUrl('nope') === null, 'autoBaseUrl 只认 http(s)')
assert(looksLikeNewApiStatus({ data: { quota_per_unit: 500000, quota_display_type: 'USD' } }), 'new-api status 指纹')
assert(looksLikeNewApiStatus({ success: true, data: { version: 'v0.1', system_name: 'trueRouter' } }), 'new-api status 指纹（version+system_name）')
assert(!looksLikeNewApiStatus({ data: { hello: 'world' } }) && !looksLikeNewApiStatus(null), '非 new-api status')
assert(looksLikeSub2apiUsage({ remaining: 88.5, quota: { used: 11.5 } }), 'sub2api 余额指纹')
assert(looksLikeSub2apiUsage({ mode: 'quota_limited', rate_limits: [] }), 'sub2api 限额指纹')
assert(!looksLikeSub2apiUsage({ error: 'nope' }) && !looksLikeSub2apiUsage(null), '非 sub2api')


// 7) P0 稳健性：错误分类 / last-good 落盘 / fetchT 加固
{
  assert(classifyUsageError(err('model-usage/unauthorized', 'HTTP 401')) === 'auth', '错误分类 auth')
  assert(classifyUsageError(err('model-usage/http', 'HTTP 429')) === 'rate-limit', '错误分类 rate-limit')
  assert(classifyUsageError(err('model-usage/http', 'HTTP 502')) === 'server', '错误分类 server')
  assert(classifyUsageError(err('model-usage/timeout', '超时')) === 'timeout', '错误分类 timeout')
  assert(classifyUsageError(err('model-usage/shape', '响应不是合法 JSON')) === 'shape', '错误分类 shape')
  assert(classifyUsageError(err('model-usage/config', '缺少 baseUrl')) === 'config', '错误分类 config')
  assert(classifyUsageError(err('model-usage/biz', 'x')) === 'provider', '错误分类 provider')
  assert(classifyUsageError(new TypeError('fetch failed')) === 'network', '错误分类 network')
  assert(classifyUsageError(err('model-usage/redirect', 'x')) === 'http', '错误分类 redirect')
  assert(classifyUsageError(new Error('???')) === 'unknown', '错误分类 unknown')

  const lgFile = join(home, 'last-good-test.json')
  assert(loadLastGood(lgFile) === null, 'last-good 无文件 → null')
  saveLastGood(lgFile, { a: { status: 'ok', adapter: 'x', balance: { total: '1' }, error: { kind: 'auth' } }, b: { status: 'error', error: { kind: 'auth' } } })
  const lg = loadLastGood(lgFile)
  assert(lg && lg.providers.a && lg.providers.a.status === 'stale' && lg.providers.a.stale === true && !lg.providers.a.error, 'last-good 只恢复数据面并标 stale')
  assert(lg && !lg.providers.b, 'last-good 不恢复 error 状态')
  writeFileSync(lgFile, JSON.stringify({ schema: 999, providers: {} }))
  assert(loadLastGood(lgFile) === null, 'last-good schema 不符 → null')

  const origFetch = globalThis.fetch
  try {
    let seenInit = null
    globalThis.fetch = async (url, init) => { seenInit = init; return new Response(JSON.stringify({ hello: 1 }), { status: 200 }) }
    const r = await fetchT('https://x.test/a', {}, 500)
    assert(seenInit && seenInit.redirect === 'error', 'fetchT 不跟随重定向')
    assert(r.ok === true && r.status === 200 && (await r.json()).hello === 1, 'fetchT 正常 JSON')

    globalThis.fetch = async () => new Response('<html>nope</html>', { status: 200 })
    const bad = await fetchT('https://x.test/b', {}, 500)
    let badCode = null
    try { await bad.json() } catch (e) { badCode = e.code }
    assert(badCode === 'model-usage/shape', 'fetchT 非 JSON → shape 错误')

    globalThis.fetch = async () => new Response('x'.repeat(600 * 1024), { status: 200 })
    let bigCode = null
    try { await fetchT('https://x.test/c', {}, 500) } catch (e) { bigCode = e.code }
    assert(bigCode === 'model-usage/shape', 'fetchT 响应超 512 KiB → shape 错误（不重试）')

    globalThis.fetch = async () => { throw new TypeError('unexpected redirect') }
    let redirCode = null
    try { await fetchT('https://x.test/d', {}, 500) } catch (e) { redirCode = e.code }
    assert(redirCode === 'model-usage/redirect', 'fetchT 重定向被拒 → redirect 错误')

    globalThis.fetch = async () => new Response('denied', { status: 403 })
    const denied = await fetchT('https://x.test/e', {}, 500)
    assert(denied.ok === false && denied.status === 403 && (await denied.json()) === null, 'fetchT 非 2xx 返回 status 且 json null')
  } finally {
    globalThis.fetch = origFetch
  }
}

await ledger.flush()
rmSync(home, { recursive: true, force: true })
console.log(process.exitCode ? '\nSMOKE FAILED' : '\nSMOKE PASSED')
