## Context

Scanner 的三个前端应用（crypto、a-shares、dashboard）共享 `@hon/edgeloop/shared-ui` 的 `RulePicker` 组件，当前为 radio 单选。后端 `ScanRequest.rules` 和 `ScanAllRequest.rules` 已是 `ScanRuleConfig[]` 数组，Runner `runOneShot(ruleIds[])` 原生支持多规则 AND 评估。本次变更纯前端——解除 UI 的单选限制即可获得多规则组合能力。

数据流（变更后）：
```
ScannerPage 多选 [RSI, MACD]
  → scanAllStream({ ruleTypes: ['rsi', 'macd'] })
  → POST /api/scan-all/stream { rules: [{ type: 'rsi' }, { type: 'macd' }] }
  → Runner runOneShot(ruleIds: ['rsi', 'macd'], symbols, ...)
  → AND 评估：每个标的同时满足 RSI 和 MACD 才命中
```

## Goals / Non-Goals

**Goals:**
- 用户可同时选择多条规则进行 AND 组合扫描
- 单规则扫描行为不变（多选 1 条 = 单选）
- `RulePicker` 保持 shared-ui 通用性，三个 app 同时受益
- 后端零改动

**Non-Goals:**
- 不实现管道模式（per-rule 漏斗进度）——本变更仅做多选 AND
- 不改变 Runner 的规则评估逻辑
- 不改变 SSE 进度事件的数据结构
- 不引入规则参数差异（所有规则共用同一 interval/from/to）

## Decisions

**1. RulePicker: `selected: string` → `selected: string[]`**

单选→多选是对组件语义的升级。现有调用方均为 ScannerPage 内部的 `selectedRule` 状态，改 `string[]` 后调用方自然适配。无需新增组件——checkbox 版 RulePicker 向下兼容（选 0 或 1 条时行为等价于 radio）。

**2. scanAllStream: `ruleType` → `ruleTypes`**

参数改名以明确语义。请求体构造从 `rules: [{ type: ruleType, params: {} }]` 变为 `rules: ruleTypes.map(t => ({ type: t, params: {} }))`。

**3. 不引入 `selected` 为空数组的守卫**

现有逻辑 `disabled={!selectedRule}` 自然变为 `disabled={selectedRules.length === 0}`。空数组时按钮禁用，行为等价。

**4. fetchRules 首次默认选中逻辑**

三处 ScannerPage 的初始化逻辑：
```ts
if (data.length > 0) setSelectedRule(data[0].id)
```
改为：
```ts
if (data.length > 0) setSelectedRules([data[0].id])
```
保持首项默认选中，用户可手动取消。

## Risks / Trade-offs

- **共享组件变更影响面**：RulePicker 位于 shared-ui，改了影响三个 app。改动本身是类型安全的（`string` → `string[]`），编译期即可捕获遗漏的调用方。
- **测试更新**：RulePicker 的测试需从验证 radio 改为验证 checkbox；ScannerPage 的扫描触发测试需验证多规则请求体格式。
- **无降级风险**：后端已支持多规则数组，单条规则走相同路径。
