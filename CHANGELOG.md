# Changelog

## 1.16.3 — 2026-12-25

### 变更
- `engines.dsh` 上界放宽为 `<0.5.0-0`（`>=0.2.0-rc.2 <0.5.0-0`），纳入 DSH 0.4 系列；按 0.4.0-alpha.1 升级指南与源码核对，本版无代码改动。

## 1.16.2 — 2026-12-24

### 修复
- 插件图标改为**完整额度环**（上一版用 `stroke-dasharray` 画了半环，看起来像只有一半）；环内三根柱保持。

## 1.16.1 — 2026-12-24

### 变更
- 插件管理页显示元数据：新增 `locale/zh.json` / `locale/en.json` 的 `meta.title`、`meta.description` 与 `icon.svg`（36×36），package.json 导出 `./locale/*.json` / `./icon` 并加入 `files`。此前插件页只显示包名，无图标与描述。标题：中文「用量统计」/ English「Model usage」。

## 1.16.0 — 2026-12-22

### 新增
- **适配器契约测试** `scripts/contract.mjs`：26 条脱敏 fixtures 驱动真实 `ad.read()`（不触网），覆盖全部 13 个适配器（deepseek-balance / deepseek-account / glm-coding / kimi-coding / openrouter / opencode-go / moonshot-balance / minimax-plan / xiaomi-balance / github-copilot / sub2api / custom-quota / new-api），每个至少覆盖正常形状 + 一种失败/改版形态。已接入 CI 与 Release 门禁，`npm run contract`。
- **「测试连接」诊断**：Host RPC 新增 `diagnose`（强制刷新各路由，绕过 TTL/退避，返回 adapter / status / error.kind / elapsedMs / 脱敏 message）；用量弹层新增「测试连接」按钮与结果面板。

## 1.15.0 — 2026-12-22

### 稳健性（P0）
- **last-good 快照落盘**：`$DSH_HOME/model-usage/last-good.json`（0600 原子写，只存数据面，不存 error 与密钥）。冷启动先用 stale 数据立即渲染、同时后台刷新（stale-while-revalidate）；卸载时 flush。
- **错误可诊断**：snapshot 的 `error` 增加 `kind`（auth / rate-limit / timeout / shape / config / provider / server / http / network / unknown），并新增 `lastSuccessAt`、`nextRetryAt`。UI 按 kind 显示文案并显示「约 X 秒后重试」。
- **fetchT 加固**：`redirect: 'error'` 不跟随重定向；响应体上限 512 KiB；非 JSON 响应改为明确的 `model-usage/shape` 错误；协议/形状错误不再重试。
- **自动识别自检日志**：settingsController 缺失或 settings 形状读不到时，限频（5 分钟）warn 一次；额度刷新失败也限频 warn（含 kind 与退避秒数）。
- UI：自动识别的 provider 卡片显示「自动识别 / auto」小标。

### 测试
- 冒烟断言：错误分类 10 例、last-good 存取（只恢复数据面 / schema 校验）、fetchT 加固（不跟随重定向、超 512 KiB、非 JSON、非 2xx）。

## 1.14.0 — 2026-12-22

### 新增（自动识别 provider / 网关）
- **官方 / 订阅自动识别**：读 DSH 设置里 provider 的 `baseURL`（`settingsController.describe()`），按域名匹配官方适配器（deepseek / openrouter / bigmodel·z.ai / opencode / kimi / moonshot / minimax / xiaomi / github-copilot）。自定义路由指向官方端点也会识别，且优先用该路由的 `apiKeyEnv` 凭据。
- **new-api / one-api 自动识别**：公开 `GET {baseURL}/api/status` 的 `quota_per_unit` / `version + system_name` 指纹（无需 Key）。
- **sub2api 自动识别**：用该路由 Key 探 `GET {baseURL}/v1/usage`，按响应形状（`remaining` / `rate_limits` / `mode`…）判定。
- 优先级：显式 `config.newApi` / `sub2api` / `customQuota` > 自动识别；检测结果缓存（命中 10 分钟 / 未命中 45 秒），`llm/adapters-updated` 时清空。
- 新纯函数模块 `lib/auto-detect.js`（`matchAutoHost` / `autoBaseUrl` / `looksLikeNewApiStatus` / `looksLikeSub2apiUsage`）+ 13 条冒烟断言。

### 文档
- README「供应商支持」补自动识别小节（识别规则、优先级、缓存）。

## 1.13.11 — 2026-12-21

### 新增
- **new-api / one-api 网关适配器**（`config.newApi.<route>.baseUrl`）：
  - `GET {baseUrl}/api/usage/token/` 读 `data.user_quota.{total_available,total_used}`，`GET /api/status` 读 `quota_per_unit`（默认 500000）与 `quota_display_type` 换算成货币
  - 主数值 = 剩余额度；说明行显示「总余额 · 已用」；令牌 `unlimited_quota` 且没有 user_quota 时只显示「已用」累计
  - 支持 `http://`（自建局域网网关）；`baseUrl` 末尾的 `/v1` 会自动去掉
  - 纯函数 `parseNewApiUsage` / `parseNewApiStatus` + 冒烟断言（10 条）

