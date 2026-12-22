// dsh-model-usage · 失败原因分类（snapshot 的 error.kind → UI 文案）
// 只做字符串/错误码归类，不发请求、不依赖 DSH。

/**
 * 把适配器抛出的错误归入稳定类别：
 * auth / rate-limit / timeout / shape / config / provider / server / http / network / unknown
 */
export function classifyUsageError (error) {
  const code = String((error && error.code) || '')
  const message = String((error && error.message) || String(error || ''))
  const m = /HTTP (\d{3})/.exec(message)
  const status = Number(error && (error.status || error.statusCode)) || (m ? Number(m[1]) : 0)

  if (code.endsWith('/unauthorized') || status === 401 || status === 403 || /unauthori[sz]ed|invalid.{0,12}(api key|token)/i.test(message)) return 'auth'
  if (status === 429 || /rate.?limit|too many requests|限流|请求过于频繁/i.test(message)) return 'rate-limit'
  if (code.endsWith('/timeout') || /abort|timed? ?out|timeout/i.test(message)) return 'timeout'
  if (code.endsWith('/shape') || code.endsWith('/empty')) return 'shape'
  if (code.endsWith('/config') || code.endsWith('/no-service') || code.endsWith('/account')) return 'config'
  if (code.endsWith('/biz')) return 'provider'
  if (code.endsWith('/redirect')) return 'http'
  if (code.endsWith('/http')) return status >= 500 ? 'server' : 'http'
  if (/fetch failed|network|ENOTFOUND|ECONNREFUSED|ECONNRESET|socket|redirect/i.test(message)) return 'network'
  return 'unknown'
}
