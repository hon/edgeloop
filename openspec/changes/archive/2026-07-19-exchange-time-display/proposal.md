## Why

OKX 历史订单/成交的 `cTime`/`uTime`/`fillTime` 均为 **UTC 毫秒 epoch**，平台存储层（`trade_orders.c_time` 为 `TIMESTAMPTZ`）也正确存为 UTC。但前端各页面用**浏览器本地时区**渲染（`new Date(ts).getHours()/getMonth()` 或 `toLocaleString()`），导致页面显示时间与 OKX 客户端（UTC 基准）相差 8 小时。

这造成两类问题：
1. **开仓/平仓时间对不上**：同一笔交易的开多（较早 UTC）和平多（较晚 UTC）在页面上被本地时区偏移后，与用户在 OKX 客户端看到的时间错位，复盘时难以核对。
2. **多页面口径不一致**：交易历史、交易台账、复盘/概览、预检、总结页各自用本地时区格式化，没有统一基准，跨页对照也混乱。

经调研确认：OKX **没有**"返回用户时区设置"的接口（`GET /api/v5/account/config` 不含时区字段，订单时间永远是 UTC 毫秒）。OKX 网页端的"时区显示"是客户端按用户偏好偏移，但 API 层面一律 UTC。因此"与交易商保持一致"= 默认用 **UTC** 展示。

存储层与归档 SQL（`extract(epoch from c_time)::bigint * 1000` 返回 UTC 毫秒）**已经正确，无需改动**。问题纯粹在前端展示层。

## What Changes

- 新增统一的交易所时间格式化工具 `formatExchangeTime(ts, pref)`，取代各页面散落的本地时区格式化逻辑。默认以 **UTC** 渲染并带 `UTC` 后缀（如 `2026-07-17 14:37:22 UTC`），可选切换为浏览器本地时区（标注如 `+08:00`）。
- 新增时间显示偏好模块（localStorage，key `edgeloop.timezone-pref`，值 `utc` | `local`），默认 `utc`。已有 `auth/token.ts` 用 localStorage 的先例，不进后端用户表。
- 在交易日志相关页面提供 **UTC / 本地** 切换入口，并显示提示"时间以交易所 UTC 基准显示，与 OKX 客户端一致"。
- 将下列页面的本地时区格式化替换为统一工具：
  - `pages/trading-history/TradingHistoryPage.tsx`（`fmtTime`，line 150）
  - `pages/trading-ledger/TradingLedgerPage.tsx`（line 67, 211, 249-250, 309-310）
  - `data/stats.ts`（line 34, 51, 60）
  - `pages/pretrade-check/PretradeCheckListPage.tsx`（line 81, 84）、`PretradeCheckDetailPage.tsx`（line 84）
  - `pages/summary/SummaryDetailPage.tsx`（line 75）、`SummaryListPage.tsx`（line 96）

## Capabilities

### New Capabilities
- `apps--crypto--exchange-time-display`: 统一前端交易时间显示为交易所 UTC 基准，含 localStorage 时间显示偏好与 UTC/本地切换。

### Modified Capabilities
（无——仅前端展示层行为变化，不涉及既有 spec 的需求变更。）

## Impact

- 修改文件（前端 `src/apps/crypto/web/src/`）：
  - 新增 `data/exchange-time.ts`（格式化工具 + 偏好读写）
  - 修改上述 7 个文件，替换本地时区格式化
  - 新增/修改切换 UI 组件与提示文案
- 测试：`src/apps/crypto/web/src/data/exchange-time.test.ts`（Vitest，覆盖 UTC/本地格式化、偏好读写默认值）
- 不影响：存储层、归档 SQL、后端服务、API 契约。
- 依赖：无新增 npm 依赖（用原生 `Intl.DateTimeFormat` 或手动 UTC 计算）。
