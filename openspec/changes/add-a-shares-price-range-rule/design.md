## Context

A 股 Scanner 目前已支持 `price-gain-range`（涨幅区间）规则，按百分比涨跌幅筛选标的。用户需要按绝对股价筛选的能力（如只看 10~50 元的股票）。

该规则与 `price-gain-range`、`limit-up`、`board-select` 并列于 `src/strategy-signal/strategy-runner/src/rules/custom/a-shares/` 目录下，复用完全相同的 `Rule` 接口。无跨模块依赖。

## Goals / Non-Goals

**Goals:**
- 新增 `price-range` 规则，按收盘价在 `[minPrice, maxPrice]` 区间内过滤
- 在 A 股 Scanner 规则菜单中可见可选

**Non-Goals:**
- 不修改现有规则接口或行为
- 不涉及数据层变更
- 不涉及前端 UI 变更（RulePicker 自动渲染 paramsSchema）

## Decisions

| 决策 | 选择 | 理由 |
|------|------|------|
| 默认价格区间 | 0~100 元 | 覆盖 A 股大多数非高价股，用户可自行调整 |
| 参数校验 | min/max 范围 + step 精度 | 复用 ParamsSchema 内置校验，与 `price-gain-range` 一致 |
| 文件结构 | 单文件规则 + index.ts 注册 | 与同目录其他规则完全一致的 pattern |

## Risks / Trade-offs

无——纯新增规则，不改变任何现有行为。风险仅限于规则本身的正确性，通过测试覆盖。

## 接口契约

`price-range` 规则完全复用现有的 `Rule` 接口（定义于 `src/strategy-signal/strategy-runner/src/rules/types.ts`），无独立 spec 文件。

该规则实现了标准的 `Rule` 接口：

```typescript
interface Rule {
  id: string
  name: string
  description: string
  paramsSchema: ParamSchema[]
  evaluate(candles: Candle[], params: Record<string, unknown>, ctx: RuleContext): RuleJudgement | null
}
```

参数通过 `paramsSchema` 声明，由 `RulePicker` 自动渲染为 UI 控件。
