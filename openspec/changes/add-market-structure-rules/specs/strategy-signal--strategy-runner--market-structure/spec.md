# 市场结构规则规范

> 对应 `src/strategy-signal/strategy-runner/src/rules/builtin/market-structure.ts`

---

## ADDED Requirements

### Requirement: 规则注册

系统 SHALL 将 `market-structure` 规则注册到全局 ruleRegistry，使其可被 RunnerService 调度和 Scanner 扫描。

#### Scenario: 规则注册成功

- **WHEN** 调用 `registerBuiltinRules()`
- **THEN** `ruleRegistry` SHALL 包含 id 为 `market-structure` 的规则
- **AND** 规则 name 为 `"市场结构"`
- **AND** 规则 type 为 `undefined`（basic 规则）

### Requirement: 市场结构趋势判断

`market-structure` 规则 SHALL 通过 Zigzag 摆动点检测市场结构点（HH/HL/LH/LL），并输出当前市场状态：上升趋势（LONG）、下降趋势（SHORT）、震荡区间（NEUTRAL）。

#### Scenario: 上升趋势返回 LONG

- **WHEN** 输入的 K 线序列中，看多结构点（HH/HL）数量比看空结构点（LH/LL）多至少 2 个
- **AND** 价格振幅不低于 0.5%
- **THEN** 规则 SHALL 返回 `verdict: "LONG"` 的 RuleJudgement
- **AND** `confidence` 为 `|bullish - bearish| / (bullish + bearish)`，介于 0 到 1 之间
- **AND** `evidence` 中包含趋势方向描述和结构点计数

#### Scenario: 下降趋势返回 SHORT

- **WHEN** 输入的 K 线序列中，看空结构点（LH/LL）数量比看多结构点（HH/HL）多至少 2 个
- **AND** 价格振幅不低于 0.5%
- **THEN** 规则 SHALL 返回 `verdict: "SHORT"` 的 RuleJudgement

#### Scenario: 震荡区间返回 NEUTRAL

- **WHEN** 看多与看空结构点计数差绝对值小于 2
- **OR** 价格振幅低于 0.5%
- **OR** 有效结构点数量不足 4 个
- **THEN** 规则 SHALL 返回 `verdict: "NEUTRAL"` 的 RuleJudgement

#### Scenario: 数据不足时返回 null

- **WHEN** K 线数量少于 `period + 4`（ATR 初始化需要 period 根，zigzag 需要额外空间建立至少 1 个摆动点）
- **THEN** 规则 SHALL 返回 `null`

### Requirement: 参数配置

`market-structure` 规则 SHALL 支持以下可配置参数。

#### Scenario: 使用默认参数

- **WHEN** 调用 `evaluate(candles, {}, ctx)`
- **THEN** ATR 周期默认为 `14`
- **AND** Zigzag 基准 ATR 倍数默认为 `1.5`
- **AND** 最少结构点数默认为 `4`

#### Scenario: 自定义参数

- **WHEN** 调用 `evaluate(candles, { period: 20, baseAtrMult: 2.0, minPoints: 6 }, ctx)`
- **THEN** 规则 SHALL 使用自定义参数值而非默认值

### Requirement: 内部实现规范

规则 SHALL 在 Zigzag 内部使用 SMA 滑动窗口 ATR（非项目 Wilder 平滑 ATR）计算动态阈值。这是为了满足 Zigzag 对响应性的需求：Wilder 平滑在大价格跳动后产生滞后膨胀，导致阈值过大而无法及时检测摆动点。Zigzag 摆动检测、结构标注（buildStructure）、趋势判断（detectState）SHALL 作为 Rule 内部私有函数实现。

#### Scenario: 使用 SMA 滑动窗口 ATR

- **WHEN** 规则执行 evaluate
- **THEN** 规则 SHALL 在内部计算 Simple Moving Average ATR（滑动窗口，周期默认 14）
- **AND** 规则 SHALL NOT 依赖 `ctx.compute` 获取 ATR（项目 ATR indicator 使用 Wilder 平滑，不适配 Zigzag 响应性需求）

#### Scenario: Zigzag 动态阈值

- **WHEN** Zigzag 计算过程中，当前 ATR 值与历史均值偏差较大
- **THEN** 阈值 SHALL 按 `currentAtr * baseAtrMult * volatilityFactor` 动态调整
- **AND** `volatilityFactor` SHALL 限制在 `[0.6, 2.0]` 范围内
