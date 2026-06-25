## MODIFIED Requirements

### Requirement: registerBuiltinRules 不再注册 oversold-bounce

`registerBuiltinRules()` SHALL 注册 6 条基础规则（`rsi-oversold`、`macd-golden-cross`、`macd-death-cross`、`bollinger-touch`、`market-structure`、`bos`），SHALL NOT 注册 `oversold-bounce`。

#### Scenario: 调用 registerBuiltinRules 后的规则列表

- **WHEN** 调用 `registerBuiltinRules()`
- **THEN** `ruleRegistry` SHALL 包含 6 条规则
- **AND** `ruleRegistry` SHALL NOT 包含 `oversold-bounce`

#### Scenario: 规则功能不变

- **WHEN** `oversold-bounce` 规则在其他位置被 `registerRule()` 注册（如 crypto-server 的 `main()`）
- **THEN** 规则 SHALL 正常可用于 one-shot 扫描和规则查询
- **AND** 评估逻辑与原 builtin 版本完全一致

## ADDED Requirements

### Requirement: Crypto Server 注册 oversold-bounce

`@hon/edgeloop/crypto-server` 的 `main()` SHALL 在调用 `registerBuiltinRules()` 之后注册 `oversold-bounce` 规则，使该规则作为 crypto 市场专属的模板规则可用。

#### Scenario: crypto-server main() 注册流程

- **WHEN** 调用 `crypto-server` 的 `main()`
- **THEN** `registerBuiltinIndicators()` SHALL 先被调用
- **AND** `registerBuiltinRules()` SHALL 被调用（注册 6 条基础规则）
- **AND** `oversoldBounceRule` SHALL 通过 `registerRule()` 注册
- **AND** `ruleRegistry` SHALL 包含 `oversold-bounce`

#### Scenario: oversold-bounce 规则使用 library 入口 import

- **WHEN** 查看 `src/apps/crypto/server/src/rules/oversold-bounce.ts`
- **THEN** `import type { Rule, RuleContext }` SHALL 来自 `@hon/edgeloop/strategy-runner/dist/lib`
- **AND** 文件 SHALL NOT 使用相对路径 `import ... from '../types'`
