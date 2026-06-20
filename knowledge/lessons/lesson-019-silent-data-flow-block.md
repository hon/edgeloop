---
topic: "silent-data-flow-block"
gotcha: "Guard clause 静默返回空数据与配置未沿调用链传递是两种最常见的数据静默中断模式：前者直接阻断数据路径且无日志；后者让已有修复因调用方未传参而永久失效"
related_skills: ["error-handling-guide"]
domain: "data-pipeline"
lesson_number: 19
created: 2026-06-20
updated: 2026-06-20
---

# 数据流静默中断：Guard Clause 与配置传播缺口

## 上下文

本次变更修复了两个独立的 Bug，它们有一个共同点：**数据静默不流动**——操作看似正常执行，但没有任何数据产出，且无报错。

1. `PytdxAdapter.fetchKlines()` 中 `if (_from > 0) return []` 的 guard clause 使 PYTDX 增量同步永久返回空数据。
2. `GET /api/v1/admin/sync/status/:exchange` 端点未将 `autoSync` 配置传递给 `aggregateIntervalStatus()`，导致 BUG-002 的 `getEffectiveNow()` 修复因缺少配置而失效。

## 问题/现象

### 子问题 1：Guard Clause 阻断数据路径

- PYTDX 增量同步运行后显示"已处理"但插入 0 行。
- 日志中没有错误，同步状态正常推进（记录 `lastTimestamp` 更新）。
- 非增量模式（全量回填）正常工作。
- 根因定位困难：guard clause 有明确注释解释"为什么返回空"，看起来像是设计意图。

### 子问题 2：配置未沿调用链传递

- Admin Dashboard 的 `estimatedMissingBars` 在 A 股收盘后持续高估。
- BUG-002 的修复（`getEffectiveNow()`）从代码审查看是完整的——函数已实现、测试已通过。
- 但实际运行时 `getEffectiveNow()` 中的 `autoSyncConfig` 为 `undefined`，始终回退到 `Date.now()`。
- 根因定位困难：函数签名看起来是对的，测试环境配置可能意外传递了配置，掩盖了问题。

## 根因分析

### 子问题 1 根因

```typescript
// 旧的代码和注释（bug 所在）
async fetchKlines(symbol, interval, _from, _to) {
  // pytdx 不支持按时间范围增量拉取，非全量模式直接返回空
  if (_from > 0) return []  // ← 这里静默阻断所有增量同步

  // ... 正常的查询与过滤逻辑
}
```

原始开发者的推理链：
1. pytdx API 不支持按时间范围查询（正确）
2. 如果 `_from > 0`，SyncManager 在做增量同步（正确）
3. 既然不能增量查询，返回空以避免分页循环（错误结论 ✅→ ❌）

实际正确的推理：
1. pytdx 不支持按时间范围查询（正确）
2. 但 fetchKlines 会获取最近 N 根 K 线后再按 `_from/_to` 过滤（这是正确的设计）
3. 过滤后的结果就是增量数据（正确结论 ✅）

关键错误：**把"API 不支持增量查询"等同于"不能做增量同步"**，忽略了 filter 层的存在。

### 子问题 2 根因

```
BUG-002 修复时：
  aggregateIntervalStatus(exchange, sessions, autoSyncConfig?)  ← 新增可选参数
                                                 ↑
                              getEffectiveNow(autoSyncConfig) ← 使用配置计算有效时间

但调用方：
  const intervals = aggregateIntervalStatus(exchange, sessions)
                                                        ↑
                                               未传 autoSyncConfig！
```

关键错误：**函数签名新增可选参数后，未 grep 所有调用点确认参数传递**。可选参数的"可选"语义误导了开发者——"可选"不意味着"可以不传"，而意味着"调用方有责任根据上下文决定是否传递"。

## 结论/方案

### 两个 Bug 的共同教训

| 维度 | Guard Clause | 配置传播 |
|------|-------------|---------|
| 表象 | 一直返回空 | 修复不生效 |
| 根因 | 过度防卫 | 传递遗漏 |
| 可诊断性 | 低（无日志、有注释） | 低（函数签名看起来正确） |
| 修复难度 | 中（需理解 filter 流程） | 低（补传递即可） |
| 发现难度 | 高 | 高 |

### 修复原则（通用）

1. **Guard Clause 准则**：
   - Guard clause 不应静默返回空数据阻断已知的数据路径
   - 如果必须返回空（如配置未就绪），至少 `log.warn` 并记录输入参数
   - 数据 pipeline adapter 的 `fetchKlines` 应在 TSDoc 中明确时间范围过滤的职责边界

2. **配置传播准则**：
   - 新增函数参数后，必须 `grep` 所有调用方确认传递
   - 配置驱动的修复应验证完整链路：配置文件 → 中间层 → 最终消费者
   - 可选参数 ≠ "可以不传"——需逐调用点确认默认行为是否符合预期

3. **调试启发**：
   - 当数据操作"无报错但无结果"时，首先怀疑 guard clause 和配置传播链路
   - 检查是否有带注释的 guard clause 在"保护"某条路径

### 关键代码文件

- `src/data-storage/sync-engine/src/sources/pytdx/pytdx-adapter.ts` — 移除 guard clause
- `src/ai-orchestrator/server/src/routes/admin.ts` — 补充配置传递

## 相关参考

- [BUG-003：静默提前返回阻断数据路径](../bugs/pattern-index.md#bug-003静默提前返回阻断数据路径)
- [BUG-004：调用链配置传播缺口导致修复失效](../bugs/pattern-index.md#bug-004调用链配置传播缺口导致修复失效)
- [lesson-014：金融市场时间计算需考虑市场本地规则](./lesson-014-market-aware-time.md) — BUG-002 的原始修复
- [数据管道设计规范](../../openspec/specs/data-storage--sync-engine--pytdx-source/spec.md)
- [编排层基础设施规范](../../openspec/specs/global/ai-orchestrator-foundation.md)
