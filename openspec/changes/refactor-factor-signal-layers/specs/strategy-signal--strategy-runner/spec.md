## MODIFIED Requirements

### Requirement: FactorValue 替代 RuleJudgement

`FactorValue` SHALL 替代 `RuleJudgement` 作为 L3 合成因子的标准化输出类型。`Rule.evaluate()` SHALL 返回 `FactorValue | null`。`RuleJudgement` SHALL 保留为 `FactorValue` 的别名（标记 `@deprecated`）。

#### Scenario: 合成因子返回 FactorValue

- **WHEN** `rsi-oversold` 规则的 `evaluate()` 判断 RSI 低于阈值
- **THEN** SHALL 返回 `FactorValue { factorId: 'rsi-oversold', value: 0.8, confidence: 0.9, ... }`
- **AND** SHALL NOT 包含 `verdict` 字段（改用 `value` 连续值表示方向强度）
- **AND** `value` SHALL 归一化到 `[-1, 1]`：正值为看多，负值为看空

#### Scenario: 向后兼容——RuleJudgement 别名

- **WHEN** 已有代码 `import type { RuleJudgement } from '...'`
- **THEN** TypeScript SHALL 接受 `RuleJudgement` 作为 `FactorValue` 的别名
- **AND** 编译器 SHALL 产生 `@deprecated` 警告

### Requirement: TradingSignal 离散化

系统 SHALL 提供 `TradingSignal` 类型（`1 | -1 | 0`）和 `toSignal(fv, longThreshold, shortThreshold)` 函数，将 L3 的连续因子值离散化为 L4 的交易信号。

#### Scenario: 强看多因子产生 +1 信号

- **WHEN** `toSignal({ value: 0.8, ... }, 0.5, -0.5)` 被调用
- **THEN** SHALL 返回 `1`（LONG 信号）

#### Scenario: 中性因子产生 0 信号

- **WHEN** `toSignal({ value: 0.3, ... }, 0.5, -0.5)` 被调用
- **THEN** SHALL 返回 `0`（无信号）

## ADDED Requirements

*（无新增 capability——本次变更仅拆分已有类型，不引入新的系统行为）*
