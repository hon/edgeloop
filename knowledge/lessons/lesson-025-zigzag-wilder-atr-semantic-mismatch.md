---
topic: "indicator-semantic-mismatch"
related_skills: []
gotcha: "Zigzag 等需对近期价格变化快速响应的算法不能直接复用项目标准 Wilder 平滑 ATR —— Wilder 的滞后膨胀会让动态阈值过度放大，导致摆动点无法被检测到（零摆动点）。指标语义错配比指标缺失更难发现，因为实现看起来'合理'。"
domain: "strategy-signal"
lesson_number: 25
created: 2026-06-24
updated: 2026-06-24
---

# Zigzag 摆动检测与项目 Wilder ATR 算法的语义不兼容

## 上下文

在 `add-market-structure-rules` 变更中，将 `market-structure.ts` 和新增的 `bos.ts` 改造为 Rule 实现。两者的核心算法是 **Zigzag 摆动点检测**，需要 ATR 值作为动态阈值来确认价格极值点（`threshold = currentAtr * baseAtrMult * volatilityFactor`）。

项目已有一个内置 `atr` indicator（在 `src/strategy-signal/strategy-runner/src/indicators/ta/atr.ts`），使用 **Wilder 平滑算法**（α = 1/period 的 EMA 变体）。最初的实现方案是通过 `ctx.compute('atr', ...)` 复用该 indicator。

## 问题/现象

按"复用项目指标"的常规思路接入后，Zigzag 在以下场景出现**零摆动点**：

1. **大价格跳变之后**：Wilder 平滑在突发大幅跳变后会产生滞后膨胀（EMA 类算法的特性）—— `currentAtr` 在跳变后的 N 根 candle 内持续偏高。
2. **阈值过度放大**：`threshold = currentAtr * baseAtrMult * volatilityFactor`，`currentAtr` 偏高 → `volatilityFactor` 偏高（被 clamp 在 [0.6, 2.0]）→ 阈值远超合理范围。
3. **摆动点无法确认**：后续正常波动（即使是 1.5x ATR 的回调）都达不到膨胀后的阈值 → Zigzag 整段蜡烛序列产生 0 个摆动点 → `market-structure` 永远返回 NEUTRAL、`bos` 永远返回 null。

调试过程的误导性极强：
- 单测中**人工构造的 K 线数据**不会触发问题（没有大跳变）
- 真实历史数据（如加密货币的 ±5% 单根 candle）会触发
- 单元测试 100% 通过 → 集成到 scanner 后规则"静默无效"
- 这种"无报错、无信号"的表现形式与 BUG-003（lesson-019 静默返回空）高度相似

## 根因分析

**Wilder 平滑 ATR 与 Zigzag 摆动检测的语义不兼容**：

| 维度 | Wilder 平滑 ATR（项目标准） | Zigzag 阈值需求 |
|------|--------------------------|----------------|
| 设计目标 | 反映"近期平均真实波幅"，用于止损/仓位 | 反映"当前点附近波动率"，用于极值点确认 |
| 时间特性 | 滞后——α=1/period 的指数衰减，大跳变后 N 根 candle 仍偏高 | 实时——第 i 根 candle 的阈值应反映"i 附近"的真实波幅 |
| 适用场景 | 趋势跟踪、波动率过滤 | 形态识别、拐点检测 |
| 典型周期 | 14 | 14 也可，但算法必须是 SMA 类响应式 |

Zigzag 的关键需求：**对最新 K 线的 ATR 敏感**。Wilder 平滑通过 α=1/period 的衰减（14 周期下 α≈0.071）人为放大了历史数据的影响权重，与 Zigzag 需求正交。

**为什么这个错误难以发现**：
- 单元测试覆盖了"理想数据"（连续小幅波动），Wilder ATR 在该场景下表现正常
- 真实 K 线数据的不规则性（跳变、跳空、长上下影）才会暴露问题
- "无信号"是 rule 的合法返回值（`null`/`NEUTRAL`），没有运行时错误
- arch-guardian 的依赖规则检查不会发现这类**算法语义错配**

## 解决方案

