---
topic: "archive-fallback-pattern"
gotcha: "降级到实时 API 后未复位 syncing 状态导致「同步中…」提示永久滞留；归档路由响应结构须与实时路由一致，否则前端需维护两套映射函数"
related_skills: []
domain: "data-pipeline / trading-engine"
lesson_number: 38
created: 2026-07-16
updated: 2026-07-16
---

# 归档路由响应结构与实时路由对齐 + 降级状态复位

## 上下文

ADR-005 Phase 3（前端切数据源）为 `services/live-trading` 新增了 `/api/archive/fills` 和 `/api/archive/orders` 两条只读路由，直接读 PG `trade_fills` / `trade_orders` 表。前端 TradingLedgerPage 和 TradingHistoryPage 的主查询路径从 `/api/trade/fills`（OKX 实时 API 代理）切换为 `/api/archive/*`（本地 PG 归档）。

## 问题

两个需同期处理的关联问题：

### 1. 响应结构对齐

如果归档路由的响应结构与实时路由不一致（字段名不同、嵌套层级不同、类型不同），前端将被迫维护两套映射函数——主流走归档、降级走实时——增加了前端复杂度，且一处映射更新另一处容易遗漏。

### 2. 降级状态复位

冷启动时 PG 尚无数据，前端降级到实时 `/api/trade/*` API 后，`syncing` 状态必须复位为 `false`。如果 `setSyncing(false)` 在降级回退成功后未执行（或仅在 `finally` 块中执行），「同步中…」指示器将永久滞留，用户误以为数据仍在同步。

```tsx
// ❌ 错误：降级成功后未复位
setSyncing(true)
const liveRes = await fetch(`/api/trade/fills?...`)
const liveData = await liveRes.json()
setRows(liveData.fills.map(mapFill))
// 忘了 setSyncing(false) ← 指示器永久滞留

// ✅ 正确：降级成功后立即复位
setSyncing(true)
const liveRes = await fetch(`/api/trade/fills?...`)
const liveData = await liveRes.json()
setRows(liveData.fills.map(mapFill))
setSyncing(false) // 降级成功，清除"同步中"提示
```

## 根因

- **响应结构对齐**：设计归档路由时开发者注意力聚焦在「数据能否查出」上，容易忽视「响应形状是否与实时路由相同」——后者不导致运行时错误，但直接影响前端降级代码的简洁性。
- **状态复位**：`syncing` 是一个「双边」状态——它在降级开始时设置为 `true`，但开发者容易忘记在降级成功路径上设置 `false`，因为此时注意力已转向数据渲染。

## 解决方案

1. **归档路由响应结构强制对齐**：归档路由的 JSON 响应必须与实时路由使用相同的顶层 key、相同的字段名、相同的类型。在新增归档路由的 PR 中，将实时路由的响应类型作为契约，归档路由的响应必须兼容它。`ponytail:` 当前 ArchiveRoute 的响应字段名硬编码与 TradeRoute 一致（`{ fills: [...] }` / `{ orders: [...] }`），后续若实时路由扩展字段，归档路由同步跟进。

2. **降级状态在使用处复位**：在每个降级回退路径的末尾、数据设置后立即执行状态复位，不依赖 `finally` 块或抽象 hook 的统一复位逻辑。状态复位放在「降级成功」的语义块末尾，显式表明因果关系。

## 相关经验

- lesson-011（编排层决策经验：delta specs 归档前必须同步到主 specs）
- lesson-019（数据流静默中断：配置传播缺口）
