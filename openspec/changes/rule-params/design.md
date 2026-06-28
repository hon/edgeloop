## Context

后端 `Rule.evaluate(candles, params, ctx)` 已支持参数透传，8 条规则各有 `params.period`、`params.threshold` 等默认值提取逻辑。`ScanRuleConfig` 已包含 `params: Record<string, unknown>`。缺失环：参数元数据未暴露给前端。

## Goals / Non-Goals

**Goals:**
- 用户在 RulePicker 中选中规则后，下方显示参数输入区
- 参数类型与 UI 组件匹配（number → input[type=number] ，enum → select）
- 后端 `/api/rules` 返回 paramsSchema，前端不硬编码
- 多选时每条规则独立展开参数区域
- 参数变更后扫描时传入对应 params

**Non-Goals:**
- 不实现参数校验逻辑（由后端 evaluate 内部兜底）
- 不改变 RulePicker 的多选交互逻辑
- 不引入新的状态管理库

## Decisions

**1. ParamDef 类型定义**

```ts
export interface ParamDef {
  key: string       // 参数键名，如 'period'
  label: string     // 显示标签，如 'RSI 周期'
  type: 'number' | 'select'
  default: number | string
  min?: number
  max?: number
  step?: number
  options?: { value: string; label: string }[]  // select 类型的选项
}
```

放在 `shared/core-types/src/rules.ts`，由 shared-ui 和 strategy-runner 两边 import。

**2. Rule 接口扩展**

```ts
export interface Rule {
  // ...existing fields
  paramsSchema?: ParamDef[]  // 规则可调参数定义
}
```

**3. 前端状态模型**

保持 `selectedRules: string[]` 不变（选中的规则 ID 列表）。新增 `ruleParams: Record<string, Record<string, unknown>>` 存储每条选中规则的参数值。

```ts
// 初始化：用户选中 rsi-oversold
ruleParams['rsi-oversold'] = { period: 14, threshold: 30 }

// 用户修改 period → 20
ruleParams['rsi-oversold'] = { period: 20, threshold: 30 }

// 扫描时
rules: selectedRules.map(id => ({ type: id, params: ruleParams[id] ?? {} }))
```

**4. RulePicker 参数面板**

选中规则的参数在规则名下方展开，使用 checkbox 勾选状态触发。未选中的规则不显示参数区。

```
[✓] RSI 超卖 ⓘ
    ├─ RSI 周期: [  14  ]
    └─ 超卖阈值: [  30  ]
[ ] MACD 金叉 ⓘ
```

## Risks / Trade-offs

- **必传 schema**：若后端未返回 paramsSchema，RulePicker 退化回无参数模式，不会报错
- **参数值不持久化**：取消选中再重新选中，参数重置为默认值（符合直觉，用户想重置就取消再勾选）
- **无参数校验**：用户可输入非法值（如负周期），后端 evaluate 内部有守卫兜底