### 修复
- **「查看完整统计」点了没反应**（DSH 0.3）：设置导航项在 0.3 是含 3 个子节点的 button，旧的 `children.length <= 2` 过滤找不到它；同时 0.3 的快捷键是 toggle，向 window + document 各派发一次会把刚打开的设置又关掉。现在只派发一次、过滤放宽到 ≤6，点按钮即打开设置并定位到「用量统计」
- 侧边栏卡片显示 `displayName`（`wuying-gateway` → 「无影网关」）而不是路由 id
- 金额加千分位（`$199,789.82`）

## 1.13.10 — 2026-12-20

### 新增
- `customQuota.balance` 支持 `scale`（数值缩放，如 OpenAI billing 的「分」→ 元）与 `label`（展示名目，如「已用」）。new-api / one-api 一类只暴露累计用量的网关可以这样接：
  `balance: { path: total_usage, scale: 0.01, currency: USD, label: 已用 }`

### 变更
- 余额展示统一走 `fmtBalance`：有 `label` 时显示「已用 $212.24」，没有时仍是「¥449.71」。侧栏卡片、顶栏、底栏、展开面板一致。

## 1.13.9 — 2026-12-20

### 修复
- 用量弹窗在 DSH 0.3 上被压到 380px（内容挤成竖排、图表被压扁）：0.3.0 改为挂载时注入框架样式，其 `dialog` 宽度规则排在插件 CSS 之后，单类选择器 `.dmu-modal-w` 被同权重覆盖。改为 `.dmu-modal-w.dmu-modal-w` 提高优先级，恢复 640px 并保留 `calc(100vw - 48px)` 上限。

## 1.13.8 — 2026-12-20

### 变更
- 吞吐速度口径改为「输出 tokens ÷ 生成时间」，生成时间 = 总耗时 − 首字等待：长思考不再把 tok/s 算低。
- 账本 schema 升到 3（记录 `genMs`/`genCount`），升级后首次启动会从会话日志回填一次以补齐新字段。

### 修复
- 旧账本（schema 2 / 无 `genMs`）回退用总耗时计算速度，历史数据的 tok/s 不会变成空值。

## 1.13.7 — 2026-12-20

### 变更
- 「未提供额度接口」文案改为「未配置额度接口」：该提示的实际含义是**没有可用的取数方式**（既无内置适配器、也没配 `customQuota`），并不是断言供应商没有额度。提示里补上 `customQuota` 的接入位置。

## 1.13.6 — 2026-12-20

### 修复
- **侧边栏卡片不再借用其它供应商的外观与余额**：当前会话路由没有额度数据（如无影网关）时，卡片显示中性态——本供应商名称 + 「未提供额度接口」，不再回退成其它供应商的 logo / 余额；有额度数据的供应商在展开面板里照常显示。
- 顶栏圆环与输入框底栏同样按当前供应商显示，无额度时给「未提供额度接口」而不是背别的供应商的数字。
- 分组列表：当前在用的无额度供应商会显示（其余 idle 供应商仍隐藏，与第一方「模型」页一致）。
- `customQuota.balance` 支持按币种从数组取值（`path` + `itemValuePath` + `itemCurrencyPath` + `currency`），数组顺序变化（`[USD,CNY]` ↔ `[CNY,USD]`）不再显示 0.00；旧的 `path` / `currencyPath` 写法保持兼容。

## 1.13.5 — 2026-12-20

### 修复
- `customQuota.keyRef` / `credentials[route]` 等显式凭据引用会被路由名派生的 key 覆盖（`refs.unshift` → `refs.push`）：给某路由配另一把 key 时会先拿错凭据并返回 401。现在显式引用优先，路由派生的 key 仅作兜底，`opencode-go` 等依赖派生兜底的场景行为不变。

## 1.13.4 — 2026-12-19

### 修复
- **DSH 0.3 兼容**：自挂 HTTP 路由改为 `register({ auth: 'required' })` 声明式鉴权。0.3 起 `connection.admit()` 会访问 `connection.authentication` 子服务，未注入该服务的 fiber 调用会抛 `cannot get property "connection.authentication" without inject`，导致前缀路由全部 400（前端表现为「加载失败」/空数据）。
- handler 内的 `admit()` 保留为 0.2.x 兜底：仅在命中该注入错误时回落到声明式鉴权；admit 的其它异常仍按原路径冒泡（由 webserver 统一返回 400），行为不变。
- `engines.dsh` 放宽为 `>=0.2.0-rc.2 <0.4.0-0`（在 0.3.0-rc.4 上实测路由 200/401 正常）。

## 1.13.3 — 2026-10-26

### 修复（右上角圆环居中 + 再缩小）
- 圆环之前偏移 1px：`svg` 用了 22px 宽高但绝对定位 `inset:0` → 改为 24px viewBox 与按钮同尺寸，`svg cx/cy` 与按钮中心精确对齐（实测 cx 1380 = 1380）
- 环半径 9.4 → **9.8**（直径约 19.6px），环内 logo 12 → **15px 无底 bare 模式**（不再有白色圆底/边框），整体更紧凑、logo 更居中
- 按钮保持 **24px**，描边 1.8px

