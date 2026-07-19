---
title: 前端渲染交易所时间戳必须走 UTC 基准工具，禁止本地时区拼串
topic: frontend-exchange-time-utc
related_skills: [cto-orchestrate]
gotcha: 交易所返回的时间戳（如 OKX cTime/fillTime）恒为 UTC 毫秒；前端若用 new Date(ts).toLocaleString() 或 getHours()/getMonth() 本地拼串，会与 OKX 客户端相差本地时区偏移，导致开平仓时间对不上、复盘错乱。统一走 formatExchangeTime(ts)（默认 UTC 基准 + 'UTC' 后缀），偏好存 localStorage
date: 2026-07-19
---

# 前端渲染交易所时间戳必须走 UTC 基准工具，禁止本地时区拼串

## 上下文

edgeloop 交易日志页（历史记录、台账、盘前检查、总结）展示 OKX 返回的交易时间。OKX 的 `cTime` / `fillTime` 字段恒为 **UTC 毫秒 epoch**，PG 归档层 `c_time`(timestamptz) 也以 UTC 存储（已实测：`3751272820435247104` 的 PG ctime = `2026-07-17 14:37:21 UTC`，与 OKX 原始值一致）。

## 问题

此前各页面用 `new Date(ts).getHours()` / `getMonth()` / `toLocaleString('zh-CN')` 等**本地时区**渲染。在 UTC+8 环境，交易历史页的"买入开多"时间被 +8 小时显示为 `22:37:21`，与 OKX 客户端（UTC 基准）的 `14:37:21` 对不上；用户复盘时开仓/平仓时间错位。

## 根因

- OKX 时间戳是 UTC，但浏览器 `Date` 实例的 `getHours()` 等方法返回**运行环境本地时区**分量；`toLocaleString()` 同样受本地时区/语言环境影响。
- 散落在多个页面的本地拼串逻辑没有统一的"交易所 UTC 基准"语义，每个页面各自偏移。
- OKX 无返回用户时区设置的 API（实测 `GET /api/v5/account/config` 不含时区字段），无法从接口自动对齐本地偏好——只能前端约定"默认 UTC 基准"。

## 方案

新增 `src/apps/crypto/web/src/data/exchange-time.ts` 统一工具：

- `formatExchangeTime(ts, pref?)` → `{ date, time, suffix }`：`utc`（默认）取 `getUTC*`，后缀 `'UTC'`；`local` 取本地分量，后缀 `±HH:MM`（由 `getTimezoneOffset` 计算）。
- `formatExchangeTimeStr(ts, pref?)` → 完整字符串如 `2026-07-17 14:37:22 UTC`。
- 偏好 `getTimeDisplayPref()/setTimeDisplayPref()` 持久化于 `localStorage('edgeloop.timezone-pref')`，默认 `'utc'`；含运行时兜底校验阻止非法值污染存储。
- `useTimePref()` hook 供页面读取 pref + 切换触发重渲染（history 页走 `engine.reload()`，ledger 页走 `fetchFills` 重拉）。

6 个页面（trading-history、trading-ledger、pretrade×2、summary×2）的本地拼串/ `toLocaleString` 全部替换为该工具。非交易所语义的本地时间（ledger 录入回显、查询窗口 `currentMonth`、mock 图表标签）**保留**不改。

## 经验

- 渲染**交易所/外部 API 返回的时间戳**时，前端默认应以**该平台的时区基准**展示（大多为 UTC），而非运行环境的本地时区——否则同一笔交易在不同用户机器上显示不同时间，无法与平台客户端对账。
- 不要在每个页面各自 `new Date(ts).getHours()` 拼串。统一一个工具函数（带时区后缀标注），让"基准"成为显式、可切换、可审计的语义。
- 偏好（UTC/local）存 `localStorage` 即可，无需进后端——这是纯展示层关注点。
- 区分"交易所时间戳"与"本地录入/查询/演示时间"：前者强制 UTC 基准，后者（如用户手填的开仓日期、图表 mock 标签）保持本地语义，不能一刀切套 UTC 工具，否则引入错误偏移。

## 关联

- lesson-014（后端同步调度层需考虑市场本地规则）——本经验是其前端展示层的对应实践。
- lesson-042（外部 API 时间字段必须防御性解析）——侧重后端 DB 边界，本经验侧重前端展示基准。
- 变更：`openspec/changes/exchange-time-display/`
