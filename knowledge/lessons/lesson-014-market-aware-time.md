---
topic: "market-aware-time"
gotcha: "用 Date.now() 计算金融市场的待同步 bar 数，对有收盘时间的市场（A 股）会在收盘后多算"待同步"bar，必须根据市场类型将有效时间截断到收盘时间"
related_skills: ["error-handling-guide"]
domain: "orchestration-ai"
lesson_number: 14
created: 2026-06-18
updated: 2026-06-18
---

# 金融市场时间计算需考虑市场本地规则

## 上下文

同步引擎的状态概览功能需要计算每个周期的"待同步 bar 数"（`estimatedMissingBars`），用于 Admin Dashboard 展示。计算方式为：

```typescript
const estimatedMissingBars = Math.max(0, Math.floor((Date.now() - lastTimestamp) / intervalMs))
```

这个实现最初假设所有市场都是 7×24 运行的（如 Crypto），用 `Date.now()` 作为"当前有效时间"是合理的。

## 问题/现象

A 股市场的同步总览页面，在每天 15:00 收盘后，所有 A 股周期（`5m`、`15m`、`30m`、`60m`、`1D`）的"待同步 bar 数"都被大幅高估。

例如：收盘后 2 小时（17:00），`1D` 周期显示"待同步 ≈ 1 bar"（实际当天 K 线已收盘且已同步，应有 0 待同步）。`5m` 周期从 15:00 到 17:00 多算 24 个 bar。

## 根因分析

**核心问题**：用全局挂钟时间（`Date.now()`）作为锚点计算 bar 数，未考虑市场的本地交易规则。

```
A 股市场事实：
- 交易时间：工作日 09:30～15:00（不含周末、节假日）
- 15:00 收盘后不再产生新 K 线
- 若最后一条同步数据已经是收盘 bar，待同步应为 0

Date.now() 的问题：
- 17:00 时 Date.now() - lastTimestamp 仍包括 15:00～17:00 的 2 小时
- 这 2 小时被错误地换算成额外的"待同步"bar
```

Crypto 市场没有这个问题（7×24 交易），所以 `Date.now()` 在 Crypto 上表现正确。问题只出现在有固定收盘时间的传统金融市场。

## 结论/方案

### 修复

新增 `getEffectiveNow()` 函数，根据 `marketType` 返回不同的有效时间：

1. **Crypto（`marketType !== 'a-stock'`）**：保持 `Date.now()`，7×24 交易时间
2. **A 股（`marketType === 'a-stock'`）**：
   - 工作日：有效时间 = `min(Date.now(), 今天收盘时间)`
   - 周末：有效时间 = `上周五收盘时间`
3. 收盘时间通过 `autoSync.closeHour` / `autoSync.closeMinute` 配置（默认 15:00）

```typescript
function getEffectiveNow(autoSync?: AutoSyncConfig): number {
  if (autoSync?.marketType !== 'a-stock') return Date.now()

  const closeHour = autoSync.closeHour ?? 15
  const closeMinute = autoSync.closeMinute ?? 0
  const tzOffsetMs = 480 * 60_000  // Asia/Shanghai = UTC+8
  const DAY_MS = 86_400_000

  const now = Date.now()
  const localNowMs = now + tzOffsetMs
  const dayOfWeek = new Date(localNowMs).getUTCDay()

  // 周末：回退到上周五收盘
  if (dayOfWeek === 0 || dayOfWeek === 6) {
    const daysToFriday = dayOfWeek === 0 ? 2 : 1
    const fridayLocal = localNowMs - daysToFriday * DAY_MS
    const fridayDate = new Date(fridayLocal)
    const fridayCloseLocal = new Date(Date.UTC(
      fridayDate.getUTCFullYear(), fridayDate.getUTCMonth(),
      fridayDate.getUTCDate(), closeHour, closeMinute, 0, 0,
    )).getTime()
    return fridayCloseLocal - tzOffsetMs
  }

  // 今天收盘时间
  const todayLocal = new Date(localNowMs)
  const todayCloseLocal = new Date(Date.UTC(
    todayLocal.getUTCFullYear(), todayLocal.getUTCMonth(),
    todayLocal.getUTCDate(), closeHour, closeMinute, 0, 0,
  )).getTime()
  const todayCloseUTC = todayCloseLocal - tzOffsetMs

  return Math.min(now, todayCloseUTC)
}
```

### 设计原则

- **时间计算应知道"时间对谁而言"**：同一个时间戳，对 Crypto 市场是"当前"，对 A 股是"已收盘"。
- **市场规则应外置可配置**：收盘时间通过 `autoSync` 配置注入，不硬编码在业务逻辑中。
- **`Date.now()` 是挂钟时间，不是"有效交易时间"**：在多市场架构中，每个市场可能有自己的有效时间窗口。

### 关键代码文件

- `src/ai-orchestrator/server/src/routes/admin.ts` — `getEffectiveNow()` 函数 + `aggregateIntervalStatus()` 中使用

## 相关参考

- [自定义开盘收盘时间字段 frontmatter（知识层参考）](./lesson-014-about-market-aware-time-fields.md) — 本 lesson 对应的 frontmatter 配置
- [数据管道设计规范](../../openspec/specs/data-storage--sync-engine--pytdx-source.md)
- [编排层基础设施规范](../../openspec/specs/global/ai-orchestrator-foundation.md)
