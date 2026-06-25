## Why

当前 `RuleContext` 仅有 `compute()`（调基础因子 / Indicator），复合因子无法组合其他复合因子。例如 `oversold-bounce` 需要同时判断 RSI 超卖和 MACD 金叉，但只能通过 `ctx.compute('rsi', ...)` 拿原始数值后自己实现判断逻辑——等价于在 `oversold-bounce` 内部重复实现了 `rsi-oversold` 和 `macd-golden-cross` 的逻辑。

为 `RuleContext` 添加 `evaluateRule()` 后，高阶复合因子可以直接组合低阶复合因子，实现真正的因子分层。

## What Changes

- **修改** `src/strategy-signal/strategy-runner/src/rules/types.ts` — `RuleContext` 接口新增 `evaluateRule()` 方法（含 `maxDepth` 递归保护）
- **修改** `src/strategy-signal/strategy-runner/src/core/context.ts` — `createRuleContext()` 实现 `evaluateRule`，默认递归深度上限 5
- **修改** `src/apps/crypto/server/src/rules/oversold-bounce.ts` — 改用 `ctx.evaluateRule()` 组合 `rsi-oversold` 和 `macd-golden-cross`

## Capabilities

### Modified Capabilities

- `strategy-signal--strategy-runner`: `RuleContext` 接口扩展，`createRuleContext()` 实现更新

## Impact

- **受影响包**: `@hon/edgeloop/strategy-runner`（接口扩展 + 实现）、`@hon/edgeloop/crypto-server`（oversold-bounce 重构）
- **向后兼容**: 完全兼容——新增可选方法，已有规则代码不受影响（仍可只用 `ctx.compute()`）
