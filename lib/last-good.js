// dsh-model-usage · last-good 快照落盘
// 冷启动先展示上次成功的数据（stale），随后后台刷新；只存额度数据面（不含任何密钥）。

import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

export const LAST_GOOD_SCHEMA = 1

/** 读取上次落盘的数据面；无文件/形状不对/版本不符都返回 null。 */
export function loadLastGood (file) {
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8'))
    if (!raw || raw.schema !== LAST_GOOD_SCHEMA || !raw.providers || typeof raw.providers !== 'object') return null
    const providers = {}
    for (const [route, data] of Object.entries(raw.providers)) {
      if (!data || typeof data !== 'object' || typeof data.status !== 'string') continue
      if (data.status !== 'ok' && data.status !== 'stale') continue
      const { error, ...rest } = data
      providers[route] = { ...rest, status: 'stale', stale: true }
    }
    return { savedAt: Number(raw.savedAt) || 0, providers }
  } catch {
    return null
  }
}

/** 原子写 last-good；失败只返回 false，不影响主流程。 */
export function saveLastGood (file, providers, now = Date.now()) {
  try {
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
    const tmp = `${file}.${process.pid}.tmp`
    writeFileSync(tmp, JSON.stringify({ schema: LAST_GOOD_SCHEMA, savedAt: now, providers }), { mode: 0o600 })
    renameSync(tmp, file)
    return true
  } catch {
    return false
  }
}