## 1.13.2 — 2026-10-26

### 调整（右上角圆环缩小）
- 按钮 30 → **28px**，圆环 30 → **26px**，中心 logo 15 → **13px**（描边仍 2px）
- 与相邻 DSH 图标按钮（24/28/28/28）视觉对齐，不再突兀

## 1.13.1 — 2026-10-26

### 隐私
- 移除 `docs/screenshots/` 下全部 31 张截图（含真实模型名、余额与 token 用量）；README 的 5 条 `raw.githubusercontent` 图片链接同步删除
- 新增 `docs/screenshots/MANIFEST.md`：当前无离线截图 harness，不提供截图；恢复时必须由 `scripts/render-test.mjs` + 假数据生成并登记
- `docs/architecture.md` 的本机绝对路径改为 `~/deepseek/plugins/dsh-model-usage`；历史 CHANGELOG 里的真实余额金额与用量规模改为占位/去数字描述
- 新增门禁 `scripts/check-privacy.mjs`（本机绝对路径 / 私有主机名 / 凭据）与 `scripts/check-shots.mjs`（截图必须 harness 生成并在 MANIFEST 登记），新增 `npm run check` 并接入 CI / release

### 打包
- `files` 由 `"docs"` 改为 `"docs/*.md"`：只发布文档，截图不再进 npm 包

## 1.13.0 — 2026-10-25

### 新增（统计列明细对齐其他用量插件）
- **供应商表 / 模型表**新增列：`缓存命中` · `速度 (tok/s)` · `首字 (TTFT)`
  - 供应商：供应商 / 请求数 / Tokens / 缓存命中 / 速度 / 首字
  - 模型：模型 / 请求数 / Tokens / 缓存命中 / 速度 / 首字
- **请求日志**新增 `供应商` 列与 `速度` 列：时间 / 供应商 / 模型 / 输入 / 输出 / 缓存 / 速度 / 首字
- ledger 聚合新增 `durMs/durCount/ttftMs/ttftCount`，输出 `speed = 输出tokens/秒`、`ttft = 平均首字`
- **ledger schema → 2**：升级后自动重新回填历史（否则旧桶没有计时合计，会显示 `—`）
- CSV 导出同步新增列
- 截图：`docs/screenshots/30-provider-columns.png`、`31-log-columns.png`

### 未做（说明）
- 「成本」列未加：本项目按订阅计费，不做金额估算（此前已确认移除）
- 「应用」列未加：DSH 侧无应用来源字段（会话均来自 DSH 本身）
- 「成功率」列未加：现有账本只记录成功完成的 assistant 消息，没有失败基数，显示 100% 会误导

## 1.12.3 — 2026-10-25

### 变更（设置导航图标）
- DSH 的设置导航图标按 section id 硬编码、**不开放插件图标 API**（自定义 id 一律回落齿轮）。参考 Tailscale 插件的做法，用 MutationObserver 给「用量统计」导航行注入**柱状统计图标**并隐藏默认齿轮（React 重渲染时自动补回，失败则退回默认图标不影响功能）
- 截图：`docs/screenshots/29-nav-icon.png`

## 1.12.2 — 2026-10-25

### 修复（右上角/底部入口按选择的模型走 + 视觉放大）
- **供应商跟随当前模型选择**：头部与底部入口现注入共享 selection controller（`sel`），切换模型时即时更新（此前用的是会话首次记录/全局最紧，导致显示 GLM 而不是当前模型所属供应商）
- **右上角图标放大**：按钮 28 → **30px**，环 26 → **30px**，中心 logo 12 → **15px**，环仍按当前供应商最紧窗口绘制弧长
- 余额型供应商（无窗口）仍显示金额，不画空环
- 截图：`docs/screenshots/28-header-ring-openlogo.png`

## 1.12.1 — 2026-10-25

### 修复（入口供应商归属 + 位置）
- **底部入口改为最左**：`conversation.composer.dock` 的 `order` 从 10 → **-20**，排在 CPU/内存/磁盘 等 hud 指标之前（整行最左）
- **供应商改为「当前所选模型对应的供应商」**：之前取的是"所有供应商里最紧的窗口"（所以显示 GLM 83%），现在按 `snapshot.sessionProvider` 取
  - 订阅型（有窗口）：显示 `◯ 供应商 剩余%`
  - 余额型（如 DeepSeek）：显示 `◯ DeepSeek ¥100.00`
- **hover 卡片同步**：余额型显示「余额 ¥100.00」行；订阅型显示各窗口进度条
- 截图：`docs/screenshots/26-dock-leftmost.png`、`27-hover-balance.png`

## 1.12.0 — 2026-10-25

### 变更（右上角入口按预期重做 + 底部入口归位）
- **右上角统计按钮**：改为 **圆环进度 + 中心供应商 logo**（去掉数字角标）
  - hover 显示额度卡片：供应商名 + 各窗口剩余百分比 + 进度条（最多 3 个窗口）+「点击查看全部额度」
  - click 打开完整弹窗
