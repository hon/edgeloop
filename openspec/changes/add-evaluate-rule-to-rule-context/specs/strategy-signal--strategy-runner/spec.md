## MODIFIED Requirements

### Requirement: RuleContext 支持 evaluateRule

`RuleContext` 接口 SHALL 新增 `evaluateRule(ruleId, candles, params)` 方法，使复合因子（Rule）可以调用其他已注册的复合因子，并通过 `maxDepth` 参数防止递归调用过深。

#### Scenario: 复合因子组合其他复合因子

- **WHEN** 在 Rule 的 `evaluate()` 中调用 `ctx.evaluateRule('rsi-oversold', candles, { threshold: 30 })`
- **THEN** 系统 SHALL 查找 `rsi-oversold` 规则并执行其 `evaluate()` 方法
- **AND** SHALL 返回 `RuleJudgement` 或 `null`
- **AND** 调用深度 SHALL 从当前深度 +1 递增

#### Scenario: 递归深度保护

- **WHEN** `evaluateRule()` 调用深度达到 `maxDepth`（默认 5）
- **THEN** 系统 SHALL 返回 `null`
- **AND** SHALL NOT 继续递归调用

#### Scenario: 向后兼容

- **WHEN** 已有规则仅使用 `ctx.compute()` 而不调用 `ctx.evaluateRule()`
- **THEN** 行为 SHALL 与扩展前完全一致
- **AND** `ctx.compute()` 签名和语义 SHALL 不变
