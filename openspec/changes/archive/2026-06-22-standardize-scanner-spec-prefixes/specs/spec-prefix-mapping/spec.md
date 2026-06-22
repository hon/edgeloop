# Spec 前缀标准化映射

> 纯重命名操作，所有需求内容零变更，仅 spec 文件路径和前缀更新。

## ADDED Requirements

### Requirement: apps--scanner spec 前缀标准化

**FROM:** `openspec/specs/strategy-signal--scanner*/spec.md`
**TO:** `openspec/specs/apps--scanner*/spec.md`

4 个 scanner 应用层相关 spec 的前缀 SHALL 从 `strategy-signal--scanner` 重命名为 `apps--scanner`，对应代码 `src/apps/scanner/`。

#### Scenario: apps--scanner 主 spec 重命名
- **WHEN** spec 文件从 `strategy-signal--scanner` 重命名为 `apps--scanner`
- **THEN** 文件路径为 `openspec/specs/apps--scanner/spec.md`，过时 banner 已清除，子 spec 引用已更新为 `strategy-signal--strategy-runner--*`

#### Scenario: scan-progress spec 重命名
- **WHEN** spec 文件从 `strategy-signal--scanner--scan-progress` 重命名为 `apps--scanner--scan-progress`
- **THEN** 文件路径为 `openspec/specs/apps--scanner--scan-progress/spec.md`

#### Scenario: error-retry spec 重命名
- **WHEN** spec 文件从 `strategy-signal--scanner--error-retry` 重命名为 `apps--scanner--error-retry`
- **THEN** 文件路径为 `openspec/specs/apps--scanner--error-retry/spec.md`

#### Scenario: observability spec 重命名
- **WHEN** spec 文件从 `strategy-signal--scanner--observability` 重命名为 `apps--scanner--observability`
- **THEN** 文件路径为 `openspec/specs/apps--scanner--observability/spec.md`

### Requirement: strategy-runner spec 前缀标准化

**FROM:** `openspec/specs/strategy-signal--scanner--*/spec.md`
**TO:** `openspec/specs/strategy-signal--strategy-runner--*/spec.md`

4 个策略运行器规则相关 spec 的前缀 SHALL 从 `strategy-signal--scanner` 重命名为 `strategy-signal--strategy-runner`，对应代码 `src/strategy-signal/strategy-runner/`。

#### Scenario: RSI spec 重命名
- **WHEN** spec 文件从 `strategy-signal--scanner--rsi` 重命名为 `strategy-signal--strategy-runner--rsi`
- **THEN** 文件路径为 `openspec/specs/strategy-signal--strategy-runner--rsi/spec.md`

#### Scenario: MACD spec 重命名
- **WHEN** spec 文件从 `strategy-signal--scanner--macd` 重命名为 `strategy-signal--strategy-runner--macd`
- **THEN** 文件路径为 `openspec/specs/strategy-signal--strategy-runner--macd/spec.md`

#### Scenario: Bollinger spec 重命名
- **WHEN** spec 文件从 `strategy-signal--scanner--bollinger` 重命名为 `strategy-signal--strategy-runner--bollinger`
- **THEN** 文件路径为 `openspec/specs/strategy-signal--strategy-runner--bollinger/spec.md`

#### Scenario: Stochastic spec 重命名
- **WHEN** spec 文件从 `strategy-signal--scanner--stochastic` 重命名为 `strategy-signal--strategy-runner--stochastic`
- **THEN** 文件路径为 `openspec/specs/strategy-signal--strategy-runner--stochastic/spec.md`