- **输入框底部入口归位**：注册槽位从 `shell.bottom` 改为 **`conversation.composer.dock`**，与「N 轮 M 步 · tok/s · 缓存命中」同一行（右侧、内建 context 环之前）
- 卡片标题两端对齐（名称 ←→ 百分比），进度条改 6px 圆头
- 截图：`docs/screenshots/24-header-hover-card.png`、`25-composer-dock.png`

## 1.11.2 — 2026-10-25

### 变更（右上角统计入口视觉收口）
- 去掉 28px 圆环（与邻居图标叠在一起显得过大/过重），改为 **供应商 logo + 右下角百分比角标**（与 DSH 头部的「图标+徽标」惯例一致，如带 5 的角标）
- 按钮尺寸保持 28px（实测邻居：24 / 28 / 28 / 28 / 30），不再有实心底色
- 截图：`docs/screenshots/23-header-badge.png`

## 1.11.1 — 2026-10-25

### 修复
- **「侧边栏底部卡片」开关无效**：1.10.0 把 `useDisplay()` 上移时误删了 `if (!display.footer) return null` 判断（改成了仅读取不判断），开关只写 localStorage 但不影响渲染。已恢复判断，并移除旧的 config-only 判断（config 值仍通过 useDisplay 默认值生效）
- 验证：三开关全开 → 卡片/头部环/底部入口均出现；全关 → 三者均消失

## 1.11.0 — 2026-10-25

### 新增（输入框底部额度入口 + 头部图标可辨识）
- **输入框底部状态栏额度入口**（`shell.bottom` 槽位，与 CPU/内存/磁盘同一行）：
  - 形态：`◯ GLM Coding Plan 83%`（环形进度 + 供应商名 + 百分比）
  - 取**全部供应商中最紧的窗口**，颜色按 ≥50% / <50% / <20% 分级
  - 点击打开完整额度弹窗
- **右上角统计图标改为环内百分比**（原来只有 logo，看不出是统计），弧长 = 最紧窗口剩余
- **设置 → 模型 → 显示设置**新增第三个开关「输入框底部额度」（默认关）
- 新增 config 键：`bottomBar`（默认 `false`）
- 截图：`docs/screenshots/20-bottom-entry.png`、`21-header-pct.png`、`22-display-switches-3.png`

### 修复
- 底部/头部入口的供应商名与百分比归属不一致（现统一取"最紧窗口所属供应商"）

## 1.10.1 — 2026-10-25

### 修复（重要）
- **模型页「供应商额度」表格消失**：1.10.0 插入显示开关时括号错位，`return h(div, table), h(div, opts)` 变成**逗号表达式**（只返回最后一个节点），表格被丢弃、只剩开关。改为数组 children 结构，表格与开关都正常渲染
- 新增回归截图：`docs/screenshots/19-models-table-and-toggles.png`

## 1.10.0 — 2026-10-25

### 新增（显示区域可配置）
- **设置 → 模型 → 额度表格底部新增「显示设置」**（原生 `Switch` 行，44px）：
  - 侧边栏底部卡片（默认开）——「更多」上方那张额度卡
  - 右上角统计图标（默认关）——会话头部 `conversation.session.header.utilities` 槽位的圆形徽标
- **会话头部圆形统计图标**：环形进度 = 当前供应商最紧窗口剩余，环内供应商 logo；点击打开完整弹窗
- 偏好写入 `localStorage['dmu:display']`，即时生效；默认值来自插件 config
- 新增 config 键：`footer`（默认 `true`）、`headerIcon`（默认 `false`）
- 截图：`docs/screenshots/17-header-icon.png`、`18-display-toggles.png`

### 修复
- SVG 描边改用 CSS `style`（`stroke="var(--dsw-…)"` 属描述属性，`var()` 无效会导致圆环发灰/显示错误颜色）
- 余额型供应商（无窗口）不再画空环

## 1.9.0 — 2026-10-25

### 变更（按反馈调整信息架构）
- **改名**：设置分区「模型用量」→「用量统计」（zh）；en 同步 `Usage statistics`
- **头部按钮尺寸**：`md`(36px) → `sm`（与 Tailscale / IM 助理等插件头部按钮观感一致）
- **分区标题加图表图标**（柱状图 SVG）：DSH 不开放 `settings.section` 导航图标（导航图标按 section id 硬编码，插件 id 回落齿轮），因此图标放在本分区标题处（与 Tailscale 做法一致）
- **移除「额度」tab**：供应商额度已统一在 设置 → 模型 页底部表格，避免重复入口；tab 只剩「总览 / 请求日志」
- **模型页额度表去掉「供应商额度」标题**，直接呈现表头
- 截图：`docs/screenshots/15-header-usage-stats.png`、`16-models-quota-no-heading.png`

## 1.8.0 — 2026-10-24

### UI 规范化收口（P1 + P2 + P3）