在 Rule 内部实现**滑动窗口 SMA ATR**（非 Wilder 平滑），不通过 `ctx.compute('atr', ...)` 复用项目标准指标：

```typescript
// market-structure.ts 和 bos.ts 中各自的 computeZigzagAtr
function computeZigzagAtr(candles: Candle[], period: number = 14): number[] {
  const arr: number[] = new Array(candles.length).fill(0)
  if (candles.length < 2) return arr

  const trCache: number[] = new Array(candles.length).fill(0)
  let sum = 0

  for (let i = 1; i < candles.length; i++) {
    const tr = Math.max(
      candles[i].high - candles[i].low,
      Math.abs(candles[i].high - candles[i - 1].close),
      Math.abs(candles[i].low - candles[i - 1].close),
    )
    trCache[i] = tr

    if (i <= period) {
      sum += tr
      arr[i] = sum / i          // 累积平均（启动期）
    } else {
      sum += tr - trCache[i - period]  // 滑动窗口 O(1) 更新
      arr[i] = sum / period
    }
  }
  return arr
}
```

**关键设计**：
- 启动期（前 `period` 根 candle）使用累积平均 — 避免空数据
- 之后用 O(1) 滑动窗口维护 — 对最近 `period` 根真实波幅等权平均
- 保持与项目 ATR 一致的 `arr[0] = 0`、`arr.length === candles.length` 约定 — 便于上层访问 `atrMap[i]` 对齐 candle 索引

## 备选方案

### A. 复用项目 Wilder ATR + 调高 baseAtrMult ❌
不可行——根本问题不是阈值系数，而是 ATR 算法对当前 candle 的响应性。Wilder ATR 在大跳变后的滞后膨胀会持续 N 根 candle，调系数只是让"零摆动点"延迟出现，无法根治。

### B. 在 indicator 层新增 zigzag-friendly ATR ⚠️
需要在 `src/strategy-signal/strategy-runner/src/indicators/ta/` 新增一个 `atr-sma.ts`，并在 `registerBuiltinIndicators` 中注册。**问题**：项目 ATR indicator 的语义是"平均真实波幅"（标准定义），增加一个同名变体会污染 indicator 概念。当前仅 2 个 Rule 内部使用，**提取为独立 indicator 收益不抵概念混淆成本**——这就是 design D1（Zigzag 不提升为 Indicator）的同源推理。

### C. Rule 内部 inline 实现（采用方案）✅
- 优点：算法选择对调用方完全透明，文档化在 Rule 内部 docstring
- 优点：避免 indicator 层语义污染
- 缺点：两个 Rule 文件中 `computeZigzagAtr` 函数有 ~25 行重复（D2 设计决策接受这种重复，因当前仅 2 个 Rule，且参数完全一致——第三条 Rule 出现时再提取共享文件）

## 经验法则

> **指标语义错配的检测启发**：
> 1. 当一个 Rule/Algorithm 对"响应性"有明确需求（实时跟踪、拐点检测、信号触发）时，复用"项目标准指标"前必须验证其**滞后特性**是否与需求兼容
> 2. 单元测试中**必须包含大跳变/不规则波动**的 K 线场景——理想数据通过的测试对算法语义错配是盲的
> 3. 当 Rule 出现"无信号"且无运行时错误时（lesson-019 模式），优先怀疑：
>    - Guard clause 静默返回（lesson-019 子问题 1）
>    - 配置未沿调用链传递（lesson-019 子问题 2）
>    - **指标语义错配（本 lesson）—— 内层计算对最新数据响应不足**

## 关联

- **设计决策**：`openspec/changes/add-market-structure-rules/design.md` D1（Zigzag 不提升为 Indicator）、D2（Zigzag helper 不提取共享文件）、D3（SMA ATR vs Wilder ATR 核心决策）
- **相关 Lesson**：
  - [lesson-019](./lesson-019-silent-data-flow-block.md) — 静默数据流的另两种根因（guard clause + 配置传播缺口）
  - [lesson-012](./lesson-012-duckdb-concurrent-pause-resume.md) — 类似的"测试通过但生产失败"模式（单线程模型假设错误）
