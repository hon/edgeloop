## Context

`rules/builtin/market-structure.ts` 包含 Zigzag 摆动检测、市场结构标注（HH/HL/LH/LL）、趋势判断（uptrend/downtrend/range）、结构破坏检测的完整逻辑。这些逻辑目前作为纯函数导出，未接入 `Rule` 接口，无法被 Runner 调度或参与扫描/回测。

项目已有 `Rule` 接口（`evaluate(candles, params, ctx) → RuleJudgement | null`）和 5 条内置规则（rsi-oversold、macd-golden-cross、macd-death-cross、bollinger-touch、oversold-bounce），以及 `atr` indicator。市场结构逻辑需要改造为遵循相同模式的 Rule。

## Goals / Non-Goals

**Goals:**
- 将市场结构分析逻辑封装为 2 条 Rule，遵循 `Rule` 接口规范
- 复用项目已有的 `atr` indicator，不重复实现 ATR 计算
- 使用项目统一的 `Candle` 类型（`@hon/edgeloop-types`）
- 提供与现有规则一致的测试覆盖（参照 `rsi-oversold.test.ts` 模式）
- 注册到 `registerBuiltinRules()`，使其能被 RunnerService 和 Scanner 使用

**Non-Goals:**
- 不新增 indicator（Zigzag 作为 Rule 内部 helper，不提升为独立 Indicator）
- 不改变 `Rule` 接口或 `RuleJudgement` 类型
- 不修改 RunnerService 核心逻辑
- 不引入新的外部依赖

## Decisions

### D1: Zigzag 作为内联 helper，不提升为 Indicator

**选择**: Zigzag 逻辑作为 Rule 内部的私有 helper 函数，不暴露为独立 Indicator。

**理由**: Zigzag 的核心依赖是 ATR 值（确定阈值），而 ATR 已由 indicator 层计算。Zigzag 的返回值 `Swing[]` 是 Rule 层概念（摆动点），不属于纯数值序列的 Indicator 范畴。如果未来需要单独使用 Zigzag 输出，再提升为 Indicator 不迟。

**替代方案**: 创建 `zigzag` indicator → 过度抽象，与当前 Indicator 语义不符（Indicator 返回数值序列，Zigzag 返回结构对象）。

### D2: 两个 Rule 各自内联 zigzag helper，不提取共享文件

**选择**: `market-structure.ts` 和 `bos.ts` 各自包含一份 zigzag/zagzag helper 实现，不提取为 `helpers/zigzag.ts`。

**理由**: zigzag 函数约 50 行，重复成本低。提取共享文件会引入一个新的模块边界和导出契约，增加维护心智负担。当前两条规则对 zigzag 的依赖完全相同（参数一致），若未来出现第三条基于 zigzag 的规则再提取不迟。

**替代方案**: 提取 `shared/zigzag.ts` → 当前阶段过度工程。

### D3: Zigzag 内部使用 SMA 滑动窗口 ATR（非项目 Wilder 平滑）

**选择**: Rule 内部实现 `computeZigzagAtr()` 函数，使用滑动窗口简单移动平均（SMA）计算 ATR，不通过 `ctx.compute('atr', ...)` 调用项目 ATR indicator。

**理由**: 项目 ATR indicator 使用 Wilder 平滑（EMA-like with α=1/period），在大价格跳动后产生滞后膨胀，导致 Zigzag 阈值过大而无法及时检测后续摆动点。SMA 滑动窗口对近期价格变化响应更快，适合 Zigzag 实时摆动检测的场景。

**替代方案**: 通过 `ctx.compute('atr', ...)` 复用项目 Wilder 平滑 ATR → 调试证实在大波动后阈值过度放大导致零摆动点，不适合 Zigzag 需求。

### D4: verdict 映射

**选择**:
| 市场状态 / 事件 | verdict |
|----------------|---------|
| `uptrend` | `LONG` |
| `downtrend` | `SHORT` |
| `range` | `NEUTRAL` |
| BoS 向上突破 | `LONG` |
| BoS 向下突破 | `SHORT` |
| 无信号 | `null` |

**理由**: `RuleJudgement.verdict` 支持 `NEUTRAL`，可准确表达震荡状态。不做 `range → null` 的映射，避免丢失市场结构信息。

### D5: 置信度计算

**选择**:
- `market-structure`: `confidence = |bullish - bearish| / (bullish + bearish)`，即看多/看空点的净优势比
- `bos`: 固定置信度 `0.7`（参照 macd-golden-cross），因为突破已确认

**理由**: 市场结构趋势的置信度与其结构点分布直接相关，方向越一致置信度越高。BoS 是二值事件（突破/未突破），固定置信度符合项目现有模式。

## Risks / Trade-offs

- **[数据量不足]** 两个规则都需要足够的 K 线才能产生有效摆动点。`market-structure` 要求至少 4 个结构点，`bos` 要求至少 2 个 swing point。数据不足时返回 `null`（无信号），不会产生误判。
  - Mitigation: `evaluate()` 开头做数据量门禁检查。

- **[滞后性]** Zigzag 摆动点的确认有天然滞后（需要价格反向突破阈值才能确认前一个摆动点）。在原始代码注释中已说明此特性，不影响使用。
  - Mitigation: 在 Rule description 中说明这是复盘/趋势跟踪工具，非超短线工具。

- **[ATR 指标索引对齐]** 项目 ATR indicator 的 `values` 数组从 candle `period` 开始有值，前 `period` 根 candle 无对应 ATR。Zigzag 需处理此偏移。
  - Mitigation: 使用前 `period` 个有效 ATR 值的均值作为初始 ATR 代理值。