**P1 · 控件回归 Primitive**
- 侧边栏卡片刷新按钮：自写 `.dmu-rbtn`（22px 迷你按钮）→ 原生 `Button variant='ghost' size='sm'` + 内联 SVG 图标
- `StatusPill` / `PlanPill`：删除 `fontSize/padding/borderRadius` 覆写，只保留语义色
- MCP 次数角标 `.dmu-countpill` → 原生 `Pill`
- 主 tabs 去掉 `.dmu-main-tabs` 的 CSS 覆盖，使用原生 `SegmentedTabs` 尺寸

**P2 · 字号/圆角收敛**
- 字号 15 档 → **7 档**：9.5（图表轴）/ 11（说明）/ 12（次要）/ 13（小正文）/ 14（正文）/ 16（行标签）/ 20（KPI 与标题）
- 圆角 6/8/10/14 等混用 → **12（控件卡片）/ 16（弹层）/ 999（胶囊）/ 4（图表柱例外）**
- 规则写入 `AGENTS.md` §6.1–6.3（禁止覆写 Primitive 度量、字号/圆角允许清单）

**P3 · 更新弹窗行规格**
- 运行版本/最新版本行改为原生设置行：44px 高、16px 标签、右侧对齐数值、1px 分割线

### 截图
`docs/screenshots/12-card-final.png`、`13-update-dialog.png`、`14-quota-tab.png`

## 1.7.6 — 2026-10-24

### 变更（请求日志表与总览表统一）
- 模型列改为**供应商 logo + 模型名**（与总览的模型表一致），不再显示供应商文字后缀
- 模型名超长时省略号 + 悬停显示完整名（tooltip 含供应商）
- 修复 7 列在设置面板内挤压：数字/表头 `nowrap`、列内边距 7px、字号 12.5px；表头「缓存读」精简为「缓存」
- 截图：`docs/screenshots/11-request-log.png`

## 1.7.5 — 2026-10-24

### 变更（总览 · 时间范围切换）
- 「当天 / 近 7 天 / 近 30 天」由手写 `P.Pill`（描边胶囊）改为**原生 `P.SegmentedTabs`**：
  - 与 DSH 官方用法一致（`value/onChange/items`，官方在智能体预设引导、插件管理使用）
  - 自带 `role="tablist"/aria-selected` 无障碍语义（旧实现没有）
  - 不再手改 Primitive 的 padding/字号，尺寸回归原生度量
- 同行右侧「供应商筛选 / CSV」按钮统一为 `md`（36px），与范围控件垂直居中
- 截图：`docs/screenshots/10-range-segmented.png`

## 1.7.4 — 2026-10-24

### 变更（总览 · 指标切换按钮）
- 「Tokens / 请求数」由描边胶囊改为**实体按钮**：选中 = `primary` 实心按钮，未选 = `ghost` 文字按钮（与关闭按钮同一视觉语言）
- 截图：`docs/screenshots/09-metric-toggle.png`

## 1.7.3 — 2026-10-24

### 变更（设置 → 总览 两张表）
- **供应商表**：名称前加供应商 logo（16px），名称用品牌名（`OpenCode Go` / `GLM Coding Plan`），不再裸露 route id
- **模型表**：去掉供应商文字后缀，改为**模型名前的供应商 logo**；模型名用等宽字体
- 新增截图：`docs/screenshots/07-overview-providers.png`、`08-overview-models.png`

## 1.7.2 — 2026-10-24

### 新增
- **槽位错误边界**：侧边栏卡片 / 设置分区 / 模型页额度表任一渲染异常只会隐藏该区块并打印 `console.warn`，不再让 DSH 卸载整个槽位（避免"点一下卡片就消失"）

### 说明
- 1.7.0 的包各自带的 bundle 有 `IcoChart` 崩溃问题；1.7.1 已修。旧页面缓存旧 bundle 时会出现"点击卡片 → 卡片消失"，刷新（⌘⇧R）即恢复。

## 1.7.1 — 2026-10-24

### 修复
- **设置 → 模型用量 崩溃（严重）**：`SettingsHeader` 与图标组件（GitHub / 外链 / 刷新 / 图表）在某次重构中丢失，导致该分区渲染抛错（`IcoChart is not defined`）。已补回，并把弹窗内图标改为内联 SVG 避免作用域依赖。

### 变更（弹窗趋势按 C 版对齐）
- 左文右图**上下边界对齐**：右侧块顶部与「今日用量」齐平、底部与说明行齐平
- 趋势图补文字说明：「近 7 天 · 10 月」+ 小时峰值（跨月自动显示 `M/D`）
- 柱状 + 日期轴（18…24，日期轴随月份自动标注），高度 46px
- 截图更新：`docs/screenshots/06-modal-summary.png`

## 1.7.0 — 2026-10-24

### 变更（设置 → 模型页底部「供应商额度」重做为表格）
- **表格布局**：`供应商 | 5 小时 | 每日 | 每周 | 每月 | 每月 MCP | 余额`（列按实际窗口动态出现）
- **圆环进度**：30px 圆环、描边 3px、弧长 = 剩余百分比，环内小号数字（8.5px）；剩余 ≥50% 墨色 / <50% 橙 / <20% 红
- **余额列**：右对齐 `¥100.00`；无该窗口或无余额统一显示 `—`
- 次数型额度（MCP / Copilot 等）用 pill 文本（`4000/4000`），不硬画成百分比圆环
- 跨语言安全：列宽自适应，长名称不再挤压；新增截图 `docs/screenshots/05-models-quota.png`

