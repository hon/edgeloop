## ADDED Requirements

### Requirement: 交易所 UTC 基准时间格式化
所有交易相关页面的时间展示必须基于交易所 UTC 基准，禁止再用浏览器本地时区隐式格式化（如 `getHours()`/`toLocaleString()` 不带时区参数）。统一通过 `formatExchangeTime` / `formatExchangeTimeStr` 工具输出。

#### Scenario: 默认 UTC 展示带后缀
- **WHEN** 调用 `formatExchangeTime(ts)` 不传 pref（或 pref 为 `'utc'`）
- **THEN** 返回 UTC 分量格式化结果，时间字符串以 ` UTC` 后缀结尾（如 `2026-07-17 14:37:21 UTC`），且与 OKX 客户端显示的 UTC 时间一致

#### Scenario: 本地时区展示带偏移后缀
- **WHEN** 调用 `formatExchangeTime(ts, 'local')`
- **THEN** 返回浏览器本地时区格式化结果，后缀为 `±HH:MM` 形式（如 `+08:00`），且同一 `ts` 的 UTC 与本地两种模式数值差为运行环境时区偏移

#### Scenario: 非法/缺失输入兜底
- **WHEN** 传入 `ts` 为非数字、空串或 `undefined`
- **THEN** 返回空字符串或占位符，不得抛错、不得渲染 `Invalid Date`

### Requirement: 时间显示偏好持久化
用户对时间显示基准的选择必须持久化于 localStorage，默认值为 UTC，刷新/重开页面后保持。

#### Scenario: 默认偏好为 UTC
- **WHEN** localStorage 中无 `edgeloop.timezone-pref` 键
- **THEN** `getTimeDisplayPref()` 返回 `'utc'`

#### Scenario: 写入与回读
- **WHEN** 调用 `setTimeDisplayPref('local')` 后再次 `getTimeDisplayPref()`
- **THEN** 返回 `'local'`，且 localStorage 中键值为 `'local'`

#### Scenario: 非法值回退默认
- **WHEN** localStorage 中 `edgeloop.timezone-pref` 为 `'abc'` 等非 `'utc'|'local'` 值
- **THEN** `getTimeDisplayPref()` 返回 `'utc'`

### Requirement: 用户可切换时间显示基准
交易日志相关页面（交易历史、交易台账）应提供 UTC / 本地 切换入口，并提示用户时间以交易所 UTC 基准显示。

#### Scenario: 切换后即时重算
- **WHEN** 用户在页面点击切换为「本地」
- **THEN** 页面所有时间列立即按本地时区重算并标注 `±HH:MM`，提示文案保持"与 OKX 客户端一致"

#### Scenario: 提示常驻
- **WHEN** 页面渲染时间列区域
- **THEN** 可见提示文案说明时间以交易所 UTC 基准显示、与 OKX 客户端一致

### Requirement: 散落本地时区逻辑统一替换
下列页面已有的本地时区格式化必须替换为统一工具，消除口径不一致：
- `pages/trading-history/TradingHistoryPage.tsx`（`fmtTime`）
- `pages/trading-ledger/TradingLedgerPage.tsx`
- `data/stats.ts`
- `pages/pretrade-check/PretradeCheckListPage.tsx`、`PretradeCheckDetailPage.tsx`
- `pages/summary/SummaryDetailPage.tsx`、`SummaryListPage.tsx`

#### Scenario: 交易历史页时间对齐 OKX
- **WHEN** 在交易历史页查看某订单（如 VIRTUAL-USDT-SWAP 买入开多 `3751272820435247104`，UTC `2026-07-17 14:37:21`）
- **THEN** 默认 UTC 模式下显示的日期时间为 `2026-07-17 14:37:21 UTC`，与 OKX 客户端 UTC 时间一致

#### Scenario: 无残留本地时区格式化
- **WHEN** 全局搜索上述文件
- **THEN** 不再存在 `toLocaleString()`（无时区参数）、`getHours()`/`getMonth()`/`getDate()` 直接作用于交易时间戳的本地时区拼串
