## Why

当前 Scanner 页面展示的 4 条基础规则（RSI 超卖、MACD 金叉/死叉、布林带触及）粒度太细，独立扫描意义有限。实际交易中需要的是组合多个指标的复合规则（如"RSI 超卖 + MACD 金叉 = 超卖反弹"）。需要引入"规则模版"概念来支持这种复合规则。

## What Changes

- **Rule 接口新增 `type` 字段**：`type?: 'template'`，缺省为 basic，用于区分基础规则和规则模版
- **新增第一个规则模版 `oversold-bounce`**：组合 RSI 超卖 + MACD 金叉，在单条 Rule 的 evaluate() 内实现复合逻辑
- **`/api/rules` 返回 `type` 字段**：前端据此分组展示
- **前端 UI 分组**：基础规则和规则模版分开显示

## Capabilities

### New Capabilities
- `strategy-signal--strategy-runner--rule-templates`: 规则模版概念——复合多条指标的 Rule，通过 `type: 'template'` 标识

### Modified Capabilities
- （无 spec 级行为变更 — 前端 UI 分组属于实现细节，不改变现有 scanner 接口契约）

## Impact

| 层级 | 影响 |
|------|------|
| Strategy Runner | `types.ts` 加 type 字段；`rules/builtin/` 新增 oversold-bounce.ts；`index.ts` 注册新规则；`runner-routes.ts` 返回 type |
| Scanner 服务 | 无影响（纯代理，规则透传） |
| 前端 crypto-ui | `types.ts` RuleMeta 加 type；ScannerPage/RulePicker 按 type 分组展示 |
| 前端 dashboard UI | 无影响（暂未使用规则模版） |