## 1.6.5 — 2026-10-24

### 修复（弹窗趋势图观感）
- 右侧迷你趋势改回**近 7 天（按天）**：7 根柱、等宽间距，不再出现"今日按小时"导致的稀疏/断点观感
- 与底部说明「近 7 天 · X tokens」保持一致（同一时间尺度）
- 柱高最小 3px，避免零用量日变成不可见

## 1.6.4 — 2026-10-24

### 变更（弹窗「今日用量」保持左文右图版式，修正口径）
- 保留「左侧文字 KPI + 右侧迷你趋势」布局（与用户确认的样式一致）
- **趋势改为今日按小时**（与标题「今日用量」同一时间尺度，不再混用近 7 天数据）；无调用的整点不画柱，避免一排空虚线
- 底部说明精简为「近 7 天 · tokens 总量」，删掉重复的「完整统计在 设置 → 模型用量」（弹窗已有「查看完整统计」按钮）
- 迷你趋势宽度 120 → 168px，24 个时间点更易分辨

## 1.6.3 — 2026-10-24

### 变更（多语言适配的进度条对齐）
- 窗口列表改为 **CSS Grid（auto / 1fr / auto）**：名称列宽度按当前语言的**最长标签自动计算**，百分比列右对齐，进度条占据剩余空间
- 任意语言下三行进度条**起点/终点/长度完全一致**（实测：中文 92/99px、英文 105/86px、超长标签 135/57px，三行均等）
- 名称列 `max-width:132px` + 省略号，极端长标签（语言包）不会挤爆布局；JS 逻辑无需随语言改动

## 1.6.2 — 2026-10-24

### 修复（侧边栏卡片进度条对齐）
- 窗口行改为**固定列宽**：名称列 62px（超长省略）、百分比列 58px 右对齐，中间进度条 `flex:1`
- 三行进度条起点/终点完全一致，不再因前缀名称长短导致条长不齐

## 1.6.1 — 2026-10-24

### 变更（侧边栏卡片压缩）
- 高度 149px → **102px**（约 -32%）：
  - 卡片内边距 10/12 → 8/10、圆角 14 → 12
  - 窗口行改为**单行**：`5 小时限额 ▬▬▬ 剩余 82%`（原来是"标签+百分比"一行、进度条一行）
  - 头部行更紧凑（logo/名称/时间/刷新按钮缩小），余额数字 22 → 18px
- 最多仍展示 3 个窗口（5 小时 / 每周 / 每月），信息不丢

## 1.6.0 — 2026-10-24

### 新增
- 弹窗底部新增**「查看完整统计」**按钮（图表图标 + 主题色高亮 + 箭头，位于左下角），点击关闭弹窗并直接打开 **设置 → 模型用量** 统计面板
  - 跳转实现：优先 ⌥⌘, 打开设置（0.2.1+ 设置收进账号菜单），失败则回退账号菜单导航；随后自动选中「模型用量」分区

### 修复
- **侧边栏折叠（窄窗 / 36px 轨）时点击额度图标不弹窗**：rail 分支提前 return，未渲染 Modal

## 1.5.0 — 2026-10-24

### 新增（issue #1）
- **sub2api 中转站支持**：`config.sub2api.<route>.baseUrl` → 查询 `GET {baseUrl}/v1/usage`
  - 余额模式（`remaining`/`balance` + `quota.used` + `unit` + `expires_at`）
  - 限额模式（`rate_limits` 的 5h / 1d / 7d 三个窗口，含余额与重置时间）
  - 仅接受 HTTPS baseUrl，Key 只走请求头
- **同一账号多副本 / 多账号**：每个账号一个 provider 路由，各自配置 baseUrl + Key，独立成卡
- 新增窗口标签「每日限额」（1d）
- 余额卡说明行按实际字段展示（仅余额时不再出现空的"充值/赠金"）
- 解析逻辑抽成纯函数 `parseSub2apiUsage`，纳入冒烟测试（余额/限额/停用/未知 5 组断言）

## 1.4.0 — 2026-10-24

### 修复（语言显示不一致：DSH 中文但插件偶发英文）
- **语言兜底改为 `document.documentElement.lang` 优先**（DSH 写入的活动语言），不再依赖 `navigator.language`（浏览器界面语言可能与 DSH 不同）
- 订阅 locale revision：字典晚到/切换语言后，所有插件组件（含框架未注入 `t` 的槽位）强制重渲染，不再残留旧语言
- 未本地化文案补齐：GitHub Copilot 窗口（Premium 请求 / 对话 / 补全）、错误提示统一中文（凭据无效、接口失败、格式变化、网络失败，原始错误进 tooltip）
- 供应商名称不再裸露 route id：`opencode-go` → 「OpenCode Go」、`zai-coding-cn` → 「GLM Coding Plan」等 30+ 映射；账号显示「DeepSeek 账号」

