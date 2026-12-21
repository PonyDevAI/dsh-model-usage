// dsh-model-usage · 自动识别（纯函数，便于单测）
// - 官方/订阅：从 DSH 设置里的 provider baseURL 域名反推适配器（自定义路由指向官方端点也能识别）
// - 网关/中转：new-api（公开 /api/status 指纹）、sub2api（/v1/usage 响应形状）
// 显式 config.newApi / config.sub2api / config.customQuota 永远优先于自动识别。

/** 官方/订阅端点域名 → 适配器分派用的伪路由 id。 */
export const AUTO_HOST_RULES = [
  [/(^|\.)api\.deepseek\.com$/i, 'deepseek'],
  [/(^|\.)openrouter\.ai$/i, 'openrouter'],
  [/(^|\.)(open\.bigmodel\.cn|api\.z\.ai)$/i, 'zai-coding-cn'],
  [/(^|\.)opencode\.ai$/i, 'opencode-go'],
  [/(^|\.)api\.kimi\.com$/i, 'kimi-coding'],
  [/(^|\.)api\.moonshot\.(ai|cn)$/i, 'moonshotai'],
  [/(^|\.)api\.minimax(i)?\.(io|com|cn)$/i, 'minimax'],
  [/(^|\.)platform\.xiaomimimo\.com$/i, 'xiaomi'],
  [/(^|\.)(api\.githubcopilot\.com|api\.github\.com)$/i, 'github-copilot'],
]

/** 主机名匹配官方端点，返回伪路由 id 或 null。 */
export function matchAutoHost (hostname) {
  const host = String(hostname || '').toLowerCase()
  for (const [re, pseudo] of AUTO_HOST_RULES) if (re.test(host)) return pseudo
  return null
}

/** 归一化 baseURL：仅 http/https，去掉末尾斜杠与 `/v1` 后缀。 */
export function autoBaseUrl (raw) {
  try {
    const u = new URL(String(raw || '').trim())
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
    const base = (u.origin + u.pathname.replace(/\/+$/, '')).replace(/\/v1$/i, '')
    return { base, host: u.hostname.toLowerCase() }
  } catch {
    return null
  }
}

/** new-api / one-api 的 /api/status 响应指纹（公开接口，无需 Key）。 */
export function looksLikeNewApiStatus (body) {
  const d = body && typeof body === 'object' && body.data && typeof body.data === 'object' ? body.data : body
  if (!d || typeof d !== 'object') return false
  if (d.quota_per_unit !== undefined || d.quota_display_type !== undefined) return true
  return typeof d.version === 'string' && (d.system_name !== undefined || d.quota_per_unit !== undefined)
}

/** sub2api /v1/usage 响应形状（余额模式 / 限额模式 / unrestricted）。 */
export function looksLikeSub2apiUsage (body) {
  const d = body && typeof body === 'object' && body.data && typeof body.data === 'object' ? body.data : body
  if (!d || typeof d !== 'object') return false
  if (Array.isArray(d.rate_limits)) return true
  for (const k of ['remaining', 'balance', 'available', 'quota', 'mode']) if (k in d) return true
  return d.is_active !== undefined || d.isValid !== undefined
}
