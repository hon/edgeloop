# 价格区间规则

本变更不涉及新能力或修改现有规范。`price-range` 规则完全复用现有的 `Rule` 接口（定义于 `src/strategy-signal/strategy-runner/src/rules/types.ts`），无独立 spec 文件。

## 接口契约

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
