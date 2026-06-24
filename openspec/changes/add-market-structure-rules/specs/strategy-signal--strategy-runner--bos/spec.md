# 结构破坏规则规范

> 对应 `src/strategy-signal/strategy-runner/src/rules/builtin/bos.ts`

---

## ADDED Requirements

### Requirement: 规则注册

系统 SHALL 将 `bos` 规则注册到全局 ruleRegistry，使其可被 RunnerService 调度和 Scanner 扫描。

#### Scenario: 规则注册成功

- **WHEN** 调用 `registerBuiltinRules()`
- **THEN** `ruleRegistry` SHALL 包含 id 为 `bos` 的规则
- **AND** 规则 name 为 `"结构破坏"`
- **AND** 规则 type 为 `undefined`（basic 规则）

### Requirement: 结构破坏检测

`bos` 规则 SHALL 通过 Zigzag 摆动点检测最近两个摆动点，判断当前价格是否突破了前一个摆动点，从而识别趋势结构破坏（Break of Structure）。

#### Scenario: 上升趋势中的向下结构破坏

- **WHEN** 最近两个摆动低点呈上升趋势（后低 > 前低）
- **AND** 当前收盘价跌破前一个摆动低点
- **THEN** 规则 SHALL 返回 `verdict: "SHORT"` 的 RuleJudgement
- **AND** `confidence` SHALL 为 `0.7`
- **AND** `evidence` SHALL 描述结构破坏方向和价格关系

#### Scenario: 下降趋势中的向上结构破坏

- **WHEN** 最近两个摆动高点呈下降趋势（后高 < 前高）
- **AND** 当前收盘价突破前一个摆动高点
- **THEN** 规则 SHALL 返回 `verdict: "LONG"` 的 RuleJudgement
- **AND** `confidence` SHALL 为 `0.7`

#### Scenario: 无结构破坏时返回 null

- **WHEN** 不满足结构破坏条件
- **THEN** 规则 SHALL 返回 `null`

#### Scenario: 摆动点不足时返回 null

- **WHEN** Zigzag 产生的摆动点少于 2 个
- **THEN** 规则 SHALL 返回 `null`

### Requirement: 参数配置

`bos` 规则 SHALL 支持以下可配置参数。

#### Scenario: 使用默认参数

- **WHEN** 调用 `evaluate(candles, {}, ctx)`
- **THEN** ATR 周期默认为 `14`
- **AND** Zigzag 基准 ATR 倍数默认为 `1.5`

#### Scenario: 自定义参数

- **WHEN** 调用 `evaluate(candles, { period: 20, baseAtrMult: 2.0 }, ctx)`
- **THEN** 规则 SHALL 使用自定义参数值而非默认值

### Requirement: 内部实现规范

规则 SHALL 在 Zigzag 内部使用 SMA 滑动窗口 ATR（非项目 Wilder 平滑 ATR）计算动态阈值。Zigzag 摆动检测作为 Rule 内部私有函数实现。

#### Scenario: 使用 SMA 滑动窗口 ATR

- **WHEN** 规则执行 evaluate
- **THEN** 规则 SHALL 在内部计算 Simple Moving Average ATR（滑动窗口，周期默认 14）
- **AND** 规则 SHALL NOT 依赖 `ctx.compute` 获取 ATR
