// dsh-model-usage · Client 半区（手写 ModuleLoader bundle，UI 全部对齐 DSH 原生规范）
// 入口：侧边栏底部（原生 42px 行，Codex 式当前供应商）/ 设置 → 模型用量。
// 组件：官方 dsh-client-ui-primitives（Modal/Button/Pill/StateDot/Tooltip/锚定弹层）。
window.__ModuleLoader__.load({
  id: '@ponydev/dsh-model-usage',
  factory(require) {
    const React = require('react')
    const ReactDOM = require('react-dom')
    const P = require('@deepseek-ai/dsh-client-ui-primitives')
    const h = React.createElement
    const { useState, useEffect, useRef, useCallback } = React

    const NS = 'dsh-model-usage'

    // ---------------------------------------------------------------- i18n
    const zh = {
      nav: '用量统计',
      footName: '模型额度',
      refresh: '刷新',
      refreshAll: '刷新全部',
      close: '关闭',
      totalBalance: '总余额', usedBalance: '已用',
      grantedBalance: '赠金',
      toppedUpBalance: '充值余额',
      available: '可用',
      unavailable: '余额不足',
      needsCred: '未配置凭据',
      limitRolling: '5 小时限额',
      limitWeekly: '每周限额',
      remaining: '剩余 {n}%',
      resetIn: '{t}后重置',
      warnHigh: '已用偏高',
      critHigh: '即将用尽',
      relJustNow: '刚刚',
      relSecAgo: '{n} 秒前',
      relMinAgo: '{n} 分钟前',
      relHourAgo: '{n} 小时前',
      stale: '已过期 · {ago}',
      waitingHost: '正在等待宿主接口（/model-usage）… 重启 dsh web 后可用',
      waitingStats: '正在加载统计…',
      tabOverview: '总览', tabQuota: '额度', tabLog: '请求日志', tabToday: '当天', tab7d: '近 7 天', tab30d: '近 30 天', rangeLabel: '时间范围', tabsLabel: '模型用量视图',
      chipAll: '全部供应商', metricTokens: 'Tokens', metricRequests: '请求数', modelsQuotaTitle: '供应商额度', filterProvider: '按供应商筛选', exportShort: 'CSV', modalStatsTitle: '今日用量', last7Trend: '近 7 天用量趋势', last7Month: '近 7 天 · {m} 月', peakLabel: '峰值 {v}', last7Tokens: '近 7 天 · {n} tokens',
      spendTitle: '今日实际消耗', spentWord: '支出', rechargedWord: '充值', windowSpentWord: '额度消耗', thTime: '时间', thInput: '输入', thOutput: '输出', thCache: '缓存', thSpeed: '速度', thCacheHit: '缓存命中', thDur: '耗时', thTtft: '首字', noLog: '暂无请求记录',
      shortAccount: '账号', remainCompact: '剩 {n}%', remainPrefix: '剩 ', remainSuffix: '', statsError: '统计加载失败', retry: '重试', diagnoseBtn: '测试连接', diagnoseTitle: '连接测试', diagnoseOk: '连接正常', diagnoseFailed: '连接失败', diagnoseIdle: '无额度适配器', errUnauthorized: '凭据无效或已过期', errHttp: '接口请求失败', errShape: '接口返回格式变化', errNetwork: '网络请求失败', errGeneric: '额度获取失败', errRateLimit: '限流退避中', errTimeout: '请求超时', errConfig: '凭据未配置', errProvider: '服务商返回错误', errServer: '服务端错误', retryIn: '约 {s} 秒后重试', autoDetected: '自动识别', emptyData: '暂无数据', emptyUsage: '今天还没有调用记录',
      kpiRequests: '模型调用', kpiTokens: '消耗 Tokens', kpiCacheHit: '缓存命中率',
      limitMcp: '每月 MCP 工具', limitMonthly: '每月限额', limitDaily: '每日限额', copilotPremium: 'Premium 请求', copilotChat: '对话', copilotCompletions: '补全', remainCalls: '剩余 {n}/{m} 次',
      versionLabel: '版本', feedback: '问题反馈', currentVersion: '运行版本', latestVersion: '最新版本', checkUpdate: '检查更新', retryCheck: '重新检查', settingsEntry: '设置', viewFullStats: '查看完整统计', showFooterCard: '侧边栏底部卡片', showHeaderIcon: '右上角统计图标', showBottomBar: '输入框底部额度', clickForDetails: '点击查看全部额度', balanceLabel: '余额', noQuotaApi: '未配置额度接口', noQuotaHint: '该供应商没有内置额度适配器；若它有额度接口，可在 cordis.patch.yml 的 customQuota 里接入（用量统计不受影响）', updateDialogTitle: '模型用量 更新', updateDesc: '仅检查并更新当前插件，不会联动安装其他插件。', noAutoUpdate: '当前环境不支持自动更新，请使用手工更新命令。', checkingUpdate: '检查中…', upToDate: '已是最新版本',
      updateAvailableHint: '发现新版本 {v}', updateFailed: '检查失败：{msg}',
      manualUpdateTitle: '手工更新', manualUpdateNote: '插件由 DSH profile 管理：在终端执行以下命令，然后重启 DSH Web。',
      copyCommand: '复制命令', copied: '已复制',
      groupCurrent: '当前会话在用', groupSub: '订阅窗口', groupApi: 'API 余额', groupWallet: '账号钱包', groupOther: '其他',
      trendTitle: '使用趋势',
      thProvider: '供应商', thBalance: '余额', thModel: '模型', thRequests: '请求数', thTokens: 'Tokens',
      lang: 'zh',
    }
    const en = {
      nav: 'Usage statistics',
      footName: 'Model quota',
      refresh: 'Refresh',
      refreshAll: 'Refresh all',
      close: 'Close',
      totalBalance: 'Total', usedBalance: 'Used',
      grantedBalance: 'Granted',
      toppedUpBalance: 'Topped up',
      available: 'Available',
      unavailable: 'Low balance',
      needsCred: 'Credential missing',
      limitRolling: '5-hour limit',
      limitWeekly: 'Weekly limit',
      remaining: '{n}% left',
      resetIn: 'resets in {t}',
      warnHigh: 'elevated',
      critHigh: 'nearly exhausted',
      relJustNow: 'now',
      relSecAgo: '{n}s ago',
      relMinAgo: '{n}m ago',
      relHourAgo: '{n}h ago',
      stale: 'stale · {ago}',
      waitingHost: 'Waiting for the host API (/model-usage)… restart dsh web to enable it',
      waitingStats: 'Loading stats…',
      tabOverview: 'Overview', tabQuota: 'Quota', tabLog: 'Request log', tabToday: 'Today', tab7d: 'Last 7 days', tab30d: 'Last 30 days', rangeLabel: 'Time range', tabsLabel: 'Model usage views',
      chipAll: 'All providers', metricTokens: 'Tokens', metricRequests: 'Requests', modelsQuotaTitle: 'Provider quota', filterProvider: 'Filter by provider', exportShort: 'CSV', modalStatsTitle: 'Today\'s usage', last7Trend: 'Last 7 days trend', last7Month: 'Last 7 days · month {m}', peakLabel: 'Peak {v}', last7Tokens: 'Last 7 days · {n} tokens',
      spendTitle: 'Today\'s actual usage', spentWord: 'Spent', rechargedWord: 'Recharged', windowSpentWord: 'Quota used', thTime: 'Time', thInput: 'Input', thOutput: 'Output', thCache: 'Cache', thSpeed: 'Speed', thCacheHit: 'Cache hit', thDur: 'Duration', thTtft: 'TTFT', noLog: 'No requests yet',
      shortAccount: 'Account', remainCompact: '{n}% left', remainPrefix: '', remainSuffix: ' left', statsError: 'Failed to load stats', retry: 'Retry', diagnoseBtn: 'Test', diagnoseTitle: 'Connection test', diagnoseOk: 'OK', diagnoseFailed: 'Failed', diagnoseIdle: 'No adapter', errUnauthorized: 'Credential invalid or expired', errHttp: 'Request failed', errShape: 'Unexpected response format', errNetwork: 'Network error', errGeneric: 'Failed to fetch quota', errRateLimit: 'Rate limited — backing off', errTimeout: 'Request timed out', errConfig: 'Credential not configured', errProvider: 'Provider returned an error', errServer: 'Server error', retryIn: 'retry in ~{s}s', autoDetected: 'auto', emptyData: 'No data', emptyUsage: 'No calls today yet',
      kpiRequests: 'Model calls', kpiTokens: 'Tokens', kpiCacheHit: 'Cache hit rate',
      limitMcp: 'MCP tools / month', limitMonthly: 'Monthly', limitDaily: 'Daily limit', copilotPremium: 'Premium requests', copilotChat: 'Chat', copilotCompletions: 'Completions', remainCalls: '{n}/{m} calls left',
      versionLabel: 'Version', feedback: 'Issues', currentVersion: 'Running', latestVersion: 'Latest', checkUpdate: 'Check for updates', retryCheck: 'Check again', settingsEntry: 'Settings', viewFullStats: 'Full statistics', showFooterCard: 'Sidebar footer card', showHeaderIcon: 'Header statistics icon', showBottomBar: 'Composer footer quota', clickForDetails: 'Click for full details', balanceLabel: 'Balance', noQuotaApi: 'No quota adapter', noQuotaHint: 'This provider has no built-in quota adapter; if it exposes a quota API, add it under customQuota in cordis.patch.yml. Usage is still recorded.', updateDialogTitle: 'Model usage update', updateDesc: 'Checks and updates only this plugin; other plugins are not touched.', noAutoUpdate: 'Automatic update is not available in this environment. Use the manual command.', checkingUpdate: 'Checking…', upToDate: 'Up to date',
      updateAvailableHint: 'New version {v}', updateFailed: 'Check failed: {msg}',
      manualUpdateTitle: 'Manual update', manualUpdateNote: 'Plugins are managed by the DSH profile: run this in a terminal, then restart DSH Web.',
      copyCommand: 'Copy command', copied: 'Copied',
      groupCurrent: 'In use this session', groupSub: 'Subscription windows', groupApi: 'API balance', groupWallet: 'Account wallet', groupOther: 'Other',
      trendTitle: 'Usage trend',
      thProvider: 'Provider', thBalance: 'Balance', thModel: 'Model', thRequests: 'Requests', thTokens: 'Tokens',
      lang: 'en',
    }
    // 语言：DSH 的活动语言通过框架 seat（props.t）提供；无 seat 时按浏览器语言回退
    // 活动语言：优先读 DSH 写在 <html lang> 上的值，其次浏览器语言，最后英文
    function activeLang() {
      const doc = (typeof document !== 'undefined' && document.documentElement && document.documentElement.lang) || ''
      const tag = String(doc).toLowerCase()
      if (tag) return tag.startsWith('zh') ? 'zh' : 'en'
      const nav = String((typeof navigator !== 'undefined' && navigator.language) || '').toLowerCase()
      return nav.startsWith('zh') ? 'zh' : 'en'
    }
    // 语言变化订阅（框架 t 缺失的槽位也能在切换语言后重渲染）
    const LOCALE_TICK = { subs: new Set() }
    function useLocaleTick() {
      const [, bump] = useState(0)
      useEffect(() => {
        const fn = () => bump((n) => n + 1)
        LOCALE_TICK.subs.add(fn)
        return () => { LOCALE_TICK.subs.delete(fn) }
      }, [])
    }
    // ---------------------------------------------------------------- 显示区域偏好（本地持久化，默认值来自 host config）
    const DISPLAY_KEY = 'dmu:display'
    const displaySubs = new Set()
    function readDisplay() {
      try { const raw = localStorage.getItem(DISPLAY_KEY); return raw ? JSON.parse(raw) : {} } catch { return {} }
    }
    function writeDisplay(patch) {
      let cur = {}
      try { cur = { ...readDisplay(), ...patch } } catch { cur = patch }
      try { localStorage.setItem(DISPLAY_KEY, JSON.stringify(cur)) } catch {}
      for (const fn of [...displaySubs]) { try { fn() } catch {} }
    }
    function useDisplay(api) {
      const [saved, setSaved] = useState(() => readDisplay())
      const [defaults, setDefaults] = useState(null)
      useEffect(() => {
        let alive = true
        try {
          Promise.resolve(api.config()).then((v) => {
            if (!alive) return
            const e = (v && v.entries) || {}
            setDefaults({ footer: e.footer !== false, header: !!e.headerIcon, bottom: !!e.bottomBar })
          }).catch(() => { if (alive) setDefaults({ footer: true, header: false }) })
        } catch { setDefaults({ footer: true, header: false, bottom: false }) }
        const fn = () => setSaved(readDisplay())
        displaySubs.add(fn)
        const onStorage = (e) => { if (e && e.key === DISPLAY_KEY) fn() }
        try { window.addEventListener('storage', onStorage) } catch {}
        return () => { alive = false; displaySubs.delete(fn); try { window.removeEventListener('storage', onStorage) } catch {} }
      }, [])
      const footer = saved.footer != null ? !!saved.footer : (defaults ? defaults.footer : true)
      const header = saved.header != null ? !!saved.header : (defaults ? defaults.header : false)
      const bottom = saved.bottom != null ? !!saved.bottom : (defaults ? defaults.bottom : false)
      return {
        footer,
        header,
        bottom,
        setFooter: (v) => writeDisplay({ footer: !!v }),
        setHeader: (v) => writeDisplay({ header: !!v }),
        setBottom: (v) => writeDisplay({ bottom: !!v }),
      }
    }

    const trWith = (t) => {
      if (typeof t === 'function') {
        return (key, vars) => {
          let out = null
          try { out = vars ? t(key, vars) : t(key) } catch { out = null }
          if (out != null && out !== key) return out
          const d = activeLang() === 'zh' ? zh : en
          return d[key] != null ? d[key] : (en[key] != null ? en[key] : key)
        }
      }
      const d = activeLang() === 'zh' ? zh : en
      return (key, vars) => {
        let v = d[key] != null ? d[key] : (en[key] != null ? en[key] : key)
        if (vars) for (const k of Object.keys(vars)) v = v.split('{' + k + '}').join(String(vars[k]))
        return v
      }
    }

    // ---------------------------------------------------------------- css（行规格照抄 VOzbGW_trigger*，全部官方 token）
    const CSS = `
.dmu-row{display:flex;align-items:center;gap:8px}
.dmu-footrow{flex:none;width:calc(100% - 16px);margin:2px 8px 4px}
.dmu-footcard{background:var(--dsw-alias-settings-card-fill,var(--dsw-alias-bg-layer-1,#fff));border:1px solid var(--dsw-alias-settings-card-stroke,var(--dsw-alias-border-l1,#e3e7ed));border-radius:12px;padding:8px 10px;cursor:pointer}
.dmu-footcard:hover{border-color:var(--dsw-alias-border-l2,var(--dsw-alias-border-l1,#d8dce2))}
.dmu-footcard .name{font-size:12px;font-weight:600;color:var(--dsw-alias-label-primary,#191f28);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dmu-footcard .metric{margin-left:auto;display:flex;align-items:center;gap:4px;font-size:11px;min-height:28px;color:var(--dsw-alias-label-secondary,#637182);font-variant-numeric:tabular-nums;white-space:nowrap}
.dmu-footcard .metric b{font-weight:650}
.dmu-mgrid{display:grid;grid-template-columns:auto minmax(0,1fr) auto;column-gap:7px;row-gap:5px;align-items:center;margin-top:7px}
.dmu-mgrid > .dmu-mwin{display:contents}
.dmu-mwin .lb-slot{}
.dmu-mwin .lb{font-size:11px;line-height:15px;color:var(--dsw-alias-label-secondary,#637182);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:132px}
.dmu-mwin .pct{font-size:11px;line-height:15px;color:var(--dsw-alias-label-primary,#191f28);font-variant-numeric:tabular-nums;white-space:nowrap;font-weight:600;text-align:right;white-space:nowrap}
.dmu-mwin .t{display:flex;font-size:12px;color:var(--dsw-alias-label-secondary,#637182);margin-bottom:3px}
.dmu-mwin .t b{margin-left:auto;color:var(--dsw-alias-label-primary,#191f28);font-variant-numeric:tabular-nums}
.dmu-mwin .track{height:4px;border-radius:999px;background:var(--dsw-alias-bg-base,#e4e8ee);overflow:hidden;min-width:0}
.dmu-mwin > span.track{background:transparent}
.dmu-mwin .fill{height:100%;border-radius:999px;transition:width .4s ease}
.dmu-railbtn{width:36px;height:36px;border-radius:var(--dsw-radius-md,12px);display:flex;align-items:center;justify-content:center;cursor:pointer;position:relative}
.dmu-railbtn:hover{background:var(--dsw-alias-interactive-bg-hover)}
.dmu-raildot{position:absolute;top:4px;right:4px}
.dmu-logo{border-radius:50%;display:flex;align-items:center;justify-content:center;flex:none;user-select:none;overflow:hidden}
.dmu-pop{width:300px;background:var(--dsw-alias-bg-layer-2,#fff);border:0;border-radius:var(--dsw-radius-lg,16px);box-shadow:var(--dsw-shadow-lv2,0 12px 40px rgba(2,6,16,.16));padding:13px 14px 11px;position:fixed;z-index:2147483000}
.dmu-pop .nm{display:flex;align-items:baseline;gap:8px;font-size:13px;font-weight:600;color:var(--dsw-alias-label-primary,#191f28)}
.dmu-pop .nm .pct{margin-left:auto;font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary,#637182);font-variant-numeric:tabular-nums}
.dmu-pop .win{margin-top:10px}
.dmu-pop .win .t{display:flex;font-size:11px;color:var(--dsw-alias-label-secondary,#637182);margin-bottom:4px}
.dmu-pop .win .t b{margin-left:auto;color:var(--dsw-alias-label-primary,#191f28);font-variant-numeric:tabular-nums}
.dmu-pop .track{height:6px;border-radius:999px;background:var(--dsw-alias-bg-base,#e4e8ee);overflow:hidden}
.dmu-pop .fill{height:100%;border-radius:999px}
.dmu-pop .foot{margin-top:10px;padding-top:8px;border-top:1px solid var(--dsw-alias-border-l1,#e3e7ed);display:flex;align-items:center;font-size:11px;color:var(--dsw-alias-link,var(--dsw-alias-state-business-primary,#4176E6));cursor:pointer}
.dmu-pop .foot:hover{text-decoration:underline}
/* 重复类名提高优先级：0.3.0 起框架在挂载后注入自己的 dialog 宽度(380px)，
   单类选择器会被它按注入顺序盖掉 */
.dmu-modal-w.dmu-modal-w{width:640px;max-width:calc(100vw - 48px)}
.dmu-mbody{display:flex;flex-direction:column;gap:12px}
.dmu-mbody > :first-child{padding-bottom:6px}
.dmu-mbody > :nth-child(2){margin-top:6px;max-height:58vh;overflow:auto;padding-bottom:6px}
.dmu-mbody .dmu-pcard{margin:12px 0 0}
.dmu-mbody .dmu-pcard:first-child{margin-top:0}
.dmu-mbody .dmu-kicker{margin:12px 0 0}
.dmu-sumwrap{display:flex;align-items:stretch;gap:18px}
.dmu-sumleft{flex:1;min-width:0;display:flex;flex-direction:column}
.dmu-sumright{flex:none;width:252px;display:flex;flex-direction:column;justify-content:space-between}
.dmu-sumright .rh{display:flex;align-items:baseline;gap:6px}
.dmu-sumright .rh .t{font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary,#637182);line-height:16px}
.dmu-sumright .rh .m{margin-left:auto;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary,#98a2b3);font-variant-numeric:tabular-nums}
.dmu-sparkbars{display:flex;align-items:flex-end;gap:6px;height:46px;border-bottom:1px solid var(--dsw-alias-border-l1,#e3e7ed)}
.dmu-sparkbars i{flex:1;min-height:3px;border-radius:4px 4px 0 0;background:var(--dsw-alias-state-business-primary,#4176E6);display:block}
.dmu-sparkaxis{display:flex;gap:6px;margin-top:4px}
.dmu-sparkaxis span{flex:1;text-align:center;font-size:9.5px;line-height:12px;color:var(--dsw-alias-label-tertiary,#98a2b3);font-variant-numeric:tabular-nums}
.dmu-sumhead{display:flex;align-items:center;gap:8px}
.dmu-sumhead .k{font-size:12px;font-weight:600;letter-spacing:0;color:var(--dsw-alias-label-tertiary,#98a2b3)}
.dmu-summrow{display:flex;align-items:flex-end;gap:26px;margin-top:11px}
.dmu-sumstat .k{font-size:12px;color:var(--dsw-alias-label-secondary,#637182)}
.dmu-sumstat .v{margin-top:3px;font-size:16px;font-weight:700;color:var(--dsw-alias-label-primary,#191f28);font-variant-numeric:tabular-nums;line-height:1}
.dmu-spark{display:flex;align-items:flex-end;gap:4px;height:22px;width:104px;margin-left:auto}
.dmu-spark i{flex:1;background:var(--dsw-alias-state-business-primary,#4176E6);border-radius:4px 4px 0 0;min-height:2px;display:block;opacity:.85}
.dmu-sumtext{margin-top:10px;font-size:12px;color:var(--dsw-alias-label-tertiary,#98a2b3)}
.dmu-kicker{font-size:13px;font-weight:600;letter-spacing:0;color:var(--dsw-alias-label-secondary,#637182);margin:20px 0 8px}
.dmu-pcard{background:var(--dsw-alias-settings-card-fill,var(--dsw-alias-bg-layer-1,#fff));border:1px solid var(--dsw-alias-settings-card-stroke,var(--dsw-alias-border-l1,#e3e7ed));border-radius:12px;padding:14px 16px}
.dmu-pcard.crit{border-top:2px solid var(--dsw-alias-state-error-primary,#f04438)}
.dmu-pcard .ph{display:flex;align-items:center;gap:8px;font-size:var(--dsh-content-font-size-secondary,13px);font-weight:600;color:var(--dsw-alias-label-primary,#191f28);white-space:nowrap}
.dmu-pcard .ph .dmu-pill{white-space:nowrap}
.dmu-pcard .route{font-size:12px;color:var(--dsw-alias-label-tertiary,#98a2b3);font-weight:400;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:26%}
.dmu-big{margin-top:11px;font-size:20px;font-weight:700;letter-spacing:-.5px;line-height:1;color:var(--dsw-alias-label-primary,#191f28);font-variant-numeric:tabular-nums}
.dmu-big small{font-size:13px;font-weight:600;color:var(--dsw-alias-label-secondary,#637182);margin-left:3px;letter-spacing:0}
.dmu-cap{margin-top:6px;font-size:12px;color:var(--dsw-alias-label-secondary,#637182)}
.dmu-seg{display:flex;height:10px;border-radius:var(--dsw-radius-md,12px);overflow:hidden;margin-top:12px;background:var(--dsw-alias-bg-base,#e4e8ee)}
.dmu-seg span{height:100%}
.dmu-legend{display:flex;gap:14px;margin-top:8px;font-size:11px;color:var(--dsw-alias-label-secondary,#637182)}
.dmu-legend i{width:8px;height:8px;border-radius:999px;display:inline-block;margin-right:5px;vertical-align:-1px}
.dmu-pcard .winrow{margin-top:12px;display:flex;flex-direction:column;gap:12px}
.dmu-pcard .win .t{display:flex;align-items:baseline;font-size:13px;color:var(--dsw-alias-label-secondary,#637182);margin-bottom:5px}
.dmu-pcard .win .t .lb{font-weight:600;color:var(--dsw-alias-label-primary,#191f28);margin-right:8px}
.dmu-pcard .win .t b{margin-left:auto;font-size:13px;color:var(--dsw-alias-label-primary,#191f28);font-variant-numeric:tabular-nums}
.dmu-pcard .win .track{height:10px;border-radius:var(--dsw-radius-md,12px);background:var(--dsw-alias-bg-base,#e4e8ee);overflow:hidden}
.dmu-pcard .win .fill{height:100%;border-radius:var(--dsw-radius-md,12px);transition:width .4s ease}
.dmu-pcard .win .f{display:flex;margin-top:6px;font-size:12px;color:var(--dsw-alias-label-tertiary,#98a2b3)}
.dmu-pcard .win .f .wh{margin-left:auto;font-weight:600}
.dmu-errline{display:flex;gap:8px;align-items:flex-start;font-size:12px;color:var(--dsw-alias-state-error-primary,#f04438);background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#f04438) 8%,transparent);border:1px solid color-mix(in srgb,var(--dsw-alias-state-error-primary,#f04438) 25%,transparent);padding:7px 10px;border-radius:var(--dsw-radius-md,12px);margin-top:10px;word-break:break-all}
.dmu-warnline{color:var(--dsw-alias-state-warn-primary,#f79009);font-size:12px;margin-top:10px}
.dmu-mutedline{color:var(--dsw-alias-label-secondary,#637182);font-size:12px;margin-top:10px}
.dmu-settings{padding:0}
.dmu-setrow{display:flex;align-items:center;gap:12px;min-height:44px;padding:10px 0;border-bottom:1px solid var(--dsw-alias-border-l1,#e3e7ed)}
.dmu-setrow .label{font-size:16px;line-height:22px;color:var(--dsw-alias-label-primary,#191f28);white-space:nowrap}
.dmu-setrow .sub{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary,#637182);margin-top:2px}
.dmu-setrow .after{margin-left:auto;display:flex;align-items:center;gap:10px}
.dmu-setrow .ver{font-size:14px;line-height:22px;color:var(--dsw-alias-label-secondary,#637182);font-variant-numeric:tabular-nums}
.dmu-shead{display:flex;align-items:center;gap:10px;margin-bottom:18px;flex-wrap:wrap}
.dmu-shead .dmu-ico{color:var(--dsw-alias-label-primary,#191f28);display:inline-flex;align-items:center}
.dmu-shead .dmu-ico svg{width:18px;height:18px}
.dmu-hbtn{position:relative;width:24px;height:24px;flex:none;display:inline-flex;align-items:center;justify-content:center;background:none;border:none;padding:0;border-radius:999px;cursor:pointer;color:var(--dsw-alias-label-secondary,#637182)}
.dmu-hbtn:hover{background:var(--dsw-alias-interactive-bg-hover,#f2f3f5)}
.dmu-hbtn:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary,#4176E6));outline-offset:1px}
.dmu-hbtn .dmu-hbtn-ring{position:absolute;inset:0}
.dmu-hbtn-badge{position:absolute;right:-5px;bottom:-4px;min-width:13px;height:13px;padding:0 3px;border-radius:999px;background:var(--dsw-alias-label-primary,#191f28);color:var(--dsw-alias-label-primary-inverted,#fff);font-size:8px;font-weight:700;line-height:13px;text-align:center;font-variant-numeric:tabular-nums;z-index:1;letter-spacing:-.2px}
.dmu-bitem{display:inline-flex;align-items:center;gap:5px;height:20px;padding:0 9px;border:none;border-left:.5px solid var(--dsw-alias-border-l1,#e3e7ed);background:none;cursor:pointer;font:inherit;font-size:11px;color:var(--dsw-alias-label-secondary,#637182);white-space:nowrap}
.dmu-bitem:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.05));border-radius:6px}
.dmu-bitem b{font-weight:600;color:var(--dsw-alias-label-primary,#191f28);font-variant-numeric:tabular-nums}
.dmu-bitem-ring{flex:none}
.dmu-bitem-text{line-height:1}
.dmu-displayopts{margin-top:14px;padding-top:6px}
.dmu-shead .title{font-size:20px;line-height:28px;font-weight:600;color:var(--dsw-alias-label-primary,#191f28);margin:0}
.dmu-shead .ver{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary,#98a2b3);font-variant-numeric:tabular-nums}
.dmu-shead .actions{margin-left:auto;display:flex;align-items:center;gap:8px}
.dmu-shead .actions .dmu-ico{display:inline-flex;width:14px;height:14px;align-items:center;justify-content:center}
.dmu-shead .actions .dmu-ico svg{width:14px;height:14px;display:block}
.dmu-kvrow{display:flex;align-items:center;gap:16px;min-height:44px;border-bottom:1px solid var(--dsw-alias-border-l1,#e3e7ed)}
.dmu-kvrow:last-child{border-bottom:none}
.dmu-kvrow .klabel{font-size:16px;line-height:22px;color:var(--dsw-alias-label-primary,#191f28);min-width:88px}
.dmu-kvrow .kvalue{margin-left:auto;font-size:16px;line-height:22px;color:var(--dsw-alias-label-secondary,#637182);font-variant-numeric:tabular-nums}
.dmu-qtable{width:100%;border-collapse:collapse;margin-top:6px}
.dmu-qtable th{font-size:12px;line-height:16px;font-weight:400;color:var(--dsw-alias-label-secondary,#637182);text-align:left;padding:0 8px 8px;border-bottom:1px solid var(--dsw-alias-border-l1,#e3e7ed);white-space:nowrap}
.dmu-qtable th.num,.dmu-qtable td.num{text-align:right}
.dmu-qtable td{height:52px;padding:0 8px;border-bottom:1px solid var(--dsw-alias-border-l1,#e3e7ed);font-size:14px;line-height:20px;color:var(--dsw-alias-label-primary,#191f28);font-variant-numeric:tabular-nums}
.dmu-qtable tr:last-child td{border-bottom:none}
.dmu-qtable .prov{display:flex;align-items:center;gap:8px;white-space:nowrap}
.dmu-qtable .prov .nm{font-size:14px;font-weight:500}
.dmu-qtable .dash{color:var(--dsw-alias-label-tertiary,#98a2b3)}
.dmu-qtable .money{font-weight:500}
.dmu-ring{position:relative;width:30px;height:30px;display:inline-flex;align-items:center;justify-content:center;vertical-align:middle}
.dmu-ring svg{position:absolute;inset:0}
.dmu-ring .pct{font-size:9.5px;line-height:1;font-weight:600;font-variant-numeric:tabular-nums}
.dmu-range{font-size:13px}
.dmu-range [role="tab"]{padding:0 12px!important}
.dmu-settings h2{font-size:16px;font-weight:650;margin:0 0 2px;color:var(--dsw-alias-label-primary,#191f28)}
.dmu-settings .desc{font-size:12px;color:var(--dsw-alias-label-secondary,#637182);margin-bottom:16px}
.dmu-settings .list{display:flex;flex-direction:column;gap:12px}
.dmu-empty{padding:18px 12px;text-align:center;font-size:12px;color:var(--dsw-alias-label-tertiary,#98a2b3)}
.dmu-settings,.dmu-mbody{--dmu-violet:#7c5cf0}
@media (prefers-reduced-motion:reduce){.dmu-pcard .win .fill,.dmu-mwin .fill{transition:none}}
.dmu-kpis{display:flex;gap:10px;flex-wrap:wrap}
.dmu-kpi{flex:1;min-width:120px;background:var(--dsw-alias-settings-card-fill,var(--dsw-alias-bg-layer-1,#fff));border:1px solid var(--dsw-alias-settings-card-stroke,var(--dsw-alias-border-l1,#e3e7ed));border-radius:12px;padding:14px 16px}
.dmu-kpi .k{font-size:12px;color:var(--dsw-alias-label-secondary,#637182)}
.dmu-kpi .v{margin-top:6px;font-size:20px;font-weight:600;letter-spacing:-.2px;color:var(--dsw-alias-label-primary,#191f28);font-variant-numeric:tabular-nums}
.dmu-kpi .v small{font-size:11px;font-weight:600;color:var(--dsw-alias-label-secondary,#637182);margin-left:2px}
.dmu-chart{background:var(--dsw-alias-settings-card-fill,var(--dsw-alias-bg-layer-1,#fff));border:1px solid var(--dsw-alias-settings-card-stroke,var(--dsw-alias-border-l1,#e3e7ed));border-radius:12px;padding:16px 18px 12px;margin-top:16px}
.dmu-chart .bars{display:flex;align-items:flex-end;gap:3px;height:120px}
.dmu-chart .bar{flex:1;border-radius:999px 999px 0 0;background:var(--dsw-alias-state-business-primary,#4176E6);min-height:2px;position:relative}
.dmu-chart .bar:hover{opacity:.75}
.dmu-chart .labels{display:flex;gap:3px;margin-top:5px}
.dmu-chart .labels span{flex:1;text-align:center;font-size:11px;color:var(--dsw-alias-label-tertiary,#98a2b3);overflow:visible;white-space:nowrap}
.dmu-table{width:100%;border-collapse:collapse;font-size:13px;margin-top:16px}
.dmu-table th{text-align:left;font-size:12px;font-weight:500;color:var(--dsw-alias-label-secondary,#637182);padding:0 12px 8px;border-bottom:1px solid var(--dsw-alias-border-l1,#e3e7ed)}
.dmu-table .cellprov{display:inline-flex;align-items:center;gap:8px;min-width:0}
.dmu-table .cellprov .mono{font-family:var(--dsh-font-mono,monospace);font-size:12px}
.dmu-table th{white-space:nowrap}
.dmu-logwrap .dmu-table td{padding:0 7px;font-size:13px}
.dmu-logwrap .dmu-table th{font-size:12px;padding:0 7px 8px}
.dmu-logwrap .dmu-table .cellprov{gap:6px}
.dmu-logwrap .dmu-table .cellprov .mono{font-size:12px}
.dmu-table td.num,.dmu-table th.num{white-space:nowrap}
.dmu-table td{height:44px;padding:0 12px;border-bottom:1px solid var(--dsw-alias-border-l1,#e3e7ed);color:var(--dsw-alias-label-primary,#191f28);font-variant-numeric:tabular-nums}
.dmu-table tr:last-child td{border-bottom:none}
.dmu-table .num{text-align:right;font-variant-numeric:tabular-nums}
.dmu-table th.num{text-align:right}
`

    // ---------------------------------------------------------------- helpers
    const curSym = (cur) => (cur === 'CNY' ? '¥' : cur === 'USD' ? '$' : '')
    // 金额千分位（new-api 这类网关余额可达几十万）
    function groupNum(v) {
      const str = String(v == null ? '' : v)
      const neg = str.startsWith('-')
      const body = neg ? str.slice(1) : str
      const [i, f] = body.split('.')
      const grouped = i.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
      return (neg ? '-' : '') + grouped + (f !== undefined ? '.' + f : '')
    }
    // 余额文案：适配器可给 label（如「已用」），缺省仍是「¥449.71」
    function fmtBalance(balance, tr) {
      if (!balance) return ''
      const amount = curSym(balance.currency) + groupNum(balance.total)
      // 适配器可给 label（文本，如 customQuota 配置）或 labelKey（i18n 键，如 new-api 的「已用」）
      const label = balance.labelKey && typeof tr === 'function' ? tr(balance.labelKey) : balance.label
      return label ? String(label) + ' ' + amount : amount
    }
    // 品牌名（中英通用，避免把 route id 直接展示给用户）
    const BRAND_NAMES = [
      [/^deepseek-account/, 'DeepSeek 账号'],
      [/^deepseek/, 'DeepSeek'],
      [/^zai|^glm|^bigmodel|^zhipu|^chatglm/, 'GLM Coding Plan'],
      [/^openrouter/, 'OpenRouter'],
      [/^kimi-coding/, 'Kimi Coding'],
      [/^(moonshot|kimi)/, 'Moonshot'],
      [/^minimax/, 'MiniMax'],
      [/^opencode-go/, 'OpenCode Go'],
      [/^opencode/, 'OpenCode'],
      [/^openai-codex/, 'OpenAI Codex'],
      [/^openai/, 'OpenAI'],
      [/^anthropic/, 'Anthropic'],
      [/^(google|vertex)/, 'Google'],
      [/^xai/, 'xAI'],
      [/^xiaomi|^mimo/, 'Xiaomi MiMo'],
      [/^github-copilot/, 'GitHub Copilot'],
      [/^qwen/, 'Qwen'],
      [/^mistral/, 'Mistral'],
      [/^groq/, 'Groq'],
      [/^meta/, 'Meta'],
      [/^nvidia/, 'NVIDIA'],
      [/^together/, 'Together'],
      [/^fireworks/, 'Fireworks'],
      [/^(amazon-bedrock|bedrock)/, 'Amazon Bedrock'],
      [/^azure/, 'Azure OpenAI'],
      [/^baseten/, 'Baseten'],
      [/^cloudflare/, 'Cloudflare'],
      [/^huggingface/, 'Hugging Face'],
      [/^vercel/, 'Vercel'],
      [/^cerebras/, 'Cerebras'],
    ]
    function brandName(p) {
      const route = (p && (p.route || p)) || ''
      for (const [re, name] of BRAND_NAMES) if (re.test(route)) return name
      return (p && p.displayName) || route
    }
    function displayNameOf(p, tr) {
      if (!p) return ''
      if (p.route && p.route === 'deepseek-account') return 'DeepSeek ' + (tr ? tr('shortAccount') : '账号')
      return brandName(p)
    }
    const shortName = (route, tr) =>
      route === 'deepseek-official' ? 'DeepSeek'
        : route === 'deepseek-account' ? (tr ? tr('shortAccount') : '账号')
        : route && route.startsWith('zai') ? 'GLM'
        : route || ''

    function fmtResetLong(resetAt, tr) {
      if (!resetAt) return ''
      const d = resetAt - Date.now()
      if (d <= 0) return ''
      const days = Math.floor(d / 86400000)
      const hh = Math.floor((d % 86400000) / 3600000)
      const mm = Math.floor((d % 3600000) / 60000)
      const zhMode = tr('lang') === 'zh'
      if (zhMode) {
        if (days > 0) return days + ' 天 ' + hh + ' 小时'
        if (hh > 0) return hh + ' 小时 ' + mm + ' 分钟'
        return Math.max(1, mm) + ' 分钟'
      }
      if (days > 0) return days + 'd ' + hh + 'h'
      if (hh > 0) return hh + 'h ' + mm + 'm'
      return Math.max(1, mm) + 'm'
    }

    function relTime(ts, tr) {
      if (!ts) return ''
      const s = Math.max(0, Math.floor((Date.now() - ts) / 1000))
      if (s < 10) return tr('relJustNow')
      if (s < 60) return tr('relSecAgo', { n: s })
      if (s < 3600) return tr('relMinAgo', { n: Math.floor(s / 60) })
      return tr('relHourAgo', { n: Math.floor(s / 3600) })
    }

    function pctColor(pc) {
      return pc >= 80 ? 'var(--dsw-alias-state-error-primary,#f04438)' : pc >= 50 ? 'var(--dsw-alias-state-warn-primary,#f79009)' : 'var(--dsw-alias-state-success-primary,#12b76a)'
    }
    function dotState(p) {
      const ws = (p && p.windows) || []
      if (ws.length) {
        const max = Math.max.apply(null, ws.map((w) => w.usedPct || 0))
        return max >= 80 ? 'error' : max >= 50 ? 'warning' : 'done'
      }
      if (p && p.balance) return p.balance.available === false ? 'error' : 'done'
      return 'idle'
    }
    function statusColor(p) {
      const st = dotState(p)
      return st === 'error' ? 'var(--dsw-alias-state-error-primary,#f04438)' : st === 'warning' ? 'var(--dsw-alias-state-warn-primary,#f79009)' : st === 'done' ? 'var(--dsw-alias-state-success-primary,#12b76a)' : 'var(--dsw-alias-label-tertiary,#98a2b3)'
    }

    function summaryOf(snap, tr) {
      const provs = ((snap && snap.providers) || []).filter((p) => p && (p.balance || (p.windows && p.windows.length)))
      const multi = provs.length > 1
      const trFn = tr || ((k, v) => {
        let out = (zh[k] != null ? zh[k] : k)
        if (v) for (const kk of Object.keys(v)) out = out.split('{' + kk + '}').join(String(v[kk]))
        return out
      })
      const parts = []
      for (const p of provs) {
        const nm = multi ? shortName(p.route, trFn) + ' ' : ''
        let seg = ''
        if (p.balance) seg += fmtBalance(p.balance, tr)
        if (p.windows && p.windows.length) {
          seg += (seg ? ' · ' : '') + p.windows.map((w) => windowLabel(w, trFn) + ' ' + (w.countBased ? trFn('remainCalls', { n: w.remaining != null ? w.remaining : '—', m: w.limit != null ? w.limit : '—' }) : trFn('remainCompact', { n: 100 - Math.round(w.usedPct) }))).join(' · ')
        }
        if (seg) parts.push(nm + seg)
      }
      return parts.join('  ·  ')
    }
    function hasDisplayable(snap) {
      return !!((snap && snap.providers) || []).some((p) => p && (p.balance || (p.windows && p.windows.length)))
    }

    // ---- 原型归类 + 紧急度 + 分组排序
    function kindOf(p) {
      if (p && p.windows && p.windows.length) return 'sub'
      if (p && p.balance) return p.adapter === 'deepseek-account' ? 'wallet' : 'api'
      return 'other'
    }
    function urgencyOf(p) {
      if (p && p.windows && p.windows.length) return Math.max.apply(null, p.windows.map((w) => w.usedPct || 0))
      if (p && p.balance && p.balance.available === false) return 100
      return 0
    }
    function groupProviders(list, currentRoute) {
      const order = [
        { key: 'current', labelKey: 'groupCurrent' },
        { key: 'sub', labelKey: 'groupSub' },
        { key: 'api', labelKey: 'groupApi' },
        { key: 'wallet', labelKey: 'groupWallet' },
        { key: 'other', labelKey: 'groupOther' },
      ]
      const groups = { current: [], sub: [], api: [], wallet: [], other: [] }
      const rest = []
      for (const p of list || []) {
        if (currentRoute && p.route === currentRoute) groups.current.push(p)
        else rest.push(p)
      }
      rest
        .slice()
        .sort((a, b) => {
          const ka = ['sub', 'api', 'wallet', 'other'].indexOf(kindOf(a))
          const kb = ['sub', 'api', 'wallet', 'other'].indexOf(kindOf(b))
          if (ka !== kb) return ka - kb
          return urgencyOf(b) - urgencyOf(a)
        })
        .forEach((p) => groups[kindOf(p)].push(p))
      const out = order
        .map((o) => ({ key: o.key, labelKey: o.labelKey, items: groups[o.key] }))
        .filter((g) => g.items.length > 0)
      const nonCurrent = out.filter((g) => g.key !== 'current')
      if (!groups.current.length && nonCurrent.length <= 1) return null
      return out
    }

    // ---------------------------------------------------------------- api
    function createApi(ctx) {
      const unwrap = async (endpoint, payload) => {
        const res = await fetch('model-usage/' + endpoint, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ endpoint, payload }),
        })
        if (!res.ok) throw new Error('HTTP ' + res.status)
        const r = await res.json()
        if (r && r.ok) return r.value
        throw new Error((r && r.error && r.error.message) || ('rpc failed: ' + endpoint))
      }
      return {
        snapshot: (opts) => unwrap('snapshot', opts || {}),
        sessionProvider: (sessionId) => unwrap('session-provider', { sessionId }),
        stats: (opts) => unwrap('stats', opts || {}),
        diagnose: () => unwrap('diagnose', {}),
        config: () => unwrap('config', {}),
        updateCheck: (force) => unwrap('update-check', { force: !!force }),
      }
    }

    let CFG_PROMISE = null
    function useCfg(api) {
      const [cfg, setCfg] = useState(null)
      useEffect(() => {
        let alive = true
        CFG_PROMISE = CFG_PROMISE || api.config().catch(() => null)
        CFG_PROMISE.then((c) => { if (!alive) return; setCfg(c) })
        return () => { alive = false }
      }, [])
      return cfg
    }

    function useSnapshot(api) {
      const [snap, setSnap] = useState(null)
      const [, setTick] = useState(0)
      const [busy, setBusy] = useState(false)
      useEffect(() => {
        let alive = true
        const load = async (force) => {
          try {
            const s = await api.snapshot(force ? { refresh: true } : {})
            if (!alive) return
            setSnap(s)
          } catch {}
        }
        load()
        const iv = setInterval(() => { if (document.visibilityState === 'visible') load() }, 60000)
        const tv = setInterval(() => setTick((x) => x + 1), 10000)
        const vis = () => { if (document.visibilityState === 'visible') load() }
        document.addEventListener('visibilitychange', vis)
        return () => {
          alive = false
          clearInterval(iv)
          clearInterval(tv)
          document.removeEventListener('visibilitychange', vis)
        }
      }, [])
      const refresh = useCallback(async () => {
        setBusy(true)
        try { setSnap(await api.snapshot({ refresh: true })) } catch {} finally { setBusy(false) }
      }, [])
      return { snap, busy, refresh }
    }

    function useUsageSummary(api) {
      const [stats, setStats] = useState(null)
      useEffect(() => {
        let alive = true
        api.stats({ days: 7 }).then((v) => { if (alive) setStats(v) }).catch(() => {})
        return () => { alive = false }
      }, [])
      return stats
    }

    /** 当前供应商控制器：客户端会话投影（模型切换即时生效）+ 宿主 lastActive 兜底 */
    function createSelectionController(ctx, api) {
      const ctrl = {
        route: null,
        listeners: new Set(),
        get() { return this.route },
        set(r) {
          if (!r || r === this.route) return
          this.route = r
          for (const l of [...this.listeners]) { try { l(r) } catch {} }
        },
        subscribe(l) { this.listeners.add(l); return () => this.listeners.delete(l) },
      }
      api.sessionProvider(null).then((r) => {
        if (r && r.route && !ctrl.route) ctrl.set(r.route)
      }).catch(() => {})
      try {
        const sessions = ctx.sessions
        const attached = new WeakSet()
        const attach = (session) => {
          if (!session || attached.has(session)) return
          try {
            const face = session.projections.faceOf('modelSelection')
            attached.add(session)
            const read = () => {
              try {
                const snapv = face.getSnapshot()
                const pick = (snapv && (snapv.next || snapv.lastUsed)) || null
                if (pick && pick.provider) ctrl.set(pick.provider)
              } catch {}
            }
            read()
            face.subscribe(read)
          } catch {}
        }
        const attachAll = () => {
          try {
            const snap = sessions.list.getSnapshot()
            for (const sid of Object.keys(snap.byId || {})) {
              try {
                const b = sessions.binding(sid)
                if (b && b.session) attach(b.session)
              } catch {}
            }
          } catch {}
        }
        attachAll()
        sessions.list.subscribe(attachAll)
      } catch {}
      return ctrl
    }

    // ---------------------------------------------------------------- atoms
    // [路由正则, slug, 形状]：不透明方形品牌标用 rounded 方形，透明图形标用白底圆形
    const LOGO_SLUGS = [
      [/^deepseek/, 'deepseek', 'circle'],
      [/^(zai|glm|bigmodel|zhipu|chatglm)/, 'zai', 'square'],
      [/^openai/, 'openai', 'circle'],
      [/^anthropic/, 'anthropic', 'circle'],
      [/^(google|vertex)/, 'googlegemini', 'circle'],
      [/^(moonshot|kimi)/, 'kimi', 'square'],
      [/^openrouter/, 'openrouter', 'square'],
      [/^minimax/, 'minimax', 'square'],
      [/^opencode/, 'opencode', 'square'],
      [/^xai/, 'xai', 'circle'],
      [/^(amazon-bedrock|bedrock)/, 'aws', 'circle'],
      [/^azure/, 'azure', 'circle'],
      [/^baseten/, 'baseten', 'square'],
      [/^cloudflare/, 'cloudflare', 'circle'],
      [/^fireworks/, 'fireworks', 'circle'],
      [/^github-copilot/, 'github', 'circle'],
      [/^groq/, 'groq', 'circle'],
      [/^huggingface/, 'huggingface', 'circle'],
      [/^meta/, 'meta', 'circle'],
      [/^mistral/, 'mistral', 'circle'],
      [/^nvidia/, 'nvidia', 'circle'],
      [/^qwen/, 'qwen', 'circle'],
      [/^together/, 'together', 'circle'],
      [/^vercel/, 'vercel', 'circle'],
      [/^(xiaomi|mimo)/, 'xiaomi', 'circle'],
    ]
    function logoSpec(route) {
      for (const [re, slug, shape] of LOGO_SLUGS) if (re.test(route || '')) return { slug, shape }
      return null
    }

    function Logo({ route, slug, size = 24, bare = false }) {
      const [failed, setFailed] = useState(false)
      const spec = slug ? { slug, shape: 'circle' } : logoSpec(route)
      if (spec && !failed && bare) {
        return h('span', { className: 'dmu-logo', style: { width: size, height: size, background: 'transparent', border: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }, title: route || '' },
          h('img', {
            src: 'model-usage/logo/' + spec.slug + '.svg',
            alt: route || '',
            width: size,
            height: size,
            style: { display: 'block', objectFit: 'contain' },
            onError: () => setFailed(true),
          }))
      }
      if (spec && !failed) {
        const square = spec.shape === 'square'
        return h('span', {
          className: 'dmu-logo',
          style: square
            ? { width: size, height: size, borderRadius: Math.max(4, Math.round(size * 0.26)), background: 'transparent' }
            : { width: size, height: size, background: 'var(--dsw-alias-bg-layer-1,#fff)', border: '1px solid var(--dsw-alias-border-l1,#e3e7ed)' },
          title: route || '',
        },
          h('img', {
            src: 'model-usage/logo/' + spec.slug + '.svg',
            alt: route || '',
            width: square ? size : size - 6,
            height: square ? size : size - 6,
            style: { display: 'block', margin: 'auto', objectFit: 'contain', borderRadius: square ? Math.max(4, Math.round(size * 0.26)) : 0 },
            onError: () => setFailed(true),
          }))
      }
      const s = { width: size, height: size, fontSize: Math.round(size * 0.46) }
      let bg = 'linear-gradient(135deg,#8b93a1,#6b7480)'
      let ch = '◇'
      if (route === 'deepseek-official' || route === 'deepseek') { bg = 'linear-gradient(135deg,#4D6BFE,#7a94ff)'; ch = 'D' }
      else if (route === 'deepseek-account') { bg = 'linear-gradient(135deg,#4D6BFE,#7c5cf0)'; ch = 'A' }
      else if (route && route.startsWith('zai')) { bg = 'linear-gradient(135deg,#0ea5a0,#12b76a)'; ch = 'G' }
      return h('span', { className: 'dmu-logo', style: { ...s, background: bg } }, ch)
    }

    function StatusPill({ ok, okText, badText }) {
      return h(P.Pill, { active: false, style: {
        background: ok ? 'color-mix(in srgb,var(--dsw-alias-state-success-primary,#12b76a) 12%,transparent)' : 'color-mix(in srgb,var(--dsw-alias-state-error-primary,#f04438) 12%,transparent)',
        color: ok ? 'var(--dsw-alias-state-success-primary,#12b76a)' : 'var(--dsw-alias-state-error-primary,#f04438)',
      } }, ok ? '✓ ' + okText : '✕ ' + badText)
    }
    function PlanPill({ children }) {
      return h(P.Pill, { active: true }, children)
    }

    /** 图1 规范式窗口行：名称 + 剩余 N% + 重置倒计时 + 剩余填充细条 */
    function windowLabel(w, tr) {
      if (w.key === 'rolling') return tr('limitRolling')
      if (w.key === 'weekly') return tr('limitWeekly')
      if (w.key === 'mcp') return tr('limitMcp')
      if (w.key === 'monthly') return tr('limitMonthly')
      if (w.key === 'daily') return tr('limitDaily')
      if (w.key === 'premium_interactions') return tr('copilotPremium')
      if (w.key === 'chat') return tr('copilotChat')
      if (w.key === 'completions') return tr('copilotCompletions')
      return w.label || ''
    }
    /** 额度圆环：弧长 = 剩余百分比，环内显示数字（小号） */
    function QuotaRing({ remain }) {
      const pct = Math.max(0, Math.min(100, Math.round(remain)))
      const color = pct >= 50
        ? 'var(--dsw-alias-label-primary,#191f28)'
        : pct >= 20
          ? 'var(--dsw-alias-state-warn-primary,#f79009)'
          : 'var(--dsw-alias-state-error-primary,#f04438)'
      const C = 2 * Math.PI * 12.5
      const offset = C * (1 - pct / 100)
      return h('span', { className: 'dmu-ring', title: pct + '%' },
        h('svg', { width: 30, height: 30, viewBox: '0 0 30 30', 'aria-hidden': true },
          h('circle', { cx: 15, cy: 15, r: 12.5, fill: 'none', 'stroke-width': 3, style: { stroke: 'var(--dsw-alias-border-l2,#dfe3e8)' } }),
          h('circle', {
            cx: 15, cy: 15, r: 12.5, fill: 'none', 'stroke-width': 3,
            'stroke-dasharray': C.toFixed(1) + ' ' + C.toFixed(1),
            'stroke-dashoffset': offset.toFixed(1),
            'stroke-linecap': 'round',
            transform: 'rotate(-90 15 15)',
            style: { stroke: color },
          })),
        h('span', { className: 'pct', style: { color } }, pct))
    }

    function WinRow({ w, tr }) {
      const used = Math.round(w.usedPct)
      const remain = 100 - used
      const resetLong = fmtResetLong(w.resetAt, tr)
      const fillColor = used >= 80 ? 'var(--dsw-alias-state-error-primary,#f04438)' : used >= 50 ? 'var(--dsw-alias-state-warn-primary,#f79009)' : 'var(--dsw-alias-label-primary,#191f28)'
      return h('div', { className: 'win' },
        h('div', { className: 't' },
          h('span', { className: 'lb' }, windowLabel(w, tr)),
          h('b', null, w.countBased && w.remaining != null
            ? tr('remainCalls', { n: w.remaining, m: w.limit != null ? w.limit : '—' })
            : tr('remaining', { n: remain }))),
        h('div', { className: 'track' },
          h('div', { className: 'fill', style: { width: remain + '%', background: fillColor } })),
        h('div', { className: 'f' },
          h('span', null, resetLong ? tr('resetIn', { t: resetLong }) : ''),
          used >= 50 ? h('span', { className: 'wh', style: { color: used >= 80 ? 'var(--dsw-alias-state-error-primary,#f04438)' : 'var(--dsw-alias-state-warn-primary,#f79009)' } }, used >= 80 ? tr('critHigh') : tr('warnHigh')) : null),
      )
    }

    /** 四原型卡片 */
    function errText(err, tr) {
      const kind = err && err.kind
      const code = (err && err.code) || ''
      const raw = (err && err.message) || ''
      if (kind) {
        const key = { auth: 'errUnauthorized', 'rate-limit': 'errRateLimit', timeout: 'errTimeout', shape: 'errShape', config: 'errConfig', provider: 'errProvider', server: 'errServer', http: 'errHttp', network: 'errNetwork' }[kind] || 'errGeneric'
        return { text: tr(key), raw }
      }
      const text = /unauthorized/.test(code) ? tr('errUnauthorized')
        : /http/.test(code) ? tr('errHttp')
          : /shape|config/.test(code) ? tr('errShape')
            : /fetch-failed/.test(code) ? tr('errNetwork')
              : tr('errGeneric')
      return { text, raw }
    }

    function ProviderCard({ p, tr }) {
      const kind = kindOf(p)
      const maxPct = urgencyOf(p)
      const kids = []

      const headerKids = [h(Logo, { route: p.route, slug: p.logoSlug, size: 22 }), h('span', null, displayNameOf(p, tr))]
      if (p.route && p.route !== displayNameOf(p, tr)) headerKids.push(h('span', { className: 'route' }, p.route))
      if (typeof p.adapter === 'string' && p.adapter.endsWith(':auto')) headerKids.push(h('span', { className: 'dmu-meta' }, tr('autoDetected')))
      if (kind === 'sub' && p.plan) headerKids.push(h(PlanPill, null, p.plan))
      if (kind === 'api' && p.balance) {
        headerKids.push(h(StatusPill, { ok: p.balance.available !== false, okText: tr('available'), badText: tr('unavailable') }))
      }
      headerKids.push(h('span', { className: 'dmu-meta' },
        p.status === 'stale'
          ? tr('stale', { ago: relTime(p.fetchedAt, tr) })
          : p.fetchedAt ? relTime(p.fetchedAt, tr) : ''))
      kids.push(h('div', { className: 'ph', key: 'ph' }, headerKids))

      if (kind === 'sub') {
        kids.push(h('div', { className: 'winrow', key: 'win' },
          p.windows.map((w, i) => h(WinRow, { key: w.key || i, w, tr }))))
      }

      if (kind === 'api' && p.balance) {
        kids.push(h('div', { className: 'dmu-big', key: 'big' },
          fmtBalance(p.balance, tr),
          h('small', null, p.balance.currency || '')))
        const capParts = [tr('totalBalance')]
        if (p.balance.toppedUp) capParts.push(tr('toppedUpBalance') + ' ' + curSym(p.balance.currency) + groupNum(p.balance.toppedUp))
        if (p.balance.granted) capParts.push(tr('grantedBalance') + ' ' + curSym(p.balance.currency) + groupNum(p.balance.granted))
        if (p.balance.used) capParts.push(tr('usedBalance') + ' ' + curSym(p.balance.currency) + groupNum(p.balance.used))
        kids.push(h('div', { className: 'dmu-cap', key: 'cap' }, capParts.join(' · ')))
      }

      if (kind === 'other') {
        kids.push(h('div', { className: 'dmu-mutedline', key: 'noquota', style: { marginTop: 8 } },
          tr('noQuotaApi'), h('div', { style: { marginTop: 2 } }, tr('noQuotaHint'))))
      }

      if (kind === 'wallet' && p.balance) {
        const totalN = Number(p.balance.total) || 0
        const topN = Number(p.balance.toppedUp) || 0
        const graN = Number(p.balance.granted) || 0
        const base = (totalN > 0) ? totalN : ((topN + graN) || 1)
        const wTop = Math.round((topN / base) * 100)
        const wGra = Math.max(0, 100 - wTop)
        kids.push(h('div', { className: 'dmu-big', key: 'big' },
          fmtBalance(p.balance, tr),
          h('small', null, tr('totalBalance'))))
        kids.push(h('div', { className: 'dmu-seg', key: 'seg' },
          h('span', { style: { width: wTop + '%', background: 'var(--dsw-alias-state-business-primary,#4176E6)' } }),
          h('span', { style: { width: wGra + '%', background: 'var(--dmu-violet,#7c5cf0)' } })))
        kids.push(h('div', { className: 'dmu-legend', key: 'seg-leg' },
          h('span', null, h('i', { style: { background: 'var(--dsw-alias-state-business-primary,#4176E6)' } }), tr('toppedUpBalance') + ' ' + curSym(p.balance.currency) + (p.balance.toppedUp || '0')),
          h('span', null, h('i', { style: { background: 'var(--dmu-violet,#7c5cf0)' } }), tr('grantedBalance') + ' ' + curSym(p.balance.currency) + (p.balance.granted || '0'))))
      }

      if (p.status === 'needs-credential') {
        kids.push(h('div', { className: 'dmu-warnline', key: 'st' }, '⚠ ' + tr('needsCred') + '：' + ((p.credential && p.credential.refs) || []).join(' / ')))
      } else if (p.error) {
        const et = errText(p.error, tr)
        const seconds = p.nextRetryAt ? Math.max(0, Math.ceil((p.nextRetryAt - Date.now()) / 1000)) : 0
        kids.push(h('div', { className: 'dmu-errline', key: 'st', title: et.raw }, '⚠ ' + et.text + (seconds > 0 ? ' · ' + tr('retryIn', { s: seconds }) : '')))
      }

      const cls = 'dmu-pcard' + (kind === 'sub' && maxPct >= 80 ? ' crit' : '')
      return h('div', { className: cls }, kids)
    }

    function renderGroups(list, tr, currentRoute) {
      // 与第一方「模型」页同规：未登录账号不渲染；无额度接口的供应商只有「当前在用」时显示
      const filtered = (list || []).filter((p) => p && (
        (p.status !== 'idle' && p.status !== 'needs-signin') ||
        (p.status === 'idle' && p.route && currentRoute && p.route === currentRoute)
      ))
      const groups = groupProviders(filtered, currentRoute)
      const out = []
      if (groups === null) {
        for (const p of filtered) out.push(h(ProviderCard, { key: p.route, p, tr }))
        return out
      }
      let first = true
      for (const g of groups) {
        out.push(h('div', { className: 'dmu-kicker', key: 'k-' + g.key }, tr(g.labelKey)))
        for (const p of g.items) out.push(h(ProviderCard, { key: p.route + ':' + g.key, p, tr }))
        first = false
      }
      return out
    }

    // 打开 DSH 设置面板并定位到本插件的分区。
    // 说明：DSH 客户端未公开「打开设置分区」的 API（settings.section 只拿到 close），
    // 因此按 UI 语义定位：点设置入口 → 在设置导航里找到本分区标题（左列优先）。
    const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms))
    async function openUsageInSettings(tr) {
      const norm = (v) => String(v || '').replace(/\s+/g, '').toLowerCase()
      const visible = (el) => { try { const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0 } catch { return false } }
      const findByText = (labels) => {
        const set = new Set(labels.map(norm))
        const hits = [...document.querySelectorAll('button,[role="button"],a,[role="menuitem"],[role="tab"],li,div')]
          .filter((el) => set.has(norm(el.textContent)) && el.children.length <= 6 && visible(el))
        if (!hits.length) return null
        // 设置导航在左列：取 x 最小者，避免命中内容区同名标题
        return hits.sort((a, b) => a.getBoundingClientRect().x - b.getBoundingClientRect().x)[0]
      }
      const pressSettingsShortcut = () => {
        // 只派发一次（document 冒泡到 window）：0.3 的快捷键是 toggle，重复派发会把刚打开的设置又关掉
        try {
          document.dispatchEvent(new KeyboardEvent('keydown', {
            key: ',', code: 'Comma', keyCode: 188, which: 188,
            metaKey: true, altKey: true, bubbles: true, cancelable: true,
          }))
        } catch {}
      }
      const navLabels = [zh.nav, en.nav]
      const settingsOpen = () => !!findByText(navLabels) || /通用设置|General settings/i.test(document.body.innerText.slice(0, 4000))
      // 1) 快捷键 ⌥⌘, 打开设置（0.2.1+ 设置收在账号菜单里）
      if (!settingsOpen()) pressSettingsShortcut()
      for (let i = 0; i < 30; i++) {
        if (i === 14 && !settingsOpen()) pressSettingsShortcut()
        await sleepMs(50)
        const item = findByText(navLabels)
        if (item) { item.click(); return true }
      }

      // 2) 兜底：账号菜单 → 设置
      const menuBtn = [...document.querySelectorAll('button[aria-haspopup="menu"]')]
        .filter((b) => { const r = b.getBoundingClientRect(); return r.x < 320 && r.y > window.innerHeight * 0.5 && visible(b) })
        .pop()
      if (menuBtn) {
        menuBtn.click()
        await sleepMs(250)
        const entry = findByText(['设置', 'Settings'])
        if (entry) entry.click()
        for (let i = 0; i < 30; i++) {
          await sleepMs(50)
          const item = findByText(navLabels)
          if (item) { item.click(); return true }
        }
      }
      return false
    }

    function UsageModal({ api, snap, busy, refresh, onClose, tr, sessionId }) {
      useLocaleTick()
      const [diag, setDiag] = useState(null)
      const [diagBusy, setDiagBusy] = useState(false)
      const runDiagnose = () => {
        if (diagBusy) return
        setDiagBusy(true)
        api.diagnose().then((v) => setDiag(v)).catch(() => {}).finally(() => { setDiagBusy(false); refresh() })
      }
      useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape') onClose() }
        document.addEventListener('keydown', onKey)
        return () => document.removeEventListener('keydown', onKey)
      }, [onClose])
      const providers = (snap && snap.providers) || []
      return h(P.Modal, {
        open: true,
        onClose,
        className: 'dmu-modal-w',
        title: tr('nav'),
        closeLabel: tr('close'),
        contentClassName: 'dmu-mbody',
        footer: h('div', { className: 'dmu-row', style: { justifyContent: 'space-between', gap: 8, width: '100%' } },
          h(P.Button, {
            variant: 'outline', size: 'sm',
            style: { color: 'var(--dsw-alias-state-business-primary,#4176E6)', fontWeight: 600 },
            onClick: () => { onClose(); setTimeout(() => { openUsageInSettings(tr).catch(() => {}) }, 200) },
          }, h('span', { className: 'dmu-ico' },
            h('svg', { viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, width: 14, height: 14, 'aria-hidden': true },
              h('path', { d: 'M2.5 13.5h11', 'stroke-linecap': 'round' }),
              h('path', { d: 'M4.5 11V8M8 11V4.5M11.5 11V6.5', 'stroke-linecap': 'round' }))),
            ' ' + tr('viewFullStats'), ' →'),
          h('span', { style: { display: 'flex', gap: 8 } },
            h(P.Button, { variant: 'outline', size: 'sm', onClick: runDiagnose, disabled: diagBusy }, (diagBusy ? '… ' : '') + tr('diagnoseBtn')),
            h(P.Button, { variant: 'outline', size: 'sm', onClick: refresh, disabled: busy }, (busy ? '… ' : '') + '↻ ' + tr('refreshAll')),
            h(P.Button, { variant: 'primary', size: 'sm', onClick: onClose }, tr('close')))),
      },
        [
          h(ModalUsageSummary, { key: 'summary', api, tr }),
          diag
            ? h('div', { key: 'diag', className: 'dmu-pcard' },
              h('div', { className: 'dmu-kicker' }, tr('diagnoseTitle')),
              ...(diag.results || []).map((r) => h('div', { key: r.route, className: 'dmu-mutedline', style: { fontSize: 12, lineHeight: 1.7 } },
                displayNameOf(r, tr) + ' · ' + (r.ok ? tr('diagnoseOk') : r.adapter === 'none' ? tr('diagnoseIdle') : tr('diagnoseFailed') + (r.kind ? ' [' + r.kind + ']' : '')) + ' · ' + r.elapsedMs + 'ms' + (r.message ? ' · ' + r.message : ''))))
            : null,
          ...(providers.length ? renderGroups(providers, tr, sessionId) : [h('div', { key: 'empty', className: 'dmu-mutedline' }, '…')]),
        ])
    }

    function ModalUsageSummary({ api, tr }) {
      const stats = useUsageSummary(api)
      if (!stats) return null
      const days = (stats.days || []).slice(-7)
      const total7 = days.reduce((s2, d) => s2 + d.tokens, 0)
      const maxD = Math.max.apply(null, days.map((d) => d.tokens).concat([1]))
      const peak = days.reduce((m, d) => Math.max(m, d.tokens), 0)
      const firstDate = days.length ? days[0].date : ''
      const lastDate = days.length ? days[days.length - 1].date : ''
      const m1 = firstDate.slice(5, 7)
      const m2 = lastDate.slice(5, 7)
      const sameMonth = m1 && m2 && m1 === m2
      const headerText = sameMonth ? tr('last7Month', { m: Number(m1) }) : tr('tab7d')
      const stat = (label, value) => h('div', { className: 'dmu-sumstat', key: label },
        h('div', { className: 'k' }, label),
        h('div', { className: 'v' }, value))
      return h('div', { className: 'dmu-pcard' },
        h('div', { className: 'dmu-sumwrap' },
          h('div', { className: 'dmu-sumleft' },
            h('div', { className: 'dmu-sumhead' }, h('span', { className: 'k' }, tr('modalStatsTitle'))),
            h('div', { className: 'dmu-summrow' },
              stat(tr('kpiRequests'), String(stats.today.requests)),
              stat(tr('kpiTokens'), fmtTokens(stats.today.tokens, tr)),
              stats.today.cacheHitRate != null ? stat(tr('kpiCacheHit'), stats.today.cacheHitRate + '%') : null),
            h('div', { className: 'dmu-sumtext' }, tr('last7Tokens', { n: fmtTokens(total7, tr) }))),
          h('div', { className: 'dmu-sumright', role: 'img', 'aria-label': tr('last7Trend') },
            h('div', { className: 'rh' },
              h('span', { className: 't' }, headerText),
              peak > 0 ? h('span', { className: 'm' }, tr('peakLabel', { v: fmtTokens(peak, tr) })) : null),
            h('div', null,
              h('div', { className: 'dmu-sparkbars' },
                days.map((d, i) => h('i', {
                  key: i,
                  style: { height: Math.max(3, Math.round((d.tokens / maxD) * 46)) + 'px' },
                  title: d.date.slice(5) + ' · ' + fmtTokens(d.tokens, tr) + ' tokens',
                }))),
              h('div', { className: 'dmu-sparkaxis' },
                days.map((d, i) => {
                  const mm = d.date.slice(5, 7)
                  const dd = d.date.slice(8, 10)
                  const prev = i > 0 ? days[i - 1].date.slice(5, 7) : mm
                  return h('span', { key: i }, mm !== prev ? Number(mm) + '/' + Number(dd) : String(Number(dd)))
                })))))
      )
    }

    // 当前会话所选模型对应的供应商
    function currentProviderOf(snap, provs) {
      const route = (snap && snap.sessionProvider) || ''
      return provs.find((p) => p.route === route) || provs.find((p) => p.route === (snap && snap.sessionRoute)) || provs[0]
    }
    // 指定供应商最紧的窗口
    function tightestOfProvider(p) {
      let best = null
      for (const w of (p && p.windows) || []) {
        if (!w || w.countBased) continue
        const pct = 100 - Math.round(w.usedPct)
        if (!best || pct < best.pct) best = { pct, window: w }
      }
      return best
    }
    // 所有供应商中最紧的窗口（保留给别处使用）
    function tightestOf(provs) {
      let best = null
      for (const p of provs) {
        for (const w of p.windows || []) {
          if (!w || w.countBased) continue
          const pct = 100 - Math.round(w.usedPct)
          if (!best || pct < best.pct) best = { pct, provider: p, window: w }
        }
      }
      return best
    }

    // 输入框底部状态栏的额度入口（shell.bottom）
    function BottomQuotaBar(props) {
      const { api, sel } = props
      const tr = trWith(props.t)
      useLocaleTick()
      const { snap, busy, refresh } = useSnapshot(api)
      const display = useDisplay(api)
      const [open, setOpen] = useState(false)
      const [selRoute, setSelRoute] = useState(sel ? sel.get() : null)
      useEffect(() => {
        if (!sel) return
        return sel.subscribe((r) => setSelRoute(r))
      }, [sel])
      if (!display.bottom) return null
      const provs = ((snap && snap.providers) || []).filter(Boolean)
      if (!provs.length) return null
      const cur = (selRoute ? provs.find((p) => p.route === selRoute) : null) || currentProviderOf(snap, provs)
      if (!cur) return null
      const best = tightestOfProvider(cur)
      const tightest = best ? best.pct : null
      const balanceText = cur && cur.balance ? fmtBalance(cur.balance, tr) : null
      const color = tightest == null
        ? 'var(--dsw-alias-label-tertiary,#98a2b3)'
        : tightest >= 50 ? 'var(--dsw-alias-label-primary,#191f28)'
          : tightest >= 20 ? 'var(--dsw-alias-state-warn-primary,#f79009)'
            : 'var(--dsw-alias-state-error-primary,#f04438)'
      const C = 2 * Math.PI * 5.5
      const off = tightest == null ? C : C * (1 - Math.max(0, Math.min(100, tightest)) / 100)
      const nameText = displayNameOf(cur, tr)
      const noQuota = tightest == null && !balanceText
      const title = nameText + (tightest != null && !balanceText ? ' · ' + tightest + '%' : '') + (balanceText ? ' · ' + balanceText : '') + (noQuota ? ' · ' + tr('noQuotaApi') : '') + ' · ' + tr('footName')
      return [
        h('button', {
          key: 'item',
          type: 'button',
          className: 'dmu-bitem',
          title,
          onClick: () => setOpen(true),
        },
          tightest == null || balanceText
            ? h(Logo, { route: cur.route, slug: cur.logoSlug, size: 13 })
            : h('svg', { width: 14, height: 14, viewBox: '0 0 14 14', 'aria-hidden': true, className: 'dmu-bitem-ring' },
              h('circle', { cx: 7, cy: 7, r: 5.5, fill: 'none', 'stroke-width': 1.6, style: { stroke: 'var(--dsw-alias-border-l2,#dfe3e8)' } }),
              h('circle', {
                cx: 7, cy: 7, r: 5.5, fill: 'none', 'stroke-width': 1.6,
                'stroke-dasharray': C.toFixed(1) + ' ' + C.toFixed(1),
                'stroke-dashoffset': off.toFixed(1),
                'stroke-linecap': 'round',
                transform: 'rotate(-90 7 7)',
                style: { stroke: color },
              })),
          h('span', { className: 'dmu-bitem-text' }, nameText,
            tightest != null && !balanceText ? h('b', null, ' ' + tightest + '%') : null,
            balanceText ? h('b', null, ' ' + balanceText) : null,
            noQuota ? h('span', { style: { opacity: 0.7, marginLeft: 4 } }, tr('noQuotaApi')) : null)),
        open && h(UsageModal, {
          key: 'modal', api, snap, busy, refresh,
          onClose: () => setOpen(false), tr, sessionId: snap.sessionProvider,
        }),
      ]
    }

    // 会话头部右侧的圆形统计按钮（环 + 中心 logo；hover 显示额度卡片，点击打开弹窗）
    function HeaderUsageButton(props) {
      const { api, sel } = props
      const tr = trWith(props.t)
      useLocaleTick()
      const { snap, busy, refresh } = useSnapshot(api)
      const display = useDisplay(api)
      const [open, setOpen] = useState(false)
      const [hover, setHover] = useState(null)
      const [selRoute, setSelRoute] = useState(sel ? sel.get() : null)
      const btnRef = useRef(null)
      useEffect(() => {
        if (!sel) return
        return sel.subscribe((r) => setSelRoute(r))
      }, [sel])
      if (!display.header) return null
      const provs = ((snap && snap.providers) || []).filter(Boolean)
      if (!provs.length) return null
      // 按当前会话的供应商显示；没有额度接口也显示它自己（不要回落成别的供应商）
      const cur = (selRoute ? provs.find((p) => p.route === selRoute) : null) || currentProviderOf(snap, provs)
      if (!cur) return null
      const best = tightestOfProvider(cur)
      const tightest = best ? best.pct : null
      const balanceTextH = cur.balance ? fmtBalance(cur.balance, tr) : null
      const noQuota = tightest == null && !balanceTextH
      const color = tightest == null
        ? 'var(--dsw-alias-label-tertiary,#98a2b3)'
        : tightest >= 50 ? 'var(--dsw-alias-label-primary,#191f28)'
          : tightest >= 20 ? 'var(--dsw-alias-state-warn-primary,#f79009)'
            : 'var(--dsw-alias-state-error-primary,#f04438)'
      const R = 9.8
      const C = 2 * Math.PI * R
      const off = tightest == null ? C : C * (1 - Math.max(0, Math.min(100, tightest)) / 100)
      const title = displayNameOf(cur, tr) + (tightest != null ? ' · ' + tightest + '%' : balanceTextH ? ' · ' + balanceTextH : ' · ' + tr('noQuotaApi'))
      const onEnter = () => {
        try {
          const r = btnRef.current ? btnRef.current.getBoundingClientRect() : null
          if (r) setHover({ top: Math.round(r.bottom + 8), right: Math.round(Math.max(8, window.innerWidth - r.right)) })
        } catch {}
      }
      const card = hover && cur
        ? ReactDOM.createPortal(
          h('div', {
            className: 'dmu-pop',
            style: { top: hover.top, right: hover.right },
            onMouseEnter: () => {},
            onMouseLeave: () => setHover(null),
          },
            h('div', { className: 'nm' }, displayNameOf(cur, tr),
              tightest != null ? h('span', { className: 'pct' }, tightest + '%') : (balanceTextH ? h('span', { className: 'pct' }, balanceTextH) : null)),
            noQuota
              ? h('div', { className: 'dmu-mutedline', style: { marginTop: 8 } }, tr('noQuotaApi'), h('div', { style: { marginTop: 2 } }, tr('noQuotaHint')))
              : null,
            ((cur.windows && cur.windows.length) ? (cur.windows || []).slice(0, 3) : (cur.balance ? [{ key: 'balance', label: '', usedPct: 0, balanceRow: true }] : [])).map((w, i) => {
              if (w.balanceRow) {
                return h('div', { className: 'win', key: i },
                  h('div', { className: 't' }, (cur.balance.labelKey ? tr(cur.balance.labelKey) : cur.balance.label) || tr('balanceLabel'), h('b', null, fmtBalance(cur.balance, tr))))
              }
              const used = Math.round(w.usedPct)
              const remain = 100 - used
              if (w.countBased) {
                return h('div', { className: 'win', key: i },
                  h('div', { className: 't' }, windowLabel(w, tr), h('b', null, (w.remaining != null ? w.remaining : '—') + '/' + (w.limit != null ? w.limit : '—'))))
              }
              const c2 = used >= 80 ? 'var(--dsw-alias-state-error-primary,#f04438)' : used >= 50 ? 'var(--dsw-alias-state-warn-primary,#f79009)' : 'var(--dsw-alias-label-primary,#191f28)'
              return h('div', { className: 'win', key: i },
                h('div', { className: 't' }, windowLabel(w, tr), h('b', null, tr('remainCompact', { n: remain }))),
                h('div', { className: 'track' }, h('div', { className: 'fill', style: { width: remain + '%', background: c2 } })))
            }),
            h('div', { className: 'foot' }, tr('clickForDetails'))),
          document.body)
        : null
      return [
        h('button', {
          key: 'btn',
          ref: btnRef,
          type: 'button',
          className: 'dmu-hbtn',
          title,
          'aria-label': title,
          onMouseEnter: onEnter,
          onMouseLeave: () => setHover(null),
          onFocus: onEnter,
          onBlur: () => setHover(null),
          onClick: () => setOpen(true),
        },
          h('svg', { className: 'dmu-hbtn-ring', width: 24, height: 24, viewBox: '0 0 24 24', 'aria-hidden': true },
            h('circle', { cx: 12, cy: 12, r: R, fill: 'none', 'stroke-width': 1.8, style: { stroke: 'var(--dsw-alias-border-l2,#dfe3e8)' } }),
            tightest == null ? null : h('circle', {
              cx: 12, cy: 12, r: R, fill: 'none', 'stroke-width': 1.8,
              'stroke-dasharray': C.toFixed(1) + ' ' + C.toFixed(1),
              'stroke-dashoffset': off.toFixed(1),
              'stroke-linecap': 'round',
              transform: 'rotate(-90 12 12)',
              style: { stroke: color },
            })),
          h(Logo, { route: cur.route, slug: cur.logoSlug, size: 15, bare: true })),
        card,
        open && h(UsageModal, {
          key: 'modal', api, snap, busy, refresh,
          onClose: () => setOpen(false), tr, sessionId: snap.sessionProvider,
        }),
      ]
    }

    // ---------------------------------------------------------------- 入口 1：侧边栏底部（原生 42px 行 · Codex 式当前供应商）
    function metricTextOf(p, tr) {
      if (!p) return ''
      if (p.windows && p.windows.length) {
        return p.windows.map((w) => windowLabel(w, tr) + ' ' + (w.countBased ? tr('remainCalls', { n: w.remaining != null ? w.remaining : '—', m: w.limit != null ? w.limit : '—' }) : tr('remainCompact', { n: 100 - Math.round(w.usedPct) }))).join(' · ')
      }
      if (p.balance) return fmtBalance(p.balance, tr)
      return ''
    }
    function metricNodeOf(p, tr) {
      if (!p) return null
      if (p.windows && p.windows.length) {
        return h('span', null, p.windows.map((w, i) => {
          const remain = 100 - Math.round(w.usedPct)
          const used = Math.round(w.usedPct)
          return h('span', { key: w.key || i },
            i > 0 ? h('span', { style: { color: 'var(--dsw-alias-label-tertiary,#98a2b3)' } }, ' · ') : null,
            windowLabel(w, tr) + ' ',
            w.countBased
              ? h('b', { style: { color: pctColor(used) } }, (w.remaining != null ? w.remaining : '—') + '/' + (w.limit != null ? w.limit : '—'))
              : h('span', null, tr('remainPrefix'), h('b', { style: { color: pctColor(used) } }, remain + '%'), tr('remainSuffix')))
        }))
      }
      if (p.balance) {
        return h('span', null, h('b', null, fmtBalance(p.balance, tr)))
      }
      return null
    }

    function FooterEntry(props) {
      useLocaleTick()
      const { api, sel } = props
      const tr = trWith(props.t)
      const cfg = useCfg(api)
      const { snap, busy, refresh } = useSnapshot(api)
      const display = useDisplay(api)
      const [modal, setModal] = useState(false)
      const [hostRoute, setHostRoute] = useState(null)
      const [selRoute, setSelRoute] = useState(sel ? sel.get() : null)
      const cardRef = useRef(null)
      useEffect(() => {
        if (!sel) return
        return sel.subscribe((r) => setSelRoute(r))
      }, [sel])
      useEffect(() => {
        let alive = true
        const load = async () => {
          try {
            const r = await api.sessionProvider(null)
            if (!alive) return
            setHostRoute(r && r.route)
          } catch {}
        }
        load()
        const iv = setInterval(load, 60000)
        return () => { alive = false; clearInterval(iv) }
      }, [])
      const currentRoute = selRoute || hostRoute
      if (!display.footer) return null
      if (!snap || !hasDisplayable(snap)) return null
      const provs = ((snap && snap.providers) || []).filter((p) => p && (p.balance || (p.windows && p.windows.length)))
      const allProvs = ((snap && snap.providers) || []).filter(Boolean)
      const currentAny = currentRoute ? allProvs.find((p) => p.route === currentRoute) : null
      const current = currentAny && (currentAny.balance || (currentAny.windows && currentAny.windows.length)) ? currentAny : null
      const color = statusColor(current || (provs.find((p) => p.windows && p.windows.length) || provs[0]))
      const fallbackSum = summaryOf(snap, tr)
      const metricNode = metricNodeOf(current, tr)
      const titleText = current
        ? (displayNameOf(current, tr) + ' · ' + (metricTextOf(current, tr) || ''))
        : currentAny
          ? (displayNameOf(currentAny, tr) + ' · ' + tr('noQuotaApi'))
          : (tr('footName') + (fallbackSum ? ' · ' + fallbackSum : ''))
      const openModal = () => setModal(true)
      const guardedOpen = (e) => {
        if (cardRef.current && cardRef.current.contains(e.target)) openModal()
      }
      const refreshBtn = h(P.Button, {
        variant: 'ghost', size: 'sm',
        title: tr('refresh'), 'aria-label': tr('refresh'),
        onClick: (e) => { e.stopPropagation(); refresh() },
      }, h(IcoRefresh))
      if (!props.wide) {
        return [
          h('div', { key: 'rail', className: 'dmu-railbtn', role: 'button', tabIndex: 0, 'aria-label': tr('footName'), onClick: openModal, onKeyDown: (e) => { if (e.key === 'Enter') openModal() } },
            h(P.Tooltip, { label: titleText, side: 'right', portal: true },
              h('span', { style: { position: 'relative', display: 'flex' } },
                h(Logo, { route: (currentAny || current) ? (currentAny || current).route : 'generic', slug: (currentAny || current) ? (currentAny || current).logoSlug : null, size: 18 }),
                h('span', { className: 'dmu-raildot' }, h(P.StateDot, { state: dotState(current || provs.find((p) => p.windows && p.windows.length) || provs[0]), size: 8 }))))),
          modal && h(UsageModal, { key: 'modal', api, snap, busy, refresh, onClose: () => setModal(false), tr, sessionId: currentRoute }),
        ]
      }
      // 小型卡片：弹窗卡片的迷你版（头部 + 订阅迷你窗口条 / 余额）
      const bodyKids = []
      if (current && current.windows && current.windows.length) {
        const winRows = []
        for (const [i, w] of current.windows.slice(0, 3).entries()) {
          const used = Math.round(w.usedPct)
          const remain = 100 - used
          const color = used >= 80 ? 'var(--dsw-alias-state-error-primary,#f04438)' : used >= 50 ? 'var(--dsw-alias-state-warn-primary,#f79009)' : 'var(--dsw-alias-label-primary,#191f28)'
          if (w.countBased) {
            winRows.push(h('div', { className: 'dmu-mwin', key: 'w' + i },
              h('span', { className: 'lb' }, windowLabel(w, tr)),
              h('span', { className: 'track' }),
              h('span', { className: 'pct' }, (w.remaining != null ? w.remaining : '—') + '/' + (w.limit != null ? w.limit : '—'))))
          } else {
            winRows.push(h('div', { className: 'dmu-mwin', key: 'w' + i },
              h('span', { className: 'lb' }, windowLabel(w, tr)),
              h('div', { className: 'track' },
                h('div', { className: 'fill', style: { width: remain + '%', background: color } })),
              h('span', { className: 'pct' }, tr('remaining', { n: remain }))))
          }
        }
        bodyKids.push(h('div', { className: 'dmu-mgrid', key: 'wins' }, winRows))
      } else if (current && current.balance) {
        bodyKids.push(h('div', { className: 'dmu-big', key: 'b0', style: { fontSize: 20, marginTop: 6, letterSpacing: 0 } },
          fmtBalance(current.balance, tr)))
      } else if (currentAny) {
        bodyKids.push(h('div', { className: 'dmu-mutedline', key: 'b2', style: { marginTop: 8 } }, tr('noQuotaApi')))
      } else {
        bodyKids.push(h('div', { className: 'dmu-mutedline', key: 'b1', style: { marginTop: 8 } }, fallbackSum || '…'))
      }
      return h('div', { className: 'dmu-footrow' },
        h('div', { ref: cardRef, className: 'dmu-footcard', role: 'button', tabIndex: 0, 'aria-label': tr('footName'), onClick: guardedOpen, onKeyDown: (e) => { if (e.key === 'Enter') openModal() } },
          h('div', { className: 'dmu-row' },
            h(Logo, { route: (currentAny || current) ? (currentAny || current).route : 'generic', slug: (currentAny || current) ? (currentAny || current).logoSlug : null, size: 18 }),
            h('span', { className: 'name' }, (currentAny ? (displayNameOf(currentAny, tr) || tr('footName')) : (current ? (displayNameOf(current, tr) || tr('footName')) : tr('footName')))),
            h(P.StateDot, { state: dotState(current || currentAny || provs.find((p) => p.windows && p.windows.length) || provs[0]), size: 8 }),
            h('span', { className: 'metric' },
              relTime((current && current.fetchedAt) || snap.generatedAt, tr),
              refreshBtn)),
          bodyKids),
        modal && h(UsageModal, { api, snap, busy, refresh, onClose: () => setModal(false), tr, sessionId: currentRoute }),
      )
    }

    // ---------------------------------------------------------------- 统计组件
    function fmtTokens(n, tr) {
      if (!Number.isFinite(n)) return '0'
      const enMode = tr ? tr('lang') === 'en' : false
      if (enMode) {
        if (n >= 1e9) return (n / 1e9).toFixed(2) + 'B'
        if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M'
        if (n >= 1e3) return (n / 1e3).toFixed(1) + 'K'
        return String(Math.round(n))
      }
      if (n >= 1e8) return (n / 1e8).toFixed(2) + ' 亿'
      if (n >= 1e4) return (n / 1e4).toFixed(1) + ' 万'
      if (n >= 1e3) return (n / 1e3).toFixed(1) + 'K'
      return String(Math.round(n))
    }
    function KpiCard({ label, value, unit }) {
      return h('div', { className: 'dmu-kpi' },
        h('div', { className: 'k' }, label),
        h('div', { className: 'v' }, value, unit ? h('small', null, unit) : null))
    }

    function BarChart({ items, getLabel, formatTitle, tr }) {
      const max = Math.max.apply(null, items.map((x) => x.v).concat([1]))
      const total = items.reduce((s2, x) => s2 + x.v, 0)
      if (total <= 0) return h('div', { className: 'dmu-empty' }, tr('emptyUsage'))
      return h('div', { className: 'dmu-chart' },
        h('div', { className: 'bars', role: 'img', 'aria-label': tr('trendTitle') },
          items.map((x, i) => h('div', {
            key: i, className: 'bar',
            style: { height: Math.max(2, Math.round((x.v / max) * 116)) },
            title: formatTitle(x),
          }))),
        h('div', { className: 'labels', 'aria-hidden': true },
          items.map((x, i) => h('span', { key: i }, getLabel(x)))))
    }

    function DataTable({ tr, columns, rows, emptyText }) {
      return h('table', { className: 'dmu-table' },
        h('thead', null,
          h('tr', null, columns.map((c, i) => h('th', { key: i, className: c.num ? 'num' : null }, c.label)))),
        h('tbody', null,
          rows.length
            ? rows.map((r, ri) => h('tr', { key: ri },
              r.map((cell, ci) => h('td', { key: ci, className: columns[ci] && columns[ci].num ? 'num' : null }, cell))))
            : h('tr', null, h('td', { colSpan: columns.length }, h('div', { className: 'dmu-empty' }, emptyText)))))
    }

    // 输出速度（tok/s）：传 (输出tokens, 总耗时ms) 或直接传已算好的速度
    function fmtSpeed(a, b) {
      const v = typeof b === 'undefined' ? Number(a) : (b > 0 ? (Number(a) / (b / 1000)) : null)
      if (!Number.isFinite(v) || v <= 0) return '—'
      return (v >= 100 ? Math.round(v) : Math.round(v * 10) / 10) + ' tok/s'
    }
    function fmtMs(ms) {
      if (!Number.isFinite(ms)) return '—'
      if (ms >= 1000) return (ms / 1000).toFixed(1) + 's'
      return Math.round(ms) + 'ms'
    }
    function fmtClock(t) {
      const d = new Date(t)
      const p2 = (n) => String(n).padStart(2, '0')
      return p2(d.getHours()) + ':' + p2(d.getMinutes()) + ':' + p2(d.getSeconds())
    }

    function exportCsv(stats, tr) {
      const rows = []
      rows.push(['模型用量统计', new Date(stats.generatedAt).toISOString()])
      rows.push([])
      rows.push(['指标', '值'])
      rows.push([tr('kpiRequests'), stats.range.requests])
      rows.push([tr('kpiTokens'), stats.range.tokens])
      rows.push([tr('kpiCacheHit'), stats.range.cacheHitRate == null ? '' : stats.range.cacheHitRate + '%'])
      rows.push([])
      rows.push(['日期', 'Tokens', tr('kpiRequests')])
      for (const d of stats.days) rows.push([d.date, d.tokens, d.requests])
      rows.push([])
      rows.push([tr('thProvider'), tr('thRequests'), tr('thTokens'), tr('thCacheHit'), tr('thSpeed'), tr('thTtft')])
      for (const p of stats.providers) rows.push([p.route, p.requests, p.tokens, p.cacheHitRate == null ? '' : p.cacheHitRate + '%', p.speed == null ? '' : p.speed, p.ttft == null ? '' : p.ttft])
      rows.push([])
      rows.push([tr('thModel'), tr('thRequests'), tr('thTokens'), tr('thCacheHit'), tr('thSpeed'), tr('thTtft')])
      for (const m of stats.models) rows.push([m.provider + '/' + m.model, m.requests, m.tokens, m.cacheHitRate == null ? '' : m.cacheHitRate + '%', m.speed == null ? '' : m.speed, m.ttft == null ? '' : m.ttft])
      rows.push([])
      rows.push([tr('thTime'), tr('thProvider'), tr('thModel'), tr('thInput'), tr('thOutput'), tr('thCache'), tr('thSpeed'), tr('thTtft'), tr('thDur')])
      for (const r of stats.recent || []) rows.push([new Date(r.t).toISOString(), r.p, r.m, r.i, r.o, r.cr, r.dur > 0 ? Math.round((r.o / (r.dur / 1000)) * 10) / 10 : '', r.ttft == null ? '' : r.ttft, r.dur == null ? '' : r.dur])
      const csv = rows.map((row) => row.map((cell) => {
        const t = String(cell == null ? '' : cell)
        return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t
      }).join(',')).join('\n')
      const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      const d = new Date()
      const stamp = d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0')
      a.download = 'model-usage-' + stamp + '.csv'
      document.body.appendChild(a)
      a.click()
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove() }, 1000)
    }

    function SpendSection({ spend, routes, tr }) {
      const entries = Object.entries(spend || {}).filter(([route, v]) => {
        if (!v) return false
        if (v.kind === 'balance') return Number(v.spent) > 0 || Number(v.recharged) > 0
        if (v.kind === 'windows') return v.windows && Object.keys(v.windows).some((k) => Number(v.windows[k]) > 0)
        return false
      })
      if (!entries.length) return null
      const nameOf = (route) => shortName(route, tr) || route
      return h('div', { style: { marginTop: 14 } },
        h('div', { className: 'dmu-kicker', style: { marginTop: 0 } }, tr('spendTitle')),
        h('div', { className: 'dmu-kpis' },
          entries.map(([route, v]) => {
            let metric = null
            let sub = null
            if (v.kind === 'balance') {
              const sym = curSym(v.currency)
              metric = (v.spent > 0 ? '−' + sym + Number(v.spent).toFixed(2) : '—')
              sub = v.recharged > 0 ? tr('rechargedWord') + ' +' + sym + Number(v.recharged).toFixed(2) : tr('spentWord')
            } else {
              const rolling = v.windows && v.windows['rolling']
              const weekly = v.windows && v.windows['weekly']
              metric = Number(rolling) > 0 ? '−' + Number(rolling).toFixed(1) + '%'
                : Number(weekly) > 0 ? '−' + Number(weekly).toFixed(1) + '%' : '—'
              const bits = []
              if (Number(rolling) > 0) bits.push(tr('limitRolling'))
              if (Number(weekly) > 0) bits.push(tr('limitWeekly') + ' −' + Number(weekly).toFixed(1) + '%')
              sub = bits.join(' · ') || tr('windowSpentWord')
            }
            return h('div', { className: 'dmu-kpi', key: route },
              h('div', { className: 'k' }, nameOf(route)),
              h('div', { className: 'v', style: { fontSize: 20 } }, metric),
              h('div', { className: 'dmu-cap', style: { marginTop: 4, fontSize: 11 } }, sub))
          })))
    }

    function StatsOverview({ api, tr }) {
      useLocaleTick()
      const [stats, setStats] = useState(null)
      const [error, setError] = useState(false)
      const [range, setRange] = useState('today')
      const [metric, setMetric] = useState('tokens')
      const [provider, setProvider] = useState('all')
      const [filterOpen, setFilterOpen] = useState(false)
      const rangeDays = range === 'today' ? 1 : range === '7d' ? 7 : 30
      const load = useCallback(async (days) => {
        try {
          setStats(await api.stats({ days: days || 1 }))
          setError(false)
        } catch {
          setError(true)
        }
      }, [])
      useEffect(() => { load(rangeDays) }, [rangeDays])
      useEffect(() => {
        const iv = setInterval(() => { if (document.visibilityState === 'visible') load(rangeDays) }, 60000)
        return () => clearInterval(iv)
      }, [rangeDays])
      if (!stats && error) {
        return h('div', { className: 'dmu-row', style: { gap: 10 } },
          h('span', { className: 'dmu-warnline', style: { margin: 0 } }, tr('statsError')),
          h(P.Button, { variant: 'outline', size: 'sm', onClick: () => load(rangeDays) }, tr('retry')))
      }
      if (!stats) return h('div', { className: 'dmu-mutedline' }, tr('waitingStats'))
      const todayMode = range === 'today'
      const provRows = stats.providers || []
      const filteredProviders = provider === 'all' ? provRows : provRows.filter((r) => r.route === provider)
      const filteredModels = provider === 'all' ? (stats.models || []) : (stats.models || []).filter((m) => m.provider === provider)
      const kpiRow = todayMode
        ? (provider === 'all' ? { requests: stats.today.requests, tokens: stats.today.tokens, cacheHitRate: stats.today.cacheHitRate }
          : (stats.todayByProvider || []).find((r) => r.route === provider) || { requests: 0, tokens: 0, cacheHitRate: null })
        : (provider === 'all' ? stats.range
          : (provRows.find((r) => r.route === provider) || { requests: 0, tokens: 0, cacheHitRate: null }))
      const pickVal = (x) => {
        if (provider === 'all') {
          return metric === 'tokens' ? x.tokens : x.requests
        }
        const bp = (x.byProvider && x.byProvider[provider]) || null
        if (!bp) return 0
        return metric === 'tokens' ? bp.tokens : bp.requests
      }
      const bars = (todayMode ? stats.hours : stats.days).map((x) => {
        const v = pickVal(x)
        const label = todayMode
          ? (x.h % 4 === 0 ? String(x.h).padStart(2, '0') : '')
          : x.date.slice(5)
        const when = todayMode ? String(x.h).padStart(2, '0') + ':00' : x.date
        return { label, v, title: when + ' · ' + fmtTokens(v, tr) + ' tokens · ' + (provider === 'all' ? x.requests : ((x.byProvider && x.byProvider[provider] && x.byProvider[provider].requests) || 0)) }
      })
      // 范围切换：原生 SegmentedTabs（DSH 对互斥视图的标准控件）
      const rangeItems = [
        { value: 'today', label: tr('tabToday') },
        { value: '7d', label: tr('tab7d') },
        { value: '30d', label: tr('tab30d') },
      ]
      // 指标切换：实体按钮（选中 = primary 实心，未选 = ghost 文字）
      const metricTab = (value, label) => h(P.Button, {
        variant: metric === value ? 'primary' : 'ghost',
        size: 'sm',
        onClick: () => setMetric(value),
        style: { whiteSpace: 'nowrap', flex: 'none' },
      }, label)
      return h('div', null,
        h('div', { className: 'dmu-row', style: { gap: 8, marginBottom: 14, flexWrap: 'nowrap', alignItems: 'center' } },
          h(P.SegmentedTabs, {
            className: 'dmu-range',
            label: tr('rangeLabel'),
            value: range,
            onChange: setRange,
            items: rangeItems,
            style: { flex: 'none', width: 'auto' },
          }),
          h('span', { style: { marginLeft: 'auto' } }),
          h(P.Menu, {
            open: filterOpen,
            anchor: h(P.Button, {
              variant: 'outline',
              size: 'md',
              onClick: () => setFilterOpen((v) => !v),
              'aria-label': tr('filterProvider'),
              style: { whiteSpace: 'nowrap', flex: 'none' },
            }, (provider === 'all' ? tr('chipAll') : (shortName(provider, tr) || provider)) + ' ▾'),
            items: [{ id: 'all', label: tr('chipAll') }].concat(provRows.map((r) => ({ id: r.route, label: shortName(r.route, tr) || r.route }))),
            selectedId: provider,
            onSelect: (id) => { setProvider(id); setFilterOpen(false) },
            onClose: () => setFilterOpen(false),
            portal: true,
            align: 'end',
          }),
          h(P.Button, { variant: 'outline', size: 'sm', onClick: () => exportCsv(stats, tr), style: { whiteSpace: 'nowrap', flex: 'none' } }, '↓ ' + tr('exportShort'))),
        
        h('div', { className: 'dmu-kpis' },
          h(KpiCard, { label: tr('kpiRequests'), value: String(kpiRow.requests) }),
          h(KpiCard, { label: tr('kpiTokens'), value: fmtTokens(kpiRow.tokens, tr) }),
          kpiRow.cacheHitRate != null
            ? h(KpiCard, { label: tr('kpiCacheHit'), value: kpiRow.cacheHitRate + '%' })
            : h(KpiCard, { label: tr('kpiCacheHit'), value: '—' })),
        h(SpendSection, { spend: stats.spendToday, tr }),
        h('div', { className: 'dmu-chart' },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 } },
            h('span', { style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary,#637182)' } },
              tr('trendTitle') + ' · ' + (metric === 'tokens'
                ? fmtTokens(bars.reduce((s2, x) => s2 + x.v, 0), tr) + ' tokens'
                : bars.reduce((s2, x) => s2 + x.v, 0) + ' ' + tr('kpiRequests'))),
            h('span', { style: { marginLeft: 'auto', display: 'flex', gap: 4 } },
              h('span', { style: { display: 'inline-flex', gap: 4 } },
                metricTab('tokens', tr('metricTokens')),
                metricTab('requests', tr('metricRequests'))))),
          bars.some((x) => x.v > 0)
            ? h(BarChart, { items: bars, getLabel: (x) => x.label, formatTitle: (x) => x.title, tr })
            : h('div', { className: 'dmu-empty' }, tr('emptyUsage'))),
        h(DataTable, {
          tr,
          columns: [{ label: tr('thProvider') }, { label: tr('thRequests'), num: true }, { label: tr('thTokens'), num: true }, { label: tr('thCacheHit'), num: true }, { label: tr('thSpeed'), num: true }, { label: tr('thTtft'), num: true }],
          rows: filteredProviders.map((r) => [
            h('span', { className: 'cellprov' },
              h(Logo, { route: r.route, size: 16 }),
              h('span', null, brandName(r.route))),
            String(r.requests),
            fmtTokens(r.tokens, tr),
            r.cacheHitRate != null ? r.cacheHitRate + '%' : '—',
            r.speed != null ? fmtSpeed(r.speed, tr) : '—',
            r.ttft != null ? fmtMs(r.ttft) : '—',
          ]),
          emptyText: tr('emptyData'),
        }),
        h(DataTable, {
          tr,
          columns: [{ label: tr('thModel') }, { label: tr('thRequests'), num: true }, { label: tr('thTokens'), num: true }, { label: tr('thCacheHit'), num: true }, { label: tr('thSpeed'), num: true }, { label: tr('thTtft'), num: true }],
          rows: filteredModels.slice(0, 30).map((r) => [
            h('span', { className: 'cellprov' },
              h(Logo, { route: r.provider, size: 16 }),
              h('span', { className: 'mono' }, r.model)),
            String(r.requests),
            fmtTokens(r.tokens, tr),
            r.cacheHitRate != null ? r.cacheHitRate + '%' : '—',
            r.speed != null ? fmtSpeed(r.speed, tr) : '—',
            r.ttft != null ? fmtMs(r.ttft) : '—',
          ]),
          emptyText: tr('emptyData'),
        }),
        )
    }


    function LogTab({ api, tr }) {
      useLocaleTick()
      const [stats, setStats] = useState(null)
      const [error, setError] = useState(false)
      const load = useCallback(async () => {
        try { setStats(await api.stats({ days: 7 })); setError(false) } catch { setError(true) }
      }, [])
      useEffect(() => { load(); const iv = setInterval(() => { if (document.visibilityState === 'visible') load() }, 60000); return () => clearInterval(iv) }, [])
      if (!stats && error) {
        return h('div', { className: 'dmu-row', style: { gap: 10 } },
          h('span', { className: 'dmu-warnline', style: { margin: 0 } }, tr('statsError')),
          h(P.Button, { variant: 'outline', size: 'sm', onClick: load }, tr('retry')))
      }
      if (!stats) return h('div', { className: 'dmu-mutedline' }, tr('waitingStats'))
      const rows = (stats.recent || []).map((r) => [
        h('span', { style: { fontVariantNumeric: 'tabular-nums' } }, fmtClock(r.t)),
        h('span', { className: 'cellprov', style: { maxWidth: 130 }, title: shortName(r.p, tr) || r.p },
          h(Logo, { route: r.p, size: 16 }),
          h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, shortName(r.p, tr) || r.p)),
        h('span', {
          className: 'cellprov',
          style: { maxWidth: 200 },
          title: r.m + ' · ' + (shortName(r.p, tr) || r.p),
        },
          h('span', {
            className: 'mono',
            style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
          }, r.m)),
        fmtTokens(r.i, tr),
        fmtTokens(r.o, tr),
        fmtTokens(r.cr, tr),
        fmtSpeed(r.o, r.dur),
        fmtMs(r.ttft),
      ])
      return h('div', null,
        h('div', { className: 'dmu-row', style: { gap: 6, marginBottom: 14 } },
          h('span', { style: { marginLeft: 'auto' } },
            h(P.Button, { variant: 'outline', size: 'sm', onClick: load }, '↻ ' + tr('refresh'))),
          h(P.Button, { variant: 'outline', size: 'sm', onClick: () => exportCsv(stats, tr), style: { whiteSpace: 'nowrap', flex: 'none' } }, '↓ ' + tr('exportShort'))),
        h('div', { className: 'dmu-logwrap' }, h(DataTable, {
          tr,
          columns: [
            { label: tr('thTime'), num: true },
            { label: tr('thProvider') },
            { label: tr('thModel') },
            { label: tr('thInput'), num: true },
            { label: tr('thOutput'), num: true },
            { label: tr('thCache'), num: true },
            { label: tr('thSpeed'), num: true },
            { label: tr('thTtft'), num: true },
          ],
          rows,
          emptyText: tr('noLog'),
        })))
    }


    // ---------------------------------------------------------------- 入口 3：设置 → 模型（底部 supplier quota 区）
    function ModelsFooter(props) {
      const { api } = props
      const tr = trWith(props.t)
      useLocaleTick()
      const { snap } = useSnapshot(api)
      const display = useDisplay(api)
      if (!snap || !hasDisplayable(snap)) return null
      const provs = ((snap && snap.providers) || []).filter((p) => p && (p.balance || (p.windows && p.windows.length)))
      if (!provs.length) return null
      // 动态列：按窗口出现的种类排序（5 小时 / 每日 / 每周 / 每月 / MCP / 其他）
      const ORDER = ['rolling', 'daily', 'weekly', 'monthly', 'mcp']
      const labelByKey = {}
      const cols = []
      for (const p of provs) {
        for (const w of p.windows || []) {
          if (!w || !w.key) continue
          if (!labelByKey[w.key]) labelByKey[w.key] = windowLabel(w, tr)
          if (!cols.includes(w.key)) cols.push(w.key)
        }
      }
      cols.sort((a, b) => {
        const ia = ORDER.indexOf(a); const ib = ORDER.indexOf(b)
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib)
      })
      const hasBalance = provs.some((p) => p.balance)
      const cell = (p, key) => {
        const w = (p.windows || []).find((x) => x && x.key === key)
        if (!w) return h('span', { className: 'dash' }, '—')
        if (w.countBased && w.remaining != null) {
          return h(P.Pill, { active: false }, String(w.remaining) + '/' + (w.limit != null ? w.limit : '—'))
        }
        return h(QuotaRing, { remain: 100 - Math.round(w.usedPct) })
      }
      const headCells = [h('th', { key: 'h-prov' }, tr('thProvider'))]
      for (const k of cols) headCells.push(h('th', { key: 'h-' + k, className: 'num' }, labelByKey[k] || k))
      if (hasBalance) headCells.push(h('th', { key: 'h-bal', className: 'num' }, tr('thBalance')))
      const bodyRows = provs.map((p) => {
        const cells = [h('td', { key: 'c-prov' },
          h('div', { className: 'prov' },
            h(Logo, { route: p.route, slug: p.logoSlug, size: 20 }),
            h('span', { className: 'nm' }, displayNameOf(p, tr)),
            h(P.StateDot, { state: dotState(p), size: 6 })))]
        for (const k of cols) cells.push(h('td', { key: 'c-' + k, className: 'num' }, cell(p, k)))
        if (hasBalance) {
          cells.push(h('td', { key: 'c-bal', className: 'num' },
            p.balance
              ? h('span', { className: 'money' }, fmtBalance(p.balance, tr))
              : h('span', { className: 'dash' }, '—')))
        }
        return h('tr', { key: p.route }, cells)
      })
      return h('div', { className: 'dmu-settings' }, [
        h('table', { className: 'dmu-qtable', key: 'quota-table' },
          h('thead', null, h('tr', null, headCells)),
          h('tbody', null, bodyRows)),
        h('div', { className: 'dmu-displayopts', key: 'display-opts' }, [
          h('div', { className: 'dmu-setrow', key: 'row-footer' }, [
            h('div', { className: 'label', key: 'label' }, tr('showFooterCard')),
            h('span', { style: { marginLeft: 'auto' }, key: 'ctrl' },
              h(P.Switch, { checked: display.footer, label: tr('showFooterCard'), onChange: display.setFooter })),
          ]),
          h('div', { className: 'dmu-setrow', key: 'row-header' }, [
            h('div', { className: 'label', key: 'label' }, tr('showHeaderIcon')),
            h('span', { style: { marginLeft: 'auto' }, key: 'ctrl' },
              h(P.Switch, { checked: display.header, label: tr('showHeaderIcon'), onChange: display.setHeader })),
          ]),
          h('div', { className: 'dmu-setrow', key: 'row-bottom', style: { borderBottom: 'none' } }, [
            h('div', { className: 'label', key: 'label' }, tr('showBottomBar')),
            h('span', { style: { marginLeft: 'auto' }, key: 'ctrl' },
              h(P.Switch, { checked: display.bottom, label: tr('showBottomBar'), onChange: display.setBottom })),
          ]),
        ]),
      ])
    }

    // ---------------------------------------------------------------- 图标（内联 SVG）
    const IcoGitHub = () => h('span', { className: 'dmu-ico' },
      h('svg', { viewBox: '0 0 16 16', fill: 'currentColor', width: 14, height: 14, 'aria-hidden': true },
        h('path', { d: 'M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z' })))
    const IcoLink = () => h('span', { className: 'dmu-ico' },
      h('svg', { viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, width: 14, height: 14, 'aria-hidden': true },
        h('path', { d: 'M9.5 6.5 14 2m0 0h-3.6M14 2v3.6', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
        h('path', { d: 'M13 9.5v3A1.5 1.5 0 0 1 11.5 14h-8A1.5 1.5 0 0 1 2 12.5v-8A1.5 1.5 0 0 1 3.5 3h3', 'stroke-linecap': 'round' })))
    const IcoRefresh = () => h('span', { className: 'dmu-ico' },
      h('svg', { viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, width: 14, height: 14, 'aria-hidden': true },
        h('path', { d: 'M13.5 8a5.5 5.5 0 1 1-1.6-3.9M13.5 2.5V5H11', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })))
    const IcoChart = () => h('span', { className: 'dmu-ico' },
      h('svg', { viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, width: 14, height: 14, 'aria-hidden': true },
        h('path', { d: 'M2.5 13.5h11', 'stroke-linecap': 'round' }),
        h('path', { d: 'M4.5 11V8M8 11V4.5M11.5 11V6.5', 'stroke-linecap': 'round' })))

    // ---------------------------------------------------------------- 错误边界（渲染异常只隐藏本区块，不连累整个槽位）
    class SlotBoundary extends React.Component {
      constructor(props) { super(props); this.state = { failed: false } }
      static getDerivedStateFromError() { return { failed: true } }
      componentDidCatch(err) {
        try { console.warn('[dsh-model-usage] render error:', err && err.message) } catch {}
      }
      render() { return this.state.failed ? null : this.props.children }
    }
    const withBoundary = (Comp) => (props) => h(SlotBoundary, null, h(Comp, props))

    // ---------------------------------------------------------------- 版本 / 检查更新
    function SettingsHeader({ api, tr }) {
      const [info, setInfo] = useState(null)
      const [busy, setBusy] = useState(false)
      const [open, setOpen] = useState(false)
      const [copied, setCopied] = useState(false)
      useEffect(() => {
        let alive = true
        api.updateCheck(false).then((v) => { if (alive) setInfo(v) }).catch(() => {})
        return () => { alive = false }
      }, [])
      const check = async () => {
        setBusy(true)
        try {
          setInfo(await api.updateCheck(true))
        } catch (e) {
          setInfo({ current: '—', latest: null, error: String((e && e.message) || e), updateAvailable: false })
        } finally {
          setBusy(false)
          setOpen(true)
        }
      }
      const copy = () => {
        try {
          navigator.clipboard.writeText((info && info.command) || '').then(() => {
            setCopied(true)
            setTimeout(() => setCopied(false), 1500)
          })
        } catch {}
      }
      const openUrl = (url) => { try { window.open(url, '_blank', 'noopener,noreferrer') } catch {} }
      const titleBlock = h('div', { key: 'title', style: { display: 'flex', alignItems: 'center', gap: 9 } },
        h(IcoChart),
        h('h2', { className: 'title' }, tr('nav')),
        h('span', { className: 'ver' }, 'v' + ((info && info.current) || '—')))
      const actions = h('div', { className: 'actions', key: 'actions' }, [
        h(P.Button, { key: 'gh', variant: 'outline', size: 'sm', onClick: () => openUrl('https://github.com/PonyDevAI/dsh-model-usage') }, h(IcoGitHub), ' GitHub'),
        h(P.Button, { key: 'issues', variant: 'outline', size: 'sm', onClick: () => openUrl('https://github.com/PonyDevAI/dsh-model-usage/issues') }, h(IcoLink), ' ' + tr('feedback')),
        h(P.Button, { key: 'check', variant: 'outline', size: 'sm', onClick: check, disabled: busy }, h(IcoRefresh), ' ' + (busy ? tr('checkingUpdate') : tr('checkUpdate'))),
      ])
      const head = h('div', { className: 'dmu-shead' }, [titleBlock, actions])
      if (!open || !info) return head
      const kvRow = (label, value) => h('div', { className: 'dmu-kvrow' },
        h('span', { className: 'klabel' }, label),
        h('span', { className: 'kvalue' }, value))
      const statusNode = info.error
        ? h('div', { className: 'dmu-warnline', style: { margin: 0 } }, tr('updateFailed', { msg: info.error }))
        : info.updateAvailable
          ? h('div', { className: 'dmu-warnline', style: { margin: 0 } }, tr('noAutoUpdate'))
          : h('div', { className: 'dmu-mutedline', style: { margin: 0 } }, tr('upToDate'))
      const cmdStyle = { flex: 1, fontSize: 13, fontFamily: 'var(--dsh-font-mono,monospace)', background: 'var(--dsw-alias-bg-base,#f2f4f7)', padding: '10px 12px', borderRadius: 10, wordBreak: 'break-all', whiteSpace: 'pre-wrap', margin: 0, lineHeight: 1.6 }
      const copyBtn = h(P.Button, { variant: 'outline', size: 'md', onClick: copy }, copied ? tr('copied') : tr('copyCommand'))
      const body2 = h('div', { style: { display: 'flex', flexDirection: 'column', gap: 14 } }, [
        h('div', { key: 'd', style: { fontSize: 13, color: 'var(--dsw-alias-label-secondary,#637182)' } }, tr('updateDesc')),
        h('div', { key: 'kv' }, [
          kvRow(tr('currentVersion'), info.current ? 'v' + info.current : '—'),
          kvRow(tr('latestVersion'), info.latest ? 'v' + info.latest : '—'),
        ]),
        h('div', { key: 's' }, [statusNode]),
        h('div', { key: 'm' }, [
          h('div', { key: 't', style: { fontSize: 14, fontWeight: 600, color: 'var(--dsw-alias-label-primary,#191f28)', margin: '2px 0 4px' } }, tr('manualUpdateTitle')),
          h('div', { key: 'n', style: { fontSize: 13, color: 'var(--dsw-alias-label-secondary,#637182)', marginBottom: 10 } }, tr('manualUpdateNote')),
          h('div', { key: 'r', style: { display: 'flex', gap: 10, alignItems: 'flex-start' } }, [
            h('code', { key: 'c', style: cmdStyle }, info.command || ''),
            copyBtn,
          ]),
        ]),
      ])
      const footer = h('div', { className: 'dmu-row', style: { justifyContent: 'flex-end', gap: 10 } }, [
        h(P.Button, { key: 'retry', variant: 'outline', size: 'md', onClick: check, disabled: busy }, busy ? tr('checkingUpdate') : tr('retryCheck')),
        h(P.Button, { key: 'close', variant: 'primary', size: 'md', onClick: () => setOpen(false) }, tr('close')),
      ])
      const dialog = h(P.Modal, {
        open: true,
        onClose: () => setOpen(false),
        className: 'dmu-modal-w',
        title: tr('updateDialogTitle'),
        closeLabel: tr('close'),
        footer,
      }, body2)
      return [head, dialog]
    }

    // ---------------------------------------------------------------- 入口 2：设置页
    function SettingsEntry(props) {
      useLocaleTick()
      const { api } = props
      const tr = trWith(props.t)
      const [tab, setTab] = useState('overview')
      const tabs = [
        { value: 'overview', label: tr('tabOverview'), id: 'dmu-tab-overview', panelId: 'dmu-panel-overview' },
        { value: 'log', label: tr('tabLog'), id: 'dmu-tab-log', panelId: 'dmu-panel-log' },
      ]
      return h('div', { className: 'dmu-settings' },
        h(SettingsHeader, { api, tr }),
        h(P.SegmentedTabs, {
          items: tabs,
          value: tab,
          onChange: (v) => setTab(v),
          label: tr('tabsLabel'),
        }),
        h('div', { id: 'dmu-panel-' + tab, role: 'tabpanel', 'aria-labelledby': 'dmu-tab-' + tab, style: { marginTop: 14 } },
          tab === 'overview'
            ? h(StatsOverview, { api, tr })
            : h(LogTab, { api, tr })))
    }

    function QuotaTab(props) {
      useLocaleTick()
      const { api } = props
      const tr = trWith(props.t)
      const { snap, busy, refresh } = useSnapshot(api)
      return h('div', null,
        h('div', { className: 'dmu-row', style: { marginBottom: 12 } },
          h(P.Button, { variant: 'primary', size: 'sm', onClick: refresh, disabled: busy }, (busy ? '… ' : '') + '↻ ' + tr('refreshAll'))),
        h('div', { className: 'list' },
          snap
            ? renderGroups(snap.providers || [], tr, null)
            : h('div', { className: 'dmu-mutedline' }, tr('waitingHost'))))
    }

    // ---------------------------------------------------------------- apply
    return {
      inject: ['slots', 'locale', 'sessions'],
      apply(ctx) {
        const api = createApi(ctx)

        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dmu: locale')
        ctx.effect(() => {
          let off = null
          try {
            if (ctx.locale && typeof ctx.locale.subscribe === 'function') {
              off = ctx.locale.subscribe(() => { for (const fn of [...LOCALE_TICK.subs]) { try { fn() } catch {} } })
            }
          } catch {}
          return () => { if (off) { try { off() } catch {} } }
        }, 'dmu: locale-change')
        ctx.effect(() => {
          const tag = document.createElement('style')
          tag.id = 'dsh-model-usage-style'
          tag.textContent = CSS
          document.head.appendChild(tag)
          return () => tag.remove()
        }, 'dmu: styles')

        // DSH 的设置导航图标按 section id 硬编码（插件无图标 API，默认齿轮）。
        // 参考 Tailscale 的做法：给文案等于本分区名的导航行注入统计图标，并隐藏默认齿轮。
        ctx.effect(() => {
          if (typeof document === 'undefined' || typeof MutationObserver !== 'function') return undefined
          const SVG_NS = 'http://www.w3.org/2000/svg'
          const labelOf = () => { try { return ctx.locale.bind(NS)('nav') } catch { return zh.nav } }
          const buildMark = () => {
            const svg = document.createElementNS(SVG_NS, 'svg')
            svg.setAttribute('width', '16')
            svg.setAttribute('height', '16')
            svg.setAttribute('viewBox', '0 0 16 16')
            svg.setAttribute('fill', 'none')
            svg.setAttribute('aria-hidden', 'true')
            svg.setAttribute('class', 'dmu-nav-mark VOzbGW_navIcon')
            const path = (d) => {
              const el = document.createElementNS(SVG_NS, 'path')
              el.setAttribute('d', d)
              el.setAttribute('stroke', 'currentColor')
              el.setAttribute('stroke-width', '1.5')
              el.setAttribute('stroke-linecap', 'round')
              el.setAttribute('stroke-linejoin', 'round')
              svg.appendChild(el)
            }
            path('M2.5 13.5h11')
            path('M4.5 11V8.5M8 11V4.5M11.5 11V6.5')
            return svg
          }
          let scheduled = false
          const apply = () => {
            const label = labelOf()
            const rows = [...document.querySelectorAll('[class*="navCell"]')]
            const row = rows.find((r) => (r.textContent || '').trim() === label)
            if (!row) return
            row.classList.add('dmu-nav-row')
            if (row.querySelector('.dmu-nav-mark')) return
            const def = row.querySelector('svg')
            if (def) def.style.display = 'none'
            row.insertBefore(buildMark(), row.firstChild)
          }
          apply()
          const mo = new MutationObserver(() => {
            if (scheduled) return
            scheduled = true
            requestAnimationFrame(() => { scheduled = false; apply() })
          })
          mo.observe(document.body, { childList: true, subtree: true })
          return () => {
            mo.disconnect()
            document.querySelectorAll('.dmu-nav-mark').forEach((n) => n.remove())
            document.querySelectorAll('.dmu-nav-row > svg').forEach((n) => { if (!n.classList.contains('dmu-nav-mark')) n.style.display = '' })
          }
        }, 'dmu: nav-icon')

        const selCtrl = createSelectionController(ctx, api)

        ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
          name: 'sidebar.footer.action',
          id: 'dsh-model-usage',
          order: -2,
          locale: NS,
          inject: () => ({ api, sel: selCtrl }),
        }, withBoundary(FooterEntry)))

        ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
          name: 'conversation.session.header.utilities',
          id: 'model-usage',
          order: 12,
          locale: NS,
          inject: () => ({ api, sel: selCtrl }),
        }, withBoundary(HeaderUsageButton)))

        ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
          name: 'conversation.composer.dock',
          id: 'model-usage-dock',
          order: -20,
          locale: NS,
          inject: () => ({ api, sel: selCtrl }),
        }, withBoundary(BottomQuotaBar)))

        ctx.slots.inject('settings.models.footer', () => ctx.slots.register({
          name: 'settings.models.footer',
          id: 'dsh-model-usage-models-footer',
          order: 10,
          locale: NS,
          inject: () => ({ api }),
        }, withBoundary(ModelsFooter)))

        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: 'model-usage',
          order: 25,
          label: () => { try { return ctx.locale.bind(NS)('nav') } catch { return zh.nav } },
          locale: NS,
          inject: () => ({ api }),
        }, withBoundary(SettingsEntry)))

      },
    }
  },
})
