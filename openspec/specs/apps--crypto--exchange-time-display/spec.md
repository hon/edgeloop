

## Purpose

交易相关页面统一按交易所时区（UTC+8，北京时间）展示时间。

## Requirements

### Requirement: 交易所时间格式化（对齐 OKX 客户端 UTC+8 展示）
所有交易相关页面的时间展示必须统一通过 `formatExchangeTime` / `formatExchangeTimeStr` 工具输出，禁止再用浏览器本地时区隐式格式化（如 `getHours()`/`toLocaleString()` 不带时区参数）。时间固定按 **OKX 客户端展示时区（UTC+8，北京时间）** 渲染，使页面显示与 OKX 客户端一致。中文用户本地时区本即北京时间，故不再提供"本地/UTC"切换。

#### Scenario: 固定 UTC+8（北京时间）展示
- **WHEN** 调用 `formatExchangeTime(ts)`（无需传 pref 参数）
- **THEN** 返回 OKX 展示时区（UTC+8，北京时间）格式化结果，如 `2026-07-17 22:37:21`，**不附加时区后缀**，且与 OKX 客户端显示的时间一致

#### Scenario: 非法/缺失输入兜底
- **WHEN** 传入 `ts` 为非数字、空串或 `undefined`
- **THEN** 返回空字符串或占位符，不得抛错、不得渲染 `Invalid Date`

### Requirement: 散落本地时区逻辑统一替换
下列页面已有的本地时区格式化必须替换为统一工具，消除口径不一致：
- `pages/trading-history/TradingHistoryPage.tsx`（`fmtTime`）
- `pages/trading-ledger/TradingLedgerPage.tsx`
- `data/stats.ts`
- `pages/pretrade-check/PretradeCheckListPage.tsx`、`PretradeCheckDetailPage.tsx`
- `pages/summary/SummaryDetailPage.tsx`、`SummaryListPage.tsx`

#### Scenario: 交易历史页时间对齐 OKX
- **WHEN** 在交易历史页查看某订单（如订单 `3751272820435247104`，OKX `cTime` epoch 对应 UTC `2026-07-17 14:37:21`）
- **THEN** 默认 UTC 模式下显示的日期时间为 `2026-07-17 22:37:21 UTC+8`（OKX 客户端默认以 UTC+8/北京时间展示），与 OKX 客户端所见时间一致

> ⚠️ **时区语义修正**：OKX API 的 `cTime`/`uTime` 是 UTC 毫秒 epoch（客观绝对时刻），但 OKX 客户端（中文用户默认、且绝大多数沿用）以 **UTC+8（北京时间）** 展示订单/成交时间，而非真实 UTC。故"UTC"模式渲染基准为 OKX 展示时区 UTC+8，后缀标注 `UTC+8`；若误按真实 UTC（`getUTC*`）渲染，会与 OKX 客户端相差 8 小时。

#### Scenario: 无残留本地时区格式化
- **WHEN** 全局搜索上述文件
- **THEN** 不再存在 `toLocaleString()`（无时区参数）、`getHours()`/`getMonth()`/`getDate()` 直接作用于交易时间戳的本地时区拼串
