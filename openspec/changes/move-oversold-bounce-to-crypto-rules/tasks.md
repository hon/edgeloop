## 1. 创建 crypto rules 下的 oversold-bounce.ts

从 strategy-runner builtin 移植，更新 import 路径为 library 入口。

**文件**: `src/apps/crypto/server/src/rules/oversold-bounce.ts`

```typescript
import type { Rule, RuleContext } from '@hon/edgeloop/strategy-runner/dist/lib'

/**
 * 超卖反弹规则模版——当 RSI 超卖且 MACD 出现金叉时触发买入信号（LONG）。
 *
 * 组合 RSI 和 MACD 两个指标，仅当两者同时满足条件时才输出信号：
 * 1. RSI(14) 低于阈值（默认 30），处于超卖状态
 * 2. MACD(12,26,9) 柱线最近一次由负转正（金叉）
 *
 * @param params.rsiPeriod - RSI 计算周期，默认 14
 * @param params.rsiThreshold - RSI 超卖阈值，默认 30
 * @param params.minMagnitude - MACD 金叉最小振幅阈值，默认 0.001
 */
export const oversoldBounceRule: Rule = {
  id: 'oversold-bounce',
  name: '超卖反弹',
  description: 'RSI 超卖 + MACD 金叉组合信号',
  type: 'template',
  evaluate(candles, params, ctx) {
    const rsiPeriod = (params.rsiPeriod as number) ?? 14
    const rsiThreshold = (params.rsiThreshold as number) ?? 30
    const minMagnitude = (params.minMagnitude as number) ?? 0.001
    const fast = (params.fast as number) ?? 12
    const slow = (params.slow as number) ?? 26
    const signal = (params.signal as number) ?? 9

    // 1. RSI 判断
    const rsiResult = ctx.compute('rsi', candles, { period: rsiPeriod })
    if (isNaN(rsiResult.latest) || rsiResult.latest >= rsiThreshold) return null

    // 2. MACD 判断——查找最近一次金叉
    const macdResult = ctx.compute('macd', candles, { fast, slow, signal })
    if (macdResult.values.length < slow + signal || isNaN(macdResult.latest)) return null

    let goldenCrossFound = false
    let macdEvidence = ''
    for (let i = macdResult.values.length - 1; i > slow; i--) {
      const prev = macdResult.values[i - 1]
      const curr = macdResult.values[i]
      if (curr <= minMagnitude) continue
      if (prev <= 0 && curr > 0) {
        goldenCrossFound = true
        macdEvidence = `MACD 金叉（${prev.toFixed(2)} → ${curr.toFixed(2)}）`
        break
      }
    }

    if (!goldenCrossFound) return null

    // 3. 两者都满足
    return {
      ruleId: 'oversold-bounce',
      verdict: 'LONG',
      confidence: Math.min(1, (rsiThreshold - rsiResult.latest) / rsiThreshold + 0.5),
      evidence: `RSI=${rsiResult.latest.toFixed(1)} 超卖 + ${macdEvidence}`,
      params: { rsiPeriod, rsiThreshold, fast, slow, signal },
      timestamp: Date.now(),
    }
  },
}
```

**验证**: `pnpm --filter @hon/edgeloop/crypto-server typecheck`

## 2. 从 strategy-runner builtin 移除 oversold-bounce

**2a. 修改** `src/strategy-signal/strategy-runner/src/rules/index.ts`

删除第 6 行的 import 和第 18 行的注册：

```typescript
// 删除:
import { oversoldBounceRule } from './builtin/oversold-bounce'

// registerBuiltinRules() 中删除:
registerRule(oversoldBounceRule)
```

**2b. 删除** `src/strategy-signal/strategy-runner/src/rules/builtin/oversold-bounce.ts`

```bash
rm src/strategy-signal/strategy-runner/src/rules/builtin/oversold-bounce.ts
```

**验证**: `pnpm --filter @hon/edgeloop/strategy-runner build && pnpm --filter @hon/edgeloop/strategy-runner test`

## 3. 在 crypto-server main() 中注册 oversold-bounce

**修改** `src/apps/crypto/server/src/index.ts`

```typescript
import { registerBuiltinIndicators, registerBuiltinRules, registerRule } from '@hon/edgeloop/strategy-runner/dist/lib'
import { oversoldBounceRule } from './rules/oversold-bounce'

export function main(): void {
  registerBuiltinIndicators()
  registerBuiltinRules()
  registerRule(oversoldBounceRule)
  console.log('[crypto-server] 内置指标和规则已初始化，crypto 专属规则已注册')
}
```

**验证**: `pnpm --filter @hon/edgeloop/crypto-server build && pnpm --filter @hon/edgeloop/crypto-server typecheck`

## 4. 更新 strategy-runner README

从「内置规则 → 规则模版」表中移除 `oversold-bounce`，在 Library 入口章节下新增说明指引到 crypto-server。

**验证**: 阅读 README，确认无残留引用

## 5. 全量验证

```bash
pnpm --filter @hon/edgeloop/crypto-server build
pnpm --filter @hon/edgeloop/strategy-runner build
pnpm --filter @hon/edgeloop/strategy-runner test
pnpm --filter @hon/edgeloop/crypto-server typecheck
```

## 自检清单

- [ ] `oversold-bounce.ts` 从 strategy-runner builtin 移除
- [ ] `oversold-bounce.ts` 已移植到 crypto-server rules
- [ ] import 路径改为 `@hon/edgeloop/strategy-runner/dist/lib`
- [ ] strategy-runner `registerBuiltinRules()` 不再注册 `oversold-bounce`
- [ ] crypto-server `main()` 注册 `oversold-bounce`
- [ ] strategy-runner README 无 `oversold-bounce` 残留
- [ ] strategy-runner 50 tests 全部通过
- [ ] crypto-server typecheck + build 通过
