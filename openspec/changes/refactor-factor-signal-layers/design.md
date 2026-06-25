## Context

`architecture-overview.md` §3 定义了因子管线 5 层模型。当前代码中 `RuleJudgement` 将 L3 和 L4 耦合在一起。这是一次纯类型重构——不改变任何业务逻辑，只调整类型结构和命名。

## Goals / Non-Goals

**Goals:**
- `FactorValue` 替代 `RuleJudgement` 作为 L3 输出
- `TradingSignal` + `toSignal()` 处理 L3→L4 离散化
- `ruleId` → `factorId`（规则文件内部，public API 暂保留）
- 所有规则从返回 `{ ruleId, verdict, ... }` 改为 `{ factorId, value, ... }`
- 所有测试继续通过

**Non-Goals:**
- 不修改 `Strategy` 接口和 `StrategyOutput`（L5 层）
- 不修改 Scanner HTTP API 的请求/响应格式
- 不引入新的 L5→风控/执行链路

## Decisions

### 决策 1：factorId 命名 vs ruleId

| 方案 | 评估 |
|------|------|
| **方案 A（选）**：Rule 内部用 `factorId`，Rule 接口本身不改名 | ✅ 最小改动，`Rule` 作为概念容器保留 |
| 方案 B：Rule 也改名 Factor | ❌ 改动面太大，所有 import 都要改 |

### 决策 2：FactorValue.value 的语义

`value` 是一个归一化到 `[-1, 1]` 的连续值：
- `+1.0` = 极度看多
- `0.0` = 完全中性
- `-1.0` = 极度看空
- `confidence` 独立表示计算质量（不受方向影响）

```typescript
interface FactorValue {
  factorId: string
  value: number         // [-1, 1]，连续因子值
  confidence: number    // [0, 1]，因子计算质量
  evidence: string
  params: Record<string, unknown>
  timestamp: number
}
```

### 决策 3：TradingSignal 离散化

```typescript
type TradingSignal = 1 | -1 | 0

function toSignal(fv: FactorValue, longThreshold = 0.5, shortThreshold = -0.5): TradingSignal {
  if (fv.value >= longThreshold) return 1
  if (fv.value <= shortThreshold) return -1
  return 0
}
```

### 决策 4：SignalAssessment 适配

`SignalAssessment` 是 `OneShotMatchedSymbol` 和 `StrategyOutput` 的构建块——它同时出现在 `@hon/edgeloop-types` (shared) 和 `strategy-runner/core/types.ts` 两个地方。

- `strategy-runner` 的版本：改 `verdict` → `signal`（类型从 string 变 `TradingSignal`）+ 新增 `value` 字段
- `shared/core-types` 的版本：同步更新，Scanner 的 HTTP 响应通过 `OneShotResult.matched[*].signals` 传递

## Risks / Trade-offs

| 风险 | 缓解措施 |
|------|---------|
| `RuleJudgement` 别名可能被忘记清理 | 标记 `@deprecated`，Phase 3 移除 |
| 信号阈值硬编码在 `toSignal()` | 当前默认 `±0.5`，后续可通过 Rule 的 params 传入 |
| `SignalAssessment` 在 shared types 中重复定义 | 本次同步更新两处，后续考虑合并到 shared |
