---
title: 前端渲染 OKX 时间戳必须对齐 OKX 客户端时区（UTC+8），而非真实 UTC
topic: frontend-exchange-time-utc
related_skills: [cto-orchestrate]
gotcha: OKX cTime/fillTime 是 UTC 毫秒 epoch，但 **OKX 客户端（中文用户默认）以 UTC+8（北京时间）展示**。若前端按真实 UTC（getUTC*）渲染，会比 OKX 客户端早 8 小时，导致对账错位。统一走 formatExchangeTime(ts)，固定按 OKX 展示时区 UTC+8 计算（时间串本身即北京时间，不附加时区后缀），不再提供"本地/UTC"切换（中文用户本地本即北京时间，切换无实义）。
date: 2026-07-19
updated: 2026-07-20
---

# 前端渲染 OKX 时间戳必须对齐 OKX 客户端时区（UTC+8）

> ⚠️ **本经验于 2026-07-20 修正**：初版（同编号）错误地假设「OKX 客户端是 UTC 基准」，导致按真实 UTC 渲染——这正是交易历史/台账页时间与 OKX 客户端差 8 小时的 bug 根源。以下为修正后的正确认知。

## 上下文

edgeloop 交易日志页（历史记录、台账、盘前检查、总结）展示 OKX 返回的交易时间。OKX 的 `cTime` / `fillTime` 字段 API 返回的是 **UTC 毫秒 epoch**（客观绝对时刻），PG 归档层 `c_time`(timestamptz) 也以 UTC 存储。

**但 OKX 客户端（中文用户默认、且绝大多数沿用）以 UTC+8（北京时间）展示这些时间**，而非真实 UTC。OKX 的 K 线/时间展示基准默认即 UTC+8（可在偏好中切 UTC，但罕见，已 websearch 确认官方文档）。

## 问题（2026-07-20 发现）

初版实现按「真实 UTC」渲染（`getUTC*` + `'UTC'` 后缀）。在 UTC+8 环境，交易历史页对订单 `3751486712994258944`（PG ctime 真实 UTC = `2026-07-17 16:23:36`）显示为 `16:23:36 UTC`，但 OKX 客户端显示 `2026/07/18 00:23:36`（北京时间）——**差 8 小时，用户无法对账**。

PG 实测佐证（`extract(epoch from c_time)*1000` 与 `AT TIME ZONE` 对比）：订单 `3751272820435247104` 的真实 UTC = `2026-07-17 14:37:21`，其北京时间（OKX 客户端所见）= `2026-07-17 22:37:21`。用户抄录的 OKX 时间全部等于 PG 的 `bj_time`（UTC+8）列。

## 根因

- OKX API 时间字段是 UTC 绝对时刻，但**客户端展示层转成了 UTC+8**。初版把「与 OKX 客户端一致」误实现为「显示真实 UTC」，语义错配。
- 注释与 spec 错误断言「OKX 客户端是 UTC 基准」，使维护者持续误用 `getUTC*`。

## 方案（修正后）

`src/apps/crypto/web/src/data/exchange-time.ts` 统一工具：

- `formatExchangeTime(ts)` → `{ date, time, suffix }`：**固定对齐 OKX 客户端（UTC+8/北京时间）**，取「真实 UTC 分量 + `OKX_DISPLAY_OFFSET_MS`(8h) 偏移」后的 UTC 分量。时间串本身即北京时间；`suffix` 恒为空串（历史上曾标 `UTC+8`，后为简洁去掉），保留字段仅为兼容调用方拼串。即 `base = new Date(d.getTime() + OKX_DISPLAY_OFFSET_MS)` 后取 `getUTC*`。无 pref 参数、无切换分支。
- `formatExchangeTimeStr(ts)` → 完整字符串如 `2026-07-17 22:37:22`（无时区后缀）。
- 页面不再显示时区提示文案（UTC+8=北京时间对中文用户是显然的）。
- 时区后缀（现为空白）随 `formatExchangeTime` 的 `suffix` 字段返回，renderer 末尾拼接，避免被 `time.slice(0,5)` 等截断逻辑吞掉。

6 个页面（trading-history、trading-ledger、pretrade×2、summary×2）统一走该工具。非交易所语义的本地时间（ledger 录入回显、查询窗口 `currentMonth`、mock 图表标签）**保留**不改。

> **2026-07-20 追加**：曾提供"OKX(UTC+8)/本地"切换（`useTimePref` + localStorage 偏好）。后确认中文用户本地时区本即北京时间，该切换为伪选择，已移除——`exchange-time.ts` 删 `local` 分支与偏好持久化，删除 `useTimePref.ts`，history/ledger 页去掉切换按钮。`tzSuffix` 字段（当初为切换额外传递）现由 `formatExchangeTime` 的 `suffix` 覆盖，无需页面单独维护。

## 经验

- **渲染交易所时间戳前，先确认该交易所客户端的真实展示时区，而非想当然等于 API 的 UTC epoch。** OKX 是 UTC+8；其他平台可能不同。用 PG `AT TIME ZONE 'Asia/Shanghai'` 与用户抄录的客户端时间交叉验证，是定位此类时区 bug 的铁证手段。
- 不要在每个页面各自 `new Date(ts).getHours()` 拼串。统一一个工具函数（带时区后缀标注），让「基准」成为显式、可审计的语义。
- 区分「交易所时间戳」与「本地录入/查询/演示时间」：前者按交易所客户端时区，后者（用户手填开仓日期、图表 mock 标签）保持本地语义，不能一刀切。
- **时区后缀不要拼进时间字符串再被 `slice` 截断**——独立字段传递，renderer 末尾拼接。
- **伪选择陷阱**：当"可切换选项"在目标用户群中数值恒等（如 OKX UTC+8 vs 中文用户本地北京时间），切换是无意义负担，应直接删除而非保留"以防万一"。

## 关联

- lesson-014（后端同步调度层需考虑市场本地规则）——本经验是其前端展示层的对应实践。
- lesson-042（外部 API 时间字段必须防御性解析）——侧重后端 DB 边界，本经验侧重前端展示基准。
- 变更：`openspec/changes/exchange-time-display/`（初版）、`fix/okx-timezone-utc8`（2026-07-20 修正）
