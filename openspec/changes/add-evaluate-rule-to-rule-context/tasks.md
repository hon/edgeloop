## 1. 扩展 RuleContext 接口

**文件**: `src/strategy-signal/strategy-runner/src/rules/types.ts`

```typescript
import type { Candle } from '@hon/edgeloop-types'
import type { IndicatorResult, RuleJudgement } from '../core/types'

/**
 * Rule 计算上下文——提供指标计算和规则调用能力。
 *
 * 支持两层调用：
 * - `compute()` → 基础因子（Indicator），返回数值序列
 * - `evaluateRule()` → 复合因子（Rule），返回判断结论
 *
 * `evaluateRule()` 内部通过 `getRule()` 查找并执行目标规则，
 * 递归深度由 `createRuleContext(depth, maxDepth)` 控制（默认最大 5 层）。
 */
export interface RuleContext {
  /** 调用基础因子（Indicator），返回原始数值序列 */
  compute(indicatorId: string, candles: Candle[], params: Record<string, unknown>): IndicatorResult
  /**
   * 调用已注册的复合因子（Rule），返回判断结论。
   *
   * @param ruleId - 目标规则 ID
   * @param candles - K 线序列（时间升序）
   * @param params - 传递给目标规则的参数
   * @returns 判断结论（目标规则无匹配时返回 null，超过递归深度上限也返回 null）
   */
  evaluateRule(ruleId: string, candles: Candle[], params: Record<string, unknown>): RuleJudgement | null
}

/**
 * 规则接口——接收 K 线数据和参数，结合指标计算和规则调用，输出判断结果。
 */
export interface Rule {
  id: string
  name: string
  description: string
  /** 规则类型，'template' 表示规则模版（可组合其他规则），缺省为 basic */
  type?: 'template'
  evaluate(candles: Candle[], params: Record<string, unknown>, ctx: RuleContext): RuleJudgement | null
}
```

**验证**: `pnpm --filter @hon/edgeloop/strategy-runner typecheck`

## 2. 实现 evaluateRule in createRuleContext

**文件**: `src/strategy-signal/strategy-runner/src/core/context.ts`

修改 `createRuleContext` 接受 `depth` 和 `maxDepth` 参数：

```typescript
import type { Candle } from '@hon/edgeloop-types'
import type { StrategyContext, IndicatorResult, RuleJudgement } from './types'
import type { RuleContext } from '../rules/types'
import { getIndicator } from '../indicators/registry'
import { getRule } from '../rules/registry'

// ... createStrategyContext 不变 ...

/**
 * 创建规则上下文，用于 Rule.evaluate 内部调用 Indicator 计算和 Rule 评估。
 *
 * @param depth - 当前递归深度（首次调用传 0 或不传）
 * @param maxDepth - 最大递归深度，默认 5。达到上限后 `evaluateRule()` 返回 null
 * @returns 规则上下文
 */
export function createRuleContext(depth = 0, maxDepth = 5): RuleContext {
  return {
    compute(indicatorId, candles, params) {
      const ind = getIndicator(indicatorId)
      return ind.compute(candles, params)
    },

    evaluateRule(ruleId, candles, params) {
      if (depth >= maxDepth) return null
      const rule = getRule(ruleId)
      const rctx = createRuleContext(depth + 1, maxDepth)
      return rule.evaluate(candles, params, rctx)
    },
  }
}
```

**验证**: `pnpm --filter @hon/edgeloop/strategy-runner build && pnpm --filter @hon/edgeloop/strategy-runner test`

## 3. 重构 oversold-bounce 使用 evaluateRule

**文件**: `src/apps/crypto/server/src/rules/oversold-bounce.ts`

将手工的 RSI 阈值判断和 MACD 金叉遍历逻辑替换为 `ctx.evaluateRule()` 调用：

```typescript
import type { Rule, RuleContext } from '@hon/edgeloop/strategy-runner/dist/lib'

/**
 * 超卖反弹规则模版——同时满足 RSI 超卖和 MACD 金叉时触发买入信号。
 *
 * 组合两个内置复合因子，仅当两者同时返回匹配时才输出：
 * - `rsi-oversold`：RSI 低于阈值
 * - `macd-golden-cross`：MACD 柱由负转正
 *
 * @param params.rsiThreshold - RSI 超卖阈值，默认 30
 * @param params.minMagnitude - MACD 金叉最小振幅，默认 0.001
 */
export const oversoldBounceRule: Rule = {
  id: 'oversold-bounce',
  name: '超卖反弹',
  description: 'RSI 超卖 + MACD 金叉组合信号',
  type: 'template',
  evaluate(candles, params, ctx) {
    const rsiThreshold = (params.rsiThreshold as number) ?? 30
    const minMagnitude = (params.minMagnitude as number) ?? 0.001

    // 1. 调用 rsi-oversold 复合因子
    const rsiJudgement = ctx.evaluateRule('rsi-oversold', candles, { threshold: rsiThreshold })
    if (!rsiJudgement) return null

    // 2. 调用 macd-golden-cross 复合因子
    const macdJudgement = ctx.evaluateRule('macd-golden-cross', candles, { minMagnitude })
    if (!macdJudgement) return null

    // 3. 两者都满足
    return {
      ruleId: 'oversold-bounce',
      verdict: 'LONG',
      confidence: (rsiJudgement.confidence + macdJudgement.confidence) / 2,
      evidence: `${rsiJudgement.evidence} + ${macdJudgement.evidence}`,
      params: { rsiThreshold, minMagnitude },
      timestamp: Date.now(),
    }
  },
}
```

**验证**: `pnpm --filter @hon/edgeloop/crypto-server build && pnpm --filter @hon/edgeloop/crypto-server typecheck`

## 4. 全量验证

```bash
pnpm --filter @hon/edgeloop/strategy-runner build
pnpm --filter @hon/edgeloop/strategy-runner test
pnpm --filter @hon/edgeloop/crypto-server build
pnpm --filter @hon/edgeloop/crypto-server typecheck
```

## 自检清单

- [ ] RuleContext 接口新增 evaluateRule 方法
- [ ] createRuleContext 支持 depth/maxDepth 递归保护
- [ ] oversold-bounce 重构为 ctx.evaluateRule() 调用
- [ ] StrategyContext.evaluateRule 不受影响
- [ ] strategy-runner 50 tests 全部通过
- [ ] crypto-server build + typecheck 通过