## 1.3.1 — 2026-10-22

### 变更（更新弹窗对齐 IM 助手）
- 弹窗结构：说明行 → 「运行版本 / 最新版本」键值行 → 橙色状态提示 → 「手工更新」+ 命令块 + 复制 → 底部「重新检查 / 关闭」
- 标题改为「模型用量 更新」，与插件名一致

## 1.3.0 — 2026-10-22

### 新增
- 设置页头部改为 **标题 + 版本号 + 动作按钮组**（参考 IM 助手插件）：
  - `GitHub`（打开仓库）、`问题反馈`（打开 issues）、`检查更新`（版本对比弹窗）
  - 图标使用内联 SVG（GitHub mark / 外链 / 刷新），按钮为原生 36px 尺寸
- 版本号与标题同行展示，已是最新/有新版状态在弹窗中呈现

### 变更
- 更新弹窗内容排版对齐原生设置行（13px 标题 + 12px 说明 + 代码块 + 复制按钮）

## 1.2.1 — 2026-10-20

### 变更（UI 对齐 DSH 设置页规范）
- 版本/检查更新改为**原生设置行**（16px 标签 + 44px 行高 + 细分割线 + 右侧控件）
- 设置内容去掉重复大标题（section 名称已由设置导航提供）
- 卡片圆角统一 12px、列表改为无卡片底的 44px 行 + 细线（对齐 通用设置/模型 页）
- 字号规范化：正文 12px、行标签 16px、卡片标签 12px，去掉 10.5px 等非规范字号
- 分组标题由 10.5px 大写间距改为 13px/600 常规字重

## 1.2.0 — 2026-10-20

### 新增
- **检查更新**：设置 → 模型用量 标题右侧显示当前版本 `vX.Y.Z`，点击「检查更新」查询 npm registry 最新版本；有新版本时显示橙点与更新提示
- 弹窗展示 运行版本 / 最新版本 / 一键复制手工更新命令（`dsh plugin --profile web add <pkg>@<ver> --registry=...`）
- RPC `update-check`（10 分钟缓存；registry 固定 npmjs，不返回凭据）

### 说明
- 自动更新需 DSH profile 包管理器介入，本插件只提供「检查 + 命令复制」，执行后重启 DSH Web 生效

## 1.1.0 — 2026-10-20

### 新增
- **Logo 覆盖对齐 DSH 全部 provider**：新增 AWS/Bedrock、Azure、Baseten、Cloudflare、Fireworks、GitHub(Copilot)、Groq、HuggingFace、Meta、Mistral、NVIDIA、Qwen、Together、Vercel、Xiaomi 官方图标（共 26 个资产）
- 路由映射补全：`openai-codex`、`google`/`google-vertex`、`github-copilot`、`xiaomi*`、`qwen*` 等
- **自定义供应商 Logo**：`$DSH_HOME/model-usage/logos/<slug>.svg` + `customQuota.<route>.logo` 指定
- 透明底品牌标改白底圆形（深色主题下可见），不透明方形标保持圆角方形

### 说明
- 统计/用量（KPI/趋势/请求日志/聚合表）对所有 provider 通用：来自会话事件，任何路由（含自定义）都会统计
- 额度接口不可用的 provider（Anthropic/OpenAI/Google/Bedrock/Azure/Groq 等）保持隐藏，可用 customQuota 或提 issue

## 1.0.9 — 2026-10-20

### 修复
- 供应商卡头部在 `displayName` 与路由 id 相同时不再重复显示（如 `opencode-go opencode-go`）

## 1.0.8 — 2026-10-20

### 新增
- OpenCode / OpenCode Go 官方 Logo（`opencode.ai/favicon.svg`）

### 修复
- 方形品牌标（Z.ai、Kimi、OpenRouter、MiniMax、OpenCode、xAI）改用**圆角方形**渲染，避免圆形裁切掉四角

## 1.0.7 — 2026-10-20

### 修复
- **凭据引用改为「路由派生优先」**：如 `opencode-go` → `OPENCODE_GO_API_KEY`（与 DSH Models 页的 `apiKeyEnv` 一致），修复已配置 Key 的供应商仍显示未配置/不显示的问题

## 1.0.6 — 2026-10-20

### 新增
- **供应商覆盖对齐 DSH provider 目录（43 个）**：
  - 新增适配器：OpenCode Go（`zen/go/v1/usage`，5h/周/月）、Moonshot/Kimi 平台余额、MiniMax Token Plan（5h/周）、Xiaomi MiMo 余额、GitHub Copilot 配额（Premium/Chat/补全）
  - `deepseek` 路由也映射到 DeepSeek 余额适配器
  - 新增「每月限额」窗口标签
- `docs/providers.md`：完整覆盖矩阵（真实额度 / 订阅待确认 / 无公开接口 / customQuota 接入方式）

### 变更
- 无公开额度接口的 provider（Anthropic/OpenAI/Google/Bedrock/Azure/Groq 等）保持隐藏，不产生错误卡片

## 1.0.5 — 2026-10-20

