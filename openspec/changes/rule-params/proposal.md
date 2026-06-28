## Why

当前 8 条规则的前端无法调整参数——所有扫描都使用默认值。用户希望调 RSI 周期、MACD 快慢线、布林带标准差等参数，以适配不同市场环境。后端 `Rule.evaluate()` 已原生支持 `params` 传入，缺失的只是元数据暴露。

## What Changes

- **规则参数元数据**：`Rule` 接口新增 `paramsSchema?: ParamDef[]`，为每条规则声明其可调参数（key、label、type、default、约束）
- **8 条规则补 schema**：RSI 超卖、MACD 金叉/死叉、布林带触及、上升/下降结构 v1/v2
- **/api/rules 端点**（crypto-server + a-shares-server）响应增加 `paramsSchema` 字段
- **RuleMeta** 新增 `paramsSchema?: ParamDef[]`
- **RulePicker 组件**：选中规则后，在规则名下方展开参数输入区域（number input / select dropdown）
- **ScannerPage / App**：新增 `ruleParams: Record<string, Record<string, unknown>>` 状态，scanAllStream 传参
- **ParamDef 类型**：共享在 `shared/core-types` 或 `shared/ui/types`

## Capabilities

### New Capabilities

- `rule-params`: 前端规则参数调节——用户可在 RulePicker 中为每条选中规则独立设置参数

## Impact

- 后端：`strategy-runner/rules/types.ts` + 8 个规则文件 + crypto-server + a-shares-server
- 前端：`shared/ui/types.ts` + `shared/ui/RulePicker.tsx` + 3 个 ScannerPage/App + 3 个 api/scan.ts
- 测试：RulePicker 测试 + 3 个 app 的 ScannerPage 测试 + api 测试
