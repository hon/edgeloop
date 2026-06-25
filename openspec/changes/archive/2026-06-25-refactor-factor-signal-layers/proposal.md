## Why

当前 `RuleJudgement` 同时承担了因子管线中 L3（合成因子连续值）和 L4（交易信号离散方向）的职责，导致因子无法独立于信号方向存在。按 `architecture-overview.md` §3 的因子管线模型，应将 L3 和 L4 拆分为独立概念：

- **L3 产出**：`FactorValue` — 连续因子值（如 0.8 代表"80% 看多强度"）+ 置信度
- **L4 产出**：`TradingSignal` — 离散信号（`+1`/`-1`/`0`），可配置阈值
- **L5 产出**：`Instruction` — 交易指令（已存在，不在此次变更范围）

同时规范命名：`ruleId` → `factorId`，使代码术语与架构文档 §3.1 对齐。

## What Changes

- **新增** `FactorValue` 类型（L3 输出），`TradingSignal` 类型（L4 输出），`toSignal()` 转换函数
- **保留** `RuleJudgement` 为 `FactorValue` 的别名（向后兼容，标记 `@deprecated`，Phase 3 移除）
- **修改** `Rule.evaluate()` 返回 `FactorValue | null`
- **修改** 6 条 builtin 规则 + `oversold-bounce` 输出去掉 `verdict`，改为 `value`（连续因子值）
- **修改** `one-shot-service.ts`：信号判断改用 `toSignal()` 离散化
- **修改** `lib.ts`：导出新类型
- **修改** `architecture-overview.md` §3.2：更新耦合现状描述
- **修改** 14 个测试文件：适配新类型
- **修改** `shared/core-types/src/one-shot.ts`：同步 `SignalAssessment` 的 `verdict` → `signal`

## Capabilities

### Modified Capabilities

- `strategy-signal--strategy-runner`: `RuleJudgement` 拆分为 `FactorValue`（L3）+ `TradingSignal`（L4）
- `shared--core-types`: `SignalAssessment.verdict` 同步更新为 `SignalAssessment.signal`

## Impact

- **向后兼容**：`RuleJudgement` 保留为别名（deprecated），旧代码继续编译但产生 warning
- **影响包**：`@hon/edgeloop/strategy-runner`、`@hon/edgeloop/crypto-server`、`@hon/edgeloop-types`
- **功能不变**：所有规则评估逻辑完全相同，仅输出类型结构变化
