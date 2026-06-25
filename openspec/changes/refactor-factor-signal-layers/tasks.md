## 1. 新增 FactorValue 和 TradingSignal 类型

**文件**: `src/strategy-signal/strategy-runner/src/core/types.ts`

在 `IndicatorResult` 之后、`RuleJudgement` 之前插入新类型，保留 `RuleJudgement` 为别名：

```typescript
// ── 因子管线输出 ──

/**
 * L3 合成因子输出——连续因子值 + 置信度。
 *
 * `value` 归一化到 [-1, 1]：
 * - +1.0 = 极度看多
 * -  0.0 = 完全中性
 * - -1.0 = 极度看空
 * `confidence` 表示因子计算质量 [0, 1]，不受方向影响。
 */
export interface FactorValue {
  /** 因子 ID（如 'rsi-oversold', 'macd-golden-cross'） */
  factorId: string
  /** 连续因子值 [-1, 1]，正值看多、负值看空、0 中性 */
  value: number
  /** 因子计算置信度 [0, 1] */
  confidence: number
  /** 人类可读的证据描述 */
  evidence: string
  /** 计算时使用的参数快照 */
  params: Record<string, unknown>
  /** 计算时间戳 (Unix ms) */
  timestamp: number
}

/**
 * L4 交易信号——对 L3 因子值做离散化后的方向信号。
 */
export type TradingSignal = 1 | -1 | 0

/**
 * 将 L3 因子值离散化为 L4 交易信号。
 *
 * @param fv - 因子值
 * @param longThreshold - 做多阈值，默认 0.5（value >= 0.5 触发）
 * @param shortThreshold - 做空阈值，默认 -0.5（value <= -0.5 触发）
 * @returns +1（多）、-1（空）、0（无信号）
 */
export function toSignal(fv: FactorValue, longThreshold = 0.5, shortThreshold = -0.5): TradingSignal {
  if (fv.value >= longThreshold) return 1
  if (fv.value <= shortThreshold) return -1
  return 0
}
```

然后修改 `RuleJudgement` 为别名：

```typescript
/**
 * @deprecated 请使用 {@link FactorValue}。
 * L3 合成因子的统一输出类型。Phase 3 将移除本别名。
 */
export type RuleJudgement = FactorValue
```

**验证**: `pnpm --filter @hon/edgeloop/strategy-runner typecheck`

## 2. 更新 Rule.evaluate() 返回类型

**文件**: `src/strategy-signal/strategy-runner/src/rules/types.ts`

```typescript
import type { FactorValue } from '../core/types'
// 替换 import type { RuleJudgement } from '../core/types'

export interface Rule {
  // ... 其他不变 ...
  evaluate(candles: Candle[], params: Record<string, unknown>, ctx: RuleContext): FactorValue | null
}
```

## 3. 更新 RuleContext.evaluateRule() 返回类型

**文件**: `src/strategy-signal/strategy-runner/src/core/context.ts`

```typescript
// 替换 import type { RuleJudgement } 为 import type { FactorValue }

evaluateRule(ruleId, candles, params): FactorValue | null {
  if (depth >= maxDepth) return null
  const rule = getRule(ruleId)
  const rctx = createRuleContext(depth + 1, maxDepth)
  return rule.evaluate(candles, params, rctx)
}
```

## 4. 更新 6 条 builtin 规则

每一条规则只需：`ruleId` → `factorId`，`verdict` → `value`（用连续值表示方向强度）。

**模式**：原 `verdict: 'LONG'` → `value: 0.8`，原 `verdict: 'SHORT'` → `value: -0.8`，原 `verdict: 'NEUTRAL'` → `value: 0`，原 `verdict: 'CLOSE'` → `value: -0.5`

| 文件 | 改动 |
|------|------|
| `rsi-oversold.ts` | `ruleId→factorId`，`verdict:'LONG'→value: (threshold-rsi)/threshold` |
| `macd-golden-cross.ts` | `ruleId→factorId`，`verdict:'LONG'→value: 0.8` |
| `macd-death-cross.ts` | `ruleId→factorId`，`verdict:'SHORT'→value: -0.8` |
| `bollinger-touch.ts` | `ruleId→factorId`，`verdict:'LONG'/'SHORT'→value: ±0.7` |
| `market-structure.ts` | `ruleId→factorId`，`verdict:'LONG'/'SHORT'/'NEUTRAL'→value: ±0.8/0` |
| `bos.ts` | `ruleId→factorId`，`verdict:'LONG'/'SHORT'→value: ±0.8` |

**验证**: 逐个文件修改后 `pnpm --filter @hon/edgeloop/strategy-runner typecheck`

## 5. 更新 oversold-bounce

**文件**: `src/apps/crypto/server/src/rules/oversold-bounce.ts`