### 新增
- **GLM 每月 MCP 工具调用限额**：解析 `TIME_LIMIT`（unit=5，月）窗口，展示「每月 MCP 工具 · 剩余 N/M 次」与重置倒计时（额度接口 `usageDetails`: search-prime / web-reader / zread）
- 窗口行支持「次数型」额度（无百分比时按剩余次数展示，进度条仍按剩余比例）
- **官方 Logo**：GLM / Z.ai（官方 SVG）、Kimi / Moonshot、OpenRouter、MiniMax、xAI；路由映射扩展（zai/glm/bigmodel/zhipu/chatglm、kimi/moonshot、openrouter、minimax、xai），无官方资源时回退字母圆标

### 变更
- 侧边栏迷你卡片最多展示 3 个窗口（5 小时 / 每周 / 每月 MCP）

## 1.0.4 — 2026-10-20

### 修复
- **语言跟随 DSH 设置**：此前用 `navigator.language` 判断，切到英文界面时插件仍显示中文；现在统一走框架 `t`（活动语言 → en 回退）
- 补齐分组标题（当前会话在用 / 订阅窗口 / API 余额 / 账号钱包 / 其他）的 zh/en 字典键

### 新增
- `scripts/check-i18n.mjs`：校验 zh/en 字典键完全一致 + 代码使用的键都存在，已接入 CI

## 1.0.3 — 2026-10-19

### 修复
- 前端模块注册名与安装包名不一致导致 DSH Web 启动失败（`__ModuleLoader__` id 改为 `@ponydev/dsh-model-usage`）
- 账本实时记录的输入/输出/缓存字段修复后重算历史（此前实时记录 token 明细为 0，聚合少算）

### 变更
- 更新 README 截图（总览 / 弹窗 / 请求日志），与当前 UI 一致
- 新增请求日志截图 `docs/screenshots/04-request-log.png`

## 1.0.2 — 2026-10-19

### 新增
- 项目规范文档：`AGENTS.md`（项目级规范）、`CONTRIBUTING.md`（开发指南）、`RELEASE.md`（自动发布规范）
- Release 正文自动从 CHANGELOG 抽取当前版本条目（`scripts/release-notes.mjs`），缺失版本条目时发布失败

### 变更
- 文档三件套随 npm 包发布（`files` 白名单）

## 1.0.1 — 2026-10-19

- 发布链路切换到 npm Trusted Publishing（OIDC），CI 不再依赖 NPM_TOKEN
- 修复：`usageOf` 兼容实时链路的 `input/cacheRead/...` 字段（tokens 统计）
- 新增：CI（语法 + 16 项冒烟测试）与 Release 自动发布工作流

## 1.0.0 — 2026-10-19

首个公开发布（npm: `@ponydevai/dsh-model-usage`）。

### 功能
- 侧边栏底部额度卡片（当前供应商，点击打开全部供应商弹窗）
- 弹窗：今日用量摘要（调用 / Tokens / 缓存命中率 + 7 日迷你趋势）与各供应商真实额度
- 设置 → 模型用量：KPI、趋势（当天/7 天/30 天 × Tokens/请求数）、供应商筛选、聚合表、请求日志（耗时/首字）、CSV 导出
- 设置 → 模型页底部供应商额度
- 真实消耗观测（余额/套餐额度变动），不做金额估算
- 历史回填（近 30 天会话日志）
- 供应商：DeepSeek API/账号、GLM Coding Plan、OpenRouter、Kimi Coding Plan、customQuota 通用适配器
- 官方组件与设计 token、明暗主题、i18n（zh/en）、无障碍（焦点环/aria）

## 0.2.1 — 2026-10-19

### 新增
- 面板增强：供应商下拉筛选（全部/GLM/DeepSeek…，官方 Menu 组件）、趋势指标切换（Tokens / 请求数）
- 设置 → 模型页底部「供应商额度」区块（settings.models.footer）
- 供应商扩展：OpenRouter（credits API）、Kimi Coding Plan（api.kimi.com/coding/v1/usages）、通用 customQuota 适配器

## 0.2.0 — 2026-10-19

### 新增
- 设置 → 模型用量 统计面板：KPI（调用 / Tokens / 缓存命中率）+ 小时/天趋势 + 供应商/模型聚合表
- 范围切换：当天 / 近 7 天 / 近 30 天；CSV 导出
- 请求日志：逐条时间 / 模型 / 输入 / 输出 / 缓存读 / 耗时 / 首字（保留最近 300 条）
- 历史回填：首次启动自动从本机会话日志回填近 30 天
- 真实消耗观测：按服务商余额差（DeepSeek）与套餐额度差（GLM）计算当日实际消耗，非估算

### 变更
- 移除成本估算（订阅套餐按额度计费，估算会误导）；金额只展示服务商真实值
- 主 Tab 使用官方 SegmentedTabs；焦点环、空态/错误态、i18n 全量收口
- 移除 `dock` / `headerChip` 死配置

## 0.1.1
- 侧边栏底部额度卡片（当前供应商 + 分钟窗口条）、官方 Modal、供应商分组、官方 Logo
