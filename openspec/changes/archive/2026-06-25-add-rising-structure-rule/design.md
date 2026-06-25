## Context

crypto server 已有规则模版 `oversold-bounce`，通过 `ctx.evaluateRule()` 调用内置规则组合判断。内置 `market-structure` 规则已完整实现 Zigzag 摆动点检测 → HH/HL/LH/LL 结构标注 → 市场状态判断三步骤，产出 `uptrend` / `downtrend` / `range` 三种状态。

用户需要一个更聚焦的规则模版，专门检测上升结构（HH + HL 主导），用在前端规则菜单中作为独立选项。

## Goals / Non-Goals

**Goals:**
- 新增 `rising-structure` 规则模版，调用内置 `market-structure`，筛选上升趋势
- 规则标记为 `type: 'template'`，与 `oversold-bounce` 同级
- 参数使用内置规则的默认值（period=14, baseAtrMult=1.5, minPoints=4）
- 注册到 crypto server 的规则列表和 API
- 添加测试覆盖

**Non-Goals:**
- 不修改 `market-structure` 内置规则的逻辑
- 不新增外部依赖
- 不涉及 strategy-runner 层面的改动

## Decisions

### 决策 1：透传 vs 二次计算

| 方案 | 评估 |
|------|------|
| **方案 A（选）**：透传 market-structure 的上升趋势结果，改写 evidence | ✅ 职责单一，无重复计算，与 oversold-bounce 模式一致 |
| 方案 B：额外分析 HH/HL 连续出现次数 | ❌ evaluateRule() 不暴露原始 Swing 点，无法获取连续计数；增加复杂度无实质收益 |

**选择方案 A**：调用 `ctx.evaluateRule('market-structure', candles, {})`，当 result.value > 0 时输出信号，evidence 改写为 `"上升结构：HH/HL 主导（看多:X, 看空:Y）"`。

### 决策 2：参数策略

使用空对象 `{}` 作为 params 传递给 market-structure，由内置规则使用其默认值（period=14, baseAtrMult=1.5, minPoints=4）。这样用户在前端选择"上升结构"规则时无需配置任何参数即可使用。

### 决策 3：注册位置

在 `src/apps/crypto/server/src/index.ts` 中：
1. `import { risingStructureRule } from './rules/rising-structure'`
2. `registerRule(risingStructureRule)`
3. 在 `CRYPTO_RULE_IDS` 数组末尾追加 `'rising-structure'`

## Risks / Trade-offs

| 风险 | 缓解措施 |
|------|---------|
| market-structure 规则的默认参数可能不适用于所有标的（如高波动币种需要更高的 baseAtrMult）| 用户可在未来版本中为 rising-structure 规则暴露独立参数配置 |
| rising-structure 作为 template 依赖 market-structure 已注册 | registerBuiltinRules() 在 main() 中先于自定义规则注册，顺序有保障 |