```typescript
// 改 ruleId → factorId，confidence 直接取组合因子的均值
return {
  factorId: 'oversold-bounce',
  value: (rsiJudgement.value + macdJudgement.value) / 2,
  confidence: (rsiJudgement.confidence + macdJudgement.confidence) / 2,
  evidence: `${rsiJudgement.evidence} + ${macdJudgement.evidence}`,
  params: { rsiThreshold, minMagnitude },
  timestamp: Date.now(),
}
```

## 6. 更新 one-shot-service.ts

**文件**: `src/strategy-signal/strategy-runner/src/server/one-shot-service.ts`

将 `judgement.verdict` 判断改为 `toSignal(judgement) !== 0`：

```typescript
import { toSignal } from '../core/types'

// 替换:
// if (!judgement) { allPassed = false; break }
// 改为:
// if (!judgement || toSignal(judgement) === 0) { allPassed = false; break }

// 替换 signals.push 中的:
//   verdict: judgement.verdict → signal: toSignal(judgement)
//   ruleId: judgement.ruleId → factorId: judgement.factorId
```

## 7. 更新 SignalAssessment（两处）

**文件 A**: `src/strategy-signal/strategy-runner/src/core/types.ts`

```typescript
export interface SignalAssessment {
  factorId: string          // was ruleId
  factorName: string        // was ruleName  
  signal: TradingSignal     // was verdict: string
  value: number             // 新增：原始因子值
  confidence: number
  evidence: string
  params: Record<string, unknown>
  evaluatedAt: number
}
```

**文件 B**: `src/shared/core-types/src/one-shot.ts`

同步更新 `SignalAssessment` 接口（相同改动）。

## 8. 更新 lib.ts 导出

**文件**: `src/strategy-signal/strategy-runner/src/lib.ts`

```typescript
export type {
  // ... 已有导出 ...
  FactorValue,    // 新增
  TradingSignal,  // 新增
  // RuleJudgement,  // 保留但标记 deprecated，继续导出
}
export { toSignal } from './core/types'  // 新增
```

## 9. 更新共享类型包

**文件**: `src/shared/core-types/src/index.ts`

确认 `SignalAssessment` 的新字段已导出。

## 10. 更新所有测试文件

需要适配的测试文件（14 个）：

| 文件 | 改动 |
|------|------|
| `rsi-oversold.test.ts` | verdict → value |
| `macd-golden-cross.test.ts` | 同上（注：此文件可能不存在测试） |
| `bollinger-touch.test.ts` | 同上 |
| `market-structure.test.ts` | 同上 |
| `bos.test.ts` | 同上 |
| `core/core.test.ts` | mockStrategy 相关 |
| `core/context.test.ts` | evaluateRule 返回值断言 |
| `core/types.test.ts` | 新增 FactorValue / toSignal 测试 |
| `server/one-shot-service.test.ts` | 适配新 SignalAssessment |
| `server/runner-service.test.ts` | 适配 mock |
| `server/integration.test.ts` | 适配 mock |
| `indicators/registry.test.ts` | 无影响（不涉及 RuleJudgement） |
| `indicators/ta/*.test.ts` | 无影响（不涉及 RuleJudgement） |
| `apps/crypto/web/src/api/scan.test.ts` | Scanner 端类型适配 |

**验证**: `pnpm --filter @hon/edgeloop/strategy-runner test` 全部通过

## 11. 更新 architecture-overview.md §3.2

将 "耦合现状" 小节更新为 "已拆分" 描述：

```markdown
### 3.2 L3/L4 已拆分

当前 `FactorValue` 独立表示 L3 合成因子输出（连续值），
`TradingSignal` + `toSignal()` 处理 L3→L4 离散化。
```

## 12. 全量验证

```bash
pnpm --filter @hon/edgeloop-types build
pnpm --filter @hon/edgeloop/telemetry build
pnpm --filter @hon/edgeloop/market-data build
pnpm --filter @hon/edgeloop/strategy-runner build
pnpm --filter @hon/edgeloop/strategy-runner test
pnpm --filter @hon/edgeloop/crypto-server build
pnpm --filter @hon/edgeloop/crypto-server typecheck
```

## 自检清单

- [ ] FactorValue 类型定义正确（factorId, value, confidence）
- [ ] TradingSignal + toSignal() 实现
- [ ] RuleJudgement 为 FactorValue 别名，标记 @deprecated
- [ ] 6 条 builtin 规则全部改为 factorId + value
- [ ] oversold-bounce 改为 factorId + value
- [ ] one-shot-service 使用 toSignal() 离散化
- [ ] SignalAssessment 更新（两处同步）
- [ ] lib.ts 导出 FactorValue、TradingSignal、toSignal
- [ ] 共享类型包同步
- [ ] 14 个测试文件全部通过
- [ ] architecture-overview.md §3.2 更新
