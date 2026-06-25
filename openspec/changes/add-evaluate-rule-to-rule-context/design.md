## Context

当前因子分层：
- **Indicator（基础因子）**：`compute() → IndicatorResult { values, latest }`
- **Rule（复合因子）**：`evaluate() → RuleJudgement | null`

但 `RuleContext` 只能调 `compute()`（基础因子），不能调 `evaluateRule()`（复合因子）。这导致高阶复合因子（如 `oversold-bounce`）必须在内部重复实现低阶复合因子的判断逻辑。

## Goals / Non-Goals

**Goals:**
- `RuleContext` 新增 `evaluateRule(ruleId, candles, params): RuleJudgement | null`
- 递归深度保护（默认 5 层，防止 A→B→A 循环）
- `oversold-bounce` 用新 API 重构，消除重复逻辑

**Non-Goals:**
- 不修改 `StrategyContext`（已有 `evaluateRule`）
- 不触及 `oversold-bounce` 的评估语义（结果一致）

## Decisions

### 决策 1：递归保护方案

| 方案 | 评估 |
|------|------|
| **方案 A（选）**：`createRuleContext(depth)` 传入当前深度，每次 `evaluateRule` 时 `depth+1`，达到 `maxDepth` 时返回 `null` | ✅ 简洁，无全局状态，线程安全 |
| 方案 B：全局 Set 记录调用栈 | ❌ 引入全局可变状态 |

**选择方案 A**。`createRuleContext()` 默认 `depth=0`，`maxDepth=5`。

## Risks / Trade-offs

| 风险 | 缓解措施 |
|------|---------|
| 循环调用（rule A→ rule B→ rule A）| `maxDepth=5` 截断，返回 `null`。日志警告可选（本次不做） |
| 性能（每层 evaluateRule 都要 getRule + createRuleContext）| 5 层上限保证常数级开销 |
